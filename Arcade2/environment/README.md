# Blaze Hoops · Four Courts

[![Four stills from the actual WebGL viewer](evidence/four-courts.jpg)](evidence/four-courts.jpg)

The deliverable is an interactive environment viewer and a host library. The court picker, reverse view, test projectile, loading fixture and P01 framing poses are intentionally separate from competitive play.

## Opening the viewer

Open the supplied Blaze_Hoops_Worlds.html in a WebGL 2 browser. The file embeds all code and maps. Landscape orientation works best. No account or HTTP requests are needed. The index.html in this source directory is the template. The complete HTML is also in the handoff ZIP.

| Input | Effect |
|---|---|
| Court menu or 1–4 | Swap the environment, reset the camera |
| Follow or C | Cycle through Follow, Orbit, Rim, Aerial, Sideline and Finish |
| Drag / mouse wheel | Look around / adjust field of view |
| Tap the ground | Move the framing subjects to inspect a position |
| Reverse or R | Switch the direction of attack |
| Players | Hide or reveal the two P01 pose variants |
| Ball test or Space | Release a diagnostic G1R projectile towards the selected goal |
| Rim load | Apply a short controlled torque pulse to the active hinge |
| Corner icon or H | Hide the controls. Tap to restore |

## Asset locations

| ID | Stage | Dedicated files in art/ | 3D features |
|---|---|---|---|
| 0 | Brooklyn Underground | river.webp, brick.webp, paint.webp, wild.webp | Multi-sided tenements, AC units, escape landings, bridge arches and cables, park lights, mesh fencing, adjoining practice area |
| 1 | Sunset Coast | shore.webp | Ribbed palms and curved fronds, seafront rails, observation hut, flags, stepped seating, shade canopy |
| 2 | Neon District | neon.webp, shop.webp, towers.webp, wild.webp | Layered office buildings, illuminated storefront bays, overhead walkway, signage, cherry blossom canopies |
| 3 | Skyline Rooftop | roof.webp, towers.webp | Roof deck, curtain walls, translucent perimeter, illuminated lounge, planters and four light poles |

All courts share courtside.glb, botany.webp, diff.webp, nor_gl.webp and procedural line/cloth/sign maps. The secondary Blender library is ../brooklyn/art/forge.glb. Only Brooklyn places those historic fittings. The stand-ins and baked crowd come from ../assets/P01.glb. The simulations are imported directly from ../g1r/world.mjs, physics.mjs and net.mjs. See [asset provenance](SOURCES.md) and [host integration](INTEGRATION.md).

## Rebuilding from the repository root

Python 3 with its standard library is sufficient for the first two commands. The dependency files are checked in. Blender 4.5.3 is only needed to edit or regenerate the two shared mesh libraries. For the optional evidence tools use a local Playwright installation with Chromium. PLAYWRIGHT_MODULE and CHROMIUM_BIN can specify existing installations.

```sh
python Arcade2/environment/pack.py Blaze_Hoops_Worlds.html
python Arcade2/environment/stage.py runtime
node Arcade2/environment/check-runtime.cjs runtime Blaze_Hoops_Worlds.html
node Arcade2/environment/capture.cjs Blaze_Hoops_Worlds.html review
node Arcade2/environment/capture.cjs Blaze_Hoops_Worlds.html frames --movie
ffmpeg -framerate 24 -i frames/%04d.jpg -c:v libx264 -preset fast -crf 16 -pix_fmt yuv420p -movflags +faststart Blaze_Hoops_Tour.mp4
node Arcade2/environment/export.cjs Blaze_Hoops_Worlds.html worlds
```

The movie is an offline sequence of 288 WebGL views. The export rate is unrelated to device throughput. Use a fresh frames folder for each new build. The GLB files are static inspection copies for art tools. The dynamic scene, projected reflections, sprites, camera, contact solver and loaded hinge come from the runtime.

## Evidence

- [Renderer counters, pose and hinge test](evidence/observations.json)
- [Staged runtime checks for both directions](evidence/runtime.json)
- [Stock G1R cloth fixtures](evidence/ropes.json)
- [Content digests](assets.sha256)
- [Three.js MIT notice](vendor/LICENSE)

30 FPS sustained on a representative device is the initial target after gameplay integration. A later pass may target 60. No phone performance is asserted.

