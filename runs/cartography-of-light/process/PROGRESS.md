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
