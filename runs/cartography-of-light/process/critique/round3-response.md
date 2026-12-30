I read everything whose name was given or could be worked out: both contact sheets, all five strips, both HUD stills, the README, `verification.txt`, all physics files, both test files, `photon.js` and `director.js`.

**Limits of this review**
- I can't list a folder here, so I found the native frames by guessing times. I found nine: 5.5, 12.4, 24.6, 42.4, 58.6, 73.4, 82.8, 93.2 and 102.2. **Any other native frames are unreviewed.**
- I saw no motion, heard no sound and ran no code. Comments on rhythm come from evenly spaced stills.

**Verdict:** the images are strong and the core optics are mostly right. It isn't ready to release, mainly because the README claims more than the code and tests support. The scale readout is the most serious case.

## 1. The film as cinema

**Opening (0–14 s).** It starts in the material, with no preamble. The title at 3 s sits well in the frame.
- From about 5 to 10 s the plasma stops developing: same amber, same filament size, same density.
- Nothing shows that we are at a centimetre. Only a small, low-contrast caption says so.
- The path climbs from the bottom of frame in most stills, so it reads as guided lightning, not a random walk.

**Middle**
- **19–31 s:** the best sustained passage. The pillars gain depth and the star stays as an anchor.
- **39–43 s:** the ring is the visual climax. It is also where the hero disappears: at 42.4 s the photon is one more highlight on a bright ring.
- **50–56 s:** the biggest drop in attention. The frame is near black with purple murk, a line and a dot.
- **63–67 s:** the second drop. Grey-green haze flattens the nucleus into a silhouette.
- **69–77 s:** a handsome composition held too long. Sun, photon and limb barely change their relationship.
- **79–87 s:** recovers strongly. The glitter path gives the frame a spine.

**Composition.** From about 55 to 83 s the spark mostly sits right of centre with its trail running up and right. It starts to feel like a cursor laid over the picture. The code explains this: its position is keyed in screen coordinates.

**Colour.** Amber, teal and rust, gold on black, blue, cream, then amber again. The return to amber is well judged. The grey comet close-up is the one weak link.

**Ending.** The slit of light, the prism and the page are the right destination. The landing at 95.9 s is underplayed, because the point is tiny by the closing card. The page is also a dull grey beside the wood.

## 2. The five moves

| Move | Score | Weakest point |
|---|---|---|
| T1 Breakout, 14.5–18 s | 7 | About 15.7–16.4 s. The star is a flat white disc on black, with no limb darkening I can see. The page check reports mean 3 at 16.3 s. |
| T2 Veil, 32–35.5 s | 7 | About 32.4–33.2 s. The host galaxy arrives as brown fog, and small galaxies fade in over the nebula. |
| T3 Down the ray, 49.5–53 s | 5 | About 50.7–51.5 s. The lens has gone and the comet is only a dot, so the camera turns through nothing. |
| T4 Limb, 67–70.5 s | 7 | About 67–67.8 s. Earth looks like a hole cut in the haze, and the Sun's spikes switch on between two strip frames. |
| T5 Window, 85–88.5 s | 8 | About 87.3–88.5 s. The glint splits above and below the window rail, then the photon shows over solid shutters. |

T5 is the best idea because the world becomes a view from a room. T3 is the only one that feels like travel time.

## 3. Rendering artefacts
Positions are in pixels.

- **`frame-5.5`:** a fine woven dither pattern in the smooth plasma, around (360–800, 80–260).
- **`frame-12.4`:**
  - Granules look like cracked mud, with uniform cells and hard outlines, across the lower third.
  - The glow has horizontal banding on the right, around y 250–560. Its upper edge is abrupt, from about (0, 330) to (1920, 190).
  - The trail begins in mid-air at (1178, 425).
- **`frame-24.6`:** horizontal smearing in the left pillar (200–500, 480–560) and the right globule (1500–1800, 350–520). This could be motion blur.
- **`frame-42.4`:**
  - A small curl at (1307, 150) and a kink in the ring near (725, 600). `hud-42.webp` has a dark speck at (435, 600). These are probably the small sub-lenses, but they read as glitches.
  - The galaxy halo at (1024, 541) has a visible elliptical cut-off.
