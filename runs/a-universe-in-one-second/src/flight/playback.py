"""Independent playback check on decoded, full raster luma and both 48 kHz channels."""

from pathlib import Path
import hashlib, json, subprocess as sp, sys, wave
import numpy as np

root = Path(__file__).resolve().parents[1]


def digest(path):
    with path.open("rb") as f:
        return hashlib.file_digest(f, "sha256").hexdigest()


def fast_start(movie):
    atoms = []
    with movie.open("rb") as f:
        while True:
            head = f.read(8)
            if not head:
                break
            name = head[4:].decode("ascii")
            atoms.append(name)
            n = int.from_bytes(head[:4], "big")
            if n == 1:
                n = int.from_bytes(f.read(8), "big") - 8
            assert n >= 8
            f.seek(n - 8, 1)
        assert f.tell() == movie.stat().st_size
    assert atoms.index("moov") < atoms.index("mdat")
    return atoms


def video(cmd):

    videos = cmd + [
        "-map",
        "0:v:0",
        "-an",
        "-filter_threads",
        "1",
        "-vf",
        "extractplanes=y",
        "-fps_mode",
        "passthrough",
        "-threads",
        "1",
        "-f",
        "rawvideo",
        "-",
    ]
    dark, frozen, bright, seen, maximum = [], [], [], set(), []
    with sp.Popen(videos, stdout=sp.PIPE) as proc:
        for i in range(2160):
            plane = proc.stdout.read(1920 * 804)
            assert len(plane) == 1920 * 804, i
            y = np.frombuffer(plane, "u1")
            peak = int(y.max())
            if peak <= 20:
                dark.append(i)
            if i < 2088:
                signature = hashlib.sha256(plane).digest()
                if signature in seen:
                    frozen.append(i)
                seen.add(signature)
                if y.mean() > 222:
                    bright.append(i)
                maximum.append(peak)
            if 2096 <= i < 2148:

                grid = y.reshape(804, 1920)
                for a, b, width, height, cy in [
                    (0, 407, (375, 492), (49, 73), 363),
                    (407, 804, (342, 461), (25, 48), 449),
                ]:
                    yy, xx = np.where(grid[a:b] >= 80)
                    assert width[0] < np.ptp(xx) < width[1]
                    assert height[0] < np.ptp(yy) < height[1]
                    assert abs((xx.max() + xx.min()) / 2 - 960) < 4
                    assert abs((yy.max() + yy.min()) / 2 + a - cy) < 4
                assert grid[401:419].max() < 35
        assert not proc.stdout.read(1) and proc.wait() == 0
    assert dark == [*range(2088, 2096), *range(2148, 2160)], dark
    assert not frozen and not bright, (frozen, bright)
    return dict(
        full_raster=[1920, 804],
        unique_moving_luma_planes=len(seen),
        non_adjacent_or_adjacent_repeats=frozen,
        bright_frame_indices=bright,
        black_indices=dark,
        centred_card_frames=52,
        dimmest_moving_frame_peak=min(maximum),
    )


def audio(cmd, movie_dir):
    mix = movie_dir / "Flight.wav"
    with wave.open(str(mix)) as f:
        assert f.getnchannels() == 2 and f.getframerate() == 48000 and f.getsampwidth() == 2
        assert f.getnframes() == 4320000
        original = np.frombuffer(f.readframes(f.getnframes()), "<i2").astype("f") / 32768
    encoded = np.frombuffer(
        sp.check_output(cmd + ["-map", "0:a:0", "-vn", "-f", "f32le", "-"]), "<f4"
    )
    assert original.size <= encoded.size < original.size + 2048
    encoded = encoded[: len(original)]
    assert np.isfinite(encoded).all()

    def level(x):
        return np.sqrt(np.mean(x.reshape(2160, 2000, 2) ** 2, axis=1))

    ref = level(original)
    out = level(encoded)
    active = ref > 1.0e-3
    errors = abs(20 * np.log10(np.maximum(out[active], 1e-9) / ref[active]))
    assert errors.max() < 0.75
    assert not np.any(original.reshape(2160, -1)[1920:2064])

    assert not np.any(encoded.reshape(2160, -1)[1921:2063])
    assert not np.any(encoded.reshape(2160, -1)[2096:])
    return dict(
        mix_sha256=digest(mix),
        frame_channel_checks_above_minus_60dB=int(active.sum()),
        worst_level_difference_dB=float(errors.max()),
        samples_per_channel=len(encoded) // 2,
        peak_decoded=float(abs(encoded).max()),
        silent_title_and_tail=True,
    )


def check(movie):
    cmd = ["ffmpeg", "-nostdin", "-v", "error", "-xerror", "-threads", "2", "-i", str(movie)]
    checks = dict(
        file=movie.name,
        sha256=digest(movie),
        atoms=fast_start(movie),
        audio=audio(cmd, movie.parent),
        picture=video(cmd),
    )
    print(json.dumps(checks), flush=True)
    out = movie.parent / (movie.stem + "-playback.json")
    tmp = out.with_suffix(".tmp")
    tmp.write_text(json.dumps(checks, indent=2) + "\n")
    tmp.replace(out)


if __name__ == "__main__":
    check(Path(sys.argv[1]))
