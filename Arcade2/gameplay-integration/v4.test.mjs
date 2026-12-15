import test from 'node:test';
import assert from 'node:assert/strict';
import {Duel, cpuCourt, hoopDistance, pressure, greenHalf} from './duel.mjs';
import {validateResult} from '../gameplay-systems/index.mjs';
import {V3} from '../gameplay-systems/v3-config.mjs';
import {V4} from '../gameplay-systems/v4-config.mjs';
import {profilePolicy} from './tactics.mjs';
import {ReferenceBotV4, idleBrain, styles} from './v4-bots.mjs';
import {DT} from '../g1r/world.mjs';

const spec = (id, {format = 'half', first = 'you', players = ['you', 'cpu1'], difficulty = 'Hard'} = {}) =>
  ({matchId: id, difficulty, players, firstPossession: first, format});

// Human is 'you'; cpu1 has no brain (idle). Returns the duel and its event log.
function make(id, opts = {}) {
  const events = [];
  const duel = new Duel(spec(id, opts), cpuCourt(), {seed: 42, human: 'you', emit: e => events.push(e)});
  duel.players[1].brain = null;
  return {duel, events, me: duel.players[0], opp: duel.players[1]};
}
const run = (duel, n, input) => { for (let i = 0; i < n && !duel.done; i++) duel.step(input); };
const of = (events, type) => events.filter(e => e.type === type);
const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg ?? ''} expected ${a} ~ ${b} (+-${tol})`);

// ---------------------------------------------------------------- input buffer
test('command pressed during a short lock is applied within 150 ms (shot)', () => {
  const {duel, events, me} = make('buf-shot');
  me.cool = .58;                       // charge needs cool <= .48, so 0.10 s of lock remain
  assert.equal(duel.press('shot'), false, 'rejected now, but buffered');
  assert.equal(duel.buffer.button, 'shot');
  let steps = 0;
  while (me.act?.kind !== 'shot' && steps < 18) { duel.step(); steps++; }
  assert.equal(me.act?.kind, 'shot', 'shot started within 18 fixed steps (150 ms)');
  const b = of(events, 'BufferedInput');
  assert.equal(b.length, 1);
  assert.equal(b[0].button, 'shot');
  assert.ok(b[0].delayMs <= 150 && b[0].delayMs >= 80, 'delay ' + b[0].delayMs);
  assert.equal(of(events, 'BufferExpired').length, 0);
});

test('command pressed during a short cross cooldown is applied within 150 ms (cross)', () => {
  const {duel, events, me} = make('buf-cross');
  me.cool = .10;
  const side = me.side;
  duel.press('cross');
  run(duel, 18);
  assert.equal(me.side, -side, 'cross applied');
  const b = of(events, 'BufferedInput');
  assert.equal(b.length, 1);
  assert.ok(b[0].delayMs <= 150, 'delay ' + b[0].delayMs);
});

test('command pressed during a lock longer than 150 ms is dropped (BufferExpired)', () => {
  const {duel, events, me} = make('buf-drop');
  me.cool = .70;                       // 0.22 s above the .48 threshold
  duel.press('shot');
  run(duel, 21);                       // 175 ms
  assert.equal(of(events, 'BufferExpired').length, 1);
  assert.equal(of(events, 'BufferExpired')[0].button, 'shot');
  assert.equal(duel.buffer, null);
  run(duel, 20);                       // lock is over by now but the press is gone
  assert.equal(me.act, null);
  assert.equal(of(events, 'BufferedInput').length, 0);
});

// ---------------------------------------------------------------- pump fake
test('release before 0.20 s is a PumpFake: ball is held, player is free 0.25 s later', () => {
  const {duel, events, me} = make('pump');
  duel.press('shot');
  run(duel, 10);                       // 83 ms of hold
  duel.press('release');
  const pf = of(events, 'PumpFake');
  assert.equal(pf.length, 1);
  assert.equal(pf[0].player, 'you');
  assert.ok(pf[0].heldMs < 200 && pf[0].heldMs >= 70, 'heldMs ' + pf[0].heldMs);
  assert.equal(pf[0].recoverMs, 250);
  assert.equal(me.act.kind, 'pump');
  let steps = 0;
  while (me.act && steps < 60) { duel.step(); steps++; }
  near(.25 * 120, steps, 2, 'pump recovery steps');
  assert.equal(me.act, null);
  run(duel, 60);
  assert.equal(of(events, 'Release').length, 0, 'no Release event ever');
  assert.equal(duel.shot, null);
  assert.equal(duel.owner, me, 'still has the ball');
  assert.deepEqual(duel.state.attempts, [0, 0], 'a pump fake is not an attempt');
});

test('release at or after 0.20 s is a real release', () => {
  const {duel, events} = make('no-pump');
  duel.press('shot');
  run(duel, 25);
  duel.press('release');
  run(duel, 30);
  assert.equal(of(events, 'PumpFake').length, 0);
  assert.equal(of(events, 'Release').length, 1);
});

// ---------------------------------------------------------------- lock durations
test('block: act ends by 0.55 s and cooldown is 0.45 s', () => {
  const {duel, me} = make('block', {first: 'cpu1'});
  assert.equal(duel.press('shot'), true);
  assert.equal(me.act.kind, 'block');
  near(V4.locks.blockCool, me.cool, 1e-9);
  assert.equal(V4.locks.blockCool, .45);
  let steps = 0, coolEnd = null;
  while (me.act && steps < 120) {
    duel.step(); steps++;
    if (coolEnd === null && me.cool === 0) coolEnd = steps;
  }
  assert.ok(steps <= Math.ceil(.55 * 120) + 1, 'block ended after ' + steps + ' steps');
  near(.45 * 120, coolEnd, 2, 'cooldown steps');
  assert.ok(me.jump === 0 || me.jump < 1e-6, 'landed');
});

test('steal: cooldown 0.60 s; missed steal slows the defender ~0.5 s', () => {
  const {duel, events, me, opp} = make('steal-miss', {first: 'cpu1'});
  opp.x = 2; opp.z = 0; me.x = 3.95; me.z = 0;      // ball carrier is 2 m away: the swipe cannot reach
  duel.step();
  assert.equal(duel.press('cross'), true);
  assert.equal(me.act.kind, 'steal');
  near(.60, me.cool, 1e-9);
  assert.equal(of(events, 'StealWindup').length, 1);
  assert.equal(of(events, 'StealWindup')[0].target, 'cpu1');
  let steps = 0;
  while (me.act && steps < 120) { duel.step(); steps++; }
  near(V4.steal.endS * 120, steps, 2, 'steal act length');
  assert.equal(of(events, 'Steal').length, 0);
  near(.5, me.slow, .02, 'slow after missed steal');
  assert.equal(V4.locks.stealMissSlowS, .5);
  near(.10, me.cool, .02, 'cooldown remaining at act end (0.60 - 0.50)');
  run(duel, 66);
  assert.equal(me.slow, 0);
});

for (const [name, dist, kind] of [['dunk', 1.1, 'dunk'], ['layup', 2.7, 'lay']]) {
  test(`${name}: act ends within 0.85 s and jump is 0 at the end`, () => {
    const {duel, events, me} = make('finish-' + name);
    me.x = 8 - dist; me.z = 0;
    assert.equal(duel.press('finish'), true);
    assert.equal(me.act.kind, kind);
    let steps = 0, maxJump = 0;
    while (me.act && steps < 200) { duel.step(); steps++; maxJump = Math.max(maxJump, me.jump); }
    assert.ok(steps <= Math.ceil(.85 * 120) + 1, 'lock lasted ' + steps + ' steps');
    assert.ok(steps >= .84 * 120 - 2, 'lock is the full 0.85 s: ' + steps);
    assert.equal(me.jump, 0, 'jump 0 at end of lock');
    assert.ok(maxJump > .4, 'did jump: ' + maxJump);
    assert.equal(of(events, 'Release').length, 1);
  });
}

// ---------------------------------------------------------------- facing
test('ball carrier faces movement when speed > 2 m/s and > 3 m from the hoop', () => {
  const {duel, me} = make('facing');
  run(duel, 80, {x: 0, z: 4});                       // run along the arc at 5 m/s
  const speed = Math.hypot(me.vx, me.vz);
  assert.ok(speed > 4.5, 'speed ' + speed);
  assert.ok(hoopDistance(me) > 3);
  assert.ok(me.fz > .9, 'facing movement (+z): ' + [me.fx, me.fz]);
});

test('ball carrier faces the hoop when slow or inside 3 m', () => {
  const slow = make('facing-slow');
  run(slow.duel, 80, {x: 0, z: .2});                 // creeps at ~1 m/s
  assert.ok(Math.hypot(slow.me.vx, slow.me.vz) < 2);
  const toHoop = [8 - slow.me.x, -slow.me.z], l = Math.hypot(...toHoop);
  assert.ok((slow.me.fx * toHoop[0] + slow.me.fz * toHoop[1]) / l > .97, 'faces hoop when slow');

  const close = make('facing-close');
  close.me.x = 5.5; close.me.z = -1.5; close.opp.x = .5; close.opp.z = 3;
  run(close.duel, 60, {x: 0, z: 4});
  assert.ok(Math.hypot(close.me.vx, close.me.vz) > 2, 'moving fast');
  assert.ok(hoopDistance(close.me) < 3, 'inside 3 m ' + hoopDistance(close.me));
  const t = [8 - close.me.x, -close.me.z], tl = Math.hypot(...t);
  assert.ok((close.me.fx * t[0] + close.me.fz * t[1]) / tl > .9, 'faces hoop when close');
});

// ---------------------------------------------------------------- shot context
test('ShotContext is emitted before the Release of the same shot', () => {
  const {duel, events} = make('ctx-order');
  duel.press('shot');
  run(duel, 62);
  duel.press('release');
  run(duel, 4);
  const ctx = events.findIndex(e => e.type === 'ShotContext');
  const rel = events.findIndex(e => e.type === 'Release');
  assert.ok(ctx >= 0 && rel >= 0 && ctx < rel, `ShotContext ${ctx} before Release ${rel}`);
  const c = events[ctx], r = events[rel];
  assert.equal(c.player, r.player);
  near(r.green, c.greenWidth, 1e-9, 'Release.green equals last ShotContext width');
  assert.ok(c.greenStart < .52 && c.greenEnd > .52);
});

test('defender standing 1.5 m away: ShotContext open, pressure 0', () => {
  const {duel, events, me, opp} = make('ctx-open');
  opp.x = me.x + 1.5; opp.z = me.z;
  duel.press('shot');
  const c = of(events, 'ShotContext');
  assert.equal(c.length, 1);
  assert.equal(c[0].state, 'open');
  assert.equal(c[0].pressure, 0);
  assert.equal(c[0].contestJump, false);
});

test('contested vs open: pressure state differs and greenWidth narrows with pressure', () => {
  const open = make('ctx-w-open'); open.opp.x = open.me.x + 3; open.duel.press('shot');
  const hot = make('ctx-w-hot'); hot.opp.x = hot.me.x + .7; hot.duel.press('shot');
  const o = of(open.events, 'ShotContext')[0], h = of(hot.events, 'ShotContext')[0];
  assert.equal(o.state, 'open');
  assert.equal(h.state, 'contested');
  assert.ok(h.pressure > 0 && o.pressure === 0);
  assert.ok(h.greenWidth < o.greenWidth, `${h.greenWidth} < ${o.greenWidth}`);
  assert.ok(h.greenWidth >= V4.shot.minGreenHalfS * 2);
  // pure-function checks of the same rule
  assert.ok(greenHalf(6, 1) < greenHalf(6, .5) && greenHalf(6, .5) < greenHalf(6, 0));
  assert.ok(greenHalf(8, 0) < greenHalf(6, 0), 'distance also narrows the window');
  const a = {x: 2, z: 0, dir: 1}, mk = x => ({x, z: 0, act: null, jump: 0});
  assert.equal(pressure(a, mk(3.5)).value, 0);
  assert.ok(pressure(a, mk(2.6)).value >= .55);
});

// ---------------------------------------------------------------- rebound target / block impact
function missingShot(id, release, extra = {}) {
  const ctx = make(id, extra);
  ctx.duel.press('shot');
  while (ctx.me.act && !(ctx.me.act.t >= release)) ctx.duel.step();
  ctx.duel.press('release');
  return ctx;
}

test('a miss emits ReboundTarget{x,z,timeMs} before the rebound pickup', () => {
  let found = null;
  for (let ms = 300; ms <= 900 && !found; ms += 20) {
    const c = missingShot('reb-' + ms, ms / 1000);
    c.duel.human = 'you';
    for (let i = 0; i < 120 * 8 && !c.events.some(e => ['Rebound', 'Out', 'Score'].includes(e.type)); i++) {
      // human keeps chasing so a pickup is reached in play
      const b = c.duel.ball.p;
      c.duel.step(c.duel.shot?.loose ? {x: (b[0] - c.me.x) * 1.5, z: (b[2] - c.me.z) * 1.5} : undefined);
    }
    if (c.events.some(e => e.type === 'ReboundTarget') && c.events.some(e => e.type === 'Rebound')) found = c;
  }
  assert.ok(found, 'some seeded miss stays in play and is picked up');
  const ev = found.events;
  const t = ev.find(e => e.type === 'ReboundTarget');
  assert.ok(Number.isFinite(t.x) && Number.isFinite(t.z) && Number.isFinite(t.timeMs) && t.timeMs > 0);
  assert.equal(t.reason, 'miss');
  const miss = ev.findIndex(e => e.type === 'Miss'), tgt = ev.indexOf(t), pick = ev.findIndex(e => e.type === 'Rebound');
  assert.ok(miss >= 0 && miss < tgt && tgt < pick, `Miss ${miss} < ReboundTarget ${tgt} < Rebound ${pick}`);
  assert.ok(t.shotId === ev.find(e => e.type === 'Release').shotId);
});

test('a block emits BlockImpact with hitstopMs 80', () => {
  let found = null;
  outer: for (let lead = 4; lead <= 40; lead++) for (const gapX of [.35, .5, .65]) {
    const {duel, events, me, opp} = make(`blk-${lead}-${gapX}`);
    opp.x = me.x + gapX; opp.z = me.z;
    duel.press('shot');
    run(duel, lead);
    duel.defend(opp, 'block');       // same entry the CPU and a human block press use
    run(duel, 90);
    if (events.some(e => e.type === 'BlockImpact')) { found = {duel, events}; break outer; }
  }
  assert.ok(found, 'a timed block connects');
  const {events, duel} = found;
  const i = events.findIndex(e => e.type === 'BlockImpact'), b = events.findIndex(e => e.type === 'Block');
  assert.ok(b >= 0 && b < i, 'Block precedes BlockImpact');
  const imp = events[i];
  assert.equal(imp.hitstopMs, 80);
  assert.equal(imp.player, 'cpu1');
  assert.equal(imp.shooter, 'you');
  assert.equal(imp.position.length, 3);
  assert.equal(V4.block.hitstopMs, 80);
  assert.equal(duel.hitstop > 0 || events.some(e => e.type === 'Release' && e.feedback === 'BLOCKED') || duel.shot?.blocked === true, true);
});

// ---------------------------------------------------------------- half court
test('half court: first possession starts at the top of the arc (x = 2.0), both attack east', () => {
  const {duel, events, me, opp} = make('half-start');
  assert.equal(duel.format, 'half');
  assert.equal(me.x, 2.0); assert.equal(me.z, 0);
  assert.equal(opp.x, V4.half.defenderX);
  assert.ok(hoopDistance(me) > 5.25, 'checked at/after the arc');
  assert.equal(me.dir, 1); assert.equal(opp.dir, 1);
  const hint = of(events, 'HalfCourtCameraHint');
  assert.equal(hint.length, 1);
  assert.equal(hint[0].mode, 'check');
  assert.deepEqual(hint[0].hoop, [8, 3.05, 0]);
  assert.deepEqual(hint[0].checkSpot, [2, 0, 0]);
  // a CPU-first possession starts at the same spot
  const second = make('half-start-cpu', {first: 'cpu1'});
  assert.equal(second.opp.x, 2.0);
  assert.equal(second.me.x, V4.half.defenderX);
});

const makeBasket = (id, first = 'you') => make(id, {first});

test('half court: after a made basket the new attacker starts at x = 2.0', () => {
  const {duel, events, me, opp} = makeBasket('half-made');
  duel.press('shot');
  run(duel, 62);
  duel.press('release');
  for (let i = 0; i < 120 * 6 && !of(events, 'scoreChanged').length; i++) duel.step();
  assert.equal(of(events, 'scoreChanged').length, 1, 'made the open green shot');
  const changed = events.find(e => e.type === 'possessionChanged');
  assert.equal(changed.reason, 'MadeBasket');
  for (let i = 0; i < 120 * 2 && duel.dead > 0; i++) duel.step();
  duel.step();
  assert.equal(duel.owner, opp, 'opponent has the ball');
  assert.equal(opp.x, 2.0); assert.equal(opp.z, 0);
  assert.equal(me.x, V4.half.defenderX);
  assert.equal(duel.state.clearRequired, null, 'no clear after a make');
  assert.equal(of(events, 'HalfCourtCameraHint').filter(e => e.mode === 'check').length, 2);
});

// A steal in half court: human defends the idle cpu1 ball carrier.
function stealOnce() {
  for (const gapX of [.7, .85, 1.0, .55]) for (const dz of [-.46, -.3, 0, .3]) for (let pre = 60; pre < 100; pre += 3) {
    const c = make(`steal-${gapX}-${dz}-${pre}`, {first: 'cpu1'});
    c.opp.x = 5.2; c.opp.z = 0;           // inside the 5.25 m arc, so a clear is needed
    c.me.x = c.opp.x + gapX; c.me.z = c.opp.z + dz;
    run(c.duel, pre);
    c.duel.press('cross');
    run(c.duel, 60);
    if (of(c.events, 'Steal').length) return c;
  }
  return null;
}

test('half court: a steal requires the stealer to clear the ball beyond the arc', () => {
  const c = stealOnce();
  assert.ok(c, 'a timed swipe steals the ball');
  const {duel, events} = c;
  assert.equal(of(events, 'Steal')[0].player, 'you');
  assert.equal(duel.state.possession, 'you');
  assert.equal(duel.state.clearRequired, 'you');
  assert.equal(of(events, 'clearRequired')[0].player, 'you');
  assert.ok(of(events, 'HalfCourtCameraHint').some(e => e.mode === 'clear'));
  // a shot while the clear is pending is refused
  assert.equal(duel.charge(duel.owner), false);
  // walk out beyond the arc: ballCleared fires, hint goes live
  const bot = new ReferenceBotV4('Shooter');
  for (let i = 0; i < 120 * 4 && duel.state.clearRequired; i++) {
    bot.onEvent({type: 'noop'}, duel);
    duel.step({x: (V4.half.clearX - c.me.x) * 1.5, z: 0});
  }
  assert.equal(duel.state.clearRequired, null, 'ball cleared');
  assert.ok(of(events, 'ballCleared').length === 1);
  assert.ok(of(events, 'HalfCourtCameraHint').some(e => e.mode === 'live'));
});

test('half court: defensive rebound requires a clear; offensive rebound resets the clock to 8 s', () => {
  let defensive = null, offensive = null;
  for (let ms = 300; ms <= 900 && !(defensive && offensive); ms += 10) {
    // defensive: cpu1 keeps its Hard brain and fights for the board
    if (!defensive) {
      const events = [];
      const duel = new Duel(spec('reb-def-' + ms), cpuCourt(), {seed: 42, human: 'you', emit: e => events.push(e)});
      duel.press('shot');
      while (duel.players[0].act && !(duel.players[0].act.t >= ms / 1000)) duel.step();
      duel.press('release');
      for (let i = 0; i < 120 * 6 && !of(events, 'clearRequired').length && !of(events, 'Out').length; i++) duel.step();
      if (of(events, 'clearRequired').length && of(events, 'Rebound').length) defensive = {duel, events};
    }
    // offensive: opponent idle, shooter chases and takes its own miss
    if (!offensive) {
      const c = missingShot('reb-off-' + ms, ms / 1000);
      let clock = null;
      const emit0 = c.duel.emit;
      c.duel.emit = e => { if (e.type === 'offensiveRebound') clock = {event: e, state: c.duel.state.shotClockMs}; emit0(e); };
      for (let i = 0; i < 120 * 6 && !clock && !of(c.events, 'Out').length; i++) {
        const b = c.duel.ball.p;
        c.duel.step(c.duel.shot?.loose ? {x: (b[0] - c.me.x) * 1.5, z: (b[2] - c.me.z) * 1.5} : undefined);
      }
      if (clock) offensive = {...c, clock};
    }
  }
  assert.ok(defensive, 'found a miss rebounded by the CPU');
  assert.ok(offensive, 'found a miss rebounded by the shooter');
  const ev = defensive.events;
  assert.equal(of(ev, 'clearRequired')[0].player, 'cpu1');
  assert.equal(defensive.duel.state.clearRequired === 'cpu1' || of(ev, 'ballCleared').length > 0, true);
  assert.ok(of(ev, 'HalfCourtCameraHint').some(e => e.mode === 'clear'));
  assert.equal(offensive.clock.event.shotClockMs, 8000);
  assert.equal(offensive.clock.state, 8000);
  assert.equal(V3.offensiveReboundMs, 8000);
  assert.equal(offensive.duel.state.clearRequired, null, 'no clear on an offensive board');
});

test('half court: ball beyond the half line is Out', () => {
  const {duel, events, me} = make('half-out');
  run(duel, 30);
  // The bounded carrier cannot reach the line by itself (x >= 0.32), so push the live ball over it.
  duel.ball.p[0] = -3;                 // well past the line (-0.3)
  duel.step();
  assert.equal(of(events, 'Out').length, 1);
  const pc = of(events, 'possessionChanged')[0];
  assert.equal(pc.reason, 'Turnover');
  assert.equal(pc.to, 'cpu1');
  assert.equal(me.x >= V4.half.minX - 1e-9, true, 'player is clamped to the half court');
  const out = make('half-out-inside');
  out.duel.ball.p[0] = V4.half.halfLine + .1;
  run(out.duel, 1);
  assert.equal(of(out.events, 'Out').length, 0, 'inside the line is live');
});

test('half court cpu-vs-cpu match completes with a valid replayable record', () => {
  const play = () => {
    const events = [];
    const duel = new Duel(spec('half-cpu-cpu', {players: ['cpu1', 'cpu2'], first: 'cpu1', difficulty: 'Medium'}),
      cpuCourt(), {seed: 99, human: null, emit: e => events.push(e)});
    for (let i = 0; i < 120 * 600 && !duel.done; i++) duel.step();
    assert.ok(duel.done);
    return {record: duel.match.result(), events};
  };
  const a = play();
  assert.deepEqual(validateResult(a.record), a.record);
  assert.ok(a.record.history.some(e => e.type === 'shotMade'));
  assert.ok(a.events.some(e => e.type === 'HalfCourtCameraHint'));
  assert.ok(of(a.events, 'Release').every(e => e.player === 'cpu1' || e.player === 'cpu2'));
  const b = play();
  assert.deepEqual(a.record, b.record, 'same seed replays identically');
});

test('every reference bot style completes a half-court match against a CPU (validated)', () => {
  for (const style of styles) {
    const bot = new ReferenceBotV4(style);
    const sp = {matchId: 'bot-' + style, difficulty: 'Medium', players: ['test', 'cpu2'], firstPossession: 'test', format: 'half'};
    let duel;
    duel = new Duel(sp, cpuCourt(), {seed: 5, human: 'test', emit: e => bot.onEvent(e, duel)});
    for (let i = 0; i < 120 * 600 && !duel.done; i++) duel.step(bot.input(duel));
    assert.ok(duel.done, style + ' finished');
    const r = duel.match.result();
    assert.deepEqual(validateResult(r), r);
    if (style === 'PumpFaker') assert.ok(bot.pumps > 0, 'PumpFaker actually pump-faked');
  }
});

test('Crosser presses cross 150 ms after a steal windup that targets it', () => {
  let checked = false;
  for (const seed of [7, 3, 11, 19, 23, 31]) {
    const bot = new ReferenceBotV4('Crosser');
    const crosses = [], events = [];
    const sp = {matchId: 'crosser' + seed, difficulty: 'Hard', players: ['test', 'cpu1'], firstPossession: 'test', format: 'half'};
    let duel;
    duel = new Duel(sp, cpuCourt(), {seed, human: 'test', emit: e => {
      events.push({...e, at: duel?.time ?? 0});
      if (duel) bot.onEvent(e, duel);
    }});
    const origPress = duel.press.bind(duel);
    duel.press = b => { if (b === 'cross') crosses.push(duel.time); return origPress(b); };
    for (let i = 0; i < 120 * 600 && !duel.done; i++) duel.step(bot.input(duel));
    const windups = events.filter(e => e.type === 'StealWindup' && e.target === 'test');
    if (!windups.length) continue;
    // Windups can overlap an earlier pending reaction (ignored by the bot), so every cross maps to a windup.
    assert.ok(crosses.length >= 1 && crosses.length <= windups.length);
    for (const c of crosses) {
      const w = windups.filter(x => x.at <= c - .150 + 1e-6).pop();
      assert.ok(w, 'a windup precedes each cross');
      assert.ok(c - w.at < .150 + DT * 2, 'reaction ' + (c - w.at));
    }
    checked = true; break;
  }
  assert.ok(checked, 'CPU attempted at least one steal on the Crosser');
});

// ---------------------------------------------------------------- fairness
test('rival profiles change decision keys only: aimError, lead, anticipate, recoverGap identical to V3', () => {
  const decision = new Set(['profile', 'drive', 'mid', 'outside', 'finishRange', 'guardGap', 'stealBias', 'contestBias']);
  const profiles = ['All-Rounder', 'Shooter', 'Slasher', 'Defender'];
  assert.deepEqual(Object.keys(V4.profiles).sort(), [...profiles].sort());
  for (const level of ['Easy', 'Medium', 'Hard']) for (const profile of profiles) {
    const p = profilePolicy(level, profile), base = V3.tactics[level];
    for (const k of ['aimError', 'lead', 'anticipate', 'recoverGap']) assert.strictEqual(p[k], base[k], `${level}/${profile}/${k}`);
    for (const k of Object.keys(base)) if (!decision.has(k)) assert.deepEqual(p[k], base[k], `${level}/${profile}/${k}`);
    for (const k of Object.keys(p)) assert.ok(decision.has(k) || k in base, 'no new non-decision key ' + k);
  }
  for (const [name, mods] of Object.entries(V4.profiles))
    for (const k of Object.keys(mods)) assert.ok(['drive', 'mid', 'outside', 'finishRange', 'guardGap', 'stealBias', 'contestBias'].includes(k), `${name}.${k} is a decision key`);
});
