# Blaze Hoops — isolated gameplay systems v2: integration contract

## 0. Scope and ownership

Base: `0a7fce5092087b4e18655954f15276682611854e` on `v0.2/environment-production`. Work branch: `v0.2/gameplay-systems`. All files in this module are pure JavaScript ES modules, with no external packages, renderer, physics, DOM, actual advertising or remote service dependency. The approved visual build is unchanged. GPT-6.3 Astra owns integration, scene/camera/UI and live play validation.

Import production exports from `Arcade2/gameplay-systems/index.mjs` (adjust relative path at the adapter). Do not use tests or simulation in a real match. V2 is a deliberate API replacement of the earlier unintegrated v1, not a shim.

## 1. Match Manager — event-only contract

```js
import {MatchManager} from './gameplay-systems/index.mjs';
const match = new MatchManager({
  matchId: 'unique-match-id',
  players: ['local-player-id', 'cpu-01'],
  firstPossession: 'local-player-id'
});
const {state, events} = match.dispatch({type:'tick', dt:16});
```

Only these four inbound gameplay events are accepted:

| Input | Fields | Meaning |
|---|---|---|
| shotMade | player, points (1 or 2), optional eventId | Confirmed legal physical basket for current possessor; base value before Blaze multiplier. |
| shotMissed | player, optional eventId | A resolved miss for current possessor; increments attempts, ends that player's streak. Does not itself transfer possession; offensive rebound is possible. |
| turnover | player, optional eventId | Actual loss of possession by current possessor; ends streak and transfers possession. |
| tick | dt | Integer active-play milliseconds, 0 to 180000 per call. No pause, menus or wall-clock time. |

Always supply a unique stable eventId for each non-tick physics outcome; a retry of the same ID/payload is ignored, conflicting reuse is rejected. Without eventId the adapter must guarantee exactly-once delivery. Do not send both shotMade and shotMissed for one shot. Send outcomes in simulation-time order. Pass completed score/miss/turnover, not input presses or animations. A miss followed by a defensive rebound is shotMissed, then turnover. A made basket already switches possession; do not emit a second turnover. The manager must not synthesize physical baskets or modify ball ownership directly: scene adapter applies emitted state.

`dispatch` returns a detached `{state,events}` snapshot for that call. Event fields common to every output: `type,sequence,elapsedMs`. Consume each sequence once.

| Output | Additional fields |
|---|---|
| scoreChanged | player, basePoints, points (effective), blaze (boolean), scores [P0,P1] |
| possessionChanged | from, to, reason (MadeBasket / Turnover / ShotClockExpired) |
| shotClockExpired | player |
| streakStarted | player, count, multiplier |
| streakEnded | player, reason (MissedShot / Turnover / OpponentBasket / ShotClockExpired) |
| suddenDeathStarted | possession |
| matchEnded | winner, reason (TargetScore / TimeExpired / SuddenDeath), scores |

State: matchId, players, scores, attempts, hits, blazeBaskets, streaks, onFire (arrays by player index), possession, remainingMs, shotClockMs, elapsedMs, phase (regulation/sudden-death/finished), winner, finishReason, sequence. `result()` is available only after finish; it includes compact accepted input history. `validateResult(record)` replays the history and verifies the result. Local replay integrity is not server authentication.

Rules: 180s regulation, 12s shot clock, >=11 wins immediately. A made basket transfers to the opponent; no make-it-take-it. At regulation timeout a leader wins, tie enters sudden death; first legal basket wins. If shot clock also expires at the tied regulation boundary, transfer possession before suddenDeathStarted; otherwise preserve possession and reset clock. There is no in-flight buzzer grace; the integration must resolve timestamps in order (a basket after expiry is not retroactively counted). A shot-clock violation is a turnover. The third consecutive made basket starts On Fire **after** scoring at base value; subsequent hits receive 2x (1->2, 2->4). An opponent miss does not break it; one's miss/turnover or an opponent made basket does. Match finish freezes the state. Custom threshold/multiplier are supported in isolated MatchManager construction; official tournaments use the configured rules only.

## 2. Opponent and optional recommendation

```js
const brain = new OpponentBrain('Medium', {seed: 12345});
const intent = brain.update(activeElapsedMs, {
  hasBall, opponentHasBall, distanceToHoop, distanceToOpponent,
  openLane, shotQuality, opponentShot, looseBallDistance, shotClockMs
});
```

Distances are nonnegative meters, openLane/shotQuality/opponentShot are visible normalized 0..1 estimates, clock is integer milliseconds. No hidden input, future trajectory, score manipulation or physics/attribute multipliers. Use only visible game observations. Null = no new decision. Intent contains action (Shoot/Finish/Drive/Crossover/Hold/Guard/Contest/Steal/Recover/ChaseLooseBall), ownership, mistaken, reactionMs, observedAtMs, executeAtMs. Apply through the same controls and physical constraints as human player; revalidate intent before execution. Stale possession changes cancel pending intent. Use reset() at a new match/adapter reset. Seed or injected RNG gives deterministic replay; never change difficulty in a match.

