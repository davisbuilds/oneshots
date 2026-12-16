"""Render a recoverable 312-frame horizon camera pass with a separate video review export."""

from dawn import *
from time import perf_counter
import json, hashlib

os.chdir(root)
W = int(sys.argv[1])
Q = int(sys.argv[2])
name = sys.argv[3]
target = root.parent / "renders" / name
target.mkdir(parents=True, exist_ok=True)
params = hashlib.sha256(
    b"".join(
        (root / file).read_bytes() for file in ["spiral.cpp", "basalt.cpp", "dawn.py", "grade.py"]
    )
    + f"{W}x{Q}".encode()
).hexdigest()
token = target / "version.txt"
if token.exists():
    assert token.read_text().strip() == params, "Use another folder for new settings"
token.write_text(params + "\n")
H = round(W / 2.39 / 2) * 2 if W != 1920 else 804


def render(i):
    output = target / ("%04d.png" % i)
    if output.exists():
        old = cv2.imread(str(output))
        if old is not None and old.shape == (H, W, 3):
            return
    t = perf_counter()
    tmp = output.with_suffix(".tmp.png")
    q = frame(i, W, Q, tmp)
    assert q.shape == (H, W, 3)
    tmp.replace(output)
    print("%04d / 0312   %.2fs" % (i + 1, perf_counter() - t), flush=True)


for i in [0, 72, 144, 192, 240, 311] + list(range(312)):
    render(i)
destination = target.with_suffix(".mp4")
sp.run(
    [
        "ffmpeg",
        "-y",
        "-v",
        "error",
        "-framerate",
        "24",
        "-i",
        str(target / "%04d.png"),
        "-vf",
        "scale=out_color_matrix=bt709,format=yuv420p",
        "-c:v",
        "libx264",
        "-x264-params",
        "colorprim=bt709:transfer=bt709:colormatrix=bt709",
        "-crf",
        "14",
        "-threads",
        "4",
        "-movflags",
        "+faststart",
        str(destination),
    ],
    check=True,
)
sp.run(["ffmpeg", "-v", "error", "-xerror", "-i", str(destination), "-f", "null", "-"], check=True)
report = json.loads(
    sp.check_output(["ffprobe", "-v", "error", "-show_streams", "-of", "json", str(destination)])
)
v = report["streams"][0]
assert v["r_frame_rate"] == "24/1" and float(v["duration"]) == 13 and int(v["nb_frames"]) == 312
(target / "report.json").write_text(json.dumps(v, indent=2) + "\n")
print("Decoded and checked", destination, flush=True)
