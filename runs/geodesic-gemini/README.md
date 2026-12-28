# GEODESIC — Falling Into a Spinning Black Hole

A dual-nature Three.js / WebGL2 relativistic physics engine that produces both:

1. A deterministic, frame-locked **84-second cinemascope film** (`1920 × 804 @ 30 fps`, H.264 + 48 kHz stereo AAC) with an original procedurally synthesized stereo score (`output/geodesic.mp4`, `output/geodesic_score.wav`).
2. An **offline interactive relativistic observatory** (`index.html`), runnable directly from disk (`file://`) with zero server and zero external network requests.

![GEODESIC hero frame — Kerr accretion disk ignition, photon ring, lensed Milky Way, and foreground reference bodies](preview/hero.webp)

| Kerr Spin-Up (`a* → 0.998`, Bardeen D-Shape) | Relativistic Plunge Halo | Interactive Observatory & 3D Geodesic Rays |
| :---: | :---: | :---: |
| ![Kerr spin-up](preview/detail_kerr_spin.webp) | ![Plunge halo](preview/detail_plunge_halo.webp) | ![Observatory and 3D rays](preview/detail_observatory_rays.webp) |

## Quick Start (Interactive Observatory)

Open `runs/geodesic-gemini/index.html` directly in any WebGL2-capable desktop browser (double-click from disk or open `file:///.../runs/geodesic-gemini/index.html` — no local server or internet connection required).

### Interactive Controls
- **Seamless takeover:** Drag anywhere on the canvas to orbit or scroll to zoom; camera control blends smoothly from the active film frame while preserving your film timestamp.
- **`Space`:** Play / Pause film playback (or resume the film from Explore mode).
- **`R`:** Toggle the **3D Geodesic Ray Visualizer** (live curved 3D photon trajectories integrated by the exact Kerr-Schild solver alongside coordinate horizon, photon-orbit, and ISCO reference rings).
- **`H`:** Toggle the instrument HUD for pure cinema viewing.
- **`M`:** Toggle synchronized Web Audio playback of the procedural stereo score.
- **Controls Drawer:** Sweep Kerr spin `a*` from `0.000` (Schwarzschild) to `0.998` (near-extremal Kerr), adjust inclination `θ`, disk base temperature, MRI turbulence, quality preset (`Low`, `Medium`, `High`, `Cinema`), or jump to 5 orbit presets (`Deep Field`, `Disk Plane`, `Polar View`, `Photon Skim`, `Plunge`).

## Physics & Rendering Architecture

### Exact Relativistic Quantities
All equations use geometric units $G = c = M = 1$ ($r_s = 2M = 2$, spin axis along $+Z_{\rm Kerr}$ mapped to Three.js $+y_w$ by proper right-handed rotation):

- **Metric & Null Geodesics (`src/physics.js`, `src/shaders.js`):** Ingoing Cartesian **Kerr-Schild** coordinates $(t, X, Y, Z)$ with $g_{\mu\nu} = \eta_{\mu\nu} + 2 H \ell_\mu \ell_\nu$, $H = M r^3 / (r^4 + a^2 Z^2)$, and $\ell_\mu = \left(1, \frac{rX + aY}{r^2+a^2}, \frac{rY - aX}{r^2+a^2}, \frac{Z}{r}\right)$. Null geodesics integrate Hamilton's equations for $\mathcal{H} = \frac{1}{2} g^{\mu\nu} p_\mu p_\nu = 0$ backward in affine parameter $\tau = -\lambda$ using adaptive RK4 with closed-form algebraic derivatives (zero trigonometric coordinate singularities at the poles and regular on the future horizon $r_+$).
- **Horizons, Photon Orbits & ISCO:** Exact Kerr outer/inner horizons $r_\pm = 1 \pm \sqrt{1 - a^2}$, prograde/retrograde equatorial photon orbits $r_{\rm ph}^\pm = 2(1 + \cos(\frac{2}{3}\arccos(\mp a)))$, and exact Bardeen-Press-Teukolsky ISCO radii ($6M$ at $a_* = 0$, $1.237M$ prograde / $8.994M$ retrograde at $a_* = 0.998$).
- **Shadow Geometry:** Matches the analytical Schwarzschild critical impact parameter $b_{\rm crit} = 3\sqrt{3}M$ (including finite-distance angular contraction $\sin\psi_{\rm crit} = (b_{\rm crit}/r_0)\sqrt{1 - 2M/r_0}$) and the analytical Bardeen critical curve rightward centroid shift and prograde D-shape flattening at high spin.
- **Observer Tetrad & Relativistic Optics:** Local camera basis vectors are orthonormalized directly under the exact Kerr-Schild metric $g_{\mu\nu}$ against the observer 4-velocity $u^\mu_{\rm obs}$ (ZAMO outside $r_+$, blending smoothly toward the exact unit-energy freely falling Kerr-Schild 4-velocity $u^\mu_{\rm plunge} = (\alpha, -\beta\vec{\ell})$ with $\beta = \sqrt{2H}$). Disk emission uses exact equatorial prograde 4-velocity $\Omega = (r^{3/2} + a)^{-1}$, exact redshift factor $g = (-p_\mu u^\mu_{\rm obs})/(-p_\mu u^\mu_{\rm emit})$, Lorentz-invariant blackbody observed temperature $T_{\rm obs} = g T_{\rm emit}$ integrated over 8 CIE 1931 visible bands, and bolometric $g^4$ beaming.
- **Live Telemetry:** Displays exact $r / r_s$, spin $a_*$, prograde circular orbital speed $v/c = (r^2 - 2a\sqrt{r} + a^2)/(\sqrt{\Delta}(r^{3/2}+a))$ ($0.500\,c$ at Schwarzschild ISCO), gravitational redshift $z$, and time dilation $d\tau/dt = 1/u^t$.