`difficultyRecommendation(currentDifficulty, profile.state.tournamentHistory)` returns null or {current,recommended,consecutiveChampionships,optional,reason}. It requires two consecutive completed titles at that same level in chronological history, suggests one higher level, never applies it automatically. Hard has no higher recommendation.

## 3. Generic resumable tournaments

`TournamentDefinition({id,name,court,participantCount,rewards,unlock})` creates a data definition (2/4/8/16/32 entrants). The canonical catalog is derived from CONFIG.tournaments. Brooklyn Crown is the first 8-person bracket; future cups are data additions in config, not separate bracket logic. Default reward table comes from central config, optional definition-specific rewards are supported. Unlock fields: minWins, minChampionships. `isUnlocked(def,profileState)` checks both.

```js
const run = new BrooklynCrown({
  tournamentId: 'unique-run-id',
  entrants: [{id:'local-player-id',kind:'local-player'}, /* seven {id,kind:'ai'} */],
  difficulty:'Medium', playerId:'local-player-id',
  profile:profile.state, storage:localStorage
});
// For each ready match, instantiate MatchManager with bracket id and players.
run.record(completedMatchRecord, completedAtUtcMs);
// Resume the exact completed-match bracket / pending continue from storage:
const restored = TournamentRun.load(localStorage, 'unique-run-id');
```

Use `run.readyMatches`; record all bracket matches in order, including CPU vs CPU using a legitimate same-rule simulation or actual match. The module never fabricates production outcomes. CPU entrants are explicitly `kind:'ai',isCPU:true,label:'CPU'`. No CPU is eligible for a real ranking. After each accepted transition, the snapshot (schema, start definition, event history) is written to injected storage before replacing runtime state. A failed write does not advance the bracket. `snapshot()` and `TournamentRun.restore(snapshot)` also work without storage. Resume restores completed matches, retry flag and pending continue; it does not resume a live match mid-possession.

An Easy/Medium loss by the local player pauses the bracket with `state.offer` (matchId,stage) if no continue was previously used. Call `declineContinue()` or the RewardedAds test port below. A continue retries the same bracket slot with a new match ID ending :retry1, retains the actual loss in history, and marks the whole run adContinued. At most one continue per run; Hard cannot get an offer or use a token. The next match is not ready until the offer resolves. If the retry is lost, the opponent advances normally. Settlement exists only after the final.

`settlement()` includes version, tournamentId, definitionId, playerId, difficulty, champion, placement, adContinued, completedAt, roundCoins, championCoins, matchWinCoins, coins (round + champion only), totalCoins (including base match wins), competitionPoints, matchIds, run snapshot. Record match receipts before applying settlement to profile. Do not credit totalCoins again: match-win coins were already credited per match.

## 4. Player profile and economy

```js
const profile = new ProfileStore({
  storage:localStorage, playerId:'local-player-id',
  displayName:'Player', countryCode:'TR'
});
profile.recordLogin(nowUtcMs);
profile.recordMatch(completedMatchRecord, completedAtUtcMs);
profile.recordTournament(run.settlement());
const daily = profile.dailyProgress(nowUtcMs);
profile.purchaseCosmetic('Headband-Blaze');
```

Save key `blaze.profile.v2:<playerId>`, schema=2, rulesVersion blaze-2. A v1 save is not silently discarded; an explicit migration is required if found. Storage port has getItem/setItem (memoryStorage() for tests). Single writer; no multi-tab lock, server trust, cloud backup. Idempotent receipts prevent duplicate local credits, and tournament settlement must replay and match exact previously recorded player matches. Stats include wins, losses, signed streak, bestWinStreak, tournaments, championships, bestMatchScore and blazeBaskets. Login streak, daily quests, inventory and completed tournament history are stored.

Daily dates use UTC day buckets. Login reward is automatic once per day; consecutive days grow streak, gap resets. Win 2 matches / Score 3 Blaze baskets auto-credit their configured coin reward once per day, with progress derived only from recorded match outcomes. A Blaze basket is a multiplied made shot, not the threshold-triggering shot. No UI was produced. Daily and login bonus coins are separate from base tournament reward.

Default economy: match win 20 coins; Brooklyn round participation QF 40, SF 30, Final 40 (once per stage, at tournament completion); champion bonus 100. A clean title totals 270 before daily/ad/login bonuses. A first completed quarterfinal loss earns 40, enough for Common Headband-Blaze (40), even without ads. Rare cosmetics 80; Epic 160. All IDs are logic-only, not visual asset promises.

## 5. Local leaderboard and deterministic scoring

