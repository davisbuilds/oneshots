import numpy as np, sys

import cv2

cv2.setNumThreads(1)


def blur(img, rad):
    h, w = img.shape[:2]
    fac = max(1, int(rad / 4))
    if fac > 1:
        return cv2.resize(
            cv2.GaussianBlur(
                cv2.resize(img, (w // fac, h // fac), interpolation=cv2.INTER_AREA),
                (0, 0),
                rad / fac,
            ),
            (w, h),
            interpolation=cv2.INTER_CUBIC,
        )
    return cv2.GaussianBlur(img, (0, 0), rad)


def finish(a, w):
    sc = w / 1440
    a = blur(a, 0.36 * sc) * 0.87 + blur(a, 0.89 * sc) * 0.21
    b = np.minimum(a, 6)
    a = a + blur(b, 3 * sc) * 0.13 + blur(b, 10 * sc) * 0.093 + blur(b, 37 * sc) * 0.064
    img = 1.0 - np.exp(-np.maximum(a, 0) * 0.59)
    return np.clip((img**0.72 * 267 - 6), 0, 255).astype("uint8")


if __name__ == "__main__":
    w = int(sys.argv[1])
    a = np.fromfile(sys.argv[2], dtype=np.float32).reshape(-1, w, 3)
    cv2.imwrite(sys.argv[3], finish(a, w)[:, :, ::-1])
