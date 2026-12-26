# GEODESIC — Process & Visual Critique Log

## 2026-12-25 21:10 EST — Architecture, Physics Formulation & Storyboard Plan

### Coordinate System & General Relativistic Formulation
- **Units:** Geometric units $G = c = M = 1$ ($r_s = 2M = 2$, $r_{\rm ph} = 3M$, $b_{\rm crit} = 3\sqrt{3}M \approx 5.1961524M$).
- **Metric:** Exact ingoing Cartesian **Kerr-Schild** coordinates $(t, X, Y, Z)$ with spin $+a$ along $+Z$ (mapped by proper rotation $(X, Y, Z) = (x_w, -z_w, y_w)$ to Three.js world space so $+y_w$ is spin-up and prograde disk motion is counter-clockwise viewed from above):
  - $g_{\mu\nu} = \eta_{\mu\nu} + 2 H \ell_\mu \ell_\nu$, $g^{\mu\nu} = \eta^{\mu\nu} - 2 H \ell^\mu \ell^\nu$, $H = M r^3 / (r^4 + a^2 Z^2)$
  - $\ell_\mu = \left(1, \frac{rX + aY}{r^2+a^2}, \frac{rY - aX}{r^2+a^2}, \frac{Z}{r}\right)$
  - Null geodesic Hamiltonian $\mathcal{H} = \frac{1}{2} g^{\mu\nu} p_\mu p_\nu = \frac{1}{2}(-p_t^2 + |\vec{p}|^2) - H L^2 = 0$ with $L = -p_t + \vec{\ell}\cdot\vec{p}$.
  - Backward raytracing from camera uses true future-directed covariant $p_\mu$ integrated in $\tau = -\lambda$ via adaptive RK4 with closed-form algebraic derivatives (zero trig, zero polar singularity, horizon-penetrating).
- **Observer Tetrad:** Exact metric Gram-Schmidt orthonormalization of camera axes against the observer 4-velocity $u^\mu$ (ZAMO / orbital outside $r_+$, transitioning smoothly to an infalling Kerr-Schild trajectory in Act IV), yielding authentic relativistic aberration and exact $g = (-p_\mu u^\mu_{\rm obs}) / (-p_\mu u^\mu_{\rm emit})$.
- **Accretion Disk & Blackbody:** Prograde equatorial geodesic $\Omega = 1/(r^{3/2} + a)$, inner edge at exact Bardeen-Press-Teukolsky prograde ISCO $r_{\rm ISCO}(a_*)$, Novikov-Thorne radial temperature profile, volumetric flaring plasma + crisp midplane crossing interpolation, differential Kerr shear spiral MRI filaments, and 8-band visible Planck blackbody integration with Lorentz-invariant $T_{\rm obs} = g T_{\rm emit}$ (yielding exact $g^4$ bolometric beaming and chromaticity shift).

### Rendering Pipeline & Offline Portability
- **Three.js r187** vendored cleanly under `vendor/` (lossless global IIFE wrappers preserving MIT license) + ES module sources in `src/` bundled into `dist/geodesic.js` by `tools/build.py` so `index.html` opens directly from `file://` with zero server or network requests while `src/*.js` runs headlessly in `node --test`.
- **Hybrid 3D Depth Compositing:** Three.js foreground pass (HELIOS-9 telemetry probe, tidally fractured icy shepherd moon Calypso, and interactive 3D geodesic ray fan) renders to linear `RGBA16F` + `DepthTexture`; the Kerr raymarcher reads linearized depth and composites foreground geometry with exact occlusion.
- **Cinema Post-Processing:** Linear `RGBA16F` HDR → 5-level dual-filter physical bloom (tight photon-ring core + wide atmospheric veil + restrained anamorphic flare) → ACES Filmic tone mapping → subtle edge lens nuance + triangular-PDF dithering to eliminate 8-bit banding.

