import {
  BrooklynCrown, TournamentRun, ProfileStore, LocalLeaderboard, timestamp,
} from '../gameplay-systems/index.mjs';

const PLAYER = 'you';
const ACTIVE_KEY = 'blaze.career.v2:you';
const runKey = id => 'blaze.tournament.v2:' + id;

// Single-writer synchronous adapter. cpuPlay must play the supplied fixture and
// return a completed V2 MatchManager.result(); no outcomes are generated here.
export function createCareer(storage, cpuPlay, now = Date.now, {continueAvailable=()=>false, format='half'}={}) {
  if (typeof cpuPlay !== 'function') throw Error('Synchronous cpuPlay required');
  const profile = new ProfileStore({storage, playerId: PLAYER});
  const savedId = storage.getItem(ACTIVE_KEY);
  let run = savedId === null ? null : TournamentRun.load(storage, savedId);

  const fixture = match => ({
    matchId: match.id,
    players: [...match.players],
    firstPossession: match.players[0],
    difficulty: run.state.difficulty,
    stage: match.stage,
    // V4: Brooklyn Crown is played half court by default; full court stays available.
    format,
  });
  const completedAt = () => Math.max(timestamp(now()), run.state.played.at(-1)?.completedAt ?? 0);

  function reconcile() {
    if (!run) return null;
    // The run is saved first. Replaying its stable timestamps recovers a failed
    // profile write without crediting a match twice or replaying physical play.
    for (const match of run.state.played) {
      if (match.result.players.includes(PLAYER)) {
        profile.recordMatch(match.result, match.completedAt);
      }
    }
    if (!run.state.champion) return null;
    const settlement = run.settlement();
    profile.recordTournament(settlement);
    return settlement;
  }

  function progress() {
    reconcile();
    if (!run) return null;
    while (!run.state.champion) {
      if (run.state.offer) { if(continueAvailable(run,profile))return null;run.declineContinue(); }
      if (run.state.champion) break;
      const cpuMatch = run.readyMatches.find(match => !match.players.includes(PLAYER));
      if (!cpuMatch) break;
      const result = cpuPlay(fixture(cpuMatch));
      if (result?.matchId !== cpuMatch.id) throw Error('CPU result must match supplied fixture');
      run.record(result, completedAt());
    }
    return reconcile();
  }

  // Recover saved receipts and declined offers immediately; next()/finish()
  // perform physical CPU fixtures when the caller resumes play.
  reconcile();
  if (run?.state.offer&&!continueAvailable(run,profile)) run.declineContinue();
  reconcile();

  return {
    profile,
    get run() { return run; },
    start(difficulty) {
      reconcile();
      if (run && !run.state.champion) return run;
      const prefix = 'crown:' + timestamp(now());
      let suffix = 0;
      let tournamentId = prefix + ':' + suffix;
      while (storage.getItem(runKey(tournamentId)) !== null) {
        tournamentId = prefix + ':' + ++suffix;
      }
      const created = new BrooklynCrown({
        tournamentId, difficulty, playerId: PLAYER, profile: profile.state, storage,
        entrants: [{id: PLAYER, kind: 'local-player'}, ...Array.from({length: 7},
          (_, i) => ({id: 'cpu' + (i + 1), kind: 'ai'}))],
      });
      storage.setItem(ACTIVE_KEY, tournamentId);
      run = created;
      return run;
    },
    next() {
      progress();
      const match = run?.readyMatches.find(match => match.players.includes(PLAYER));
      return match ? fixture(match) : null;
    },
    finish(result) {
      if (!run) throw Error('No tournament started');
      if (!result?.players?.includes(PLAYER)) throw Error('Local match result required');
      const old = run.state.played.find(match => match.result.matchId === result.matchId);
      run.record(result, old?.completedAt ?? completedAt());
      return progress();
    },
    personal() {
      reconcile();
      // Exact settlements already persist in profile receipts. Rebuild the V2
      // local ranking from them rather than maintaining another save/ledger.
      const state = profile.state;
      const ranking = new LocalLeaderboard();
      for (const receipt of state.receipts) {
        if (receipt.kind === 'tournament') ranking.submit(receipt.data, {
          kind: 'local-player', playerId: PLAYER,
          displayName: state.displayName, country: state.country,
        });
      }
      return ranking.personalProgress(PLAYER, now());
    },
    get continueOffer() { return run?.state.offer??null; },
    declineContinue() { if(!run?.state.offer)throw Error('No continue offer');run.declineContinue();return progress(); },
    resumeAfterContinue() { if(!run?.state.adContinued||run.state.offer)throw Error('Continue not committed');return progress(); },
    purchase(id) { return profile.purchaseCosmetic(id); },
  };
}
