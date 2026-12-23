#!/usr/bin/env python3
"""
YuE Studio (yue2_worker.py) 기반 한옥 고전문학 도서관 BGM 생성 스크립트
- Night Series (nighthospital / stocksafari)의 YuE2 파이프라인 재사용
- Draw Things와 메모리 충돌을 피하기 위해 이미지 생성 완료 후 단독 실행
- ffmpeg 크로스페이드 기반 seamless OGG 루프 변환
"""
import importlib.util
import os
import subprocess
from pathlib import Path

os.environ.setdefault("HF_HOME", "/Users/mywellplus_release/Library/Application Support/YuE Studio/models")

ROOT = Path(__file__).resolve().parents[1]
SOURCE = Path("/Users/mywellplus_release/Desktop/night_series/nighthospital/tools/generate_music.py")
spec = importlib.util.spec_from_file_location("night_series_yue", SOURCE)
pipeline = importlib.util.module_from_spec(spec)
spec.loader.exec_module(pipeline)
pipeline.ROOT = ROOT
pipeline.TRACKS = [
    {
        "id": "hanok_reading",
        "out": "public/assets/music/hanok_reading.ogg",
        "seed": 7501,
        "style": (
            "pure instrumental, no vocals, no singing, no speech, "
            "serene traditional Korean Hanok study room, gentle gayageum plucked strings, "
            "soft warm solo acoustic piano, delicate ambient breeze, "
            "peaceful contemplative reading soundtrack, slow calm tempo, seamless loop"
        ),
    },
    {
        "id": "hanok_hall",
        "out": "public/assets/music/hanok_hall.ogg",
        "seed": 7502,
        "style": (
            "pure instrumental, no vocals, no singing, no speech, "
            "cozy sunlit Korean traditional Hanok courtyard library afternoon, "
            "gentle daegeum bamboo flute, warm acoustic guitar, soft gayageum harmonics, "
            "relaxing peaceful village library ambience, slow warm melody, seamless loop"
        ),
    },
]


def convert_to_ogg(src_audio: Path, dst_ogg: Path):
    dst_ogg.parent.mkdir(parents=True, exist_ok=True)
    filt = (
        "[0:a]atrim=start=2:end=32,asetpts=PTS-STARTPTS[body];"
        "[0:a]atrim=start=32:end=34,asetpts=PTS-STARTPTS[tail];"
        "[0:a]atrim=start=0:end=2,asetpts=PTS-STARTPTS[head];"
        "[tail][head]acrossfade=d=2:c1=tri:c2=tri[bridge];"
        "[body][bridge]concat=n=2:v=0:a=1,loudnorm=I=-18:TP=-1.5:LRA=11[out]"
    )
    try:
        subprocess.run(
            [
                "ffmpeg", "-y", "-i", str(src_audio),
                "-filter_complex", filt, "-map", "[out]",
                "-ar", "44100", "-ac", "2",
                "-c:a", "vorbis", "-strict", "-2", "-q:a", "5",
                str(dst_ogg),
            ],
            check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
        )
    except subprocess.CalledProcessError:
        subprocess.run(
            [
                "ffmpeg", "-y", "-i", str(src_audio),
                "-t", "34",
                "-af", "afade=t=in:st=0:d=1.0,afade=t=out:st=32:d=2,loudnorm=I=-18:TP=-1.5:LRA=11",
                "-ar", "44100", "-ac", "2",
                "-c:a", "vorbis", "-strict", "-2", "-q:a", "5",
                str(dst_ogg),
            ],
            check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
        )


pipeline.convert_to_mp3 = convert_to_ogg

if __name__ == "__main__":
    pipeline.main()
