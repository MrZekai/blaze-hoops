# Blaze Hoops V4 — Game feel + half court

Base: `5418339b711799c859e353fd28a64f758ddcd9ba` (branch `v0.2/gameplay-v3`). Branch: `v0.2/gameplay-v4`.
Protected paths are unchanged: `Arcade2/environment`, `Arcade2/assets`, `Arcade2/g1r`, `Arcade2/brooklyn`, `athletes.mjs`, `camera.mjs`. No new art, 3D animation, audio files, paid services or third-party material. All in-game text is English.

All tuning is in `Arcade2/gameplay-systems/v4-config.mjs` (`V4`). It holds decision and timing values only. Nothing in it changes physics, speed, reach or scoring by difficulty, rival profile or ads.

## New events

Events come from `Duel` through the `emit` callback.

| Event | Fields | When |
|---|---|---|
| `ShotContext` | `player, state:'open'|'contested', pressure (0–1), distance, greenWidth (s), greenStart, greenEnd, contestJump` | When a jump-shot hold starts. Re-sent during the hold whenever the state flips or the green width changes by more than 8 ms. The HUD meter draws the green from it, so pressure is visible **before** release. |
| `PumpFake` | `player, heldMs, recoverMs:250` | A shot press released within 0.20 s. The ball stays in hand. The player is free 0.25 s later. |
| `StealWindup` | `player, target, windupMs:280, activeMs:90` | A steal attempt starts. Counters: crossover (immune while `cross>0`), or keeping the ball on the far side of the body (shield). |
| `ReboundTarget` | `shotId, reason:'miss'|'bounce', x, z, timeMs` | On a miss, and again after every rim or board bounce of the loose ball. The point comes from running a copy of the physical ball forward until it falls to 1.9 m. |
| `BoxOut` | `player, opponent, shotId` | Once per shot, when a player stands within 0.9 m of the line between the drop point and the rival (and within 1.15 m of the rival). The rival is pushed back 1.4 m/s. |
| `BlockImpact` | `player, shooter, position, hitstopMs:80` | Every block, together with the existing `Block`. `main.mjs` freezes the simulation for 80 ms of real time. |
| `HalfCourtCameraHint` | `mode:'check'|'clear'|'live', hoop, attacker, defender, checkSpot` | Half court only. Intended for Astra's camera work (camera.mjs is protected). |
| `BufferedInput` / `BufferExpired` | `button, delayMs` | A press made during a lock was applied (≤150 ms later) or dropped. |
| `Decision` | adds `profile` | Telemetry. |
| `Release` | adds `contested, contestJump, green, timingErrorMs` | Telemetry and HUD. |

MatchManager accepts `turnover{player, eventId, clear:true}` (street rules only). It switches possession and requires the new holder to clear. Duel sends it for steals in half court. It is stored in history, so `validateResult` replays it. Old records without the flag replay unchanged.

## A. Inputs and locks

| | V3 | V4 |
|---|---|---|
| Press during a lock, cooldown or dead ball | dropped | buffered 150 ms, applied on the first eligible fixed step |
| Shot press released < 0.20 s | early shot | pump fake (hold, free after 0.25 s) |
| Block jump | 0.75 s, cooldown 0.82 s from takeoff | 0.55 s; 0.45 s cooldown **from landing**; 0.06 s load before leaving the floor |
| Rebound jump | 0.75 s / 0.82 s | 0.55 s / 0.45 s from takeoff |
| Steal | 138 ms windup, 90 ms window, cooldown 1.04 s | 280 ms windup, 90 ms window that tracks the ball, cooldown 0.60 s, missed steal slows the defender to ×0.6 for 0.5 s |
| Dunk / layup | 1.12 s | 0.85 s, control returns on landing |
| Facing | carrier always faces the hoop | carrier faces movement direction above 2 m/s and beyond 3 m from the hoop; defender faces movement above 2.5 m/s and beyond 3 m from the attacker |

Block cooldown counts from landing. The lead's red-team pass found that with a cooldown from takeoff a defender who bit on a pump fake could jump again into the real shot, so the pump fake was useless. The human gets the same rule.

## B. Shot fairness

- Pressure applies only when the defender is within 0.8 m, or airborne in a block within 1.2 m. A grounded defender 1.5 m away has no effect.
- Green half-width: 65 ms open. It narrows with pressure (×(1 − 0.45·pressure)) and beyond 5.25 m (5 % per metre), down to a 26 ms minimum.
- Inside the green there is no timing error, so every green release is the same accuracy class and both edges are symmetric. Outside the green the error grows with `offGreenGain` 3.5.
- A block jump within 1 m that does not touch the ball adds spread to the shot.
- The jumper's set point is above the forehead (2.24 m + jump). It was at chin height, which let any defender within 0.9 m block most jumpers.
- Blocks: a jumper can be blocked only near the set point (gather t>0.36 s, ball >2.25 m) with the hand at or above the ball, within 0.18 m. A layup or dunk can be met on the way up (ball >1.8 m, within 0.20 m) by a defender who is in front and not under the rim (≥0.75 m from it).

## C. Steal, rebound, block

