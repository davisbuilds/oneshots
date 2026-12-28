I read all 20 images. Consecutive strip frames are about 0.5 s apart, so I can't judge easing, flicker or temporal noise. Positions in crops are (x, y) pixels from the top left of the crop.

## 1. Transitions

**Strip 1, star to nebula: 6/10**
- It is one motivated idea: pull back from the surface until the star is a point inside a larger structure. Frames 1-3 work.
- **Main stumble, frames 4→5.** A large cream disc becomes a tiny blue-white dot, and the nebula arrives around it almost fully formed. It reads as a dissolve between two assets.
- The star goes from textured orange (3) to blank cream (4) to blue-white (5), then swaps its disc for a diffraction cross (6).
- In frame 5 the trail passes above the star and starts to its left, so the photon no longer appears to come from it.
- In frame 4 the limb has coarse, thorn-like spikes.

**Strip 2, nebula to lens: 5/10**
- The pull-back is continuous, but the lens has no motivation. It slides in from the right while the photon points elsewhere.
- **Main stumble, frames 3→4.** A galaxy larger than the nebula appears at frame right in half a second.
- In frames 3-5 the nebula is squarish with a near-vertical left side. It looks like the box containing the volume.
- From frame 5 the photon sits on the nebula's central star, and by 6-8 I cannot separate them. The film loses its protagonist.

**Strip 3, lens to comet: 5/10**
- Frames 1-3 are the best storytelling in the set: the path bends, the camera follows, the ring breaks into arcs.
- Frames 4-6 are about a second of near-black with a line across it.
- **Main stumble, frames 6→7.** The comet appears complete with both tails. The trail changes from long and bright to short and thin, and its angle jumps.
- A faint line extends ahead of the photon in frames 1-6. If it is a flare, it looks like a pre-drawn route.

**Strip 4, comet to Earth: 4/10**
- This is the weakest transition, and it reads as a cut. **Main stumble, frames 2→3.** Dense streaks vanish and a huge Sun and a small Earth are suddenly there.
- The fat, round-ended capsule at the bottom of frame 2 looks like a sprite.
- Frames 3-8 are a clean push-in. The Sun holds its size while Earth grows, which is right.
- The photon's head points up and left, away from Earth, so nothing says it is about to arrive.

**Strip 5, clouds to desk: 6/10**
- The window is a lovely idea, and frames 5-7 are a real camera move.
- **Main stumble, frames 4→5.** The window frame appears while we are still level with the clouds. There is no descent, so the room seems to float at cloud height.
- I cannot find the photon in frame 4, and it is barely visible in 7 and 8.
- Frame 8 ends on shutters, not the desk, so I cannot judge the final join.

## 2. Crops

| Crop | Score | Does it convince? | Artefacts |
|---|---|---|---|
| 01 plasma | 7.5 | Yes, as luminous gas with depth. Slightly silky, more smoke than plasma. | Possible fine woven pattern at upper left (0-200, 80-200). Check for dither or upscaling. |
| 02 photosphere | 5.5 | Partly. The cells read as cracked mud or leaf litter. | Knife-edge limb. Reddish horizontal dashes in the haze (800-1200, 250-400). Trail starts in mid-air. |
| 03 nebula | 8 | Yes. The lit rim against brown dust is excellent. | Combed, liquid striations (100-400, 370-470). Generally soft. |
| 04 ring | 8 | Yes, the signature image. | Pinched knots on the ring (965, 380) and (760, 605). Pale arcs crossing it near (650, 20), (300, 340), (890, 375) and (640, 680), apparently the star's diffraction spikes being lensed. |
| 05 tails | 4.5 | Nucleus yes, tails no. They are blurred horizontal bands with no filaments. | Tails barely connect to the nucleus. Translucent capsule at (885-1000, 545-580). |
| 06 nucleus | 7.5 | Yes. Hard side light and a believable two-lobed shape. | Stringy, dripping displacement on the lower edge (560-620, 570). Hole-like patches near (430, 125). No grain visible at the kink (1015, 288). |
| 07 limb | 5 | The blue limb does, the planet does not. Clouds are uniform orange flecks with no weather systems. | Sun glint is a soft rectangle with a flat top (y≈467), with a detached sliver above it. |
| 08 clouds | 8 | Yes. Silver linings and sea glitter are strong. | Crusty, speckled fringes (840-970, 390-540). The left column ends in a smooth bulb (350-490, 430-620). |
| 09 prism | 6.5 | Glass interior yes, edges no. | Beaded stair-stepping on the top front edge and left corner (320, 190). Blocky spectrum on the wood. Weak contact shadow, so it floats slightly. |
| 10 notebook | 6 | The spectrum does. The page is grey and the "handwriting" is a typeface. | The dashed path strikes through "comet" and its scale. Exponents are barely legible. Curtain-like vertical streaks in the spectrum. |
| 11 ending | 7 | Handsome composition, good title placement. | Isolated purple patch at the right edge (1900, 510). Stepped notch where the spectrum leaves the page (1825, 580). |

## 3. Interface: 6.5/10

**Works:** the title, equation, values and controls sit in a clear order. The single gold accent is disciplined, and the scale timeline is the best interface idea here.