- **`frame-73.4`:** the Sun's core looks slightly square at (776, 215). Its spikes are tilted relative to the photon's.
- **`frame-82.8`:**
  - Crumbly cloud fragments at (1300, 530) and (1420, 505).
  - The large cloud at lower right is smooth and featureless.
  - The cloud base at (770, 730) has a hard, moulded edge.
- **`frame-93.2`:**
  - Stippled white edges on the prism, especially the left edge around x 320–380.
  - Ribbing in the sunbeam near (200–330, 250–350).
  - The chapter title runs over the prism's foot and the spectrum.
- **`frame-102.2`:** a small notch where the spectrum meets the right page edge, near (1865, 580).
- **`strip-4-limb`, third frame:** a stair-stepped edge on the nucleus. This may be strip scaling or sub-frame blur.
- **`contact-1`, 39 and 41 s:** the chapter III caption collides with a spiral galaxy.
- **`hud-97`:** the left panel covers most of the visible prism, which is the subject of that phase.

`frame-58.6` is clean.

## 4. The physics code

**What holds up.** I found no errors in the glass coefficients, CCM89 polynomials, Rayleigh and Mie coefficients, Kasten–Young airmass, parabolic comet orbit or geodesic equation. The HUD values for the ring, image positions, magnification, deviation and 72% transmission agree with my hand calculations.

**Errors**

1. **The scale is hand-drawn, not measured.** `return LOG_SCALE(t) + Math.log10(rig.zoom);`
   - At 42 s the readout says 10²⁰ m. `NEB_D` is about 25 units of `NEBULA_UNIT = 6.7e16`, so the camera is about 1.7 × 10¹⁸ m from the nebula, some 60 times less.
   - At the end it says 10⁻² m, but the frame holds a whole open notebook. If desk units are centimetres, the focus distance is about 60 cm.

2. **The scattering count contradicts the project's own law.** `scatteringCount = ... 3 * (radius / meanFreePath) ** 2`
   - ⟨r²⟩ = Nℓ² gives N ≈ (R/ℓ)². With exponential paths, mean escape from the centre is about R²/2ℓ².
   - The code is therefore 3 to 6 times too high, and `diffusionTime` inherits the error. Neither is tested.

3. **The black disc scales wrongly.** `shadow: 0.2 * thetaE`
   - A black hole's shadow is about 1.3 θ_E² in radians for a distant source.
   - 0.2 θ_E is right at the default ring size. It is wrong once the mass slider or lens distance changes.

4. **The side-view ray is not the ring's ray.** `BEAM = { impact: 1.0, ...` with length 0.225 bends 12.9°. The HUD gives 8.59° at the ring.

5. **The solar mass is slightly off.** `M_SUN = 1.98892e30` gives a GM 0.026% above `GM_SUN`. Use 1.98841e30.

**Tests that do not test what they claim**

- **Fresnel energy:** `near(f.R + f.T, 1, 1e-12)`, but the code returns `T: 1 - R`. It cannot fail.
- **Separate polarisations:** `assert.ok(r.throughput >= r.unpolarisedThroughput - 1e-12)` passes if the two are equal, which is exactly the bug it is named for.
- **β = 1:** `comet.propagate(back, 0, 10 * 86400, 10)` passes zero gravity by hand. It never runs a β = 1 grain through `grainPosition`.
- **Grain size:** `grainFromBeta(comet.betaFromGrain(0.7))` is a round trip. A wrong 0.57 would pass.
- **Journey scale:** the 10²⁰ test checks the hand-drawn `LOG_SCALE` against itself.
- **Rayleigh:** the refractive index is constant, so the cross-section ratio repeats the λ⁻⁴ assumption. With real dispersion it is about 4.5, not 4.35.
- **Near-white:** `< 1.35` allows a 35% channel imbalance. Equal-energy white in sRGB is about 1.33, so assert that value instead.
- **Geodesics:** a tolerance of `6e-3` hides the second-order term at b = 500 and 2000. About 1e-4 should be achievable.
- **Photon jumps:** the loop stops at `87.8 * 30` and ignores jumps before 12 s.
- **Photon in frame:** nothing checks 85.4–91.6 s, which includes the shutters.
- **Photon direction:** "one way" is tested only from 44 to 52 s.
- **Camera cuts:** the limit of 4.5° per frame permits 135° per second. Position and roll are not checked.

