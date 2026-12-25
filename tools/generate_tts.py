import asyncio
import json
import os
import sys
import edge_tts

VOICES = {
    "female": "ko-KR-SunHiNeural",
    "male": "ko-KR-InJoonNeural",
}

RATE = "-4%"  # Calm, literary audiobook pacing

async def synthesize_one(sem: asyncio.Semaphore, gender: str, voice: str, item: dict, out_dir: str):
    out_path = os.path.join(out_dir, gender, f"{item['bookId']}_{item['pageNumber']}.mp3")
    if os.path.exists(out_path) and os.path.getsize(out_path) > 1000:
        return "skip"
    os.makedirs(os.path.dirname(out_path), exist_ok=True)
    async with sem:
        for attempt in range(3):
            try:
                clean_text = item["text"].replace("\r\n", "\n").replace("\n\n", " ").replace("\n", ", ")
                comm = edge_tts.Communicate(clean_text, voice=voice, rate=RATE)
                await comm.save(out_path)
                return "ok"
            except Exception as e:
                if attempt == 2:
                    print(f"ERR {gender} {item['bookId']}_{item['pageNumber']}: {e}", file=sys.stderr)
                    return "err"
                await asyncio.sleep(1.5 * (attempt + 1))

async def main():
    manifest_path = sys.argv[1]
    out_dir = sys.argv[2]
    with open(manifest_path, "r", encoding="utf-8") as f:
        items = json.load(f)

    sem = asyncio.Semaphore(6)
    tasks = []
    for gender, voice in VOICES.items():
        for item in items:
            tasks.append(synthesize_one(sem, gender, voice, item, out_dir))

    results = await asyncio.gather(*tasks)
    ok = results.count("ok")
    skip = results.count("skip")
    err = results.count("err")
    print(f"TTS generation finished: ok={ok}, skip={skip}, err={err}, total={len(results)}")

if __name__ == "__main__":
    asyncio.run(main())
