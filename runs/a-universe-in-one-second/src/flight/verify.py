"""Compare decoded video-range Y' to 709 luma from the input compositing script.
Test sound at all five ticks and at the last crystal response."""

import sys, os

os.environ["OPENBLAS_NUM_THREADS"] = "1"
from compose import frame, D, R, np
from conform import chunks
from scipy.io import wavfile
from scipy.signal import correlate, correlation_lags
import json, hashlib, subprocess as sp, tempfile
from pathlib import Path

case = sorted(
    {
        0,
        1,
        16,
        45,
        47,
        48,
        49,
        61,
        80,
        102,
        116,
        125,
        151,
        152,
        153,
        154,
        178,
        195,
        214,
        216,
        232,
        255,
        273,
        304,
        323,
        340,
        354,
        365,
        382,
        384,
        398,
        407,
        409,
        412,
        418,
        423,
        429,
        431,
        432,
        433,
        440,
        444,
        470,
        499,
        518,
        560,
        580,
        632,
        646,
        681,
        706,
        707,
        709,
        711,
        715,
        719,
        720,
        721,
        740,
        741,
        747,
        794,
        837,
        881,
        903,
        942,
        951,
        955,
        956,
        957,
        960,
        968,
        987,
        989,
        1016,
        1044,
        1078,
        1111,
        1137,
        1200,
        1224,
        1392,
        1418,
        1455,
        1500,
        1647,
        1696,
        1760,
        1893,
        1932,
        1982,
        1995,
        2005,
        2012,
        2052,
        2063,
        2064,
        2065,
        2078,
        2087,
        2088,
        2096,
        2147,
        2159,
    }
    | {k + i for k in chunks[1:-1] for i in (-1, 0)}
)


def compare(video):
    def expr(nums):
        if len(nums) == 1:
            return r"eq(n\,%s)" % nums[0]
        n = len(nums) // 2
        return "(" + expr(nums[:n]) + "+" + expr(nums[n:]) + ")"

    select = "select=" + expr(case) + ",extractplanes=y"
    cmd = [
        "ffmpeg",
        "-nostdin",
        "-xerror",
        "-v",
        "error",
        "-threads",
        "2",
        "-i",
        str(video),
        "-an",
        "-filter_threads",
        "1",
        "-vf",
        select,
        "-threads",
        "1",
        "-fps_mode",
        "passthrough",
        "-f",
        "rawvideo",
        "-",
    ]
    with sp.Popen(cmd, stdout=sp.PIPE) as proc:
        scores = []
        for i in case:
            y = np.frombuffer(proc.stdout.read(1920 * 804), "uint8").reshape(804, 1920)
            reference = frame(i)
            luma = 16 + reference.astype("f").reshape(-1, 3) @ np.array(
                [0.0722, 0.7152, 0.2126], dtype="f"
            ) * (219 / 255)
            d = y.ravel() - luma
            mse = (d * d).mean()
            db = round(10 * np.log10(219**2 / max(1e-8, float(mse))), 3)
            scores.append([i, float(db)])
            if len(scores) % 20 == 0:
                print("Picture through", i, flush=True)
        assert proc.stdout.read(1) == b"" and proc.wait() == 0
    result = {
        "tested": len(case),
        "metric": "BT.709 Y-prime, 219 levels",
        "worst": min(scores, key=lambda q: q[1]),
        "frames": scores,
    }
    print("Picture", result["tested"], "minimum PSNR and frame", result["worst"], flush=True)
    return result


def sync(video):
    rate, s = wavfile.read(D / "sound" / "Flight.wav")
    s = s.astype("f") / 32768
    d = np.frombuffer(
        sp.check_output(
            [
                "ffmpeg",
                "-nostdin",
                "-v",
                "error",
                "-xerror",
                "-i",
                str(video),
                "-vn",
                "-c:a",
                "pcm_f32le",
                "-f",
                "f32le",
                "-",
            ]
        ),
        "<f4",
    ).reshape(-1, 2)[: len(s)]
    assert rate == 48000 and s.shape == d.shape == (4320000, 2)
    offsets = {}
    for i in [48, 216, 384, 707, 720, 2064]:
        window = slice(2000 * i - 2400, 2000 * i + 7600)
        offsets[i] = []
        for a, b in zip(s[window].T, d[window].T):
            loc = int(np.argmax(correlate(b, a, method="fft")))
            offsets[i].append(int(correlation_lags(len(b), len(a))[loc]))
    r = [float(np.corrcoef(a, b)[0, 1]) for a, b in zip(s.T, d.T)]
    print("Sound", offsets, r, flush=True)
    return dict(stereo_lag_samples=offsets, left_right_correlation=r)


if __name__ == "__main__":
    video = R / "Universe-v04.mp4"
    result = {
        "file": video.name,
        "sha256": hashlib.file_digest(video.open("rb"), "sha256").hexdigest(),
        "audio": sync(video),
        "picture": compare(video),
    }
    (D.parent / "qc" / "Universe-v04-verify.json").write_text(json.dumps(result, indent=2) + "\n")
    assert all(max(map(abs, l)) < 4 for l in result["audio"]["stereo_lag_samples"].values())
    assert min(result["audio"]["left_right_correlation"]) > 0.995
    assert result["picture"]["worst"][1] > 37
