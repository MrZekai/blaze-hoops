import test from 'node:test';
import assert from 'node:assert/strict';
import {createCareer} from './career.mjs';
import {MatchManager, memoryStorage} from '../gameplay-systems/index.mjs';

const NOW = Date.UTC(2026, 11, 15, 12);
// Fixtures are deliberately test-only. Production injects physical CPU games.
function result(fixture, winner = fixture.players[0]) {
  const match = new MatchManager(fixture);
  let sequence = 0;
  while (match.state.phase !== 'finished') {
    const player = match.state.possession;
    match.dispatch(player === winner
      ? {type: 'shotMade', player, points: 2, eventId: 'made:' + ++sequence}
      : {type: 'turnover', player, eventId: 'lost:' + ++sequence});
  }
  return match.result();
}
const career = (storage, cpu = result) => createCareer(storage, cpu, () => NOW);

test('Hard quarterfinal loss settles CPUs, receipts and ranking exactly once', () => {
  const storage = memoryStorage();
  const cpuFixtures = [];
  const adapter = career(storage, fixture => {
    assert.ok(!fixture.players.includes('you'));
    assert.equal(fixture.firstPossession, fixture.players[0]);
    assert.equal(fixture.difficulty, 'Hard');
    cpuFixtures.push(fixture);
    return result(fixture);
  });
  assert.equal(adapter.run, null);
  assert.equal(adapter.next(), null);
  const run = adapter.start('Hard');
  assert.equal(adapter.start('Easy'), run);
  const match = adapter.next();
  assert.deepEqual(match.players, ['you', 'cpu1']);
  assert.equal(match.stage, 'Quarterfinal');
  const loss = result(match, 'cpu1');
  const settlement = adapter.finish(loss);
  assert.equal(settlement.placement, 'Quarterfinal');
  assert.equal(settlement.totalCoins, 40);
  assert.equal(settlement.competitionPoints, 10);
  assert.equal(cpuFixtures.length, 6);
  assert.equal(adapter.next(), null);
  assert.deepEqual(adapter.finish(loss), settlement);
  const reloaded = career(storage);
  assert.deepEqual(reloaded.finish(loss), settlement);
  assert.equal(reloaded.profile.state.stats.losses, 1);
  assert.equal(reloaded.profile.state.stats.tournaments, 1);
  assert.equal(reloaded.profile.state.blazeCoins, 40);
  assert.equal(reloaded.personal().weekly.points, 10);
  assert.equal(reloaded.personal().hardTournaments, 1);
  reloaded.purchase('Headband-Blaze');
  assert.equal(reloaded.profile.state.blazeCoins, 0);
  assert.deepEqual(reloaded.profile.state.inventory, ['Headband-Blaze']);
});

test('Hard championship resumes completed rounds and rebuilds personal ranking', () => {
  const storage = memoryStorage();
  let adapter = career(storage);
  const runId = adapter.start('Hard').state.tournamentId;
  const qf = result(adapter.next(), 'you');
  assert.equal(adapter.finish(qf), null);
  assert.equal(adapter.run.state.played.length, 5);
  adapter = career(storage);
  assert.equal(adapter.run.state.tournamentId, runId);
  assert.equal(adapter.run.state.played.length, 5);
  assert.equal(adapter.next().stage, 'Semifinal');
  assert.equal(adapter.finish(qf), null);
  assert.equal(adapter.finish(result(adapter.next(), 'you')), null);
  adapter = career(storage);
  assert.equal(adapter.next().stage, 'Final');
  const final = result(adapter.next(), 'you');
  const settlement = adapter.finish(final);
  assert.equal(settlement.placement, 'Champion');
  assert.equal(settlement.totalCoins, 270);
  assert.equal(settlement.competitionPoints, 100);
  assert.equal(settlement.adContinued, false);
  const state = adapter.profile.state;
  assert.equal(state.stats.wins, 3);
  assert.equal(state.stats.championships, 1);
  assert.equal(state.blazeCoins, 315); // 270 plus both V2 daily quests (20 + 25).
  assert.equal(state.receipts.filter(r => r.kind === 'match').length, 3);
  assert.equal(state.receipts.filter(r => r.kind === 'ad').length, 0);
  adapter = career(storage);
  assert.deepEqual(adapter.profile.state, state);
  assert.deepEqual(adapter.finish(final), settlement);
  assert.equal(adapter.personal().bestTournamentPoints, 100);
  assert.equal(adapter.personal().weekly.points, 100);
  assert.notEqual(adapter.start('Hard').state.tournamentId, runId);
});

test('Medium loss auto-declines continue without ad receipts', () => {
  const adapter = career(memoryStorage());
  adapter.start('Medium');
  const match = adapter.next();
  const settlement = adapter.finish(result(match, 'cpu1'));
  assert.equal(settlement.competitionPoints, 0);
  assert.equal(adapter.run.state.offer, null);
  assert.equal(adapter.run.state.adContinued, false);
  assert.equal(adapter.profile.state.receipts.some(r => r.kind === 'ad'), false);
  assert.equal(adapter.personal().hardTournaments, 0);
});

test('reload recovers run-first save after a profile write failure', () => {
  const backing = memoryStorage();
  let fail = false;
  const storage = {
    getItem: key => backing.getItem(key),
    setItem(key, value) {
      if (fail && key === 'blaze.profile.v2:you') throw Error('write failed');
      backing.setItem(key, value);
    },
  };
  let adapter = career(storage);
  adapter.start('Medium');
  const match = adapter.next();
  const loss = result(match, 'cpu1');
  fail = true;
  assert.throws(() => adapter.finish(loss), /write failed/);
  fail = false;
  adapter = career(storage);
  assert.equal(adapter.profile.state.stats.losses, 1);
  assert.equal(adapter.run.state.offer, null);
  assert.equal(adapter.next(), null);
  assert.equal(adapter.profile.state.stats.tournaments, 1);
  assert.equal(adapter.profile.state.blazeCoins, 40);
  adapter.finish(loss);
  assert.equal(adapter.profile.state.blazeCoins, 40);
});

test('invalid local results cannot create receipts or advance the bracket', () => {
  const adapter = career(memoryStorage());
  adapter.start('Hard');
  const match = adapter.next();
  const valid = result(match, 'you');
  assert.throws(() => adapter.finish({...valid, scores: [99, 0]}));
  assert.throws(() => adapter.finish(result({matchId: 'outside', players: ['you', 'cpu1']})));
  assert.equal(adapter.profile.state.stats.wins, 0);
  assert.equal(adapter.next().matchId, match.matchId);
});
