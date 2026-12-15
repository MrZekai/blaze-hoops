# Blaze Hoops · Brooklyn Underground

Playable local 1v1 build for a WebGL 2 browser. The standalone HTML includes Three.js, scene assets, both players, controls and game code. Download the file and open it directly in a modern browser. Landscape is recommended. File-based save support depends on browser policy. Reopening the same file at the same path in the same browser gives the best chance of retaining progress. A blocked or unreadable local store starts a clearly marked temporary session.

![Shot timing during actual WebGL play](evidence/shot.jpg)

## Controls

| Touch | Keyboard | Action |
|---|---|---|
| Left pad | WASD or arrows | Move relative to the camera. Dribble on possession. |
| Hold Shoot, release in green | Space | Timed jump shot. Distance, release, cover and collisions matter. |
| Cross | C | Change hands with a short burst. Attempt a steal on defense. |
| Finish | X | Moving dunk near the rim, standing two-hand finish at short range, layup inside 3.1 m or quick pull-up further away. |
| Block or Board | Space | Jump to challenge. Move to the loose ball to secure the rebound. |
| Pause | Escape | Freeze the match. Leaving a round restarts that match on resume. |

Quick play starts a single match. Brooklyn Crown has seven labelled CPU rivals and three rounds. Completed matches are saved. An unfinished possession is not saved. A loss eliminates the local player. The test reward interface and ad callbacks are not exposed. The weekly record counts points from completed Hard tournaments on this device. No connected leaderboard, ads, accounts or real money.

The match ends at 11 or more points or after 180 active seconds. A tie goes to sudden death. Score before the 12-second possession clock expires. Makes are worth one inside the arc and two outside. The third consecutive make ignites the streak. Subsequent makes count double until a miss, loss of possession or opponent basket.

## Integration

Parent V2 commit `575050f4cc1b59951e274ab1540ae773894e7d33` includes the approved scene `0a7fce5092087b4e18655954f15276682611854e`. All integration files are additions under this directory. The environment and V2 source remain intact.

* `duel.mjs` advances the live venue at 120 Hz, converts active steps to integer milliseconds and feeds MatchManager. A legal target-hoop G1R passage for the current ball ID is the only shotMade path. Base points use G1R takeoff position, mapped from 2/3 to 1/2. A defensive rebound sends shotMissed then turnover. A made basket already transfers possession. Stoppages are excluded. Both sides use the same release, speed, contact and shot physics. V2 OpponentBrain consumes visible observations and supplies timed intents. No accuracy or speed multiplier depends on difficulty.
* `athletes.mjs` drives two P01 skeletal instances with individual kit and hair treatment, existing Jumpshot and OneHandDunk animation data, procedural footwork and two-link IK. A near-rim reach test supplies a short hinge torque. The ball follows a kinematic gather and enters free flight on release. The dribble uses a controlled horizontal target with physical vertical floor impulses. Bodies and hands use simplified contacts. This is not a full grip, cloth or articulated body solver.
* `camera.mjs` adapts the environment follow camera for screen-relative input, high shots, defensive shifts and close finishes. `audio.mjs` synthesizes impacts, footsteps and reactions on demand with Web Audio. No sampled tracks.
* `career.mjs` uses V2 profile receipts, saved tournament snapshots and local ranking. CPU-only fixtures run the same Duel and G1R score sensor without rendered cloth or GPU work. They resolve synchronously, so round changes can briefly stall. V2 continues are declined. Login and quest credits come from the V2 profile. `main.mjs` owns the host, touch and keyboard controls, menus, pause, cosmetic selection and match summary.

## Build and verification

Run from the root of a checkout with the project assets present. Python 3.11 and Node 22 were used. Only browser QA needs Playwright and Chromium. Set PLAYWRIGHT_MODULE and PLAYWRIGHT_CHROMIUM_EXECUTABLE for nonstandard installations.

```sh
node Arcade2/gameplay-systems/run-tests.mjs
node --test Arcade2/gameplay-integration/duel.test.mjs Arcade2/gameplay-integration/career.test.mjs
python Arcade2/gameplay-integration/build.py Blaze_Hoops_Brooklyn.html
node Arcade2/gameplay-integration/qa-live.cjs Blaze_Hoops_Brooklyn.html
```

The V2 suite passed 74/74 before integration. Its 3,000 policy matches and 6,000 decisions are isolated simulations. The [13 additional tests](evidence/integration.tap) passed, including a complete seven-match physical bracket, reload, failed-write recovery, timeouts and replay validation.

The [browser run](evidence/live.json) loaded the built modules, actual Brooklyn venue, actors, camera, nets and HUD in Chromium with software WebGL. QA appended a probe to an in-memory copy, drove artificial movement and key inputs and batched fixed steps between six or seven sampled frames per match. Neither scores nor winners were injected. Results describe this specific run only.

| Difficulty | Final | Local makes / attempts | CPU makes / attempts | Physical scores / score changes |
|---|---|---|---|---|
| Easy | 11–1 | 10 / 19 | 1 / 5 | 11 / 11 |
| Medium | 11–5 | 8 / 14 | 3 / 6 | 11 / 11 |
| Hard | 12–8 | 7 / 11 | 8 / 10 | 15 / 15 |

All three final scores matched the displayed scoreboard and saved receipts. Separate checks on the unmodified offline HTML at 820 × 390 used concurrent simulated touch, input cancellation, rotation while paused, Hard cup entry and reload. The accompanying short WebGL recording uses scripted movement, crossover and finish inputs, rendered at fixed intervals and encoded without audio. Its playback rate does not measure phone performance.

## Release assessment

Ready for local playtesting. No Android device FPS, human difficulty balance, store release or anti-cheat validation is claimed. Both players share the P01 base and some poses can still clip, particularly hands, shoes and overlapping defenders. Crowd repeats, defensive camera transitions and close contact need on-device review. The match tests sample automation, including very frequent action attempts. Do not extrapolate a human win rate from them. Initial device target is stable 30 FPS, with 60 a later goal.

[Inherited source and licensing notes](../environment/SOURCES.md) · [Three.js notice](../environment/vendor/LICENSE) · [V2 contract](../gameplay-systems/INTEGRATION.md)

