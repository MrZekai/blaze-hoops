# Brooklyn player build V5

One basket on the V4 half court. The environment and its original branch are unchanged. This branch is a test build for visual and movement review.

Build an offline file with `python Arcade2/gameplay-integration/build.py Blaze_Hoops_V5.html`. Run `node Arcade2/gameplay-systems/run-tests.mjs` and `node --test Arcade2/gameplay-integration/*.test.mjs`. The Android wrapper is debug signed and has its own package name to avoid replacing an earlier installation. No device performance or store approval is implied.

## Player assets

- [MPFB](https://github.com/makehumancommunity/mpfb2) 2.0.17 base, exported through Blender with bake.py. See bake.json for skeleton and clip data. The game ships the model with original runtime kit and individual player variations.
- [MakeHuman system assets](https://static.makehumancommunity.org/assets/assetpacks/makehuman_system_assets.html), CC0 data. The skin maps in this folder are WebP conversions of young_darkskinned_male_diffuse.png and young_lightskinned_male_diffuse.png from the [CC0 pack](https://files.makehumancommunity.org/asset_packs/makehuman_system_assets/makehuman_system_assets_cc0.zip). Archive SHA-256 b542127a8e25547c7c29c19f2d1d2adb9a664c80396ecd694095dbc8028a0107.
- [CMU Motion Capture Database](https://mocap.cs.cmu.edu/), [Bruce Hahne BVH conversions](https://github.com/una-dinosauria/cmu-mocap/tree/09a07f54f3bbb58797325f009282d0b2048a2871). Retargeted game motions. Do not resell the motion data on its own. The data used in this project was obtained from mocap.cs.cmu.edu. The database was created with funding from NSF EIA-0196217.

The runtime samples dribbling, crossover, shuffle, braking, jump shot, layup and run/jump motion. Finishes, blocks and catches use procedural joint targets and contact timing on top of the recorded movement. Scoring still uses the simulated ball. The 53-bone base body has 26,756 triangles before clothes, accessories and hair. Faces lack animated expressions. Extreme arm angles and contact poses can still expose intersections. Android device acceptance remains open.
