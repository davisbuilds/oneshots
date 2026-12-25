# Progress log

Times in UTC on 2026-12-25. Snapshots referenced here are in `snapshots/`,
numbered in the order they were made.

## 04:04 Looking at the ground

Read `AGENTS.md`, `RUNS.md`, the run template, the checks and two recent runs.
What shaped the plan:

- The container has **no GPU**: 4 Xeon cores, 15 GB. WebGL2 runs on a software
  rasteriser. The film has to be affordable per frame, and I cannot measure
  desktop frame rates here.
- `file://` pages cannot import ES modules, so `index.html` must be one classic
  script. three.js 0.188 no longer ships minified, so I vendored a tree-shaken
  copy (543 kB) with the command that made it.

Before designing, I prototyped the integrator to learn its price. In Mino time
with `u = 1/r` and a unit vector on the sphere, the Kerr equations are
polynomial: no polar guard, no horizon singularity, three cheap force
evaluations per step. A full 1920 × 804 Kerr trace took about 130 ms on this
CPU, which means the film can afford many samples per pixel.

Plan and storyboard: [`DESIGN.md`](DESIGN.md).

## 04:16 Physics first

Wrote the math as plain modules and tested them in Node before drawing
anything. Things the tests caught:

- **Frame dragging was only second-order accurate.** The convergence test
  showed errors falling 4× per halving instead of 16×. The Simpson quadrature
  for azimuth used a crude midpoint velocity. It now uses the quadratic through
  the three force evaluations, and the test passes unchanged.
- The independent check, a Cartesian Kerr-Schild Hamiltonian integrator with
  numerical metric gradients, at first reported escapes where the engine
  reported captures. The engine was right: ingoing coordinates blow up on the
  past horizon when a ray is traced backwards, so the reference tracer stepped
  over it. Its step now shrinks near the horizon. Exit directions agree to
  better than 2e-5.
- Four failures were mistakes in my tests (a missing dt/dτ, an asin of 1 + ε,
  an impact parameter that no photon can have at r = 1.3, a rounding zero).

## 04:23 Schwarzschild on the GPU

First picture with the disk off ([01](snapshots/01-schwarzschild-sky.webp)).
I read the raw exit direction of every pixel back from the shader:

| Camera | Rays compared | Capture/escape mismatches | Median direction error |
| --- | --- | --- | --- |
| a* = 0, r = 60 | 4,761 | 0 | 4.2e-5 rad |
| a* = 0.998, r = 60 | 4,761 | 0 | 1.3e-4 rad |
| a* = 0.9, r = 7 | 4,761 | 0 | 9.8e-5 rad |

The a* = 0 shadow covers 87,656 pixels. The exact answer, from
sin ψ = √27 √(1 - 2/r) / r, is 87,656.3.

First disk ([02](snapshots/02-first-disk.webp)). What is wrong with it:

- blown out to white, so neither Doppler colour nor structure survives;
- the galaxy is a bright fog with no real blacks;
- stars pile into bright specks along the critical curve, a dotted ring that
  is aliasing, not optics;
- a faint vertical seam at both ends of the disk.

## 04:39 Sky, plasma and colour

Between the first disk and here, in order of what looked wrong:

- The galaxy's dust used jittered samples. Lensing stretched the jitter into
  fake hair along the Einstein ring. The dust is now sixteen crisp sheets with
  no jitter ([03](snapshots/03-galaxy-ring.webp)).
- Stars used screen derivatives that crossed the shadow edge, which made the
  dotted critical curve. They now only draw where all four pixels of a quad
  escape.
- Hard arcs cut through the filaments ([04](snapshots/04-filaments-step-arcs.webp)).
  The light-travel-time integral was skipped away from the disk to save work;
  the plasma then jumped in time. The integral is now always taken.
- The disk was grey fog at twelve texture fetches a sample. The turbulence is
  now evaluated once per frame into a volume over azimuth, ln r and height, and
  rays that arrive earlier or later look it up rotated by Ω(r) Δt.

## 04:40 The moon

First version: thirty equal Voronoi cells with glowing cracks. It looked like a
football. Now one heavy core, a few broad plates, and a crushed cap on the side
that faces the hole, with the debris leaving along the tidal stream. In close-up
it was still wrong ([05](snapshots/05-gravel-moon.webp)): sandstone instead of
ice, and a tail made of gravel. Bluer, glossier ice and 90,000 finer grains
fixed both.

## 04:43 First pass over the whole film

Contact sheet of all 84 seconds. Faults:

- The title was above the frame.
- Stars were evenly bright confetti. Fewer, whiter, with more faint ones.
- The disk was one shade of mustard. The compressed flux was driving the
  temperature as well as the brightness. The table now carries the uncompressed
  Page-Thorne temperature for colour and compresses only the brightness, and
  white-hot, gold and crimson separated at once.