### 84-Second Four-Act Storyboard (1920 × 804 Cinemascope @ 30 fps)
1. **Act I — Quiet Approach & Lensing (0–20 s):** Immediate cold open onto a crisp Einstein ring sliding across a dense Milky Way dust lane (`a* = 0.00 -> 0.15`), revealing the Schwarzschild shadow and arched far-side disk as stars split into twin lensed images.
2. **Act II — Scale & Velocity (20–44 s):** Sweep past the gleaming gold-foil HELIOS-9 telemetry probe (dual-hemisphere blue/amber disk lighting, rhythmic beacon) and the fractured icy shepherd moon Calypso with its gossamer ice tail; bank into a fast grazing pass over turbulent Doppler-beamed filaments.
3. **Act III — Frame Dragging & The Photon Ring (44–65 s):** Rise over the north pole and sweep spin `a* = 0.15 -> 0.995`; the ISCO pulls inward, the shadow shifts and flattens into the Bardeen D-shape, and a close photon-sphere skim resolves the blazing `n = 1` photon ring folding the disk above and below the abyss.
4. **Act IV — The Plunge (65–84 s):** Cross inside the ISCO on a plunging trajectory toward the event horizon as relativistic aberration and blueshift compress the outside cosmos into a closing incandescent halo overhead, pinching out into an austere closing title card (79.2–84.0 s).

### Synchronized Procedural Stereo Score (48 kHz WAV + Live Web Audio)
- Deterministic seeded pure-JS synthesizer in D minor / Lydian-Phrygian: sub-bass harmonic organ drones (D1/A1/D2), bowed-glass/brass overtone choir through an algorithmic stereo FDN reverb, crystalline orbital pulsar/telemetry ticks synced to HELIOS-9 and orbital frequency, and cue swells locked to the exact act boundaries.

## 2026-12-25 21:20 EST — Milestone 1 & 2 Complete: Physics Suite + Schwarzschild/Kerr Baseline

### Verification Results
- `node --test runs/geodesic/tests/physics.test.mjs`: **7/7 passing**.
  - Verified Schwarzschild `b_crit = 3*sqrt(3)*M` (matching exact finite-distance formula to 6 significant figures) and `r_ph = 3M`.
  - Verified Kerr horizons `r_+`, `r_-`, prograde/retrograde ISCO (`6M -> 1.24M / 8.99M` at `a* = 0.998`), and Bardeen critical curve D-shape flattening & rightward centroid shift at `a* = 0.96`.
  - Verified relativistic Doppler/gravitational `g`-factor, Planck blackbody chromaticity shift, Hamiltonian null-condition conservation, RK4 step-refinement convergence, and horizon-crossing plunging observer tetrad.

### Visual Inspection of `01_schwarzschild_baseline.webp` & `02_kerr_baseline.webp`
- **What worked:**
  - `01_schwarzschild_baseline.webp`: Symmetric circular Schwarzschild shadow, crisp `n = 1` photon ring, authentic arched far-side disk, genuine lensed star arcs, and visible blue-white vs. amber Doppler asymmetry.
  - `02_kerr_baseline.webp`: Unmistakable Bardeen D-shaped shadow flattening on the prograde side and tightened ISCO hugging the horizon at `a* = 0.995`.
- **Flaws caught by visual inspection (to fix immediately in Step 4):**
  1. **Shadow leakage at `a* = 0.995`:** Rays spiraling close to the near-extremal horizon exhausted `uMaxSteps = 360` before hitting `rCap` and fell through to `sampleBackground()`, filling the shadow interior with grey-blue swirl. **Fix:** Only sample distant cosmos when `escaped == true` (`r >= escapeR`); treat step-exhausted trapped rays near the horizon as captured, and avoid double-shrinking step size by `distH` and `pMag` simultaneously.
  2. **Washed-out grey background:** Base sky ambient `0.012` lifted through gamma `1/2.2` made space look milky grey instead of deep obsidian. **Fix:** Drop deep-space ambient to `~0.0004`, add rich multi-octave Milky Way dust band + dark rifts + subtle nebulae, and switch to linear HDR + ACES Filmic tone mapping.
  3. **Simple sine-ring disk:** Baseline used a radial sine test pattern. **Fix:** Replace with 3D volumetric flaring plasma + crisp midplane crossing + cyclic differential-shear spiral MRI filaments (seam-free periodic coordinates) + subtle plunging-region wisps.
  4. **No bloom or foreground scale yet:** Add 5-pass linear HDR dual-filter physical bloom, subtle optical lens nuance, triangular-PDF dithering, and hybrid depth-composited foreground geometry (HELIOS-9 probe + Calypso fractured icy moon).