`competitionPoints(runSnapshot)` is pure: replay the same versioned tournament snapshot and match event records to get the same score. For official catalog definitions and configured match rules only, a completed non-continued Hard run receives placement points (Champion 100, Runner-up 60, Semifinal 30, Quarterfinal 10; other bracket stages configured). Other difficulties, ad-continued runs and unregistered/altered definitions receive zero. A future server must pin official config/rules version and verify authenticated submissions; client-side replay cannot prove actual human play.

```js
const ranking = new LocalLeaderboard(savedEntries);
ranking.submit(run.settlement(), {
  kind:'local-player', playerId:'local-player-id',
  displayName:'Player', country:'TR'
});
const rows = ranking.standings({scope:'Global',period:'Weekly',nowMs:nowUtcMs});
const personal = ranking.personalProgress('local-player-id',nowUtcMs);
const persistedEntries = ranking.export();
```

Country filter: scope:'Country', countryCode. Week starts Monday 00:00 UTC. Future results excluded; equal points share rank. Rows include isCPU:false; CPU submissions are rejected, explicitly marked test fixtures are excluded by default and have label TEST if included. The returned source is always local test data, verified:false. Never present it as a connected global user list. No fake live players. Personal record is best Hard tournament points, best weekly points, completed Hard runs, current weekly points and configurable target (200). Profile also exposes best match score. Use export/import to save local rank entries in an adapter; no rank backend is attached.

## 6. Rewarded ads — local test seam only

```js
const ads = new RewardedAds(profile);
ads.begin({attemptId:'unique-ad-id',placement:'PostMatchDouble',matchId});
ads.completeTest('unique-ad-id',nowUtcMs); // test only; NEVER a live SDK callback
// Daily bonus: placement:'DailyBonus'
// Eligible Easy/Medium loss: placement:'TournamentContinue', run
```

- PostMatchDouble: one extra base win reward (20 default), only same UTC day and after recorded win. Does not double quest, round, champion or other bonus coins.
- DailyBonus: fixed 20 coins, once UTC day.
- TournamentContinue: only Easy/Medium elimination, one retry per run, no coin grant, permanent adContinued marker. No Hard continue, no ranking points for any ad-continued run.
- All successful reward placements share daily cap of 3; cancelled, invalid or failed reward attempts grant nothing. Attempt IDs and placement target receipts prevent repeat claims, including after reload.
- `cancel(attemptId)` cancels a pending attempt. If profile receipt saved but bracket write failed, `recoverContinue(attemptId, restoredRun)` reapplies the persisted token idempotently; check recovery before proceeding to another match.
- No actual SDK, ad playback, provider verification or production grant exists. No competitive stats/attributes/points from ad coins. Do not connect begin/completeTest or grantAd directly to production UI. Future adapter must do preflight eligibility/cap checks, consent, real verified callback and production idempotency before enabling actual placements.

## 7. Config fields

All tuning is centralized in `config.mjs` (frozen CONFIG, version 2).

| Config path | Default / role |
|---|---|
| version / rulesVersion | 2 / blaze-2; pin on server and migrate when changing replay rules |
| match.durationMs / shotClockMs / target | 180000 / 12000 / 11 |
| match.streak.threshold / multiplier | 3 / 2 |
| opponent.<level>.minReactionMs / maxReactionMs / errorRate | Easy 420-600/.28; Medium 260-400/.14; Hard 150-250/.05 |
| opponent.<level>.shotThreshold / simulationHitRange | .32 / .35-.55; .55 / .44-.64; .76 / .53-.73; calibration targets, not engine accuracy bonuses |
| economy.matchWin / roundCoins / champion | 20 / per-stage table / 100 |
| economy.cosmeticTiers / cosmetics | Common 40, Rare 80, Epic 160 / ID-to-tier mapping |
| daily.loginCoins / quests | 7-day reward ladder, then last value; quest metric/target/coins |
| leaderboard.weeklyGoal / placementPoints | 200 / deterministic placement table |
| ads.maxDailyRewards / dailyBonusCoins / placements / maxContinuesPerRun | 3 / 20 / explicit allowlist / 1 (0 disables; only one supported) |
| progression.consecutiveChampionships | 2 |
| tournaments | definition catalog, including id/name/court/participantCount/unlock/optional rewards |

## 8. Verification and limitations

Run `node Arcade2/gameplay-systems/run-tests.mjs`. All 74 automated cases include 3,000 seeded headless policy matches (1,000 per level), 6,000 individual intents, exact bracket fixtures and a seven-match simulated bracket, event order, On Fire, save/reload and failed-write recovery, daily economy, ranking and ads. The simulation uses identical shot probability given visible quality for all levels, no difficulty accuracy multiplier. These are aggregate surrogate rates, not live shot physics, actual Android gameplay or proof of human-like opponents. Targets were not specified in the request; predeclared ranges and tuning defaults are listed in config. Review them during playtests. No scene, renderer, existing demo, SDK, backend, or protected files were modified.
