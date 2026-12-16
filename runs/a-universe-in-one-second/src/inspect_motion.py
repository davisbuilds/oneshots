import sys, hashlib, json

from pathlib import Path
import cv2, numpy as np

cv2.setNumThreads(1)
for file in sys.argv[1:]:
    path = Path(file)
    cap = cv2.VideoCapture(str(path))
    fps = cap.get(cv2.CAP_PROP_FPS)
    assert fps == 24
    count = int(cap.get(cv2.CAP_PROP_FRAME_COUNT))
    diff = []
    averages = []
    similar = []
    previous = None
    for i in range(count):
        ok, x = cap.read()
        assert ok
        y = cv2.cvtColor(
            cv2.resize(x, (480, 201), interpolation=cv2.INTER_AREA), cv2.COLOR_BGR2GRAY
        )
        averages.append(float(y.mean()))
        if previous is not None:
            delta = cv2.absdiff(previous, y)
            diff.append(float(delta.mean()))
            if np.max(delta) == 0:
                similar.append(i)
        previous = y
    assert not cap.read()[0]
    cap.release()
    report = {
        "file": str(path),
        "sha256": hashlib.file_digest(path.open("rb"), "sha256").hexdigest(),
        "frame_count": count,
        "fps": fps,
        "length_s": count / fps,
        "mean_luma_below_1": [j for j, v in enumerate(averages) if v < 1],
        "mean_luma_above_240": [j for j, v in enumerate(averages) if v > 240],
        "exact_repeats_at_480px_luma": similar,
        "largest_luma_changes": [
            [int(j) + 1, round(diff[j], 4)] for j in np.argsort(diff)[::-1][:10]
        ],
        "mean_absolute_difference_by_second": [
            round(float(np.mean(diff[j : j + 24])), 3) for j in range(0, len(diff), 24)
        ],
    }
    print(report)
    Path("qc", path.stem + ".json").write_text(json.dumps(report, indent=2) + "\n")
