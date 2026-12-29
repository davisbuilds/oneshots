# Cartography of Light

![A glass prism throws a spectrum across an open notebook in late sun, under the closing title](preview/hero.webp)

A 104-second film and a playable observatory, drawn by the same real-time
WebGL 2 engine. One photon is scattered through the inside of a star, crosses the
nebula that star lit, bends around a black hole, glances off an ice grain beside a comet,
falls through Earth's air and passes through a glass prism. It ends as a single
blue-green point on a notebook page, on a map of the journey you have just watched.

There are no image, video or sound files in it. Every picture is computed on the
GPU and every sound is synthesized in code.

- **Explore it:** open [`index.html`](index.html) in a desktop browser. No server,
  no network, no install.
- **Watch it:** `output/cartography_of_light.mp4` (1920 × 804, 30 fps, H.264 and AAC
  stereo). It is too large to commit. Build it with the commands below, or fetch it
  with `python3 scripts/fetch_assets.py cartography-of-light` once the release exists.

| | |
| :--- | :--- |
| **Model** | Claude Opus 5.6 (`claude-opus-5-6`), xhigh effort, Claude Code desktop app |
| **Brief** | [`brief.md`](brief.md), 2 human turns |
| **Wall clock** | 11:21 EST on 28 December to 11:00 on 29 December 2026, about 4 hours of it work. The rest was a two-hour pause and a night with the laptop asleep |
| **Full-size outputs** | release `run-cartography-of-light` |
| **Process** | [`process/PROGRESS.md`](process/PROGRESS.md), [critiques](process/critique/), [snapshots](process/snapshots/) |

## The film

| Time | Phase | What happens to the photon |
| --- | --- | --- |
| 0:00 | I. The Stellar Core | A random walk through plasma, one scattering per note, then out through the surface |
| 0:18 | II. The Emission Nebula | Straight flight through ionised gas and dust, with its star behind it |
| 0:35 | III. The Gravitational Lens | The nebula it came from slides behind a black hole and becomes a ring. The photon rides the brightest image |
| 0:53 | IV. The Comet's Tails | One scattering, off one ice grain. Dust and ions stream apart behind the nucleus |
| 1:10 | V. Earth's Atmosphere | Down through the limb, cirrus and cloud, and one more scattering |
| 1:28 | VI. The Prism & the Notebook | Two refractions, then the page |

| | |
| --- | --- |
| ![The spark leaves a granulated star above its glowing edge](preview/photosphere.webp) | ![Teal gas and rust-coloured dust pillars around a star](preview/nebula.webp) |
| ![A blue ring of lensed light around a black hole, with galaxies inside and outside it](preview/lens.webp) | ![An orange dust tail and a blue ion tail part behind a comet](preview/comet.webp) |

![The Sun over a glittering sea between two lit clouds, with the spark on the right-hand cloud](preview/clouds.webp)

No cuts. The five moves between phases are part of the camera path, and tests
measure its continuity. Film time is the only input: frame *i* is the engine
evaluated at `i / 30`, so render speed never changes the picture.

The camera starts 4.5 cm from the photon, is 1.8 × 10²⁰ m from the lens at its
farthest, and ends 60 cm from the page. That is 21.6 orders of magnitude, measured as
the camera's own distance to its subject. The brief's subtitle asked for 18.

## The observatory

![The interface over the gravitational lens](preview/observatory.webp)

Press `Space` or drag at any moment and the camera is yours from exactly that frame.

| Input | Does |
| --- | --- |
| Drag, scroll | Look around, move closer or away |
| `Space` | Hold the frame, or resume the film |
| Timeline | Scrub. The curve is the camera's distance to its subject, in metres. Click a phase or a transition (`T1` to `T5`) to jump to its start |
| `1` to `6`, `Shift` + `1` to `5` | Phases, transitions |
| `←` `→`, with `Shift` | Step one second, or a tenth |
| `H`, `M`, `R`, `F` | Hide the instruments, sound, recentre the camera, full screen |

Each phase has its own controls, readouts and ray diagram:

| Phase | Controls |
| --- | --- |
| Core | Density |
| Nebula | Dust asymmetry *g*, dust load, extinction law R_V, hardness of the star |
| Lens | Mass, alignment |
| Comet | Radiation pressure β, solar-wind angle |
| Atmosphere | Sun elevation, aerosol load |
| Prism | Glass (N-SF11, N-BK7, fused silica, diamond), rotation, apex angle |

A held frame keeps refining to 64 samples per pixel.

## Build and verify

From `runs/cartography-of-light/`, with Node 24, `ffmpeg`, `cwebp` and the
repository's dependencies (`pnpm install --frozen-lockfile` at the root).
The browser tools need current Google Chrome and a GPU.

```bash
node tools/build.mjs
```

```bash
node tools/film.mjs
```

```bash
node --test tests/*.test.mjs && node tools/verify.mjs && node tools/check_film.mjs
```

`film.mjs` also writes the score. It renders in four-second segments and resumes if it
is stopped. `node tools/film.mjs --help` lists quick previews, filmstrips and contact
sheets. `node tools/shoot.mjs --t 42.4 --size 1920x804 --out output/still` makes a still.

