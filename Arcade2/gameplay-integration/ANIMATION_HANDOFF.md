# Blaze Hoops V4 — Animation and camera handoff to GPT-6.3 Astra

V4 changed gameplay only. `athletes.mjs` and `camera.mjs` are byte-identical to base commit `5418339`. Everything below is what the new gameplay states mean, when they start and end, and what animation or camera work they need. Timings are in seconds of game time (fixed 120 Hz step). The source of truth for every value is `Arcade2/gameplay-systems/v4-config.mjs`.

## How to read state

Each player object in `game.players[i]` exposes `x, z, vx, vz, fx, fz` (facing), `jump` (metres off the floor), `side` (ball hand, ±1), `cross` (crossover timer), `slow` (post-steal penalty timer) and `act` (`null` or `{kind, t, ...}`). `act.t` counts up from 0. Events arrive through the `emit` callback (in `main.mjs` the `event()` function).

## New and changed actions

| State | Start signal | Length | What the body should do | Notes |
|---|---|---|---|---|
| Pump fake | `act.kind==='pump'`, event `PumpFake{player,heldMs,recoverMs}` | Shot rise until the tap (≤0.20 s) + 0.25 s recover | Start the jumpshot gather, sell the fake with head and ball up, no jump (`jump` stays 0), drop back to triple threat | Ball is held at chest height (`hold()` in duel.mjs). Defender usually leaves the floor in response. |
| Block jump | `act.kind==='block'` | **0.55 s** (was 0.75) | Faster, more explosive takeoff. Peak at t≈0.26 s, height 0.65 m | `jump` curve already shortened. Cooldown 0.45 s from takeoff. |
| Rebound jump | `act.kind==='board'` | 0.55 s | Two-hand reach toward ball | Catch radius in the air is now 1.30 m, so arms should reach wider. |
| Steal | `act.kind==='steal'`, event `StealWindup{player,target,windupMs:280,activeMs:90}` | 0.28 s windup → 0.09 s swipe → ends at 0.50 s | Visible load: lower hips, cock reaching arm (0–0.28 s), fast swipe (0.28–0.37 s), recover | The windup is the player's tell; it must read clearly on a phone. `act.swipe` is the reach direction. |
| Missed steal | `slow>0` after a steal without `act.hit` | 0.5 s | Off-balance stumble / heavy feet | Speed ×0.6 during this time. |
| Dunk / layup | `act.kind==='dunk'|'lay'` | **0.85 s** (was 1.12) | Same clips, played faster. Peak at t=0.50 s, land at 0.85 s | Control returns on landing. Rim hinge window unchanged (0.551–0.711 s). |
| Box-out | event `BoxOut{player,opponent,shotId}` while a missed ball is loose | While the condition holds | Wide base, back into the rival, arms out | The boxed-out player is pushed back 1.4 m/s. |
| Block impact | event `BlockImpact{player,shooter,position,hitstopMs:80}` | 80 ms freeze in `main.mjs` | Strong hand-ball contact pose; shooter recoil | Gameplay freezes 80 ms of real time; animation should hold the contact frame. |

## Facing (changed)

- Ball carrier faces the movement direction when speed > 2 m/s **and** distance to the hoop > 3 m; otherwise faces the hoop.
- Defender faces the movement direction when speed > 2.5 m/s and more than 3 m from the attacker; otherwise faces the attacker.
- Turn rate is unchanged (0.12 rad per step). Feet and hips should lead the turn; today the body yaws as a block.

## Half court (new default)

`game.half===true` in Quick play, Brooklyn Crown and crown-defense matches. Both players attack the **east** basket (x = 8). Both players have `dir = 1`. Internally `game.court.h` is `[east, east]`, so the existing `court.h[a.i]` lookup in `athletes.mjs` already gives the right rim for both players.

Event `HalfCourtCameraHint{mode, hoop:[8,3.05,0], attacker, defender, checkSpot:[2,0,0]}`:

- `mode:'check'` — new possession at the top of the arc (after a basket, out of bounds, shot-clock violation, match start).
- `mode:'clear'` — the new possessor must take the ball beyond the arc (after a defensive rebound or a steal).
- `mode:'live'` — clear completed.

**Camera work needed (camera.mjs is protected, so this is yours):** `camera.mjs` still computes `courtEnd = attack ? 8 : -8`. In half court the human defends the same east basket, so on defense the camera frames the unused west end. Please use `game.half` or the hint: in half court the basket is always at x = 8. Suggested framing: behind the human, looking toward the east hoop on offense; on defense, keep the east hoop and the attacker both in frame from the baseline side.

## Rebound marker

`main.mjs` draws a flat orange ring on the floor at the `ReboundTarget{x,z,timeMs}` point while a missed ball is loose. It is a HUD element. If you want a stylised version, replace the `marker` mesh in `boot()`; its position and visibility are set in `hud()`.

## Signature gear (needs art)

Seven rival signature items exist as data (`V4.rivals[].signature`, display name `item`). They unlock by beating that rival and can be equipped from the Locker (`progress.state.equippedSignature`, event `blaze:signature` on `window`). **They have no 3D look yet** because V4 was not allowed to create art. Please add a look for each in `athletes.mjs` `equip()`:

| ID | Name | Rival |
|---|---|---|
| Sig-Rook-Wristband | Rook's Wristband | ROOK, All-Rounder |
| Sig-Knox-Armband | Knox's Armband | KNOX, Defender |
| Sig-Jet-Sleeve | Jet's Sleeve | JET, Slasher |
| Sig-Dre-Towel | Dre's Towel | DRE, Shooter |
| Sig-Mack-Chain | Mack's Chain | MACK, Defender |
| Sig-Vic-Kicks | Vic's Laces | VIC, Slasher |
| Sig-Sol-Visor | Sol's Visor | SOL, Shooter |

The rivals still share the P01 body; per-rival build, hair and kit variation would make the four profiles readable at a glance.

## Not changed

Shot release, dribble, crossover burst, finish selection, ball physics, nets, court, lights and crowd.