### Deliberate Visual & Numerical Approximations
- **Accretion Disk Structure:** The disk combines a flaring 3D volumetric haze with an exact interpolated equatorial midplane crossing (preventing step-slicing artifacts) and a thin, optically faint plunging stream inside $r_{\rm ISCO}$. Spiral magneto-rotational (MRI) filaments use two-phase cyclic domain-warped fBM advection so differential shear animates continuously without long-term wind-up aliasing.
- **Act IV Plunge Regularization:** To keep the compressing outside-universe halo centered and visually legible through the final descent (`t = 65–77.25 s`), the camera holds a decelerating/near-ZAMO approach down to $r \approx r_+ + 0.05M$ (`a* = 0.998`) before fading cleanly to event-horizon darkness rather than plunging past the coordinate horizon in full free fall (where aberration pushes the sky window open past 180° until deep inside $r_+$).
- **Hybrid Foreground Compositing:** Three.js foreground bodies (the Kapton gold-foil **HELIOS-9** telemetry probe and tidally fractured icy shepherd moon **Calypso** with sublimation dust tail) are rasterized in Euclidean perspective with a procedural PMREM disk environment map and depth-composited into the raymarcher along straight-line path distance; when the camera plunges inside $r < 5.2M$, distant outer orbiters are hidden to avoid un-lensed Euclidean overlap against the horizon.
- **Unified Orbital Time Scale:** Probe, moon, and disk plasma share a slowed visual orbital time multiplier (`ORBIT_TIME_SCALE = 1.8`) tuned for cinematic pacing at 30 fps.
- **Cinema Post-Processing:** Linear `RGBA16F` HDR → 5-level dual-filter physical bloom (tight core + wide atmospheric veil + restrained horizontal anamorphic spread on coarse mips) → Stephen Hill fitted ACES Filmic tone mapping → subtle edge chromatic nuance and triangular-PDF Interleaved Gradient Noise dithering for band-free dark gradients.

## Build, Film Render & Verification

All commands run from `runs/geodesic-gemini/` (requires Node 24+, Python 3.11+, FFmpeg with `libx264`/`aac`, `cwebp`, and current Google Chrome via the repo's shared `scripts/browser.mjs` launcher):

```bash
# Bundle src/*.js into dist/geodesic.js (verifies offline file:// bundle)
python3 tools/build.py

# Run analytical GR physics & 2520-frame timeline continuity tests (10 tests)
node --test tests/*.test.mjs

# Run E2E browser verification (offline file://, WebGL2, 4 acts, controls, FPS)
node verify.mjs

# Synthesize 48 kHz stereo score WAV only
node tools/render_score.mjs

# Render full deterministic 84-second 1920x804 @ 30 fps film + mux audio
node tools/film.mjs --rebuild-score --size 1920x804 --fps 30 --quality cinema --crf 18

# Verify film & audio stream integrity, frame count, duration sync, and volume
node tools/check_film.mjs
```

Quick preview renders use the exact same frame-locked pipeline, e.g.:
```bash
node tools/film.mjs --size 960x402 --fps 24 --duration 12 --start 44 --quality high --out output/preview_act3.mp4
```

## Measured Performance & Hardware

Measured on **Apple MacBook Pro (Apple M5 Pro, 16-core GPU, 24 GB unified memory, macOS, Chrome 159 via ANGLE Metal)** using `node verify.mjs` with synchronous `gl.readPixels` GPU flush:
- **Interactive default (`High`, `1280 × 720`, 300 max steps):** **`12.7 ms/frame` (`78.9 FPS`)**, exceeding the 60 FPS target with adaptive resolution scaling (`0.65×–1.0×`) active for slower GPUs.
- **Full cinema film capture (`Cinema`, `1920 × 804 @ 30 fps`, 560 max steps + adaptive 4× RGSS photon ring, 2520 frames):** **`311.6 s` total (`123.6 ms/frame` including headless PNG/JPEG capture & libx264 CRF 18 encoding)**, producing `output/geodesic.mp4` (`89 MB`).
- **Offline stereo score synthesis (`84.0 s @ 48 kHz` stereo PCM WAV):** **`1.6 s`** (`output/geodesic_score.wav`, `15 MB`, `-15.5 dB` mean / `-2.1 dB` peak).

## Bundled Third-Party Software

- **Three.js r187** (MIT License, preserved in `vendor/THREE-LICENSE.txt`), wrapped losslessly for direct `file://` execution in `vendor/three.core.global.js` and `vendor/three.module.global.js`.

## Limitations & Process Notes

- Headless software rendering (`--swiftshader`, enabled automatically on Linux) is supported for reproducibility, though full `1920 × 804` cinema capture is far faster on a hardware GPU (`5.2 min` on Apple M5 Pro Metal vs. `~8.4 s/frame` / `~6+ hours` estimated in CPU SwiftShader). Because software capture exceeds GitHub Actions' 120-minute **Run assets** job limit, the release assets (`geodesic.mp4`, `geodesic_score.wav`, and `SHA256SUMS`) are published manually from the verified local GPU build to release `run-geodesic-gemini`.
- Visual iterations, self-critiques, and two independent review rounds (Claude Opus High) are documented chronologically in [process/PROGRESS.md](process/PROGRESS.md) with numbered WebP snapshots and native 1920×804 crops in `process/snapshots/`.