`node tools/measure.mjs` prints the live page's frame times.

| Check | What it covers |
| --- | --- |
| `tests/physics.test.mjs` | Every regime against closed forms or published values (see the table below) |
| `tests/journey.test.mjs` | No gaps or cuts in the camera path. The state behind a frame depends on time alone. The photon never jumps (whole film), stays in the picture from 1 s until the glass and again to the closing card, and moves one way along the lensed ray (44 to 52 s). The distance readout matches the camera. The score is deterministic and never silent |
| `tools/verify.mjs` | The page from disk in Chrome: each phase and transition, every control, all 11 timeline markers, camera takeover, sound sync, no console errors, no network requests |
| `tools/check_film.mjs` | Size, exact frame count, codecs, sync, loudness, silence, black or frozen stretches, single-frame jumps |

## How it works

[`src/director.js`](src/director.js) turns a time into a complete state: camera,
light, exposure and the parameters of each world. [`src/engine.js`](src/engine.js)
draws that state. The film, the live page, the tests and the readouts all ask the
same function. [`src/photon.js`](src/photon.js) decides where the photon is.

Floating point cannot hold 21 orders of magnitude in one space. Each world has its own
unit, declared in metres in `RULER`, and they share only a set of sky directions. They
are composited back to front. The camera's direction is continuous through all of them,
and the distance on screen is its position in the current world times that unit.

| World | What draws it |
| --- | --- |
| Star | Plasma and corona marched as a volume, granules as cells on a sphere |
| Nebula | Marched ionised gas with separate Hα, Hβ and [O III] light, dust with coloured extinction |
| Lens | The lens equation solved backwards for every pixel, one main mass and several small ones |
| Comet | A distance-field nucleus with shadows, two tails, instanced ice grains |
| Atmosphere | Marched Rayleigh, Mie and ozone, with a baked cloud volume |
| Desk | Ray-traced room, traced glass, and a spectrum built from traced wavelengths |

Film frames average at least 16 sub-frames over a 180° shutter, 28 inside the star, 40 at
the desk and more during fast moves.
The live page draws one jittered sample per frame, reuses the last one, and lowers its
internal resolution when the GPU timer says it must.

The score is written against the same timeline. Its notes fall on the scatterings, its
drone follows the lens angle and six falling notes mark the spectrum.

## What is exact and what is not

**Computed from physics and tested**

| Regime | Checked against |
| --- | --- |
| Star | ⟨r²⟩ = N ℓ² for fixed steps and 2 N ℓ² for exponential ones; scatterings to escape; limb darkening |
| Nebula | Henyey–Greenstein phase function normalised, with mean cosine *g*; CCM89 extinction gives back its R_V |
| Lens | α̂ = 4GM/c²b, 1.75″ at the solar limb; integrated null geodesics match it to second order; image positions, parity and magnification; the size of the black-hole shadow |
| Comet | Grain orbits under gravity reduced by (1 − β); β = 1 leaves in a straight line; β from sunlight against gravity on a sphere |
| Atmosphere | Rayleigh ∝ λ⁻⁴: 450 nm scatters 4.35 times as much as 650 nm, or 4.49 with the dispersion of air. The sky is drawn with the bare law |
| Glass | Sellmeier indices at the C, d and F lines; Snell with both polarisations, against independent Fresnel transmissions; minimum deviation; blue bends more than red |
| Colour | CIE 1931 integration, blackbody colours |

The angles on the notebook, the photon's landing point and the line drawn through it
come from the same prism trace as the picture.

**Changed for the film**

The photon

- **One photon is a story, not a history.** Light made in a star's core is absorbed and
  re-emitted for tens of thousands of years or more. It starts as an X-ray and leaves as
  many visible photons. The readout shows the wavelength changing. A real photon
  would scatter many times in a thick cloud, not once.
- **Its colour belongs to the gas, not the star.** 500.7 nm is a line of ionised oxygen,
  so a real photon of that wavelength is born in the nebula. Here it flies in from the
  star. It is drawn white until the glass.
- **Its path is directed.** The random walk in the star is shaped to stay in frame, and is
  not the walk the tests measure. Between the star and the desk the photon is placed
  where the picture needs it, except along the lensed ray. From the cloud to the page it
  follows a computed ray.
- **You cannot see a photon from the side.** The spark and its trail are a drawing.

Space and matter

- **The lens is far too strong.** It is a black hole of 5.7 × 10¹⁴ solar masses, the mass
  of a cluster of galaxies, and its ring is 17° across. Real rings span arcseconds. The
  ring, the images and the shadow follow from that invented mass in the thin-lens
  approximation.
- **The ruler changes during the pull-back from the nebula.** The nebula is drawn about
  220 times too large for the galaxy around it, and that galaxy is only about 7,000
  light-years in radius.
- **Distances are compressed.** The nebula, the lens and the Sun do not lie this close
  together in time or space.