## 2026-12-25 21:35 EST — Round 1 Full-Film Visual Self-Critique (`r1_01` – `r1_11`)

### What Worked Well
- `r1_06_act3_photon_skim.webp` & `r1_10_crop_photon_ring_native.webp`: Completely eliminated the `a* = 0.995` horizon speckles and the `pow(0.0, 3.4)` NaN curve. Pitch-black Bardeen D-shaped shadow, silky volumetric plasma, and razor-sharp `n = 1` photon ring.
- `r1_09_hud_and_rays.webp`: Interactive 3D Geodesic Ray Visualizer clearly distinguishes captured crimson orbits spiraling into the horizon, gold photon-sphere grazing orbits (>180° deflection), and sapphire escaping trajectories, with clean depth occlusion and museum-grade HUD typography.

### Specific Visual Flaws Identified & Fixed for Round 2
1. **HUD fade ghosting in `r1_01_act1_cold_open.webp`:** `0.28s` CSS opacity transition left a faint HUD ghost during instant still captures. Fixed by disabling HUD transitions when `?film=1` or `?still=1` is active (`body.instant-hud`).
2. **Probe flyby too close in `r1_03_act2_probe_flyby.webp` / `r1_11_crop_probe_native.webp`:** At `2.15` units clearance the probe's dark solar vane crossed the lower-left frame as a dark bar. Increased clearance to `3.65` units, framed HELIOS-9 cleanly on the right rule-of-thirds against the luminous disk, and brightened dual-hemisphere spacecraft key/fill lighting plus Calypso's icy sublimation tail.
3. **Off-center plunge halo in `r1_07_act4_plunge_halo.webp`:** Target vector offset pushed the shrinking blueshifted outside-universe halo into the bottom-right corner. Recentered Act IV plunge look-out vector directly along the outward radial axis while plunging cleanly across `r_+` (`r -> 0.92 * r_+`) so relativistic aberration compresses the outside sky and warped accretion ring into a dramatic centered incandescent halo.
4. **Doppler color gamut & polar framing (`r1_04`, `r1_05`, `r1_06`):** Broadened radial & Doppler Planck temperature swing so the approaching inner limb glows incandescent sapphire-white while the receding side deepens into molten amber-crimson; pulled Act III polar view back from `r = 14.2M` to `r = 17.6M` so the full swirling spiral disk and ISCO contraction read cleanly in 2.39:1 cinemascope.
5. **Closing title card (`r1_08_act4_closing_card.webp`):** CSS `text-transform: uppercase` turned `a*` into `A*`; fixed exact `a*` typography and lifted title card contrast & plateau timing (`80.0–82.6 s`).

## 2026-12-25 21:48 EST — Independent Critique Round 1 (Claude Opus High) & Round 3/4 Overhaul

### Key Findings from Independent Opus Review (Round 1)
1. **Hard camera breaks:** `target` passed through `camPos` at `t = 71.53 s` causing a 179.8° single-frame view flip, and `r` jumped `0.48 M` at `t = 55 s`; segment eases also stopped motion at act joins.
2. **Translucent, low-glow disk:** Crossing opacity `0.82` caused wire-hoop see-through artifacts across the front disk; pre-ACES beam compression flattened Doppler contrast; `rOuter = 23` hid the disk silhouette from Act II onward; unbounded `innerWave` risked vinyl-groove wind-up in Explore mode.
3. **Act I & Act III staging:** Full disk appeared too early in Act I; spin-up occurred while near the pole where the Bardeen D-shape looks nearly circular; photon skim at `7.6 M` was too distant.
4. **Probe lighting, scale & moon tail:** Metallic foil without an environment map rendered dark; flat thruster cone looked paper-like; probe scale made the black hole feel too small; Calypso's `depthWrite: false` tail was rejected by the depth gate.
5. **Act IV plunge & observatory polish:** Free-falling observer looking outward does not shrink the sky window into a halo (hovering/braking near `r_+` does); Explore advanced film time; orbital speed telemetry used an approximation (`0.408 c` vs exact `0.500 c` at Schwarzschild ISCO); 3D rays needed reference horizon/photon-orbit geometry.

