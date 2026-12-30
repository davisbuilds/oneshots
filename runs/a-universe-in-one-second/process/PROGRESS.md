# Following the tick

I reconstructed this account from the production log, render checks and retained frames. Times are UTC unless noted. The sessions spanned December 12–14, 2026. There was no continuous build timer.

## Production time

I estimate **284 minutes** across three sessions. The transcript establishes the order of the revisions. I used the creation times of the first saved concept image and the two revision directories for starts, and the final write time of each delivery checksum file for ends.

| Session | Start UTC | End UTC | Duration |
| --- | --- | --- | --- |
| First concept through v02 | Dec 12 14:17:36 | Dec 12 18:03:02 | 3 h 45 m 26 s |
| ASTRA revision, v03 | Dec 14 02:11:59 | Dec 14 02:27:11 | 15 m 12 s |
| The Loose Tick, v04 | Dec 14 15:54:47 | Dec 14 16:38:03 | 43 m 16 s |

The full span was about 50 hours 20 minutes. The manifest sums the three windows, including rendering, review and any short pauses within each. It excludes the two gaps between revisions, the later repository import and download support. The initial conversation and work before the first saved image have no reliable start time. A clean rebuild would have its own duration.

## December 12 · Finding the scale

I started with a fixed budget of 18 seconds of watch, 12 seconds of crystal, 50 seconds of space and 10 seconds back home. Two studies answered different questions. Could I get the camera under the dial? Could a spiral fill the sky and still feel distant? The twenty-second opening study had bright flashes around the cut points. The thirteen-second horizon study held its ground better once the camera stopped moving.

At 16:39 I had a 35-second passage from the crystal to the horizon. By 17:13 I could watch a whole cut. The native watch render finished at 17:29 and the first native encode at 17:35. Looking at the joins exposed a hard line around a defocused foreground setting and a grid across the tiny reflection on the glass. I spread the defocus weights beyond the silhouette and sampled the reflection using the local slope of the groove. I reused the unaffected composites. The second encode finished at 17:58 and its checks at 18:00.

![The galaxy's companion draws out a bridge](../preview/1440.webp)

## December 13 · ASTRA, New York local date

The watch began as a script building an empty Blender scene. I changed the lettering from SIDERA to ASTRA and compared the exported geometry. One of 1,275 records changed. I added the requested credit and made a smaller streaming copy after the first links proved unreliable. I also tested three Cycles stills with revised lighting. Those were studies. The finished motion uses the custom CPU renderer.

![The dial in the final cut](../preview/80.webp)

## December 14 · The Loose Tick

The feedback on the third cut was that the transitions felt abrupt and the journey too ethereal. I gave the glint on the hand somewhere to go. Its position drives the camera, the light on the metal and the little answering notes.

**Around 16:00** I had a new flight path through the watch. When a gear crossed the line of sight at frames 152–153, I let it hide the spark. The blue spring gave me a turning point. The camera could roll around it and leave on a tangent.

[Gear occlusion](snapshots/behind.webp) · [Spring traversal](snapshots/spring.webp)

![The blue spring](../preview/294.webp)

**By 16:13** I had a new mix. I tied twelve little phrases to individual sites in the lattice and made the last red site wait. The music falls away, the site answers at frame 707 and it fills the screen at frame 720. The earlier five parts now share the mix with plucked strings, tuned metal, reeds and passing sounds.

![A wave lights up the lattice](../preview/594.webp)
![The last red site becomes a star](../preview/720.webp)

**Around 16:20** I checked the [ignition](snapshots/ignition.webp) and the [ring pass](snapshots/flight.webp). The boulder crossing the lens near frame 960 hides the change to the horizon. I left the wide galaxy shot quiet. At the end the great filament narrows to a [scratch on the glass](snapshots/trail.webp).

![Skipping through the rocks](../preview/940.webp)
![The galaxy receding into the web](../preview/1711.webp)
![The light back on the hand](../preview/2031.webp)

**At 16:32** I found a nearly 24-pixel jump at the [ruby crossing](snapshots/ruby.webp). I matched the projected positions, eased the particle trail back in and encoded that section again. The [change between adjacent frames](Transitions-v04.json) at the six old watch edits fell from 3.2–22.6 times the local median to 0.93–1.05 times. That helped locate discontinuities. I also watched the transitions with sound.

**By 16:38** the [master decode](Universe-v04-playback.json) and [132 frame comparisons](Universe-v04-verify.json) had passed. The lowest luma PSNR was 44.06 dB. The five ticks and the delayed note had zero measured sample offset in both channels. The mix measured −16.7 LUFS and −3.5 dBTP. Two browser runs reported eight and two dropped display frames respectively. The second ran through without stalling. Both MP4 files contain all 2,160 frames.

## Repository import

I separated the final render path from the earlier experiments and moved intermediate data into the ignored build directory. The stills and three silent motion excerpts in the README come from the delivered master. The contact sheets are production reviews at reduced resolution. I regenerated the full nine-part score and matched the WAV by SHA-256. I checked the watch, lattice and planet plates at frames 294, 594 and 871 against their production hashes. The planet pass used the existing nebula background. I sampled the later composites with the original simulation caches and ran the delivery checks on both MP4s. A clean full-length rerender remains untested.

I rebuilt the Blender scene from the construction scripts and ran the [layout check](Layout-2160.json) at every frame. The hand moved six degrees in five steps. The exported geometry and all 600 motion records matched the original byte for byte. I rendered the galaxy rise at film frame 1224 and the reflected sky at 1948 and measured zero pixel difference against the corresponding plates. I also regenerated the final 72-frame title segment and matched its encoded bytes. Running the source comparison again with cached plates reproduced the 44.06 dB minimum and zero offsets across both channels.