See the events table. The rebound catch radius in the air is 1.30 m (was 1.02). `main.mjs` draws an orange ring at `ReboundTarget`. The CPU uses the same predicted point.

## D. Half court

`spec.format:'half'` is the default for Quick play, Brooklyn Crown (`createCareer(..., {format})`, default `'half'`) and crown defense. Both players attack the east basket. Internally `duel.court.h` is `[east, east]` through a prototype wrapper, so physics still has both live baskets, and `athletes.mjs` (`court.h[a.i]`) and `loads()` (rim torque goes to the east rim) stay correct. Check: attacker at x=2.0 (top of the arc), defender at x=2.75. After a defensive rebound or a steal the ball must be cleared beyond the arc. After an offensive rebound the shot clock is 8 s. A ball beyond the half line (x<−0.3) is out. Players are kept on their half. Full court remains: omit `format`, or pass `'full'`. Kept rules: 180 s, 11 points, 1 and 2 point baskets, 12 s shot clock, sudden death, On Fire ×2 after 3 makes, no fouls.

## E. Rivals, Rep, career, ads

**Rival profiles** (`V4.rivals`): ROOK All-Rounder, KNOX Defender, JET Slasher, DRE Shooter, MACK Defender, VIC Slasher, SOL Shooter. `profilePolicy(level, profile)` in tactics.mjs scales decision weights only: drive, mid, outside, finish range, guard gap, steal and contest bias. Release timing skill (`aimError`) depends on difficulty only, never on profile. The CPU reads only visible state: positions, velocities, the opponent's current action, and the same OPEN/CONTESTED read the HUD shows. The CPU can now pump fake and uses the predicted rebound point that the human also sees.

**Progress** (`progress-v4.mjs`, key `blaze.career.v4:you`, schema 4):
- Rep never decreases and is never spent or sold. Win: Easy 6, Medium 10, Hard 16. Loss: 2. Crown: 30/60/100. Crown defense win: +40.
- Rematch bonus is `min(15, win − loss − 1)`. Red-team fix: losing on purpose and then winning the rematch can never beat two straight wins.
- Titles: Unknown 0, Local Name 100, Court King 300, City Legend 700, World Legend 1500.
- Signature items: one per rival. They unlock only by beating that rival and cannot be bought.
- Rematch: the rival who beat you waits on the home screen and becomes the Quick play opponent.
- Crown defense: after a title, one defense match per UTC week. The challenger rotates by week.
- The result screen always shows one "Next goal" line.
- Matches in an ad-continued run earn 0 Rep and the title earns 0 Rep.

**Migration**: on first V4 launch, Rep, signatures and the crown are derived from the existing V2 profile receipts. V2 keys are never rewritten. Quick play receipts carry no difficulty and are counted as Medium. Corrupt V4 data is copied to `blaze.career.v4:you:corrupt` and rebuilt from V2. `ProfileStore.recordBonus` adds a separate `bonus` receipt kind for the extra-goal coins; it is not counted as organic income for the ad budget.

**Ads** (`AdHub` in `ads-adapter.mjs`):
- Five placements: PostMatchDouble, DailyBonus, TournamentContinue (Easy/Medium, once per run, unranked), CosmeticTrial (3 matches), ExtraQuest (one per day, +15 coins on a win).
- One combined daily limit `V4.ads.dailyLimit` = 6. The V2 placements keep their stricter V2 rules (own sub-cap of 3, organic-coin budget).
- No Rep, stat or match advantage. No ads in a match: buttons appear only on the result screen.
- With `NoAds` (the shipped default) every offer is ineligible and no button is rendered.

## F. Sound

`audio.mjs` is still fully procedural.
- Rim: five inharmonic partials (×1, 2.32, 4.25, 6.63, 9.38 of a 560–640 Hz fundamental, higher modes decay faster) plus two short metallic noise bursts. Level, brightness and ring time scale with impact impulse.
- Board: a low damped thud (≈100→52 Hz) with a body partial and a short low noise hit.
- New cues: BlockImpact, StealWindup, PumpFake.

## Android ad connection points (no SDK or ad unit is bound)

1. Implement the provider interface: `isAvailable(placement)`, `show({attemptId, placement, matchId, tournamentId})`, `onRewarded`, `onDismissed` and `onFailed`. Each returns an unsubscribe function, and every callback must carry `attemptId`.
2. In `main.mjs initCareer()`, replace `new NoAds()` with that provider. Pass a trusted `rewardSink` for the V2 coin placements. It must be durable, idempotent and server-verified.
3. Only mark `onRewarded` events `verified:true` after server-side verification. `AdHub` refuses unverified V4 rewards.
4. Add user consent (UMP/GDPR) before any `isAvailable` returns true. The SDK, the ad unit IDs and consent are deliberately not in this build.

## Verification commands

```sh
node Arcade2/gameplay-systems/run-tests.mjs
node --test Arcade2/gameplay-integration/*.test.mjs
node Arcade2/gameplay-integration/v4-benchmark.mjs 100
python3 Arcade2/gameplay-integration/build.py Blaze_Hoops_V4.html
```

The benchmarks are scripted-bot simulations. They are not human playtests or Android performance measurements.