## 5. The README's honesty

**Claims the evidence does not support**

- **"The scale runs from 10⁻² m to 10²⁰ m"** rests on the hand-drawn curve. The heading also says 18 orders while the text says 22. Attributing 18 to the brief does not make it correct.
- **"⟨r²⟩ = N ℓ²"** is tested on a function that does not draw the film's path. The drawn path uses `trackedWalk`, which pins the ends, grows the steps and rescales each axis.
- **"Stays in the picture, never jumps and never runs backwards"** is true only of the tested intervals.
- **"Frames depend on time alone"** was tested on state, not on pixels.
- **The critique section** says critics had no code "except for the physics files in round 3". If this is round 3, that is false. I was also given the tests, `photon.js`, `director.js`, the README and the verification log.

**Licences it does not admit**

- **Galaxy size.** `4.4 / Math.max(nebR, 1)` makes the host galaxy about 4.4 nebula units in radius, roughly 30 light-years. That is thousands of times too small. "Distances are compressed" does not cover it.
- **The photon's identity breaks at the nebula.** A 500.7 nm [O III] photon is emitted by the gas. It cannot have flown straight from the star, yet the trail shows exactly that.
- **The path is art-directed.** Outside the lens and desk sections it follows screen-space keys.
- **The photon shows through wood.** `Math.max(0.3, ...)` keeps it at least 30% visible behind the shutters.
- **The optical depth profile is invented,** as an interpolation between two chosen mean free paths.
- **The lens has a black-hole shadow.** The README only calls it "a mass".

**Unfinished text.** There are three placeholders, not two: `ROUND_TABLE`, `PERFORMANCE` and `WALL_CLOCK`.

## 6. What must be fixed, worst first

**Defects**

1. **Scale.** Derive the readout from camera distance or field width in each world. Otherwise label it "illustrative" in the HUD and README. Correct "18" to "22".
2. **Critique statement.** List exactly what each round's critic received.
3. **Undeclared licences.** Add the six above to "Changed for the film".
4. **Empty tests.** Compare Fresnel transmission with independently calculated values. Require polarised throughput to match (T_s² + T_p²)/2 at minimum deviation. Run β = 1 through `grainPosition`. Check 0.57 against solar constants.
5. **Photon tests.** Extend them to the full film, or narrow the README's wording.
6. **Notebook map.** The route runs comet, landing point, air, prism, so the photon lands before it reaches the air. Redraw it as comet, air, prism, landing point.
7. **`scatteringCount` and `shadow`.** Use (R/ℓ)², or R²/2ℓ² for exponential paths, and `1.3 * thetaE ** 2`.
8. **Shutters.** Hide the photon behind the wood, or route it visibly through the slit.
9. **Captions III and VI.** Move them clear of the galaxy and the prism.
10. **Visible artefacts.** Start with the plasma dither, the prism's stippled edges and the corona's cut-off.
11. **Placeholders.** Fill all three.

**Taste**

1. Shorten 50–56 s by one to two seconds, or bring the comet's tails in by 50.5 s.
2. Dim the ring slightly around the photon at 41–43 s so the hero survives the climax.
3. Vary the photon's position and trail angle between 55 and 83 s.
4. Give the star limb darkening at 15.5–16.5 s.
5. Trim 69–77 s, and lift contrast on the nucleus at 63–67 s.
6. Brighten the page and hold the landing point larger for a second.
7. Change the closing line to "from 10⁻² metres to 10²⁰ and back".

## 7. What must not be lost

- The unbroken journey, and the return from amber plasma to amber desk.
- The nebula from 23 to 31 s, with its star held behind the photon.
- The ring at 42.4 s, including the small inverted images inside it.
- The two tails at 58.6 s: clear, graphic and physically legible.
- The glitter path between the clouds, and the window arriving around it.
- The prism trace, with its skew-ray index and separate polarisations. It is the most rigorous part of the work.
- The single blue-green point in the full spectrum. It is the right last image.
- The README's habit of admitting what is invented. Finish that job and it becomes a real strength.
