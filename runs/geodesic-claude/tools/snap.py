"""Converts a render to a committed WebP: whole frames at 1200 px, or a native-resolution crop."""
import argparse
from pathlib import Path

from PIL import Image

parser = argparse.ArgumentParser()
parser.add_argument("source")
parser.add_argument("target")
parser.add_argument("--crop", help="x,y,w,h in source pixels, kept at native resolution")
parser.add_argument("--width", type=int, default=1200)
parser.add_argument("--quality", type=int, default=86)
args = parser.parse_args()
image = Image.open(args.source).convert("RGB")
if args.crop:
    x, y, w, h = map(int, args.crop.split(","))
    image = image.crop((x, y, x + w, y + h))
elif image.width > args.width:
    image = image.resize((args.width, round(image.height * args.width / image.width)), Image.LANCZOS)
Path(args.target).parent.mkdir(parents=True, exist_ok=True)
image.save(args.target, "WEBP", quality=args.quality, method=6)
print(args.target, image.size, Path(args.target).stat().st_size)
