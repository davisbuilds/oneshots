# Progress log

Times are local (EST, UTC-5) on 2026-12-28 unless a date is given. This is the agent's own account.

## 11:24 — Setup

- Isolated worktree on `run/cartography-of-light`, cut from `origin/main` (`8ec0258`).
- Reused material already in this repository under its own licences: Three.js r187 (MIT), Instrument Serif and IBM Plex (OFL). Nothing was downloaded.
- Machine: MacBook Pro, Apple M5 Pro (16-core GPU, 24 GB), macOS, current Google Chrome through `scripts/browser.mjs`.

## 11:35 — Physics core first

`src/physics/` is plain ES modules with no DOM or GL. Node tests, the telemetry panel, the ray diagrams and the shader uniforms all import the same functions.

Two of my own mistakes were caught by the first test run:

1. I had written "heavier grains lag more" as a test at a fixed grain *age*. It failed, and the code was right: grains released together sit on one nearly straight synchrone whatever their β. The β-dependence shows at a fixed *distance* down-tail (a syndyne). The function and test now say that, and a second test checks the synchrone.
2. My remembered N-SF11 n_C (1.77599) disagreed with the Sellmeier result (1.775955). Schott's product page lists 1.77596; 1.77599 was the older lead SF11. The reference value was corrected, not the tolerance. N-BK7 and fused silica reference values are from memory and agree with the published Sellmeier coefficients to 1.5e-5.

## 11:48 — Six worlds and a score

Each regime is its own pass with its own units, drawn into one shared sky frame so directions agree from the first frame to the last. The score is synthesised sample by sample from the same timeline: a random-walk motif for the scattering, a drone tied to the lens angle, and six falling notes for the spectrum.

## 12:08 — Observatory

HUD, elevation-profile scrubber, ray diagrams and a frame pacer driven by GPU timer queries. Live view first showed ordered-dither dots in the star; a temporal resolve with rotational reprojection and variance clipping removed them. Clouds were too slow to march directly, so their envelope and long-range sun depth are baked into a 256×256×48 volume.

## 12:22 — Film tool, verification, tests

`tools/film.mjs` renders resumable four-second segments. `tools/verify.mjs` found two real faults on its first run: the picture was almost black at 16.3 s, and the held-frame drone stayed silent when sound was enabled while paused.

## 12:23 to 12:25 — Critique round 1

- Critic: `claude-opus-5-6`, effort `high`, through `claude -p --restricted --strict-mcp-config --tools Read` (CLI 2.1.358), started 12:23:43, 91 s, 7 turns. It saw one contact sheet and five filmstrips, and none of my notes.
- Prompt: `critique/round1-prompt.md`. Full reply: `critique/round1-response.md`. Pictures it saw: `snapshots/01-round1-before-*`.
- Transition scores: breakout 4, veil 6, downbeam 7, limb 4, window 6. Phase scores: 5, 8, 7, 5, 6, 5.

What it found, and what changed (`snapshots/02-round1-after-*`):

| Finding | Change |
| --- | --- |
| The photon disappears and changes form | `src/photon.js`: one spark with one trail from core to glass. It turns only at optical events: plasma, lens, an ice grain at 62.4 s, a cloud at 84.9 s, glass at 91.6 s. The score marks each one. During the lensing it sits at the primary image θ₊ and slides around the ring. |
| Granules look like cobblestones | Smaller cells, almost no relief, filtered fade on the pull-back |
| Prism reads as a wooden block | Squat prism so the triangular top is visible, rounded edges with glints, Fresnel window reflections |
| Finale underexposed, dust like sensor dirt | Page lifted, camera closer and higher, softer dust, beam and spectrum brighten as the photon arrives |
| Nebula and galaxies collapse in scale | The nebula now sits in a host spiral, and that spiral is what forms the outer ring |
| Earth arrives as a black disc | Blue limb grade in orbit, fewer stars beside the Sun |
| Inconsistent lens flares | One four-point signature, scaled by brightness |
| Crumbly cloud edges, muddy shadow | Finer erosion, soft density knee, blue sky fill in shadow, fibrous cirrus |
| First window bar is an unexplained post | Wide centre pane that the camera backs through |

Declined: the critic called the 67.7° deviation and the pale end of the spectrum near the prism suspicious. Both come out of the traced Sellmeier and Snell path and stay.

Found while fixing: thin bright filaments on the clouds were a marching bug. After stepping back to a cloud's surface the ray could decide it was in clear air, step forward and repeat until its step budget ran out. New tests for photon continuity also caught it running backwards along the lensed ray for 0.8 s at 49.2 s.

## 12:46 to 12:49 — Critique round 2

- Same model, flags and CLI. Started 12:46:25, 169 s, 21 turns. It saw five eight-frame strips, ten native-resolution crops, the closing frame and four interface screenshots.
- Prompt: `critique/round2-prompt.md`. Full reply: `critique/round2-response.md`.
- Transition scores: 6, 5, 5, 4, 6. Crops: 4.5 to 8. Interface: 6.5.

