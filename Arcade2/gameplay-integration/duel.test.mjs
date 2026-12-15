import test from 'node:test';
import assert from 'node:assert/strict';
import {Duel, cpuCourt, cpuFixture} from './duel.mjs';
import {createCareer} from './career.mjs';
import {OpponentBrain, memoryStorage, validateResult} from '../gameplay-systems/index.mjs';
import {BALL_RADIUS, RIM_Y, DT} from '../g1r/world.mjs';

const spec = (matchId, difficulty = 'Hard', players = ['you', 'cpu1']) => ({
  matchId, difficulty, players, firstPossession: players[0],
});

function idleDuel(matchId) {
  const events = [];
  const duel = new Duel(spec(matchId), cpuCourt(), {seed: 42, emit: event => events.push(event)});
  duel.players[1].brain = null;
  return {duel, events};
}

function until(duel, predicate, limit = 120 * 600) {
  for (let i = 0; i < limit && !predicate(); i++) duel.step();
  assert.ok(predicate(), 'fixed-step simulation reached expected outcome');
}

test('released shot crosses real hoop sensor before scoring; physical game replays', () => {
  const {duel, events} = idleDuel('sensor-replay');
  duel.press('shot');
  for (let i = 0; i < 62; i++) duel.step();
  duel.press('release');
  until(duel, () => events.some(event => event.type === 'scoreChanged'), 120 * 6);
  const release = events.find(event => event.type === 'Release');
  const score = events.find(event => event.type === 'Score');
  const changed = events.find(event => event.type === 'scoreChanged');
  assert.equal(release.kind, 'shot');
  assert.equal(release.feedback, 'PERFECT');
  assert.equal(score.shotId, release.shotId);
  assert.equal(score.hoop, 'east');
  assert.ok(score.time > DT);
  assert.ok(score.position[1] < RIM_Y - BALL_RADIUS);
  assert.ok(events.indexOf(release) < events.indexOf(score));
  assert.ok(events.indexOf(score) < events.indexOf(changed));
  assert.equal(changed.player, 'you');
  assert.deepEqual(duel.state.scores, [2, 0]);
  assert.deepEqual(duel.state.attempts, [1, 0]);
  // Continue the same match through actual controls/physics to obtain a complete
  // replay record, without injecting any scoring or timer events.
  duel.players.forEach((player, index) => {
    player.brain = new OpponentBrain('Hard', {seed: 100 + index});
  });
  until(duel, () => duel.done);
  const record = duel.match.result();
  assert.deepEqual(validateResult(record), record);
  const makes = record.history.filter(event => event.type === 'shotMade');
  assert.equal(makes.length, events.filter(event => event.type === 'Score').length);
  for (const make of makes) {
    const shotId = Number(make.eventId.slice(4));
    assert.ok(events.some(event => event.type === 'Score' && event.shotId === shotId));
    assert.ok(events.some(event => event.type === 'Release' && event.shotId === shotId));
  }
});

test('early release physically misses and goes out before possession turns over', () => {
  const {duel, events} = idleDuel('miss-turnover');
  duel.press('shot');
  // V4: releasing inside the first 0.20 s is now a pump fake, so the earliest real
  // release is held for 25 fixed steps (0.208 s). It is still a physical EARLY miss.
  for (let i = 0; i < 25; i++) duel.step();
  duel.press('release');
  until(duel, () => events.some(event => event.type === 'Out'), 120 * 6);
  assert.equal(events.find(event => event.type === 'Release').feedback, 'EARLY');
  assert.equal(events.filter(event => event.type === 'Miss').length, 1);
  assert.equal(events.filter(event => event.type === 'Score').length, 0);
  const turnover = events.find(event => event.type === 'possessionChanged');
  assert.equal(turnover.reason, 'Turnover');
  assert.equal(turnover.to, 'cpu1');
  assert.ok(events.findIndex(event => event.type === 'Miss') < events.indexOf(turnover));
  assert.deepEqual(duel.state.attempts, [1, 0]);
  assert.deepEqual(duel.state.scores, [0, 0]);
});

test('idle ball repeatedly strikes floor and stays above the physical floor', () => {
  const {duel, events} = idleDuel('dribble-floor');
  for (let i = 0; i < 120 * 6; i++) {
    duel.step();
    assert.ok(duel.ball.p[1] >= BALL_RADIUS - 1e-8);
  }
  const bounces = events.filter(event => event.type === 'Dribble');
  assert.ok(bounces.length >= 5, 'multiple separate physical dribbles');
  for (let i = 0; i < bounces.length; i++) {
    const bounce = bounces[i];
    assert.ok(bounce.normalImpulse > 0);
    assert.ok(Math.abs(bounce.position[1] - BALL_RADIUS) < .001);
    if (i) assert.ok(bounce.time > bounces[i - 1].time);
  }
  assert.equal(duel.state.possession, 'you');
  assert.deepEqual(duel.state.attempts, [0, 0]);
});

test('idle human loses possession at exactly 12 active seconds', () => {
  const {duel, events} = idleDuel('idle-clock');
  for (let i = 0; i < 120 * 12 - 1; i++) duel.step();
  assert.equal(duel.state.possession, 'you');
  assert.ok(duel.state.shotClockMs > 0);
  assert.equal(events.some(event => event.type === 'shotClockExpired'), false);
  duel.step();
  const expiry = events.find(event => event.type === 'shotClockExpired');
  const changed = events.find(event => event.type === 'possessionChanged');
  assert.equal(expiry.elapsedMs, 12000);
  assert.equal(changed.reason, 'ShotClockExpired');
  assert.equal(changed.to, 'cpu1');
  assert.equal(duel.state.shotClockMs, 12000);
  assert.deepEqual(duel.state.scores, [0, 0]);
});

for (const difficulty of ['Easy', 'Medium', 'Hard']) {
  test(`${difficulty} CPU fixture finishes through physical play and validates`, () => {
    const record = cpuFixture(spec('physical-' + difficulty, difficulty, ['cpu1', 'cpu2']));
    assert.deepEqual(validateResult(record), record);
    assert.ok(record.players.includes(record.winner));
    assert.ok(record.history.some(event => event.type === 'shotMade'));
    assert.ok(record.elapsedMs > 0);
    assert.ok(record.attempts.reduce((a, b) => a + b) > 0);
  });
}

test('career completes all seven bracket fixtures using only physical CPU play', () => {
  const played = new Map();
  const play = fixture => {
    assert.equal(played.has(fixture.matchId), false, 'fixture played only once');
    const record = cpuFixture(fixture);
    assert.deepEqual(validateResult(record), record);
    played.set(fixture.matchId, record);
    return record;
  };
  const career = createCareer(memoryStorage(), play, () => Date.UTC(2026, 11, 15, 12));
  career.start('Hard');
  let settlement = null;
  for (let fixture; (fixture = career.next());) settlement = career.finish(play(fixture));
  assert.equal(played.size, 7);
  assert.ok(career.run.state.champion);
  assert.equal(career.run.state.played.length, 7);
  assert.deepEqual(settlement, career.run.settlement());
  assert.equal(career.profile.state.stats.tournaments, 1);
  assert.equal(career.personal().hardTournaments, 1);
  assert.equal(career.personal().weekly.points, settlement.competitionPoints);
  assert.equal(career.profile.state.receipts.filter(receipt => receipt.kind === 'match').length,
    settlement.matchIds.length);
});
