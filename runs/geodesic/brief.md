GEODESIC — Falling Into a Spinning Black Hole

Build an extraordinary dual-nature Three.js / WebGL2 cinematic film and interactive relativistic observatory called GEODESIC.

The central ambition: one real-time GPU physics engine that delivers two remarkable artifacts:
1. A deterministic, frame-locked 75–90 second cinema-grade film with an original synchronized stereo score (`output/geodesic.mp4`), captured directly from the live WebGL2 engine.
2. A playable, interactive browser experience (`index.html`, runnable directly from disk with no server or network) where you can pause the film at any frame, hijack the camera, scrub time, bend live 3D light rays, and push a spinning black hole from Schwarzschild (`a* = 0`) to near-extremal Kerr (`a* = 0.998`).

The central constraint: the light bending and relativistic optics must be physically real, not painted skyboxes or faked sprite rings. Every photon path, photon ring, Doppler color shift, and shadow distortion must come from real general-relativistic raymarching in custom GLSL shaders, backed by an independent mathematical verification suite.

I want something visually unforgettable — the first five seconds of the video should stop someone in their tracks — and scientifically honest underneath.

1. The relativistic GPU engine (unfakeable physics)

Implement a custom WebGL2 / GLSL relativistic renderer (using Three.js for scene orchestration, camera choreography, hybrid foreground geometry, and post-processing, with your core black hole rendered via custom full-screen / hybrid raymarching shaders):

* Real null-geodesic integration: integrate photon trajectories in curved spacetime (Schwarzschild and Kerr metrics; choose a numerically well-behaved formulation such as Boyer-Lindquist with careful polar/horizon guards or horizon-penetrating Kerr-Schild coordinates, and document exact equations and approximations).
* Spin & frame dragging (`a*` from `0.00` to `0.998`): increasing spin must genuinely shift and D-shape the black hole shadow (matching the Bardeen critical curve) and tighten the prograde ISCO.
* Relativistic accretion disk: build a lush, multi-layered volumetric / turbulent plasma disk with differential Keplerian/relativistic shear, spiral magneto-rotational filaments, inner edge at the spin-dependent ISCO, and real:
  - Relativistic Doppler beaming (`g^3` / `g^4` intensity boost on the approaching side, dimming on the receding side).
  - Gravitational redshift + Doppler frequency shift mapped through an authentic Planck blackbody spectrum to linear RGB (incandescent blue-white approaching plasma fading through gold to deep crimson-amber on the receding side).
  - Authentic higher-order lensed images (the `n = 1` photon ring and warped far side of the disk arching over and under the shadow, cleanly resolved without jagged aliasing).
* Background cosmos & foreground scale:
  - A rich procedural deep-field starfield, volumetric Milky Way dust band, and distant nebulae sampled through the same geodesic deflection so stars visibly form Einstein rings and multiple images as the camera orbits.
  - At least one carefully crafted foreground physical reference object on a real relativistic/Keplerian trajectory (such as a tidally fractured icy shepherd moon with a thin sublimation tail, or an orbital telemetry probe with gleaming foil and beacon pulses) to anchor the immense scale and enrich the camera choreography.
* Hybrid depth compositing & cinema post-processing:
  - Proper depth/occlusion integration between the raymarched relativistic spacetime and any Three.js foreground geometry.
  - Linear HDR pipeline, physical multi-pass bloom (tight core glow + wide atmospheric veil), ACES Filmic tone mapping, subtle optical lens character (restrained anamorphic/chromatic nuance, never muddy), and zero visible gradient banding.

2. The 75–90 second cinematic film & original score

Choreograph a seamless, emotionally paced multi-act camera journey played directly by the real-time engine — think *Interstellar*'s Gargantua meets *Powers of Ten* and high-end astrophysical cinema:

