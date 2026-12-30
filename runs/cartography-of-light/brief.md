CARTOGRAPHY OF LIGHT — One Photon Across 18 Orders of Magnitude
Build an extraordinary dual-nature Three.js / WebGL2 cinematic film and interactive optical observatory called CARTOGRAPHY OF LIGHT.
Follow a single pulse of starlight across space, time, and 18+ orders of magnitude in scale — from its birth inside a stellar core, through an emission nebula, around a gravitational lens, past an icy comet, plunging through Earth's sunlit atmosphere, and finally refracting through a glass prism onto an open notebook on a quiet wooden desk.
One real-time WebGL2 / Three.js GPU engine must deliver two remarkable artifacts:

1. A deterministic, frame-locked 90–105 second cinema-grade film with an original synchronized stereo score (`output/cartography_of_light.mp4`), captured straight from the live engine.
2. A playable, interactive browser experience (`index.html`, runnable directly from disk with no server or network) where you can pause at any moment, scrub continuously across all 18 orders of magnitude, explore each phase in 3D, and manipulate the underlying optical physics live.

Do NOT rush this. The soul of this piece lives in two places:

* Giving every single phase real visual depth, atmosphere, physical honesty, and time to breathe.
* Crafting seamless, physically motivated transitions between phases — never lazy black cuts, jarring pops, or blurry crossfades. Every transition should feel like one unbroken optical odyssey.

1. The six optical phases & five bespoke transitions

Design the film around six distinct physical regimes (~14–17 seconds each) joined by five carefully choreographed optical transitions (~2.5–4 seconds each), targeting ~95–105 seconds total:

* Phase I — The Stellar Core (Radiative Random Walk & Breakout)
   * Physics: high optical depth (`τ >> 1`) radiative diffusion inside a stellar interior transitioning to boiling photospheric convection granules and realistic limb darkening.
   * Visuals: incandescent volumetric plasma where a tracked light-pulse scatters through layered glowing currents before breaking free across a blistering golden-white horizon into black vacuum.
   * Transition I -> II (Photosphere Breakout -> Nebula): the camera rides the newly freed beam straight off the blazing limb; the star recedes smoothly into a pinpoint young O/B star nested inside a vast carved cavity of an emission nebula, its light igniting the ionized dust rims from within.
* Phase II — The Emission Nebula (Volumetric Scattering & Dust Extinction)
   * Physics: wavelength-dependent interstellar extinction and Henyey-Greenstein anisotropic scattering (`g`), with layered H-alpha (crimson-copper) and O-III (teal-cyan) emission filaments sculpted in volumetric depth.
   * Visuals: cathedral-scale translucent gas curtains, dense dark dust pillars with bright rim-lighting, and crisp pinpoint stars attenuated realistically by optical depth.
   * Transition II -> III (Clearing the Veil -> Gravitational Lens): emerging from the outer dust veil into deep intergalactic dark, background stars and distant nebula wisps begin to subtly shear; a dark foreground gravitating mass glides into alignment, bending the background light into a razor-sharp Einstein ring.
* Phase III — The Gravitational Lens (Null-Geodesic Deflection)
   * Physics: real general-relativistic light deflection (`α = 4GM / (c² b)`) with tangential arc stretching, counter-images, and smooth caustic brightening as source-lens alignment sweeps across the Einstein radius `θ_E`.
   * Visuals: austere cosmic geometry — stretched golden-blue lensed arcs, duplicated stars, and a subtle shimmer across the dark lensing halo against a deep starfield.
   * Transition III -> IV (Deflected Trajectory -> Comet Encounter): locking onto the newly bent ray path exiting the lens, the camera glides down-beam toward a tiny sunward glint that resolves continuously into a sunlit icy comet carving across the void.
