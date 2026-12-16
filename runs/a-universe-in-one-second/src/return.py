from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).parent / "clockwork"))
import join_test
import cv2

join_test.bindsky()
target = Path("renders/Watch-finish02")
target.mkdir(exist_ok=True)
for i in range(1920, 2088):
    image = join_test.frame(i, "Watch-native01")
    assert image.shape == (804, 1920, 3)
    assert cv2.imwrite(str(target / f"{i}.png"), image, [16, 2])