- **The star mixes two stars.** Granules and prominences belong to stars like the Sun.
  The star that lights a nebula is hot and blue, and would have neither. The colour
  changes during the pull-back.
- **The star's opacity is an interpolation.** The mean free path runs smoothly from 1 cm
  at the centre to 100 km at the surface. Optical depth and the number of scatterings
  follow from that curve, not from a stellar model.
- **Shapes are invented.** Gas, dust, clouds, the nucleus, tail filaments, wood and paper
  come from noise. Only their optics follow the equations. The filaments are laid
  over the computed tail shapes.

Light

- **Clouds use single scattering** with added terms for the light that multiple
  scattering would bring. Nebula dust scatters starlight once. Clear air does carry a
  multiple-scattering table.
- **Desk light is part traced, part fitted.** The beam through the glass and the spectrum
  are traced. Fill light, soft shadows and the glow of dust are approximations.
- **The Sun is drawn larger** than its half degree by glare.

## Critique rounds

The brief asked for three rounds with an independent critic. Each was a separate
headless `claude` session (Claude Opus 5.6, effort high) that could only read files in one
folder. It could not edit anything and was told that it owed the maker candour.
[`tools/critic.sh`](tools/critic.sh) is the exact command. Prompts and full replies are in
[`process/critique/`](process/critique/). What changed, and what was declined and why, is
in the [log](process/PROGRESS.md).

| Round | What the critic received | Its scores for the five moves | Largest changes afterwards |
| --- | --- | --- | --- |
| 1 | Prompt, a contact sheet and five filmstrips | 4, 6, 7, 4, 6 | One photon with one form from core to glass; brighter ending; a prism that reads as glass |
| 2 | Prompt, strips, ten native crops, the closing frame, four interface screenshots | 6, 5, 5, 4, 6 | A single 500.7 nm ray to the page; Sun, comet and Earth in one shot; polarised Fresnel loss |
| 2, second look | The same kinds of picture after those changes | 7, 6, 5, 6, 7 | Rounder granules, an earlier comet, solid panels |
| 3 | Prompt, contact sheets, strips and native frames from a finished film, two interface screenshots, the physics files, both test files, `photon.js`, `director.js`, a draft of this README and the verification log | 7, 7, 5, 7, 8 | A distance readout measured from the camera; stronger tests; the photon hidden behind the shutters; the notebook route in the right order; more admissions in the section above |

The scores come from still frames. No critic saw motion or heard the score, and in round 3
it opened 9 of the 14 native frames. The changes made after round 3 were checked by the
author and the tests, not by another critic.

## Performance

Measured with [`tools/measure.mjs`](tools/measure.mjs) while the page played, at 24 points
of the film. Machine: MacBook Pro with Apple M5 Pro (15 CPU cores, 16 GPU cores, 24 GB),
macOS 27.2.1, Chrome 159, a 1440 × 900 window.

| Build and power | Screen | Frame interval, mean | 95th percentile | GPU time per frame | Internal resolution |
| --- | --- | --- | --- | --- | --- |
| Final, battery at 15% | pixel ratio 1 | 33.3 to 33.6 ms | 34.7 to 38.7 ms | 8.2 to 15.2 ms | 50 to 100% |
| Final, battery at 15% | pixel ratio 2 | 33.3 to 33.7 ms | 34.4 to 36.8 ms | 8.7 to 20.4 ms | 40 to 100% |
| Before the round 3 changes | pixel ratio 1 | 16.7 to 16.8 ms | 17.0 to 18.3 ms | not recorded | 40 to 100% |

**60 fps has not been confirmed on the final build.** During the final measurement the Mac
held every page to 30 fps, a blank one included, so those intervals show the cap and not the
engine. The GPU times show what the engine needs. At pixel ratio 1 they stay under the
16.7 ms that 60 fps allows. At pixel ratio 2 the nebula near 26 s (20.4 ms) and the comet's
nucleus near 63 s (16.9 ms) go over it at the lowest internal resolution.

Rendering the film took 46.9 minutes in an uninterrupted run before round 3. The final
render uses more sub-frames, and its duration is unknown because the laptop slept
through most of it. Frames re-rendered afterwards match the film to within compression
noise (49 dB).

## Limitations

- The film needs a GPU to render in reasonable time. This repository's **Run assets**
  workflow has none, so the film and score are to be uploaded by hand with their
  `SHA256SUMS`.
- Tested in Google Chrome on one Mac. Firefox, Safari, Windows and phones are untested.
  Small screens get a reduced layout.
- Another GPU will not give bit-identical frames.
- The live view is softer than the film in the nebula and the clouds, where internal
  resolution drops furthest. Holding the frame brings it to full quality.
- Cloud edges can look crumbly up close, and the prism's edges faintly grainy.

## Credits

[Three.js](https://threejs.org) r187 (MIT) is bundled in `vendor/`. The typefaces are
Instrument Serif and IBM Plex (SIL Open Font License, in `fonts/`). Glass data are
SCHOTT's published Sellmeier coefficients, Malitson (1965) for fused silica and Peter
(1923) for diamond. Extinction follows Cardelli, Clayton and Mathis (1989).