* Phase IV — The Comet's Tails (Radiation Pressure & Solar Wind)
   * Physics: authentic dual-tail mechanics — a straight, cyan ionized plasma tail swept strictly anti-sunward by the solar wind, separating cleanly from a gracefully curved, warm-gold silicate dust tail governed by the radiation-pressure-to-gravity ratio `β`, plus a glowing coma and backlit micron ice grains drifting past the lens.
   * Visuals: dark, craggy, procedurally sculpted nucleus venting active sunlit outgassing jets, luminous floating ice motes with sharp specular glints, and sweeping layered tails.
   * Transition IV -> V (Sunlit Dust Stream -> Earth's Limb): riding forward-scattered sunlight past the comet's sunlit coma toward the inner solar system, a razor-thin electric-blue crescent swells out of darkness — Earth's curved horizon and glowing sunset terminator.
* Phase V — Earth's Atmosphere (Rayleigh & Mie Scattering Dive)
   * Physics: real multi-sample atmospheric path integration — `λ⁻⁴` Rayleigh scattering painting the upper limb deep cobalt-azure and the grazing terminator molten amber-crimson, combined with forward-peaked Mie haze and sunlit cloud decks.
   * Visuals: orbital curvature at golden hour -> grazing the glowing terminator -> a smooth, awe-inspiring plunge through translucent high cirrus and volumetric sunlit cloud canyons toward the surface.
   * Transition V -> VI (Cloud-Break Sunbeam -> The Desk): descending through the final warm cloud break, a crisp diagonal shaft of late-afternoon sunlight pours through a window frame — dust motes drifting lazily through the volumetric god-ray — and lands directly on a triangular glass prism resting on a quiet wooden desk.
* Phase VI — The Prism & The Notebook (Sellmeier Dispersion & Caustics)
   * Physics: real Schott glass Sellmeier dispersion (N-SF11 flint, N-BK7 crown, fused silica) tracing 24–32 discrete spectral wavelengths (`380–740 nm`) through both air-glass interfaces using Snell's law and Fresnel reflectance/transmittance, integrated via CIE 1931 color-matching curves to project a physically accurate spectrum and internal glass caustics onto paper.
   * Visuals: intimate, tactile macro cinematography — beveled crystal glass with crisp internal reflections and specular edge glints, warm grained oak wood, slow drifting dust motes, and a luminous rainbow band spreading across an open notebook bearing clean optical diagrams, settling into a calm closing title card.

2. Technical architecture, film capture & original score

* Real-time WebGL2 / Three.js engine:
   * Use floating-origin / normalized phase-local coordinates with seamless camera & shader handoffs so there is zero floating-point jitter across 18 orders of magnitude.
   * Linear HDR rendering pipeline, physical multi-pass bloom (tight highlight core + gentle atmospheric veil), ACES Filmic tone mapping, smooth anti-aliasing, and zero visible gradient banding.
   * Zero AI-generated images, skyboxes, textures, or video overlays. Every visual surface, wood grain, paper fiber, nebula cloud, starfield, comet rock, glass caustic, and particle must be procedurally authored in code and shaders.
* Original synchronized stereo score:
   * Synthesize a rich, emotional, continuous stereo soundtrack purely in code, with a distinct acoustic character for each phase that morphs seamlessly across every transition (warm plasma sub-harmonics -> airy celestial nebula shimmer -> bent gravitational pitch-glide -> crystalline icy comet chimes -> sweeping atmospheric strings/swell -> intimate glass-harmonica & warm acoustic resonance on the sunlit desk).
   * Render deterministically offline to a 48 kHz stereo WAV (`output/cartography_of_light_score.wav`) muxed with the video into `output/cartography_of_light.mp4` (1920x1080 or 1920x804 cinemascope, 30 fps, H.264 + AAC stereo) AND play live in the browser via Web Audio synchronized to the timeline.
* Deterministic frame-locked film capture (`tools/film.mjs`):
   * Use the repository's shared browser launcher (`scripts/browser.mjs`) — never a bundled Chromium fallback.
   * Step the real engine deterministically by exactly `1 / fps` per frame so rendering speed never causes stutter, dropped frames, or audio drift.
   * Support CLI flags for quick low-res review passes, per-transition filmstrips, and full-resolution final renders.

3. The interactive optical observatory (`index.html`)

* Offline portability: `runs/cartography-of-light/index.html` must open directly from disk (`file://`) with zero external network calls, zero CDNs, and no required server (bundle local modules cleanly within the repo's file-size caps, keeping licenses intact).
* Seamless takeover: press `Space` or drag at any frame to take over the camera; toggle the restrained, editorial HUD with `H`.
* Controls & telemetry:
   * Continuous logarithmic scale & timeline scrubber showing live spatial scale (`10^20 m -> 10^-2 m`), with instant chapter markers for all 6 phases and all 5 transitions.
   * Live optical telemetry derived from actual simulation state (wavelength / spectrum band, active physical equation, live values like optical depth `τ`, deflection angle `α`, `β` ratio, Rayleigh scattering ratio, Sellmeier refractive index `n(λ)`, and angular dispersion `Δθ`).
   * Phase-specific interactive physics controls (e.g., lens mass & impact alignment in Phase III, dust `β` & solar wind angle in Phase IV, sun elevation in Phase V, glass material N-BK7 / N-SF11 / Fused Silica / Diamond & incidence angle in Phase VI) plus a live ray/wave diagram overlay.
* Target smooth 60 FPS on modern desktop GPU at default interactive quality with adaptive quality scaling; document actual measured hardware and frame times.

4. Mandatory independent critique rounds with Claude Opus 5.6 (High)

Self-review alone develops blind spots — especially on lighting, pacing, and transitions. Run at least three structured, independent critique rounds using Claude Opus 5.6 (High) (invoked as a fresh headless reviewer via the local `claude` CLI configured for Claude Opus 5.6 with high reasoning effort, giving it direct access to your rendered PNG/WebP frames, transition filmstrips, and physics/code files — without biasing it to defend your choices).

* Round 1 — Phase Look-Dev & Transition Architecture Critique (after all 6 phases + 5 transitions work in draft form):
   * Render a 6-phase contact sheet plus 5-frame strips across each of the 5 transitions.
   * Ask Claude Opus 5.6 (High) evaluate composition, visual hierarchy, scale continuity, color harmony, shader artifacts, and whether every transition feels genuinely physical rather than a masked cut.
   * Log every critique verbatim or faithfully summarized in `process/PROGRESS.md`, fix the substantive issues, and save before/after snapshots.
* Round 2 — Deep Polish, Transition Fluidity & Interactive UX Critique (after major visual/shader/audio polish):
   * Render dense 8-frame filmstrips for every transition, native-resolution hero crops of every phase (plasma granulation, nebula rims, Einstein arcs, comet jets, atmospheric sunset limb, prism dispersion & notebook texture), and interactive HUD screenshots.
   * Have Claude Opus 5.6 (High) critique every phase and every transition one by one (lighting, banding, aliasing, motion readability, tactile materiality of the desk/prism, HUD legibility, and scientific honesty). Iterate until every major defect is resolved.
* Round 3 — Final Cut & Pre-PR Audit (once the full scored film and tests are built):
   * Render the final film, extract a full contact sheet, transition strips, and audio/verification summary, and run a final adversarial critique with Claude Opus 5.6 (High) covering both cinema quality and engineering/physics rigor. Fix anything still rough and re-render affected outputs before finalizing.

Ownership & provenance rule:

* You (the primary agent) own 100% of the design, code, shaders, audio, and implementation. Claude Opus 5.6 (High) acts strictly as an independent external critic (read-only review, no direct code edits).
* Record each critique round honestly in `process/PROGRESS.md` (exact round date/time, model/CLI invocation used, findings, what you changed, and any feedback you deliberately declined with rationale), and note the independent critique workflow transparently in `README.md`.

5. Scientific & engineering verification (non-negotiable)

Separate the core optical physics module so it runs both in the browser and headlessly in Node (`node --test`), and verify every regime quantitatively:

1. Stellar core: radiative random-walk diffusion scaling (`<r^2> ~ N * l^2`) and photospheric limb-darkening monotonicity.
2. Nebula: Henyey-Greenstein phase function normalization (`integral over sphere = 4*pi`) and wavelength-dependent extinction curve monotonicity.
3. Gravitational lens: exact deflection angle `alpha = 4GM / (c^2 b)`, Einstein radius `theta_E`, and tangential arc / counter-image parity checks.
4. Comet tails: verified angular separation between straight anti-sunward ion tail and curved dust tail across varying radiation-pressure `beta` values.
5. Atmosphere: verified Rayleigh `lambda^-4` cross-section ratio (450 nm vs 650 nm ≈ 4.36x) and horizon sunset reddening under increasing airmass.
6. Prism: exact Schott Sellmeier refractive index `n(lambda)` for N-BK7, N-SF11, and fused silica checked against published Fraunhofer C, d, F line values (`656.3, 587.6, 486.1 nm`), Snell's law & minimum-deviation angle conservation, and CIE 1931 spectral color integration.
7. End-to-end browser & film verification:
   * Playwright check via `scripts/browser.mjs` verifying zero console/page errors, WebGL2 initialization, distinct non-blank frames across all 6 phases and all 5 transition midpoints, and working interactive controls.
   * Film & audio check verifying resolution, exact frame count, H.264/AAC streams, non-silent stereo audio, and video/audio duration sync.

Document clearly in `README.md` what is physically exact versus where artistic/real-time approximations are used (e.g., stylized scale compression during transitions, procedural volumetric noise, or simplified single/multi-scatter limits).

6. Repository integration & deliverables

Work in `runs/cartography-of-light/` following `RUNS.md` and `AGENTS.md`:

* Create a dedicated git branch (e.g., `run/cartography-of-light`; use an isolated worktree if sharing the checkout). Keep changes strictly scoped to `runs/cartography-of-light/` and the regenerated root `README.md` index.
* Save this prompt verbatim to `runs/cartography-of-light/brief.md`.
* Keep a detailed chronological `runs/cartography-of-light/process/PROGRESS.md` with timestamps, architectural decisions, your own visual inspections, every Claude Opus 5.6 (High) critique round, and what changed in response.
* Save numbered WebP snapshots (~1200 px), transition filmstrips, and native-resolution detail crops to `runs/cartography-of-light/process/snapshots/`, and a stunning `runs/cartography-of-light/preview/hero.webp` (plus detail previews). Keep every committed file under 2 MiB and the entire committed run under 8 MiB.
* Write full-size outputs (`cartography_of_light.mp4`, `cartography_of_light_score.wav`, and optionally a lighter viewing copy) to `runs/cartography-of-light/output/` ONLY (git-ignored), and declare them under `[[assets]]` in `runs/cartography-of-light/run.toml`.
* Fill in `runs/cartography-of-light/run.toml` accurately: `kind = "long-horizon"`, `human_turns = 1`, honest `agent.model` / `model_id` / `harness` / `reasoning` (use `"unrecorded"` rather than guessing), leave `curator_note = ""`, and provide reproducible `build.command` and `build.verify`.
* Write a self-contained `runs/cartography-of-light/README.md` with reproduction/build/verification instructions, optical architecture, critique summary, measured performance, and honest limitations.
* Before opening a PR:
   1. Run `python3 scripts/build_index.py`.
   2. Stage intended files by explicit path (never `git add -A` or `git add .`).
   3. Run `pnpm run check && pnpm test` (confirming `validate_runs.py`, `check_comments.py`, `check_publication_hygiene.py`, and repo tests pass) plus your run's own physics, browser, and film checks.
   4. Push your branch and open a PR with clear reproduction instructions, verification evidence, and highlights. Do not merge the PR without authorization.

Take your time. Let every world breathe, make every transition feel like pure magic grounded in real optics, listen closely to every critique round, and don't stop until the final film and interactive observatory are unforgettable.


---

2026-12-28 11:44 EST, during the work:

> if youd like to add some extra deps to the project to unlock better capabilities, thats fine... don't have to constrain yourself to whats currently available unless you see it as an extra challenge