**Looks broken**
- hud-42: the diagram label prints as raw "θ_E" and collides with the lines. "lens" sits far below the lens.
- hud-82: "e^−τ(λ)" shows a raw caret.
- hud-25: "τ 0.06" collides with the circle outline.
- hud-97: the help text runs over the notebook's β equation, and the right panel sits on the page heading.

**Hierarchy and wording**
- The help line says "Space: pause" when the film is already paused.
- "Still, 43 samples" is developer information.
- "Sound off" could be a state or an action.
- "Sun elevation below camera" is baffling.
- Diagram captions and axis labels are too small and too dim.
- Asymmetry g and lens mass each appear on both sides of the screen.
- Prism rotation reads 0.0° with its slider two-thirds filled. A control with a zero point should fill from zero.

## 4. What to fix

**Defects, worst first**
1. **The photon is missing from the ending.** I cannot identify it in crop-09, crop-10, frame-11 or hud-97. Follow the spark into the glass, let it leave as a single blue-green ray, and land it on the page at 500.7 nm as the last event.
2. **Comet to Earth is a cut.** Bring the Sun into view before the comet leaves, grow Earth from a point, fade the streaks over at least a second, and aim the photon at the limb.
3. **The photon gets lost mid-film**, in strip 2 (5-8), strip 5 (4, 7, 8) and on the ring in crop-04. Reserve a clear zone around it, dim whatever is behind it, and keep a minimum trail length and brightness.
4. **The star changes identity in strip 1.** Make it blue-white from the surface onward, and crossfade disc to glare by apparent size.
5. **The comet pops in and its tails are blurs.** Start it as a faint smudge by strip 3 frame 4. Give the ion tail fine rays and the dust tail curved streaks, both rooted in the coma.
6. **The nebula shows its box.** Erode the density with noise well inside the volume boundary.
7. **Earth's cloud cover and glint.** Add large-scale weather structure and gaps, and replace the flat-topped glint with a tapering one.
8. **The scattering event has no visible cause.** Put a glinting ice grain at the kink in crop-06.
9. **Interface collisions and raw markup**, as listed above. Put a solid backing behind the panels and help line.
10. **Prism edge aliasing, ring knots and the stray purple patch.** Supersample the glass silhouette, exclude diffraction spikes from the lensed scene, and continue the full spectrum past the book or end it cleanly.

**Matters of taste**
- I would use real handwriting in the notebook and warmer, brighter paper.
- I would shrink the four-pointed flare on the Sun.
- I would shorten the black stretch in strip 3.
- The wood grain is large relative to the prism.
- The chapter title crossing the prism's base in crop-09 bothers me, but it is readable.

## 5. Physical errors

**Astronomer**
- An orange, Sun-like star cannot power this nebula. Strong [O III] needs a hot O-type star.
- Light in a stellar core is X-ray, and it is absorbed and re-emitted countless times on the way out. "One photon" from the core is a poetic licence worth admitting.
- Diffraction spikes form in the camera, so gravity should not bend them.
- An 8.59° Einstein radius with a 10²⁰ m field implies, by my rough estimate, a few times 10¹⁴ solar masses. That is a galaxy cluster's mass in one black hole. "1.00 × reference" hides this.
- Stars are visible beside an unobscured Sun. This is a common film convention, but still wrong for one exposure.

**Atmospheric physicist**
- In hud-82 the Sun's disc is about 2° across, judged against its stated 6.9° elevation. The real figure is 0.53°, though bloom may account for some of the excess.
- In strip 5 the photon seems to turn in clear air just off the cloud edge (frame 2). Depth is ambiguous in a still, but the turn should clearly happen inside cloud.

**Optician**
- One 500.7 nm photon cannot make a rainbow. The spectrum belongs to the sunbeam, and the film should separate the two.
- The prism panel is headed 500.7 nm, but its deviations are for another wavelength. N-SF11 has n≈1.802 there, giving a minimum deviation near 68.6°, not 67.5°. The displayed value fits roughly 535-540 nm.
- Fresnel transmission of 71% looks like polarisations averaged at each surface. Carrying them separately through both gives about 73%.
- 500.7 nm is labelled "green" beside a turquoise swatch. "Blue-green" would settle it.

**Numbers:** the end title spans 10²⁰ to 10⁻² m, which is 22 orders of magnitude. Your brief says about 18.

## 6. What must not be lost

- **The central device:** one spark, one trail, turning only when something acts on it. The bend past the lens explains itself without a caption.
- **The Einstein ring:** its image positions and magnification agree with the stated offset, and the dark disc is about the right size for the ring.
- **The nebula's colour order,** teal inside and red outside, which is correct as well as beautiful.
- **The comet's lighting logic:** sunward jets, tails pointing away, a green coma, hard side light.
- **The backlit clouds and sea glitter,** the most photographic images in the film.
- **The spectrum crossing the notebook,** with violet correctly bent most, and the page recapping the journey.
- **The scale timeline** and the restrained typography.

**Overall:** the individual worlds are stronger than the joins between them. Fix the ending and the comet-to-Earth transition first.
