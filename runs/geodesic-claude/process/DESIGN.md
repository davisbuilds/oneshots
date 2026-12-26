# Design and storyboard

Written at the start of the run, before the renderer existed. Where the result
ended up different, the log says so.

## One engine, two artifacts

`index.html` holds the whole engine. The film is not a separate renderer: the
film tool opens the same page, stops its clock, asks for frame *i*, and reads
the canvas back. A timeline module maps film time to a complete description of
the shot (camera, spin, disk, exposure), and the observatory edits that same
description by hand.

## Coordinates and optics

- Units G = c = M = 1. Spin `a*` from 0 to 0.998.
- Rays are integrated backwards from the camera in Mino time with `u = 1/r` and
  a unit vector `n` on the sphere. In these variables the separated Kerr
  equations are polynomial. There is no pole to guard and `r = r₊` is an
  ordinary point. One RKN4 step costs about as much as a texture lookup.
- The camera is a real observer. Its frame is built from the free-fall (Doran)
  tetrad, which is regular through the horizon, then boosted. Aberration,
  Doppler shift and gravitational blue shift all follow from one Lorentz
  matrix, so there is no separate "plunge effect".
- Colour comes from one frequency ratio `g` per sample. A blackbody seen
  through redshift `g` is a blackbody at `gT`, so disk colour is a Planck lookup
  at `gT` and brightness is `(gT)⁴`.

## Shader passes

1. **Bake** (once): tileable 3-D turbulence volume, galaxy cube map.
2. **Foreground** (Three.js): moon, debris, tail, light rays into an HDR target
   with distance, placed on the direction of the null geodesic that joins the
   camera to the object.
3. **Geodesic**: constants of motion per pixel, march, volumetric disk along the
   curved ray, foreground inserted at its distance, sky at the exit direction.
4. **Accumulate**: jittered sub-frames (anti-aliasing, motion blur, noise).
5. **Bloom**: progressive down/up chain; tight core and wide veil.
6. **Finish**: exposure, lens, ACES, grain and dither, title lettering.

## Film: 84 s, 1920 × 804, 30 fps

| Time | Act | Picture | Sound |
| --- | --- | --- | --- |
| 0–6 | I | A dense galactic core. Something with no light of its own slides in, and the core folds into a complete ring around it. | Air, then a sub drop as the ring closes |
| 6–12 | I | The title is part of the sky and is lensed with it. | One glass chord |
| 12–20 | I | Starvation ends: the disk heats from nothing through deep red to white. | Low brass enters |
| 20–32 | II | The broken moon, backlit, crosses close to the lens. Its tail follows. | Pulse at the orbital beat |
| 32–42 | II | Bank down to the disk plane and fly along it, approaching side blue-white, receding side crimson. | Drive |
| 42–54 | III | Up over the pole. Spin runs 0 → 0.998 and the hole in the disk closes from 6 M to 1.24 M. | Harmony climbs with the spin |
| 54–64 | III | Down to a low, close pass: D-shaped shadow, folded disk, photon ring. | Full chord on the skim |
| 64–77 | IV | The descent. Braked hard against the fall, the observer sees the sky gather overhead into a shrinking blue-white disk. | Riser, everything narrows |
| 77–84 | IV | Black. Title card. | Silence, one low tail |

## Object

An icy shepherd moon, fractured along its tidal axis, on the circular
equatorial geodesic at r = 22 M just outside the disk. Convex pieces of a
Voronoi solid, so the cracks are real gaps that light can pass through.

## Known risks

- No GPU here. Everything runs on a software rasteriser on four CPU cores, so
  the film must be affordable per frame and desktop performance cannot be
  measured in this container.
- `file://` blocks module imports, so the page must be one classic script.
