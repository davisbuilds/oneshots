# Geodesic: Falling Into a Spinning Black Hole

![A broken moon and its trail of ice in front of a glowing accretion disk bent up and over a black hole](preview/hero.webp)

A 76-second film and a playable observatory, drawn by the same real-time
WebGL 2 engine. Every pixel is a light ray traced backwards through the curved
spacetime of a rotating black hole. The lensing is computed, not painted: the
shadow, the photon ring, the far side of the disk folded over the top and the
Einstein ring that opens the film all come out of one set of equations.

![The observatory with a fan of light rays bending around the labelled horizon](preview/observatory.webp)

- **Explore it:** open [`index.html`](index.html) in a desktop browser. No server,
  no network, no install.
- **Watch it:** `output/geodesic.mp4` (1920 × 804, 30 fps, H.264 and AAC stereo).
  It is too large to commit. Build it with the commands below, or fetch it with
  `python3 scripts/fetch_assets.py geodesic-claude` once the release exists.

## The film

| Time | Act | What happens |
| --- | --- | --- |
| 0:00 | I. Quiet Approach | An Einstein ring closes on a dust lane. The title is part of the sky, so the hole bends it too. The disk ignites |
| 0:13 | II. Scale and Velocity | A broken ice moon grows until its night side covers the lens, then slides off to open a low run across burning gas |
| 0:30 | III. Frame Dragging | Over the pole, spin rises to 99.8 % of its maximum and the disk pours inward. The camera tilts down as it finishes, and the dark turns lopsided |
| 0:51 | IV. The Plunge | Into the dark, then a look back out. The whole sky shrinks to a point |
| 1:09 | End | Title card |

Film time is the only input. Frame *i* is the engine evaluated at `i / fps`, so
render speed never changes the picture.

## The observatory

The page opens on a live view with **Play film** and **Explore**. Press `Space`
or drag at any moment and the camera is yours from exactly that frame.

| Input | Does |
| --- | --- |
| Drag, scroll, Shift-drag | Orbit, approach, look around |
| `Space` | Hand over the camera, or resume the film |
| `R` | Fire a fan of 49 light rays and watch them escape, loop or fall in |
| `1` to `5` | Deep field, disk plane, polar view, photon sphere skim, plunge |
| `H`, `M`, `F` | Hide the instruments, mute, full screen |

Sliders set spin, disk inclination, temperature and turbulence. The camera can
hover, ride a circular orbit or fall freely through the horizon. A sentence says
what each view shows, and the light rays name the horizon and the special orbits.
The telemetry reads the same observer the renderer is using for that frame.

## Build and verify

From `runs/geodesic-claude/`, with Node 24, `ffmpeg` and the repository's dependencies
(`pnpm install --frozen-lockfile` at the root):

```bash
node tools/build.mjs
```

```bash
node tools/score.mjs && node tools/film.mjs --workers 3
```

```bash
node --test tests/*.test.js && node tools/verify.mjs
```

`film.mjs` renders in two-second segments and resumes if it is stopped. The same
command makes a quick preview:

```bash
node tools/film.mjs --width 640 --height 268 --samples 1 --from 20 --to 30 --out output/preview.mp4
```

| Check | What it proves |
| --- | --- |
| `tests/kerr.test.js` | Rays shot through the integrator give the photon sphere at 3 M and `b_crit = 3√3 M`; horizon and ISCO radii; the shadow against Bardeen's critical curve; Doppler and colour ordering; null condition, symmetry and step-size convergence. A second integrator in Kerr–Schild coordinates agrees |
| `tests/film.test.js` | Frames depend on time alone, no camera jumps, spin only rises, the camera never enters the gas |
| `tests/bundle.test.js` | The light-bundle width used for filtering against real neighbouring rays, measured with the full metric |
| `tests/rays.test.js` | The drawn light rays run straight far away and bend by the weak-field formula |
| `tests/words.test.js` | The sentences on screen state the real clock ratio and gas temperature |
| `tests/score.test.js` | Length, stereo width, no clipping, accents on the film's cues |
| `tools/verify.mjs --physics` | GPU rays match the CPU integrator, ray by ray, and the gas looks the same with finer steps |
| `tools/verify.mjs --browser` | The page from disk: every act, every control, six window sizes, no console errors, no network requests |
| `tools/verify.mjs --film` | Frame count, size, codecs, sound level and sync of the finished film |

## How it works

Units are G = c = M = 1, so the Schwarzschild radius is 2.

**Rays.** Kerr null geodesics are integrated in Mino time with `u = 1/r` and a
unit vector `n` in place of the angles. The separated equations become
polynomials with no pole and no special case at the horizon:

```
n″ = −(K + 2a²E² n_z²) n + a²E² n_z ẑ
u″ = (a²E² − K) u + 3C u² − 2a²Q u³
```

`E`, `L` and `Q` are energy, axial angular momentum and Carter's constant;
`K = Q + L²` and `C = (L − aE)² + Q`. The step is a fourth-order
Runge–Kutta–Nyström formula. Azimuth and arrival time come from quadratures
along the way.

**Camera.** A real observer in a frame built from the free-fall tetrad, which
stays regular through the horizon. Aberration, Doppler shift and gravitational
shift follow from that one frame.

**Disk.** Gas on circular geodesics from the innermost stable orbit outward,
marched as a volume along the bent ray. Each sample is shifted by its own `g`:
a blackbody at `T` seen through `g` is a blackbody at `gT`, looked up in a Planck
table integrated against the CIE observer. Emission time is delayed along the
ray, so the far side is seen as it was.