* Act I — Quiet Approach & Lensing: emerge from deep-field starlight as a crisp Einstein ring slides across a dense galactic dust lane, revealing the dark silhouette against the cosmos.
* Act II — Scale & Velocity: sweep past the orbiting foreground moon/probe and bank down toward the luminous plane of the accretion disk; turbulent filaments rush past in sharp Doppler contrast.
* Act III — Frame Dragging & The Photon Ring: rise high over the poles, sweep spin `a*` upward so the shadow warps and the razor-thin photon ring blazes, skimming close enough to see the far side of the disk folded above and below the abyss.
* Act IV — The Plunge: cross inside the ISCO toward the event horizon as relativistic aberration and blue-shift compress the entire outside universe into a blinding halo overhead, fading into an austere closing title card.

Build an original, atmospheric procedural stereo soundtrack:
* Synthesize the score purely from code (sub-bass harmonic drones, shimmering brass/glass overtones, subtle rhythmic pulsar/orbital pulses, and swells synchronized to exact film cues such as closest approach, photon-ring skim, and horizon plunge).
* Provide deterministic offline rendering to a 48 kHz stereo WAV (`output/geodesic_score.wav`) that is muxed into the finished film (`output/geodesic.mp4`, H.264 + AAC stereo, 1920x1080 or 1920x804 cinemascope at 30 fps) AND live Web Audio playback synchronized to the interactive timeline in the browser.

Build a deterministic frame-locked film renderer (`tools/film.mjs`):
* Use the repository's shared browser launcher (`scripts/browser.mjs`) — never a bundled Chromium fallback.
* Pause the page's wall-clock loop and advance the real engine by exactly `1 / fps` per frame so rendering speed never causes stutter or drift.
* Support configurable resolution/fps flags so quick preview clips and full-resolution final renders use the exact same pipeline.

3. The interactive relativistic observatory

Make the live browser experience genuinely captivating to explore:
* Seamless takeover: open straight into the cinematic journey (or an arresting, immediate live hero frame with a clean Play Film / Explore toggle); pressing `Space` or dragging the canvas at any moment smoothly hands camera control to the user.
* Restrained, museum-grade instrument HUD (toggleable with `H` for pure cinema):
  - Timeline scrubber across all acts with chapter markers and Play/Pause.
  - Physical controls: black hole spin `a*` (`0.00 -> 0.998`), disk inclination/temperature/turbulence, camera orbit presets (Deep Field, Disk Plane, Polar View, Photon Sphere Skim, Plunge), and quality level.
  - **3D Geodesic Ray Visualizer** toggle: fire a fan of live 3D light rays past the black hole and watch their exact curved paths bend, orbit the photon sphere, or fall into the horizon in real 3D space.
  - Live physical telemetry derived from the actual simulation state: radius (`r / r_s`), dimensionless spin `a*`, orbital speed (`v / c`), gravitational redshift `z`, and local time dilation (`dτ / dt`).
* Performance: target smooth 60 FPS on a modern desktop GPU at default interactive quality, with adaptive resolution/step scaling so slower machines stay responsive. Document actual measured hardware and frame times.
* Offline portability: `runs/geodesic/index.html` must open directly from disk (`file://`) with zero external network requests, zero CDNs, and no required server. Bundle any local JS modules (including Three.js if used, with license preserved) cleanly into the self-contained build while respecting the repository's committed file-size caps.

4. Scientific & engineering verification (non-negotiable)

Separate the core relativistic math module so it runs both in the browser and headlessly in Node (`node --test`), and verify it rigorously against analytical general relativity:

1. Schwarzschild photon sphere radius (`r_ph = 3M`) and shadow critical impact parameter (`b_crit = 3*sqrt(3)*M ≈ 5.19615 M`) measured by actually shooting rays through your geodesic integrator until capture vs. escape.
2. Kerr event horizon radius (`r_+ = M + sqrt(M^2 - a^2)`) and prograde/retrograde ISCO radii (`6M` at `a* = 0`, approaching `1M` prograde and `9M` retrograde as `a* -> 1`).
3. Kerr shadow asymmetry: verify that increasing `a*` shifts the shadow centroid and flattens the prograde edge in agreement with the analytical Bardeen critical curve.
4. Relativistic Doppler + gravitational redshift (`g`-factor) and blackbody chromaticity: verify approaching disk emission has higher `g` and bluer chromaticity than receding emission at the same radius.
5. Geodesic integrator accuracy: verify null-condition conservation, radial symmetry at `a* = 0`, and convergence under step-size refinement.
6. End-to-end browser & film verification:
   - Playwright check via `scripts/browser.mjs` verifying zero console/page errors, WebGL2 initialization, non-blank distinct renders across every act, and working interactive controls (spin slider, ray visualizer, pause/scrub).
   - Film & audio integrity check verifying exact frame count, resolution, H.264/AAC stream presence, non-silent stereo audio, and duration sync between video and score.