### Changes Implemented (Rounds 3–4)
- Rebuilt `src/timeline.js` with continuous cubic Hermite splines (`C¹`-continuous across all 2520 frames) and view-direction yaw/pitch rotation around `camUp` (verified by `tests/timeline.test.mjs`).
- Upgraded `src/shaders.js`: opaque incandescent plasma blade (removing artificial beam compression and using exact `T_obs = g * T_emit`), separate `uDiskOpacity` / `uDiskRadiusFrac` for Act I's pure Einstein-ring cold open + inside-out disk ignition, adaptive 4× RGSS supersampling near the photon sphere, `fwidth` star sizing, refined Milky Way dust rifts, and alpha-aware foreground compositing.
- Upgraded `src/foreground.js`: procedural PMREM accretion-disk environment map, scaled-down HELIOS-9 (`0.16×`) with sculpted metallic dish ribs & Kapton gold foil (removed flat thruster cone), world-space disk illumination, and visible fractured shepherd moon Calypso with sublimation tail.
- Upgraded `src/rays3d.js`, `src/physics.js`, `src/ui.js`, and `src/main.js`: added coordinate horizon sphere + photon-orbit + ISCO rings with 36% dimmed background and 3-color legend, exact Kerr orbital speed `v/c`, true inclination angle `θ`, separate Explore clock, and smooth takeover blending.

## 2026-12-25 21:58 EST — Independent Critique Round 2 (Claude Opus High) & Final Polish

### Key Temporal/Numerical Defects Caught by Opus Round 2 (Full 2520-Frame Scan)
1. **Single-frame observer velocity flash at `t = 77.27 s`:** `timeline.js` clamped `r >= rPlus + 0.04` right on the `observerFourVelocity` switching threshold `r <= rPlus + 0.04`. Fixed threshold to `rPlus + 0.002`, shifted closing fade to `76.3–77.25 s`, and added an automated `u[0]` continuity test across all 2520 frames in `tests/timeline.test.mjs`.
2. **Vertical black wall slicing the sky at `72–76.4 s`:** `0.25` floors on `velMag`/`forceMag` and `2.0` step cap starved strongly blueshifted rays of steps. Lowered floors to `1e-3` / `1e-4` and raised step cap to `320.0`, completely eliminating the sky cut.
3. **13.33 s disk texture pop & Act III skim light leak:** `darkLane` only sampled phase `q0`; crossfaded across `q0`/`q1`, raised crossing absorption to `9.0`, removed Act IV opacity dip, and set exact `g^4` beaming.
4. **Polar framing, probe hero angle, HUD typography & 60 FPS GPU optimization:** Pulled polar view to `r = 26.8 M` so the full disk fits top-to-bottom; angled HELIOS-9 to showcase its gleaming gold-foil bus + ribbed metallic dish; fixed lowercase `a*`, `θ`, and `dτ / dt` in HUD; optimized volumetric noise (`fbm2` for outer haze, full 4-octave `fbm3` on midplane crossing), boosting interactive performance on Apple M5 Pro from `101.4 ms/frame` (`9.9 FPS`) to **`12.7 ms/frame` (`78.9 FPS`)** at `1280×720` default High quality.
5. **Final verification:** 10/10 physics & timeline tests passing, E2E Playwright `verify.mjs` passing with zero errors and zero external network requests, all 12 final snapshots (`09_`–`20_`) inspected and confirmed clean.
