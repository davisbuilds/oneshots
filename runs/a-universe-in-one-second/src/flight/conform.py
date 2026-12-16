import sys, os

os.environ["OPENBLAS_NUM_THREADS"] = "1"
import subprocess as sp, time, json
from compose import *
from pathlib import Path
import hashlib

chunks = [0, 144, 240, 348, 396, 456, 600, 696, 756, 888, 1008, 1272, 1584, 1800, 1920, 2088, 2160]


def chapter(a, b, p):
    tmp = p.with_suffix(".part.mp4")
    cmd = [
        "ffmpeg",
        "-v",
        "error",
        "-nostdin",
        "-y",
        "-f",
        "rawvideo",
        "-s",
        "1920x804",
        "-pix_fmt",
        "bgr24",
        "-r",
        "24",
        "-i",
        "-",
        "-filter_threads",
        "1",
        "-vf",
        "scale=out_color_matrix=bt709:flags=lanczos+accurate_rnd+full_chroma_int+full_chroma_inp,format=yuv444p16le,zscale=dither=ordered,format=yuv420p",
        "-c:v",
        "libx264",
        "-threads",
        "2",
        "-crf",
        "12.5",
        "-preset",
        "fast",
        "-x264-params",
        "colorprim=bt709:transfer=bt709:colormatrix=bt709:aq-mode=3:open-gop=0:keyint=72:scenecut=36:bframes=3:b-adapt=1",
        "-video_track_timescale",
        "24000",
        "-movflags",
        "+faststart",
        str(tmp),
    ]
    t = time.monotonic()
    with sp.Popen(cmd, stdin=sp.PIPE) as pipe:
        for i in range(a, b):
            f = frame(i)
            assert f.shape == (804, 1920, 3) and f.dtype == np.uint8, i
            pipe.stdin.write(f.tobytes())
            if i % 24 == 0:
                print("frame", i, round(time.monotonic() - t, 2), flush=True)
        pipe.stdin.close()
        assert pipe.wait() == 0
    assert (
        int(
            sp.check_output(
                [
                    "ffprobe",
                    "-v",
                    "error",
                    "-select_streams",
                    "v:0",
                    "-show_entries",
                    "stream=nb_frames",
                    "-of",
                    "csv=p=0",
                    str(tmp),
                ]
            )
        )
        == b - a
    )
    tmp.replace(p)


def filepath(i):
    return D / "chapters" / f"{i:04}.mp4"


def chapters(nums):
    (D / "chapters").mkdir(exist_ok=True)
    for i in nums:
        a, b = chunks[i : i + 2]
        p = filepath(a)
        if p.exists():
            continue
        print(a, "to", b, flush=True)
        stamp = time.monotonic()
        while (a < 432 and not (D / "rgb" / f"{min(b-1,431)}.jpg").exists()) or (
            a < 741 and b > 409 and not (D / "ions" / f"{min(b-1,740)}.jpg").exists()
        ):
            if time.monotonic() - stamp > 610:
                raise TimeoutError(a)
            time.sleep(4)
        chapter(a, b, p)


def join(nums, name, small=False):
    a = chunks[nums[0]]
    b = chunks[nums[-1] + 1]
    path = R / (name + ".mp4")
    clip = D / (name + ".txt")
    clip.write_text("".join("file '" + str(filepath(chunks[i])) + "'\n" for i in nums))
    tmp = path.with_suffix(".part.mp4")
    p = [
        "ffmpeg",
        "-v",
        "error",
        "-nostdin",
        "-y",
        "-f",
        "concat",
        "-safe",
        "0",
        "-i",
        str(clip),
        "-ss",
        str(a / 24),
        "-t",
        str((b - a) / 24),
        "-i",
        str(D / "sound" / "Flight.wav"),
        "-map",
        "0:v",
        "-map",
        "1:a",
        "-c:v",
        "copy",
        "-c:a",
        "aac",
        "-b:a",
        "288k",
        "-metadata",
        "title=A Universe in One Second  /  The Loose Tick",
        "-metadata",
        "artist=GPT-6.3 Astra",
        "-metadata",
        "comment=Original picture and score. ASTRA v04.",
        "-movflags",
        "+faststart",
        "-video_track_timescale",
        "24000",
        str(tmp),
    ]
    sp.run(p, check=True)
    st = json.loads(
        sp.check_output(["ffprobe", "-v", "error", "-show_streams", "-of", "json", tmp])
    )["streams"]
    print(
        [(q["codec_name"], q["nb_frames"], q["duration"], q["start_time"]) for q in st], flush=True
    )
    assert int(st[0]["nb_frames"]) == b - a and all(
        abs(float(q["duration"]) - (b - a) / 24) < 0.001 for q in st
    )
    tmp.replace(path)


def copy(name, out):
    path = R / (name + ".mp4")
    dest = R / (out + ".mp4")
    tmp = dest.with_suffix(".part.mp4")
    sp.run(
        [
            "ffmpeg",
            "-v",
            "error",
            "-nostdin",
            "-y",
            "-threads",
            "2",
            "-i",
            str(path),
            "-filter_threads",
            "1",
            "-vf",
            "scale=1280:536:flags=lanczos+accurate_rnd:in_color_matrix=bt709:out_color_matrix=bt709,setsar=1",
            "-pix_fmt",
            "yuv420p",
            "-c:v",
            "libx264",
            "-threads",
            "3",
            "-crf",
            "18",
            "-preset",
            "veryfast",
            "-profile:v",
            "high",
            "-level:v",
            "3.1",
            "-maxrate",
            "9M",
            "-bufsize",
            "15M",
            "-g",
            "48",
            "-x264-params",
            "colorprim=bt709:transfer=bt709:colormatrix=bt709:aq-mode=3",
            "-c:a",
            "copy",
            "-movflags",
            "+faststart",
            "-video_track_timescale",
            "24000",
            str(tmp),
        ],
        check=True,
    )
    tmp.replace(dest)


if __name__ == "__main__":
    if sys.argv[1] == "film":
        join(list(range(len(chunks) - 1)), "Universe-v04")
        copy("Universe-v04", "Loose-Tick")
    elif sys.argv[1] == "cut":
        join(list(map(int, sys.argv[3:])), sys.argv[2])
    else:
        chapters(list(map(int, sys.argv[1:])))
