#!/usr/bin/env python3
"""
Draw Things HTTP API 이미지 생성 + 투명 WebP 변환 파이프라인 — 한옥 고전문학 도서관
- Night Series (stocksafari / starrynight) 파이프라인 계승
- 엔드포인트: http://127.0.0.1:7860/sdapi/v1/{txt2img,img2img}
- flood_bg 배경 제거 및 WebP 최적화 지원
"""
import argparse
import base64
import json
import sys
import urllib.request
from collections import deque
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
TXT2IMG_URL = "http://127.0.0.1:7860/sdapi/v1/txt2img"
IMG2IMG_URL = "http://127.0.0.1:7860/sdapi/v1/img2img"


def generate_one(item: dict, timeout: int = 240) -> Path:
    init_src = item.get("init_image")
    is_img2img = bool(init_src)

    payload: dict = {
        "prompt": item["prompt"],
        "negative_prompt": item.get(
            "negative_prompt",
            "text, watermark, signature, logo, label, UI, border, frame, blurry, deformed, extra limbs, multiple heads, collage, grid",
        ),
        "width": item.get("width", 512),
        "height": item.get("height", 512),
        "steps": item.get("steps", 6),
        "cfg_scale": item.get("cfg", 1.0),
        "sampler_name": item.get("sampler", "UniPC Trailing"),
        "seed": item.get("seed", 2026),
    }

    if is_img2img:
        src_path = ROOT / init_src
        if not src_path.exists():
            raise RuntimeError(f"Missing init_image for {item['id']}: {src_path}")
        b64 = base64.b64encode(src_path.read_bytes()).decode("ascii")
        payload["init_images"] = [b64]
        payload["denoising_strength"] = item.get("denoising_strength", 0.45)

    url = IMG2IMG_URL if is_img2img else TXT2IMG_URL
    req = urllib.request.Request(
        url,
        data=json.dumps(payload).encode("utf-8"),
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        res = json.loads(resp.read().decode("utf-8"))
    images = res.get("images") or []
    if not images:
        raise RuntimeError(f"No image returned for {item['id']}")
    raw = base64.b64decode(images[0].split(",")[-1])
    out_path = ROOT / item["out"]
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_bytes(raw)
    return out_path


def cutout_flood_bg(im, threshold: int = 62):
    """Flood-fill from image borders to remove uniform white background and trim."""
    from PIL import Image

    rgba = im.convert("RGBA")
    w, h = rgba.size
    px = rgba.load()

    samples = [px[0, 0][:3], px[w - 1, 0][:3], px[0, h - 1][:3], px[w - 1, h - 1][:3]]
    bg_r = sum(s[0] for s in samples) // 4
    bg_g = sum(s[1] for s in samples) // 4
    bg_b = sum(s[2] for s in samples) // 4

    def is_bg_pixel(rgb):
        r, g, b = rgb
        if abs(r - bg_r) + abs(g - bg_g) + abs(b - bg_b) <= threshold:
            return True
        # Also catch soft light-gray studio floor shadows (high brightness, very low saturation)
        mx, mn = max(r, g, b), min(r, g, b)
        if mn >= 175 and (mx - mn) <= 22:
            return True
        return False

    visited = bytearray(w * h)
    q = deque()
    for x in range(w):
        q.append((x, 0))
        q.append((x, h - 1))
    for y in range(h):
        q.append((0, y))
        q.append((w - 1, y))

    while q:
        x, y = q.popleft()
        idx = y * w + x
        if visited[idx]:
            continue
        visited[idx] = 1
        r, g, b, _ = px[x, y]
        if is_bg_pixel((r, g, b)):
            px[x, y] = (r, g, b, 0)
            if x > 0:
                q.append((x - 1, y))
            if x + 1 < w:
                q.append((x + 1, y))
            if y > 0:
                q.append((x, y - 1))
            if y + 1 < h:
                q.append((x, y + 1))

    # Soften 1px fringe around transparent pixels
    alpha = rgba.split()[3]
    apx = alpha.load()
    for y in range(1, h - 1):
        for x in range(1, w - 1):
            if apx[x, y] > 0:
                neighbors = (
                    (apx[x - 1, y] == 0)
                    + (apx[x + 1, y] == 0)
                    + (apx[x, y - 1] == 0)
                    + (apx[x, y + 1] == 0)
                )
                if neighbors >= 2:
                    r, g, b, _ = px[x, y]
                    px[x, y] = (r, g, b, 130)

    bbox = rgba.getbbox()
    if bbox:
        pad = 6
        x0 = max(0, bbox[0] - pad)
        y0 = max(0, bbox[1] - pad)
        x1 = min(w, bbox[2] + pad)
        y1 = min(h, bbox[3] + pad)
        rgba = rgba.crop((x0, y0, x1, y1))

    return rgba


def convert_to_webp(item: dict) -> int:
    from PIL import Image

    src = ROOT / item["out"]
    dst = ROOT / item["webp"]
    dst.parent.mkdir(parents=True, exist_ok=True)
    im = Image.open(src)
    if item.get("cutout") == "flood_bg":
        im = cutout_flood_bg(im, threshold=item.get("threshold", 62))
        im.thumbnail((384, 384), Image.Resampling.LANCZOS)
        im.save(dst, "WEBP", quality=88, method=6)
    else:
        im = im.convert("RGB")
        im.save(dst, "WEBP", quality=86, method=6)
    return dst.stat().st_size


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--manifest", default="tools/asset_manifest.json")
    ap.add_argument("--force", action="store_true")
    ap.add_argument("--webp-only", action="store_true")
    ap.add_argument("--ids", default="")
    args = ap.parse_args()

    manifest = json.loads((ROOT / args.manifest).read_text(encoding="utf-8"))
    items = manifest.get("images", [])
    if args.ids:
        want = set(args.ids.split(","))
        items = [x for x in items if x["id"] in want]

    done, skipped, failed = 0, 0, 0
    for item in items:
        raw_path = ROOT / item["out"]
        webp_path = ROOT / item["webp"]
        try:
            if not args.webp_only:
                if args.force or not raw_path.exists() or raw_path.stat().st_size < 1024:
                    generate_one(item)
                    done += 1
                    print(f"[GEN] {item['id']} -> {item['out']}", flush=True)
                else:
                    skipped += 1
            if args.force or not webp_path.exists() or webp_path.stat().st_size < 512:
                sz = convert_to_webp(item)
                print(f"[WEBP] {item['id']} -> {item['webp']} ({sz} bytes)", flush=True)
        except Exception as e:
            failed += 1
            print(f"[ERR] {item['id']}: {e}", file=sys.stderr)
    print(f"SUMMARY: generated={done}, skipped={skipped}, failed={failed}")
    if failed > 0:
        sys.exit(1)


if __name__ == "__main__":
    main()
