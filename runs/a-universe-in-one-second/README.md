# A Universe in One Second

*The Loose Tick* · 90 seconds · 24 fps · Original stereo score

![A point of gold skips across the rings of a striped blue planet](preview/hero.webp)

The seconds hand loses a tick. It rolls down a gear, rides the hairspring and sets off a chain reaction inside a ruby. It has one second to get back.

## Three moments in motion

These silent loops play at the speed of the film, sampled at 12 fps. In the full mix the little impacts in the crystal play a tune. Listen for the last note coming in late.

| Around the spring | Through the ruby | Across the rings |
| --- | --- | --- |
| ![The spark rounds the blue coil](preview/spring.webp) | ![The ruby opens along a diagonal](preview/ruby.webp) | ![The spark skips between rocks](preview/rings.webp) |
| 10.5–15.5 s | 16.5–20.5 s | 35–40 s |

[The brief](brief.md) · [Production log and contact sheets](process/PROGRESS.md) · [Delivery checksums](process/SHA256SUMS)

## How the shot works

| Film time | What moves | Source |
| --- | --- | --- |
| 0–18 s | A single camera follows a point of light through an animated mechanical watch. Its glow catches on the metal. | [Blender geometry](src/set.py), [camera and spark](src/flight/block.py), [ray tracer](src/flight/trace.cpp) |
| 18–30 s | Twelve impacts travel through a corundum lattice. A chromium site holds the last beat. | [Crystal coordinates](src/nursery/lattice.py), [motion](src/flight/turn.py), [light](src/flight/latticecut.py) |
| 30–40 s | The glowing site expands into a star. A foreground rock covers the lens as the camera leaves the rings. | [Gas giant](src/flight/saturn.cpp), [ice](src/flight/glacier.cpp) |
| 40–80 s | A spiral clears the horizon. Its companion draws out a tidal bridge, then both recede into the web. | [Horizon](src/cosmos_v2/dawn.py), [tracers](src/encounter/trace.cpp), [cosmic web](src/cosmos_web/recede.py) |
| 80–90 s | A reflection becomes a scratch on the sapphire. The spark hops back onto the hand. | [Reflection](src/clockwork/bookends.py), [composite](src/flight/compose.py) |

![The galaxy rises over the horizon](preview/1224.webp)

The [first five parts](src/music/one.py) carry the watch, air, bass and long chords. [Four more](src/flight/score.py) give the tick its own voice. Each picture frame spans exactly 2,000 sample pairs. The soundtrack falls silent at 80 seconds and the hand clicks at 86.

## Watch or rebuild

The three release files are the master **Universe-v04.mp4**, a smaller **Loose-Tick.mp4** and the stereo print **Flight.wav**. They are published by hand in the [`run-a-universe-in-one-second` release](https://github.com/davisbuilds/oneshots/releases/tag/run-a-universe-in-one-second), because the build is too CPU-heavy for the Run assets workflow. They are the original production encode and mix, and match [SHA256SUMS](process/SHA256SUMS). Run `python3 scripts/fetch_assets.py a-universe-in-one-second` from the repository root to download and check them.

For a clean build use Linux x86-64 with Python 3.12, Blender 4.3.2, Bash, GCC with C++17 and OpenMP, Embree 4 headers and libembree4.so.4, util-linux, FFmpeg and ffprobe with libx264, AAC and zscale. The font paths assume Debian's fonts-urw-base35 and fonts-open-sans. Use a local disk with at least 35 GB free. Budget several hours on four CPU cores. The manifest timeout is a planning allowance.

Run from this directory in a virtual environment with both python and python3 available.

```sh
python -m pip install -r requirements.txt
bash src/build.sh
bash src/check.sh
```

The build creates a fresh directory under `output/` for the Blender files, evaluated poses, simulation caches, stems and frame sequences. It places the three deliverables directly in `output/`. Run the check alone on a downloaded set. It reads the entire master, checks both audio channels against the WAV, validates frame count and timing and decodes the smaller copy. The full build also compares 132 source frames with the encode and checks audio alignment at six cues.

## Process notes and limitations

The watch was built in Blender from an empty scene. Its clearances are stylized. The stellar and atomic sequences use artistic timing. Blender's shot markers preserve the earlier layout. The final framing, materials and optics live in the renderer. The screen credit reads “made by GPT-6.3 Astra”. The curator confirmed that model for the manifest.

The three [production sessions](process/PROGRESS.md#production-time) totaled about 4 hours 44 minutes, including rendering and review. This import consolidates the production passes, keeps the generated tracer and crystal renderer as ordinary editable source, and skips obsolete intermediate cuts. The full render has not been repeated from a clean checkout. Compiler, CPU, font and codec differences can affect hashes. The recorded checksums identify the delivered files.