**Filtering.** Lensing can squeeze a wide stretch of gas into one pixel. Each ray
carries the width of its light bundle, from the geodesic deviation equation with
the Kerr tidal field, and the gas is averaged over that width. This is what keeps
the inner disk free of moire.

**Photon ring.** Images beyond the first are thinner than a pixel. Extra samples
go into a thin ribbon laid over the analytic critical curve.

**Foreground.** Three.js draws the moon, its debris and the light rays into HDR
targets with distance. The geodesic pass inserts them at the right depth, so the
gas can hide the moon and the moon can hide the gas. The moon is placed along
the null geodesic that joins it to the camera.

**Picture.** Linear HDR, tight and wide bloom, ACES tone mapping, light grain and
dither against banding.

**Sound.** Written in code: detuned strings, struck glass, sub drops and filtered
air, rendered once to a 48 kHz buffer. The browser runs the same function in a
worker and keeps the film clock on the audio clock. In Act IV the pulses are a
distant clock as this camera would receive it, crowding together as time slows.

## What is exact and what is not

**Exact, up to integration error:** the light paths, shadow, photon ring and
lensing; horizon, ISCO, orbital speeds, frame dragging; the `g` factor of every
gas sample and `g⁴` brightness; blackbody colour; observer aberration; the
Page–Thorne radial flux; all telemetry.

**Chosen for the picture:**

- **The camera hovers.** This is the biggest licence. In the film it keeps its
  radius and does not fall (near a spinning hole it is carried round with space,
  as a zero-angular-momentum observer). Someone really falling keeps most of the
  sky open; only a hovering one sees it close to a point. The film stops just
  outside the horizon. In the observatory, **Fall** is true free fall through it.
- **Spin-up** is a sweep through different black holes, not an event. The camera
  passes through them without its own motion adding aberration.
- **Temperature scale.** Real disks around stellar and supermassive holes run at
  10⁵ to 10⁷ K and would look blue-white throughout. This one is far cooler, and
  its base temperature changes during the film. Temperature follows flux to the
  power ½ instead of ¼, which widens the colour range.
- **Turbulence** is layered noise carried by the correct orbital shear, not a
  magnetohydrodynamic simulation.
- **Disk thickness** is a fixed thin Gaussian. A small extra term, 5 % of the
  inner light, keeps the outer disk from going dark. The gas is made more opaque
  when the camera skims it. The disk lighting up from the inside at 0:12 and
  fading at 1:05 is staging.
- **The moon** is far too large, 0.6 M in radius, and broken on one side. Its
  orbit and apparent position are relativistic. Its surface light comes from a
  few broad sources and is dimmed as the camera passes.
- **Clocks.** The film runs six units of M per second. Gas is not sped up as the
  camera's clock slows near the horizon.
- **Grading.** Exposure, sky and star brightness and saturation follow the shot.
  Tone mapping compresses the brightness difference between the approaching and
  receding sides, most of all in the wide shots.
- **Stars.** Where lensing squeezes the sky, faint stars blend into a glow and a
  layer of brighter ones is added, so the window keeps visible stars.
- **Light rays** in the observatory are a diagram: exact paths drawn in flat
  coordinate space, hidden only by the horizon. The gas is thinned and dimmed
  while they are shown.
- **Filtering** treats every light bundle as round, with its longest width. For
  rays that wind around a fast hole this blurs more than necessary.
- **Inside the horizon** the observatory stops at the inner horizon, where the
  classical solution cannot be trusted.

## Performance

The run was made on a machine with **no GPU**, so 60 fps on a desktop card is a
design target that has not been measured. Please measure your own:

```bash
node tools/bench.mjs
```

What was measured, on a 4-core 2.1 GHz Xeon with a software rasterizer
(llvmpipe) in a 1920 × 1080 window: median milliseconds per frame, five frames
per view.

| Quality | Drawn at | Opening view, with moon | Low skim | Spinning hole | Last window |
| --- | --- | ---: | ---: | ---: | ---: |
| Low | 960 × 540 | 1440 | 476 | 575 | 529 |
| Medium | 1440 × 810 | 2564 | 1132 | 1328 | 1214 |
| High | 1920 × 1080 | 5813 | 2217 | 2649 | 2226 |
| Ultra | 1920 × 1080 | 8866 | 6263 | 7892 | 6810 |

These numbers only compare the levels with each other. None is interactive, and
they do not predict a GPU.

The interactive page adapts by itself. It watches frame times and lowers its
internal resolution and step count until motion is smooth, then sharpens the
picture when you stop.

## Limitations

- Desktop browsers with WebGL 2 and float render targets only. Phones were not
  tested.
- Rendering the film took 3 h 48 min on that CPU. The **Run assets** workflow
  stops after two hours, so the two release files need to be uploaded by hand
  together with [`SHA256SUMS`](SHA256SUMS).
- The film was rendered just before a last correction to gas at the end of
  outgoing rays. In 36 film frames drawn with both versions the mean difference
  was at most 0.4 of 255 levels, so it was not rendered again. A new render will
  not match the checksum.
- The score was checked by measurement, never by ear.

The design plan is in [`process/DESIGN.md`](process/DESIGN.md), and the log of
what went wrong and what outside critics said is in
[`process/PROGRESS.md`](process/PROGRESS.md). Three.js is bundled under its MIT
license ([`vendor/`](vendor)).