What it found, and what changed (`snapshots/03-round2-before-*`, `snapshots/04-round2-after-*`):

| Finding | Change |
| --- | --- |
| The photon splits into a rainbow at the glass, which one photon cannot do | It leaves the prism as a single 500.7 nm ray, blue-green, and ends on the notebook page at its own wavelength. The spectrum belongs to the sunbeam. The page's drawn itinerary passes through the landing point, computed from the same trace. |
| Comet to Earth is a cut in disguise (4 of 10) | The nucleus eclipses the Sun, slides off it, and Earth's crescent grows from a point in the same frame. A test requires Sun, comet and Earth to share the frame for more than 0.8 s. |
| The photon sits on the star in the pull-back to the lens | It flies from the star to the ring's edge along a straight line. Its trail points back at the star. |
| Comet pops in late, tails are smooth bands | In frame from the fourth of eight strip frames, tails rooted in the coma, thin ion streamers and dust striae |
| Boxy nebula, flecked Earth, square halo round the Sun | Lobed outer edge, frontal cloud systems and a tapered glint, a round bloom kernel |
| No descent before the desk | The camera drops below the cloud base to the sea before the window appears |
| Stepped edges on prism, window and page | Highlight-weighted sample averaging, exact intersection with the page block, a paper fold in place of a black gutter |
| Fresnel loss ignores polarisation | s and p are carried separately through both faces, with a test |
| Raw markup, duplicate rows and an ambiguous sound label in the interface | Fixed, with labelled markers for all phases and transitions that jump to their start |

### 13:10 to 13:13 — Round 2, second look