- The plunge at low latitude had no composition: sky, disk and shadow slid
  across each other. Near the pole the disk encloses the sky, and the universe
  closes like an eye. That is now the ending.

## 04:47 Full resolution

At 1920 × 804 the frames hold up, but:

- four-sample motion blur turned moving stars into dashes: shutter cut from
  180° to 144°;
- near the disk the picture was soft. Not texture resolution, but thickness:
  a grazing ray averages over a scale height. H/r went from 0.024 to 0.014 for
  the whole film, so it is one object throughout;
- thin gas was sandy. White-noise dither replaced by a void-and-cluster tile;
- the camera whip-panned while passing the moon, because it was still aiming
  at something behind it.

## 04:52 The photon ring

The second-order ring is thinner than a pixel, so it broke into dots
([06](snapshots/06-photon-ring-dotted-crop.webp)). More samples everywhere
would double the render. Instead the engine computes the exact critical curve
for this camera (spherical photon orbits, projected through the camera's own
tetrad), lays a ribbon a few pixels wide on it, and spends twelve extra samples
only there ([07](snapshots/07-photon-ring-refined-crop.webp)). A new test shoots
rays on both sides of that curve for five cameras.

## 04:55 Score

Written as code from the same cue table as the picture. In Act IV the pulse is
a distant clock received by the camera, sped up by 1 / lapse, so what
accelerates is time dilation. I cannot listen to it here; I judge it from level
and spectrum. First mix: the band below 60 Hz was 12 to 15 dB above everything
else, so on small speakers the harmony would have been gone. Rebalanced by
voice; now -14.4 LUFS, -1.1 dB peak, loudest at the ring skim.

A 960 × 402 preview of the whole film is rendering for outside eyes.

## 05:05 First critique round

Three outside reviewers, working independently, saw only frames of the first
cut: no code, no notes from me. An editor and cinematographer gave it 5.5/10, a
visual-effects supervisor 5.5/10, and an astrophysicist 8/10 for scientific
honesty. The astrophysicist wrote a separate ray tracer and measured the
stills against it: the Einstein ring at 3.4 s, the four disk edges at 16 s, the
photon-ring width ratio at 43 s and the Kerr curve at 60.5 s all agreed to a few
pixels.

What they agreed was wrong:

| Finding | Cause | What changed |
|---|---|---|
| Dotted light and dark hairlines crossing the near gas ([09](snapshots/09-first-cut-hairlines.webp)) | My bug. The ribbon of extra photon-ring samples was placed again for every shutter sample, so pixels at its edge were averaged with the wrong weight. Frozen test frames never showed it | One ribbon per frame, wide enough for the whole shutter interval |
| "A camera that does not know it is falling": in Act IV the shadow never filled the frame | The camera turned outward too early | The shadow swallows the picture, a held near-black beat, then the turn |
| Halo fizzles at the end | Exposure fell as the disk shrank | Collapse to a star, flood to white, cut to black from the maximum |
| No sense of speed over the disk; flat tan slabs | Camera inside the haze, looking along it | Height 1.3 to 2.6 M, moving against the gas, looking toward the side that approaches |
| Moon looks like a pebble under studio light | Three hard lights, one of them blue; terrain noise too strong | Broad warm sources in the disk's direction, craters and strata, dark side left dark |
| Tail is gravel | 90,000 points | A raymarched vapour stream that the moon shadows |
| One-hue gold palette | One temperature and a warm grade | Radial temperature contrast, white approaching side, amber and red rim |
| Blue haze inside the shadow | Bloom and streak kept the blue of clipped light | Glare desaturated and cut in Acts III and IV |
| A disk you can see through | Optical depth too low | Opacity more than doubled and a floor put under the gaps; only the ragged rim is thin |
| Spin-up reads as a pull-back | Distance changed with spin | Distance held, and a small a* readout inside the shadow |

Two criticisms I did not act on, and why. "Hovering will be read as falling" is
fair, but a falling camera sees most of the sky stay open, and the closing
window is the reason Act IV exists; the README says plainly that the camera is
held at rest at every radius. "The moon is far too big" is also fair; it stays
big because it is there for scale, and the README says so.

## 05:25 Rebuilding the picture

- Plasma volume rewritten: strands at several scales, each band-limited to the
  grid it is baked on. The "fur" was aliasing.
- Stars are integrated analytically along their path during the exposure, so
  motion draws a streak instead of a row of dots.
- The first palette pass overshot to blue; the second to mustard. What worked
  was physics, not grading: more radial temperature contrast, so the rim is
  actually cooler.
- The galaxy's orientation and the moon's phase were re-chosen together, so the
  galactic lane is behind the hole at 3 s, beside it through Act II, standing on
  the horizon of the disk during the skim, and arched across the last window.

