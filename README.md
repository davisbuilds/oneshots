# oneshots

A public collection of **agent oneshots**: one brief handed to an AI agent,
no hand-holding, and whatever comes back. Some are single HTML files built
in minutes. Others are long-horizon runs where the agent works for hours:
studying, rendering, inspecting its own output, and redesigning before it
delivers.

Every run keeps its lineage alongside the result: the brief, verbatim; the
agent's own progress log; snapshots of the work as it developed; and the code
that reproduces it. Each run also records how many times a human stepped in.

## Runs

<!-- runs:start -->
| Run | What it is | Model | Human turns | Lineage |
| :-- | :--------- | :---- | :---------- | :------ |
| [**Cartography of Light**](runs/cartography-of-light/) | A 104-second film and a playable observatory that follow one photon from a star's core through a nebula, around a gravitational lens, past a comet and through Earth's air to a prism and an open notebook, drawn by one real-time WebGL 2 engine with a synthesized score. | Claude Opus 5.6 (xhigh) | 2 | [brief](runs/cartography-of-light/brief.md) · [log](runs/cartography-of-light/process/PROGRESS.md) · [snapshots](runs/cartography-of-light/process/snapshots) · [outputs](https://github.com/davisbuilds/oneshots/releases/tag/run-cartography-of-light) |
| [**GEODESIC — Falling Into a Spinning Black Hole**](runs/geodesic-gemini/) | A real-time WebGL2 Kerr-Schild general-relativistic raymarcher delivering an 84-second cinemascope film with synchronized stereo score and an offline interactive relativistic observatory. | Gemini Neon (high) | 1 | [brief](runs/geodesic-gemini/brief.md) · [log](runs/geodesic-gemini/process/PROGRESS.md) · [snapshots](runs/geodesic-gemini/process/snapshots) · [outputs](https://github.com/davisbuilds/oneshots/releases/tag/run-geodesic-gemini) |
| [**Geodesic**](runs/geodesic-claude/) | A 76-second film and a playable observatory of a spinning black hole, drawn by one real-time WebGL 2 engine that traces every pixel as a light ray through Kerr spacetime, with a score synthesized in code and an independent physics test suite. | Claude Opus 5.6 (xhigh) | 2 | [brief](runs/geodesic-claude/brief.md) · [log](runs/geodesic-claude/process/PROGRESS.md) · [snapshots](runs/geodesic-claude/process/snapshots) · [outputs](https://github.com/davisbuilds/oneshots/releases/tag/run-geodesic-claude) |
| [**A Universe in One Second**](runs/a-universe-in-one-second/) | A tick escapes a mechanical watch, wakes a ruby one atom at a time and races through the rings of a gas giant in a 90-second film with an original score. | GPT-6.3 Astra | 9 | [brief](runs/a-universe-in-one-second/brief.md) · [log](runs/a-universe-in-one-second/process/PROGRESS.md) · [snapshots](runs/a-universe-in-one-second/process/snapshots) · [outputs](https://github.com/davisbuilds/oneshots/releases/tag/run-a-universe-in-one-second) |
| [**THRESHOLD: An Infinity of Elsewheres**](runs/threshold-claude/) | A first-person walk through an unbounded, procedurally generated multiverse joined by real stencil-rendered portals you can stand halfway inside, with impossible architecture (a hall larger than its cell, a stoa that never ends, a room whose window opens through its own ceiling), a discovery journal and instrument, and a cinematic demo, all checked by tests that walk through the doors with real input. | Claude Opus 5.5 (xhigh) | 1 | [brief](runs/threshold-claude/brief.md) · [log](runs/threshold-claude/process/PROGRESS.md) · [snapshots](runs/threshold-claude/process/snapshots) · [outputs](https://github.com/davisbuilds/oneshots/releases/tag/run-threshold-claude) |
| [**THRESHOLD — An Infinity of Elsewheres**](runs/threshold/) | Walk a tide-worn causeway into a three-moon desert, sound the instruments of a luminous forest and follow a library aisle back into itself through live recursive portals. | GPT 6.2 Astra (max) | 1 | [brief](runs/threshold/brief.md) · [log](runs/threshold/process/PROGRESS.md) · [snapshots](runs/threshold/process/snapshots) · [outputs](https://github.com/davisbuilds/oneshots/releases/tag/run-threshold) |
| [**Palimpsest**](runs/palimpsest/) | Excavate a miniature river settlement, brush eight objects from its surviving record, and test a historical interpretation against the centuries that produced it. | GPT-6.2 Astra | 1 | [brief](runs/palimpsest/brief.md) · [log](runs/palimpsest/process/PROGRESS.md) · [snapshots](runs/palimpsest/process/snapshots) · [outputs](https://github.com/davisbuilds/oneshots/releases/tag/run-palimpsest) |
| [**The Cambrian Engine**](runs/cambrian-engine/) | An artificial-life microscope with inherited anatomy, an evolving food web, and a replayable record of every lineage. | GPT-6.2 Astra (xhigh) | 1 | [brief](runs/cambrian-engine/brief.md) · [log](runs/cambrian-engine/process/PROGRESS.md) · [snapshots](runs/cambrian-engine/process/snapshots) · [outputs](https://github.com/davisbuilds/oneshots/releases/tag/run-cambrian-engine) |
| [**Bit by Bit**](runs/bit-by-bit/) | A puzzle game that teaches data structures and algorithms by making you the algorithm: 34 hand-played levels from array indexing to dynamic programming, against an adversary who always arranges the worst case, each one naming and showing the code for what you just did. | Claude Fable 5.2 (medium) | 1 | [brief](runs/bit-by-bit/brief.md) · [log](runs/bit-by-bit/process/PROGRESS.md) · [snapshots](runs/bit-by-bit/process/snapshots) |
| [**Tideline**](runs/tideline/) | A container-terminal operations console that plays like a strategy game: a living isometric paper diorama with real ship stability, stowage you can drag, cranes you can reassign, and straddle carriers that cannot collide or deadlock by construction, checked from their actual trajectories over many seeds. | Claude Opus 5.5 | 3 | [brief](runs/tideline/brief.md) · [log](runs/tideline/process/PROGRESS.md) · [snapshots](runs/tideline/process/snapshots) · [outputs](https://github.com/davisbuilds/oneshots/releases/tag/run-tideline) |
| [**Luminal**](runs/luminal/) | A one-button rhythm platformer in luminous geometry: one level, Heliotrope, built on an original synthesized soundtrack, with cube, ship, wave and gravity sections, practice checkpoints and saved bests, and a solver that proves every section can be cleared. | Claude Opus 5.5 | 1 | [brief](runs/luminal/brief.md) · [log](runs/luminal/process/PROGRESS.md) · [snapshots](runs/luminal/process/snapshots) · [outputs](https://github.com/davisbuilds/oneshots/releases/tag/run-luminal) |
| [**A World in a Drop**](runs/a-world-in-a-drop/) | A 62-second procedural Blender film follows rain from a stormy ocean through imagined microscopic worlds and into the iris of an eye watching the sea. | GPT-6 Astra | 2 | [brief](runs/a-world-in-a-drop/brief.md) · [log](runs/a-world-in-a-drop/process/PROGRESS.md) · [snapshots](runs/a-world-in-a-drop/process/snapshots) · [outputs](https://github.com/davisbuilds/oneshots/releases/tag/run-a-world-in-a-drop) |
| [**From Gate to Game**](runs/gate-to-game/) | A CPU of 1,753 NAND gates, an assembler, a compiler and a breakout game it plays in the browser; scroll from one pixel down through the instruction that drew it and the gate that flipped to a single transistor. | Claude Opus 5.5 | 1 | [brief](runs/gate-to-game/brief.md) · [log](runs/gate-to-game/process/PROGRESS.md) · [snapshots](runs/gate-to-game/process/snapshots) · [outputs](https://github.com/davisbuilds/oneshots/releases/tag/run-gate-to-game) |
| [**Borrowed Seconds**](runs/borrowed-seconds/) | A midnight museum heist: record your past selves, coordinate two locks, distract security, and steal three treasures in sixty seconds. | GPT-6.1 Sol (xhigh) | 2 | [brief](runs/borrowed-seconds/brief.md) · [log](runs/borrowed-seconds/process/PROGRESS.md) · [snapshots](runs/borrowed-seconds/process/snapshots) |
| [**The Antikythera Engine**](runs/antikythera-engine/) | A brass orrery whose gear trains were found by search; every wheel turns at its true ratio, and the planets are checked against JPL ephemerides from 3000 BC to AD 3000 (the Moon, AD 1800 to 2200). | Claude Opus 5.5 (high) | 2 | [brief](runs/antikythera-engine/brief.md) · [log](runs/antikythera-engine/process/PROGRESS.md) · [snapshots](runs/antikythera-engine/process/snapshots) · [outputs](https://github.com/davisbuilds/oneshots/releases/tag/run-antikythera-engine) |
| [**One Equation, Three Worlds — ChatGPT Work**](runs/three-worlds-chatgpt/) | A single Lorenz trajectory becomes copper, ink, and moving light in a matched triptych and a 28-second silent film. | GPT-6 Astra (medium) | 1 | [brief](runs/three-worlds-chatgpt/brief.md) · [log](runs/three-worlds-chatgpt/process/PROGRESS.md) · [snapshots](runs/three-worlds-chatgpt/process/snapshots) · [outputs](https://github.com/davisbuilds/oneshots/releases/tag/run-three-worlds-chatgpt) |
| [**One Equation, Three Worlds**](runs/three-worlds/) | One Lorenz trajectory, integrated once, rendered as a copper sculpture, an ink painting and a travelling light, joined by a 30 s film. | Claude Opus 5.5 | 1 | [brief](runs/three-worlds/brief.md) · [log](runs/three-worlds/process/PROGRESS.md) · [snapshots](runs/three-worlds/process/snapshots) · [outputs](https://github.com/davisbuilds/oneshots/releases/tag/run-three-worlds) |
| [**ARTEMIS II — Built for the Journey**](runs/artemis-ii/) | An 89-second Blender film: the Artemis II SLS Block 1 and Orion resolve from their components into the full stack, then launch from Pad 39B. | Claude Opus 5.5 | 2 | [brief](runs/artemis-ii/brief.md) · [log](runs/artemis-ii/process/PROGRESS.md) · [snapshots](runs/artemis-ii/process/snapshots) · [outputs](https://github.com/davisbuilds/oneshots/releases/tag/run-artemis-ii) |
| [**Two Kinds of Fire**](runs/two-kinds-of-fire/) | A nocturne painted entirely by Python code: a kayak stirs bioluminescence while a rocket rises over Cape Canaveral. | Claude Opus 5.5 | 1 | [brief](runs/two-kinds-of-fire/brief.md) · [log](runs/two-kinds-of-fire/process/PROGRESS.md) · [snapshots](runs/two-kinds-of-fire/process/snapshots) · [outputs](https://github.com/davisbuilds/oneshots/releases/tag/run-two-kinds-of-fire) |
| [**Echo Atlas**](runs/echo-atlas/) | Invisible rooms discovered and redrawn through reflected sound. | GPT-5.6 Sol | — | — |
| [**The Stillroom**](runs/stillroom/) | A gravitational music box with a rewindable, branching past. | GPT-6 Astra | — | — |
| [**The Rainkeeper**](runs/rainkeeper/) | A living cutaway garden: carve rivers, bring rain, and grow roots through layered earth. | GPT-6 Astra | — | — |
| [**The AI Constellation**](runs/ai-constellation/) | An interactive, force-directed map of eight decades of AI history. | Claude Sonnet 5 (high) | — | — |
| [**GASKET∞**](runs/seventeen/) | A realtime ray-marched flythrough of an infinite Apollonian gasket, built in under 17 minutes. | Fable 5 (xhigh) | — | — |
| [**NEON SWARM**](runs/neon-swarm/) | A Geometry-Wars-style arcade survival game with procedural audio. | Fable 5 (xhigh) | — | — |
| [**Lumen**](runs/lumen/) | A physically based, progressive Monte Carlo path tracer. | Fable 5 (xhigh) | — | — |
<!-- runs:end -->

The table is generated from each run's `run.toml` by
`python3 scripts/build_index.py`. "Human turns" counts the messages a person
sent before the work was delivered, including the brief. Later messages,
such as a request to open a PR, are kept in the brief but not counted. "—"
means it wasn't recorded (the earliest runs predate this standard).

## Layout

```
runs/<slug>/
  README.md        what it is, how to run it, the agent's honest account
  run.toml         manifest: model, harness, date, human turns, build, assets
  brief.md         the prompt(s), verbatim
  process/         progress log, numbered snapshots, studies
  preview/         small committed images (hero, details, stages)
  src/ or index.html
```

Full-size outputs (large images, video, logs of draw operations) are not
committed. They are published as a GitHub release named `run-<slug>`, usually
built from source by the [Run assets](.github/workflows/run-assets.yml) workflow.
Runs whose builds exceed the workflow's limits publish their original outputs
manually, with provenance and checksums; see the run's README. Fetch assets with
`python3 scripts/fetch_assets.py <slug>`.

The contract for a run, including what an agent should save as it works, is in
[RUNS.md](RUNS.md). Start a new one from [`templates/run/`](templates/run/).

## Contributing

Focused fixes to a run, its reproduction steps, accessibility, or collection
tooling are welcome. Discuss a new long-horizon run, new shared dependency, or
change to the run/release contract before substantial work. A run's brief and
process record are historical evidence; correct an error transparently rather
than rewriting the agent's account. Follow [RUNS.md](RUNS.md) for the required
manifest, assets, and checks, and describe what the contribution changes and
what was verified. Agent-assisted submissions are welcome; the submitter should
understand the result and its limitations. A prompting diary or human rewrite
is not required.

## Running them

- **Single-file runs:** `open runs/<slug>/index.html`. There is no install and
  no server. `ai-constellation` loads D3 and its fonts from a CDN; the rest
  depend on nothing.
- **Long-horizon runs:** see the run's README. It has a one-command
  reproduction and the dependencies it was run with.

Several runs include a headless `verify.mjs` smoke test that uses
`@playwright/test` from this repository's `node_modules`. With Node 24 (`.nvmrc`) and pnpm
(pinned in `package.json`; `corepack enable` provides it), install current Google Chrome
and run `pnpm install --frozen-lockfile`, then
`node runs/<slug>/verify.mjs` or `pnpm run verify:browser` for all ten configured
verifiers (`antikythera-engine`'s also calls `python3` for its expected values;
`threshold-claude`'s renders in software and takes about ten minutes).
All active JavaScript verifiers/render tools and the Antikythera Python renderer
use the supported Playwright `chrome` channel, with a temporary automation profile.
Install and update Google Chrome using your platform's official installer; existing
macOS installations (including arm64) are used without replacement. The shared
launchers check the actual running browser version before creating a page and
require Chrome/Chromium **156.0.8078.79 or newer** for
[CVE-2026-76024](https://www.cve.org/CVERecord?id=CVE-2026-76024).
An explicit `CHROMIUM_PATH` may select a separately installed Chromium executable,
subject to the same check. Missing, old or unrecognized browsers fail; there is no
bundled Chromium fallback. Keep Chrome current: the floor addresses this advisory,
not every future vulnerability. Playwright's Chrome-channel support is documented
[upstream](https://playwright.dev/docs/browsers#google-chrome--microsoft-edge).

The Linux x86_64 Run assets job uses `scripts/install-ci-chrome.sh` to install
Chromium from the locked Playwright graph into a fresh runner-temporary
cache, then exports its full browser as `CHROMIUM_PATH` for both Node and Python
renderers. This retires the separate Chrome-for-Testing archive pin. The installer
is intended for disposable CI; local machines use their installed Chrome.
Browser policy tests run with `pnpm run test:browser-policy` (after `pnpm install --frozen-lockfile`).
The Validate Runs workflow also provisions the locked Linux browser and exercises
the Echo Atlas verifier, Luminal frame check and THRESHOLD framebuffer witnesses through the same launcher.
Tideline and THRESHOLD have separate browser checks in their run READMEs. THRESHOLD’s source edition uses a static server. Its portable HTML opens directly from disk.

The locked tooling is optional; the HTML runs still open without it.
Screenshots from the verifiers stay in their run directories and are ignored.

Collection scripts need only Python 3.11+; they have no third-party dependencies.
The Python renderers keep separate requirements and environments, documented in
their READMEs. There is no root Python package or shared renderer lockfile.

## Checks

CI runs `scripts/check_publication_hygiene.py` (no personal paths or emails),
`scripts/validate_runs.py`, the comment ratchet `scripts/check_comments.py`
(collection tooling only; runs are excluded as records), the fast renderer
build-recovery tests, and the
`gate-to-game`, `luminal`, `bit-by-bit`, `palimpsest`, `threshold-claude` and
`threshold` logic tests (Node's built-in test runner, no dependencies).
The validator checks manifests, size caps on
committed files, that release assets stay out of git, and that the index above
is current. Workflow changes also run a pinned, offline zizmor security audit.
Actions and the optional browser dependency receive weekly Dependabot updates.

```bash
python3 scripts/build_index.py        # after changing run metadata
pnpm run check                       # manifests, comment ratchet, publication hygiene
pnpm test                            # build-recovery and run regression tests
```

Publication hygiene reads staged/tracked Git blobs; stage intended edits before
the final pre-commit check. Agent guidance is in [AGENTS.md](AGENTS.md), also
available through `CLAUDE.md`.

## License

[MIT](LICENSE). Third-party material retains its own notices and license terms.