The same prompt was sent again with new pictures (`critique/round2b-prompt.md`: one sentence differs, stating the photon's wavelength and where it ends). Started 13:10:09, 186 s, 21 turns. Reply: `critique/round2b-response.md`. Transition scores: 7, 6, 5, 6, 7.

Changed after it: rounder granules with soft lanes, a star-rich galactic plane and an earlier comet between lens and comet, solid panels under the interface, a brighter and longer landing on the page, "Scale" in place of "Field of view", galaxies present earlier in the pull-back, ion streamers dimmed over the nucleus.

Declined, with reasons:

- **Handwriting on the page.** The typeset plate is deliberate.
- **Empty wood in the upper third of the last frame.** The closing title sits there. The critic had been given a frame without it.
- **Trail rotation in the breakout and downbeam.** The path is fixed in space and the camera turns. Tests cover its continuity.
- **Lens strength, lens mass, one scattering per cloud, an X-ray photon in the core.** All true. They are the film's licences, and the README and the interface say so.
- **69.9° minimum deviation.** Right for a beam that slopes 7°, as the critic worked out. The row now says so.
- **Stars beside the Sun, orange and teal, shared four-point flare.** Taste.

## 2026-12-28 14:15 EST: final render, before critique round 3

A scan of every frame of a quick pass found a three-frame near-whiteout at 8.7 s, where
the camera passed through dense plasma. Plasma now fades close to the lens, and the
scattering flashes ramp up over 0.14 s instead of starting at full strength.

The full film was then rendered: 3,120 frames in 46.9 minutes. On this version
`tools/check_film.mjs` passes 24 of 24, `tools/verify.mjs` 44 of 44 and the tests 45 of 45.

Still open: critique round 3, final performance measurements, previews, README and pull request.

## 2026-12-28 16:23 to 16:31 EST: critique round 3

- Same model, effort, flags and CLI (2.1.358) as before. Started 16:23:43, 428 s, 296 turns.
- For the first time it saw a finished film and the code behind it: two contact sheets (one
  frame every two seconds), five ten-frame strips, 14 native frames, two interface
  screenshots, `src/physics/`, both test files, `photon.js`, `director.js`, a draft of the
  README and the verification log.
- The critic can only read files, not list a folder. It guessed the names of the native
  frames and opened 9 of the 14.
- Prompt: `critique/round3-prompt.md`. Full reply: `critique/round3-response.md`.
- Transition scores: 7, 7, 5, 7, 8. Verdict: strong pictures, mostly right optics, and a
  README that claimed more than the code and tests supported.

What it found, and what changed (`snapshots/05-round3-before-*`, `snapshots/06-round3-after-*`):

| Finding | Change |
| --- | --- |
| The scale readout is a hand-drawn curve, up to 60 times off | Removed. Each world declares its unit in metres, and the readout is the camera's own distance to its subject. The label now says "Camera distance". A test compares the two at two zoom levels |
| Scattering count 3 to 6 times too high | N = (R/ℓ)², with a test |
| The dark disc in the lens scales wrongly with mass | It is the black-hole shadow, computed from the mass, with a test |
| The ray seen from the side bends 12.9°, the ring says 8.6° | Impact parameter corrected. A test holds the two together |
| Solar mass off by 0.026% | Corrected |
| Tests that cannot fail (Fresnel energy, β = 1, grain size, polarisation, near-white), or that hide an error (geodesic tolerance, constant index of air) | Rewritten against independent values. They failed first where the code was wrong |
| Photon and camera tests cover only parts of the film | Photon jumps are checked on every frame, its place in the picture from 1 s to the glass, and the camera for swing, roll and jerk |
| The notebook route lands the photon before it reaches the air | Redrawn: core, nebula, lens, comet, air, prism, landing point |
| The photon shows through solid shutters | It and its trail are visible only through the slats, the slit and the open window above |
| The turn from lens to comet passes through nothing (5 of 10) | The comet and its tails enter about a second earlier |
| Star is a flat white disc at 15.7 to 16.4 s | Slightly stronger limb darkening and a visible edge. It is still close to white, as a hot star would be |
| Corona with an abrupt upper edge and bands | The volume march is spread along the ray's path through the shell |
| Woven pattern in smooth plasma | Accumulated frames use an irregular pixel offset in place of the ordered one |
| Stippled edges on the prism | 40 sub-frames at the desk, up from 16. Softer, still faintly visible when enlarged |
| Comet nucleus lost in haze at 63 to 67 s | The coma thins earlier as the camera gets close |
| Photon lost on the bright ring at 41 to 43 s | Brighter there |
| Landing underplayed, page a dull grey | Brighter landing, lighter and warmer page |
| Captions III and VI collide with a galaxy and with the prism | Galaxy and caption times moved |
| Elliptical galaxy with a cut edge | Fades out |
| Closing line | "One photon, from 10⁻² metres to 10²⁰ and home" |
| README: critic's inputs misstated, licences missing | Both sections rewritten |

Declined, with reasons:

- **Curl and kink in the ring at 42.4 s.** These are images made by the small masses beside
  the main one, and they are what the lens equation gives.
- **Sun slightly square at 73.4 s.** Measured: the radius of its glow varies by at most
  2.4% with angle. The four spikes that join it give the impression.
- **Sun's spikes switch on near 67 s.** They grow over about 0.6 s as the Sun clears the coma.
- **Left panel over the prism at 97 s.** `H` hides the panels, and the other panel shows the
  traced prism in plan.
- **Trim 69 to 77 s, vary the photon's place from 55 to 83 s.** Taste. The hold over the
  limb is the film's one long breath before the descent.
- **Granule style, smooth cloud at lower right, crumbly fragments.** The last is listed under
  Limitations. The others are style.

Found while fixing, not by the critic:

- The soft shadow behind titles stayed after the letters had faded. It now fades with them.
- Moving one function broke the live page while the tests and still frames all passed,
  because the bundler let a missing export through. `tools/verify.mjs` caught it, and
  `tools/build.mjs` now refuses to build when an import does not exist.

No critic has seen the version that follows these changes. It was checked by me, by the tests
and by the tools.

## 2026-12-28 16:42 to 2026-12-29 10:41 EST: final render

- 3,120 frames from the commit "Act on critique round 3". The laptop was closed at about 16:52 and slept on
  battery until 10:25, waking for a few seconds at a time, so the 18 hours on the clock say
  nothing about speed. `caffeinate -i` does not stop that kind of sleep.
- Because the film was put together across those sleeps, six frames from the affected part
  (82.4 to 82.6 s) were rendered again with the same tool. They match at 49 dB, which is
  compression noise.
- `tools/check_film.mjs` 24 of 24, `tools/verify.mjs` 44 of 44, tests 51 of 51.

## 2026-12-29 10:43 EST: frame times

`tools/measure.mjs` reported 33.3 ms at every point, with 8 to 20 ms of GPU work. A blank page
ran at 33.2 ms as well: the Mac was on battery at 15% and held everything to 30 fps. The
README gives these numbers with that caveat, beside the ones taken before round 3.

## 2026-12-29: code review on the pull request

An automated review found that resizing the window, or going full screen, while a frame was
held left the old picture stretched over the new shape. The held frame now refits and starts
refining again. `tools/verify.mjs` has a check for it that failed before the fix, which makes
45. The film does not use this code.

## 2026-12-29 11:08 to 11:17 EST: frame times on mains power

With the laptop plugged in the 30 fps cap was gone. At pixel ratio 1 the page ran at 60 fps
everywhere. At pixel ratio 2 the nebula did not: 22 ms on average, with a 90 ms stall every
quarter of a second, in five runs out of five.

- Cause: the lowest internal resolution was 40% of the screen, which on a dense screen is
  three times as many pixels as on a normal one. The GPU fell behind, and the probe that reads
  the optical depth back four times a second had to wait for it.
- Fix: the floor is now the same number of real pixels on both. A test covers it and fails on
  the old code. That makes 52 tests.
- After: 16.6 to 16.9 ms on average at both pixel ratios, 95th percentile at most 18.4 ms.

The film does not use this code.

Clock time, from the session's own timestamps: 1437 minutes in all, 202 of them active
(gaps over ten minutes left out).