## 05:35 Score re-timed

One chord now lasts exactly half the time from ignition to the moon, which puts
ignition, moon and skim on downbeats. The near-black beat at 63 s drops to
-30 dB with only the received clock pulses left.

## 05:44 Full-size stills

At 960 pixels the cut looked finished. At 1920 it did not: the glow kept a fixed
radius in pixels, so it halved on screen, and the finest gas layers shimmered
like sand because they always read the sharpest noise level. Both now follow the
size of the picture.

## 05:48 Critique round 2

Two new reviewers, again with frames only: an editor and cinematographer (7/10)
and a visual-effects supervisor at full size (6.5/10).

| Finding | What changed |
|---|---|
| Both: the gas looks like polished agate, cream and brown of similar weight ([10](snapshots/10-agate-gas.webp)) | The brightness curve saturated, so highlights became slabs. Now unsaturated, with colour tied more tightly to brightness and the exact radial flux instead of a compressed one ([11](snapshots/11-ember-gas.webp)) |
| The skim and the photon-ring pass are the same shot twice, 17 s of 75 | New Act II: the moon crosses the lens and wipes the picture to black, then a low run straight at the hole, which grows threefold ([12](snapshots/12-low-skim.webp)) |
| The end flares when it should close | No flood of white. The last window shrinks to a point, held for half a second, then black |
| Near-black at 63 s is a false ending | The turn outward is one continuous movement and a lit edge stays in frame |
| Camera and spin move together, so nobody can tell them apart | Camera locked over the pole while the spin rises; it descends afterwards |
| The photon ring is never seen close | Long lens on the flattened edge, exposed for the edge |
| Moon like a pebble, then "a game asset"; fly-by strobes | One flank torn off an old cratered globe, lit by the disk behind and the galaxy in front. Rocks get up to 40 moments across the shutter |
| Stars switch off inside the window at 69 s | A hard cut-off in my star code, now a fade |
| Ruled edge along the disk, sandpaper grain | Density reaches zero before the volume ends; 2.5 times the gas samples |
| Opening rushed, title cropped | Ring already in frame at the first second and held until 4.4 s; hole sits lower under the title; ignition waits for the lettering |
| Ten seconds of black and card | Eight, and the film is 82 s |

## 06:10 Grey outlines

At 56 and 60 s, thin grey contour lines ran between brown and white gas. Not
noise: samples were tone-compressed, averaged, and expanded again using the peak
of the average, which is wrong wherever samples differ in colour. The buffers now
store the weight in alpha and the result is a true weighted mean.

## 06:18 Critique round 3

Two more reviewers who had seen nothing before: a festival-jury editor (7/10) and
a visual-effects supervisor (6.5/10). Independently they named the same defects
([13](snapshots/13-round-3-defects-crops.webp)), so I treated those as bugs and
looked for causes before touching anything artistic.

| Finding | Cause and fix |
|---|---|
| Knife-straight seam in the near rim of the disk | Fine detail was dropped once a ray had crossed the midplane, counted per integration step, so the step boundary showed. Now it depends on the angle swept around the hole, which is continuous |
| Vapour ends on flat planes and greys the shadow | Density was not zero at its box. Bigger box, feathered walls, thin close to the lens |
| A ruled line in the star field at 64 s | Star brightness changed where camera motion passed 0.7 pixels and the code took another path. Star cells too small to resolve now melt into their mean glow, which also cured the salt look |
| Fishnet and leopard spots in the gas | Ridged noise forms closed cells. Replaced by smooth noise stretched 20 to 30 times along the flow |
| Near gas is an out-of-focus cloud with sandy speckle | A grazing ray averaged the detail over a long path. The finest layers are now read where the ray meets the bright layer and filtered by its slant; three times the samples along the ray, which cost almost nothing |
| Dotted inner ring | 32 extra samples per pixel in its ribbon instead of 12 |
| "Polished wood": brown against white | Colour now follows brightness more steeply on a cooler base: crimson, orange, gold, white |
| Ignition rushed, in shards | A thread of light at the inner edge, spreading outward for 2.4 s |
| The wipe opens on the same shot; the run does not run | The camera leaves the moon already racing over the rim, lower and with a wider lens |
| The spin payoff is thrown away | Lock held for a second at 0.998, then two seconds on the whole D-shaped shadow |
| We never enter the shadow | It now fills the frame at 61 s before the turn |
| The sky burns out before it vanishes | Disk dims and exposure rides the blue shift, so stars and galaxy hold until 71 s |
| Readout off centre, dust too bright, tail like a torch | Moved, down a stop, warmer and torn into strands |

The score had lost its accent on the moon when the cut was re-timed; a test said
so. The mix now sinks as the moon covers the lens and opens with it.