Distinguish clearly in your README between exact relativistic quantities and any deliberate visual/numerical approximations (such as disk thickness model, volumetric noise turbulence, or horizon-crossing camera regularization).

5. Creative autonomy & visual self-critique loop

Work autonomously from start to finish. Do not stop at the first working shader.
1. Start with a concise design & storyboard plan (camera acts, shader architecture, coordinate system, audio cues).
2. Build a minimal Schwarzschild raymarcher first and prove the photon sphere & shadow math before adding Kerr spin, volumetric plasma, foreground geometry, and bloom.
3. At each major milestone, render actual screenshots and native-resolution detail crops (the photon ring, Doppler asymmetry, starfield Einstein ring, foreground moon/probe, HUD, and horizon plunge) into `process/snapshots/`.
4. Actually inspect the rendered images yourself. Record specific visual flaws you find (banding, boxy noise, jagged ring aliasing, flat lighting, harsh cuts, awkward UI contrast, weak pacing) in `process/PROGRESS.md`, fix them, and re-verify. Iterate until every act looks like a finished film.
5. Do not use AI-generated images, skyboxes, or videos anywhere. Every visual and sound must be procedurally authored in code.

6. Repository integration & deliverables

Work in `runs/geodesic/` following `RUNS.md` and `AGENTS.md`:
* Create a dedicated git branch (e.g., `run/geodesic`; use an isolated worktree if sharing the checkout). Keep changes scoped to `runs/geodesic/` and the regenerated root `README.md` index.
* Save this prompt verbatim to `runs/geodesic/brief.md`.
* Maintain a chronological `runs/geodesic/process/PROGRESS.md` with timestamps, what you built, what you inspected in screenshots, what was wrong, and what you changed.
* Save numbered WebP snapshots (~1200 px) plus native-resolution crops to `runs/geodesic/process/snapshots/`, and a striking `runs/geodesic/preview/hero.webp` (plus optional detail previews). Keep every committed file under 2 MiB and the entire committed run under 8 MiB.
* Write full-size outputs (`geodesic.mp4`, `geodesic_score.wav`, and optionally a lighter viewing copy) to `runs/geodesic/output/` ONLY (git-ignored), and declare them under `[[assets]]` in `runs/geodesic/run.toml`.
* Fill in `runs/geodesic/run.toml` accurately: `kind = "long-horizon"`, `human_turns = 1`, honest `agent.model` / `model_id` / `harness` / `reasoning` (use `"unrecorded"` rather than guessing), leave `curator_note = ""`, and record reproducible `build.command` and `build.verify`.
* Write a clear, self-contained `runs/geodesic/README.md` covering how to open/build/verify it, the physics & rendering architecture, measured performance, and honest limitations.
* Before opening a PR:
  1. Run `python3 scripts/build_index.py`.
  2. Stage your intended files by explicit path (never `git add -A` or `git add .`).
  3. Run `pnpm run check && pnpm test` (verifying `validate_runs.py`, `check_comments.py`, `check_publication_hygiene.py`, and repo tests) plus your own run tests and browser/film verification.
  4. Push your branch and open a PR with clear reproduction steps, verification evidence, and highlights. Do not merge the PR without authorization.

Make it mathematically real, visually jaw-dropping, and unforgettable to watch and explore.


---

2026-12-25 04:47 UTC:

> really take your time on the different phases and transitions here, launch independent critique rounds, make this a masterpiece
