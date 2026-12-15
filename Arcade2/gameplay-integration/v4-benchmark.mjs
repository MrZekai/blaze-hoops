// V4 physical benchmark. Usage: node v4-benchmark.mjs [matchesPerDifficulty=100] [robot|human]
// robot: timing-perfect bots. human: ReferenceBotV4(style,{seed,timingSigmaS:.045}) for all match play (shot trials a,b stay sigma 0).
// Test-only: drives the real Duel (cpuCourt, human 'test') with ReferenceBotV4. Prints one JSON.
import {Duel, cpuCourt, hoopDistance} from './duel.mjs';
import {ReferenceBotV4, idleBrain, styles} from './v4-bots.mjs';
import {validateResult, seededRandom} from '../gameplay-systems/index.mjs';
import {V4, rivalOf} from '../gameplay-systems/v4-config.mjs';
import {DT} from '../g1r/world.mjs';

const levels = ['Easy', 'Medium', 'Hard'];
const N = Number(process.argv[2] ?? 100);
if (!Number.isInteger(N) || N < 1 || N > 2000) throw Error('Usage: node v4-benchmark.mjs [matchesPerDifficulty=100]');
const MODE = process.argv[3] ?? 'robot';
if (!['robot', 'human'].includes(MODE)) throw Error('Mode must be robot or human');
const SIGMA = MODE === 'human' ? .045 : 0;
const SHOTS = 300, METER = .52;
const pct = (n, d) => d ? +(100 * n / d).toFixed(2) : null;
const r3 = x => +x.toFixed(3);
const t0 = Date.now();
const cpuIds = Array.from({length: 7}, (_, i) => 'cpu' + (i + 1));
const seedOf = (i, salt = 0) => (Math.imul(i + 1, 2654435761) + Math.imul(salt + 1, 40503)) >>> 0;

// ------------------------------------------------------------------ (a)(b) open shots
function shotTrial(i, mode, defender) {
  const rnd = seededRandom(7000 + i);
  const r = 5.5 + rnd() * 1.3, th = (rnd() * 2 - 1) * .6;
  const x = 8 - r * Math.cos(th), z = r * Math.sin(th);
  const [u, v] = [(8 - x) / r, -z / r];
  const events = [];
  const duel = new Duel({matchId: 'open:' + i, difficulty: 'Hard', players: ['test', 'cpu1'], firstPossession: 'test', format: 'half'},
    cpuCourt(), {seed: seedOf(i, 11), human: 'test', emit: e => events.push(e)});
  const a = duel.players[0], d = duel.players[1];
  d.brain = idleBrain();
  Object.assign(a, {x, z, fx: u, fz: v, vx: 0, vz: 0});
  if (defender === 'far') {
    let best = null;
    for (let k = 0; k < 24; k++) {
      const p = k * Math.PI / 12, dx = x + 6 * Math.cos(p), dz = z + 6 * Math.sin(p);
      if (dx < .5 || dx > 8.6 || Math.abs(dz) > 4.6) continue;
      const hd = Math.hypot(8 - dx, dz);
      if (!best || hd > best.hd) best = {dx, dz, hd};
    }
    Object.assign(d, {x: best.dx, z: best.dz});
  } else Object.assign(d, {x: x + 1.5 * u, z: z + 1.5 * v}); // standing, 1.5 m in front
  duel.take(a);
  duel.press('shot');
  const ctx = events.filter(e => e.type === 'ShotContext').pop();
  const gw = ctx.greenWidth, half = gw / 2;
  let released = false;
  for (let s = 0; s < 120 * 3 && !released; s++) {
    const t = a.act.t;
    // Press on the fixed step that lands closest to the intended point, never outside the green.
    const go = mode === 'centre' ? t + DT / 2 >= METER
      : mode === 'early' ? t >= METER - half + .001
        : t + DT > METER + half - .001;
    if (go) { duel.press('release'); released = true; } else duel.step();
  }
  let outcome = null;
  for (let s = 0; s < 120 * 6 && !outcome; s++) {
    duel.step();
    outcome = events.some(e => e.type === 'Score') ? 'made' : events.some(e => e.type === 'Miss' || e.type === 'Out') ? 'miss' : null;
  }
  const rel = events.find(e => e.type === 'Release');
  return {made: outcome === 'made', gw, errMs: rel.timingErrorMs, perfect: rel.feedback === 'PERFECT', contested: rel.contested, pressure: rel.quality, dist: rel.distance};
}
function shotBlock(defender) {
  const out = {};
  for (const mode of ['centre', 'early', 'late']) {
    let made = 0, perfect = 0, gw = 0, contested = 0, err = 0;
    for (let i = 0; i < SHOTS; i++) {
      const r = shotTrial(i, mode, defender);
      made += r.made; perfect += r.perfect; gw += r.gw; contested += r.contested; err += r.errMs;
    }
    out[mode] = {n: SHOTS, madePct: pct(made, SHOTS), perfectFeedbackPct: pct(perfect, SHOTS), meanGreenWidthMs: +(gw / SHOTS * 1000).toFixed(1), meanTimingErrorMs: +(err / SHOTS).toFixed(1), contestedShots: contested};
  }
  return out;
}

// ------------------------------------------------------------------ matches
function playMatch({difficulty, style, cpu, first, seed, format = 'half'}) {
  const bot = MODE === 'human' ? new ReferenceBotV4(style, {seed, timingSigmaS: SIGMA}) : new ReferenceBotV4(style);
  const spec = {matchId: `v4:${format}:${difficulty}:${style}:${cpu}:${seed}`, difficulty, players: ['test', cpu], firstPossession: first === 'test' ? 'test' : cpu, format};
  const m = {releasesTest: 0, releasesCpu: 0, blocksCpu: 0, blocksTest: 0, stealsCpu: 0, stealsTest: 0, windupsOnTest: 0, windupsOnTestWithBall: 0, pumps: 0, live: 0, carry: 0, carryBackcourt: 0, crosses: 0, steps: 0};
  let g;
  g = new Duel(spec, cpuCourt(), {seed, human: 'test', emit: e => {
    if (g) bot.onEvent(e, g);
    if (e.type === 'Release') e.player === 'test' ? m.releasesTest++ : m.releasesCpu++;
    else if (e.type === 'Block') e.player === 'test' ? m.blocksTest++ : m.blocksCpu++;
    else if (e.type === 'Steal') e.player === 'test' ? m.stealsTest++ : m.stealsCpu++;
    else if (e.type === 'StealWindup' && e.target === 'test') { m.windupsOnTest++; if (g && g.owner.id === 'test' && !g.shot) m.windupsOnTestWithBall++; }
    else if (e.type === 'PumpFake') m.pumps++;
  }});
  for (let i = 0; i < 120 * 600 && !g.done; i++) {
    if (!g.dead && !g.done) {
      m.live++;
      const o = g.owner;
      if (!g.shot) {
        if (g.state.clearRequired === o.id || hoopDistance(o) > 7.25) m.carry++;
        if (o.x * o.dir <= 0) m.carryBackcourt++;
      }
    }
    g.step(bot.input(g));
  }
  if (!g.done) throw Error('Benchmark match exceeded limit: ' + spec.matchId);
  const r = g.match.result();
  validateResult(r);
  m.crosses = bot.crosses; m.steps = g.stepCount;
  m.win = r.winner === cpu ? 1 : 0;
  m.scoreTest = g.state.scores[0]; m.scoreCpu = g.state.scores[1];
  return m;
}
const sum = (list, k) => list.reduce((s, m) => s + m[k], 0);

const out = {benchmark: 'v4', mode: MODE, timingSigmaS: SIGMA, matchesPerDifficulty: N, shotsPerCell: SHOTS, physical: true, node: process.version};

// (a) and (b)
const open = shotBlock('far'), near = shotBlock('near');
out.openShots = {
  ...open,
  edgeDiffPts: +Math.abs(open.early.madePct - open.late.madePct).toFixed(2)
};
out.defenderInFront1_5m = {
  ...near,
  dropVsOpenCentrePts: +(open.centre.madePct - near.centre.madePct).toFixed(2),
  stateNote: 'defender standing at 1.5 m: pressure 0 / contested shots = ' + near.centre.contestedShots
};
out.timings = {shotsSec: +((Date.now() - t0) / 1000).toFixed(1)};

// (c) CPU block rate vs PumpFaker
const pumpMatches = Math.max(30, Math.ceil(N * .4));
out.pumpFakerBlockRate = {};
for (const difficulty of levels) {
  const list = [];
  for (let i = 0; i < pumpMatches; i++) list.push(playMatch({difficulty, style: 'PumpFaker', cpu: cpuIds[i % 7], first: i % 2 ? 'test' : 'cpu', seed: seedOf(i, 31)}));
  const rel = sum(list, 'releasesTest'), blk = sum(list, 'blocksCpu');
  out.pumpFakerBlockRate[difficulty] = {matches: pumpMatches, testReleases: rel, cpuBlocks: blk, pumpFakes: sum(list, 'pumps'), blockRatePct: pct(blk, rel)};
}
out.timings.blockSec = +((Date.now() - t0) / 1000).toFixed(1);

// (d)(e)(f) rotation matches
out.perDifficulty = [];
const winRange = {Easy: [20, 35], Medium: [45, 55], Hard: [65, 80]};
for (const difficulty of levels) {
  const all = [];
  for (let i = 0; i < N; i++) {
    const style = styles[i % 5], cpu = cpuIds[i % 7];
    all.push({style, cpu, profile: rivalOf(cpu).profile, ...playMatch({difficulty, style, cpu, first: i % 2 ? 'test' : 'cpu', seed: seedOf(i, 7)})});
  }
  const by = (key, vals) => Object.fromEntries(vals.map(v => {
    const l = all.filter(m => m[key] === v);
    return [v, {matches: l.length, cpuWinPct: pct(sum(l, 'win'), l.length)}];
  }));
  const stealsTotal = sum(all, 'stealsCpu') + sum(all, 'stealsTest');
  // Crosser evasion: rotation matches + dedicated Crosser-only matches for a larger sample.
  const dedicated = [];
  for (let i = 0; i < Math.max(40, Math.ceil(N * .4)); i++) dedicated.push(playMatch({difficulty, style: 'Crosser', cpu: cpuIds[i % 7], first: i % 2 ? 'test' : 'cpu', seed: seedOf(i, 53)}));
  const cr = all.filter(m => m.style === 'Crosser');
  const ev = list => ({matches: list.length, cpuWindupsOnCrosser: sum(list, 'windupsOnTestWithBall'), cpuStealsOnCrosser: sum(list, 'stealsCpu'),
    evasionPct: sum(list, 'windupsOnTestWithBall') ? +(100 * (1 - sum(list, 'stealsCpu') / sum(list, 'windupsOnTestWithBall'))).toFixed(2) : null, crossesPressed: sum(list, 'crosses')});
  const v3set = all.filter(m => ['Passive', 'Driver', 'Shooter'].includes(m.style));
  const cpuWin = pct(sum(all, 'win'), all.length), cpuWinV3 = pct(sum(v3set, 'win'), v3set.length);
  out.perDifficulty.push({
    difficulty, matches: all.length, validated: all.length,
    cpuWinPctAll5: cpuWin, cpuWinPctV3Set: cpuWinV3, v3SetMatches: v3set.length, winTarget: winRange[difficulty],
    winPassAll5: cpuWin >= winRange[difficulty][0] && cpuWin <= winRange[difficulty][1],
    winPassV3Set: cpuWinV3 >= winRange[difficulty][0] && cpuWinV3 <= winRange[difficulty][1],
    byBot: by('style', styles), byCpuProfile: by('profile', ['All-Rounder', 'Defender', 'Slasher', 'Shooter']), byCpu: by('cpu', cpuIds),
    stealsPerMatch: r3(stealsTotal / all.length), cpuStealWindupsOnTest: sum(all, 'windupsOnTest'), cpuSteals: sum(all, 'stealsCpu'), humanSteals: sum(all, 'stealsTest'),
    crosserEvasionRotation: ev(cr), crosserEvasionPooled: ev([...cr, ...dedicated]),
    halfCourtCarrySharePct: pct(sum(all, 'carry'), sum(all, 'live')), liveSteps: sum(all, 'live'),
    meanSecondsPerMatch: r3(sum(all, 'steps') / all.length / 120),
    cpuReleasesPerMatch: r3(sum(all, 'releasesCpu') / all.length), testReleasesPerMatch: r3(sum(all, 'releasesTest') / all.length)
  });
  out.timings[difficulty + 'Sec'] = +((Date.now() - t0) / 1000).toFixed(1);
}

// (e) full-court comparison: owner in own backcourt (x * dir <= 0)
const fullN = Math.max(20, Math.ceil(N * .3));
out.fullCourtComparison = {};
for (const difficulty of levels) {
  const list = [];
  for (let i = 0; i < fullN; i++) list.push(playMatch({difficulty, style: styles[i % 5], cpu: cpuIds[i % 7], first: i % 2 ? 'test' : 'cpu', seed: seedOf(i, 91), format: 'full'}));
  out.fullCourtComparison[difficulty] = {matches: fullN, ownerInOwnBackcourtSharePct: pct(sum(list, 'carryBackcourt'), sum(list, 'live')), halfStyleMetricSharePct: pct(sum(list, 'carry'), sum(list, 'live'))};
}

// ------------------------------------------------------------------ targets
const pd = Object.fromEntries(out.perDifficulty.map(r => [r.difficulty, r]));
const T = (name, value, target, pass) => ({name, value, target, result: pass ? 'PASS' : 'FAIL'});
out.targets = [
  T('a) open green-centre make %', open.centre.madePct, '>=95', open.centre.madePct >= 95),
  T('a) |early edge - late edge| make % points', out.openShots.edgeDiffPts, '<=10', out.openShots.edgeDiffPts <= 10),
  T('b) make % drop with standing defender 1.5 m', out.defenderInFront1_5m.dropVsOpenCentrePts, '<=5', out.defenderInFront1_5m.dropVsOpenCentrePts <= 5),
  T('c) Hard CPU block rate vs PumpFaker %', out.pumpFakerBlockRate.Hard.blockRatePct, '<=25', out.pumpFakerBlockRate.Hard.blockRatePct <= 25),
  ...levels.map(l => T(`d) ${l} steals/match`, pd[l].stealsPerMatch, '1..3', pd[l].stealsPerMatch >= 1 && pd[l].stealsPerMatch <= 3)),
  ...levels.map(l => T(`d) ${l} Crosser evasion % (pooled)`, pd[l].crosserEvasionPooled.evasionPct, '>=60', pd[l].crosserEvasionPooled.evasionPct >= 60)),
  ...levels.map(l => T(`e) ${l} half-court carry share %`, pd[l].halfCourtCarrySharePct, '<=8', pd[l].halfCourtCarrySharePct <= 8)),
  ...levels.map(l => T(`f) ${l} CPU win % (V3 bot set)`, pd[l].cpuWinPctV3Set, pd[l].winTarget.join('-'), pd[l].winPassV3Set)),
  ...levels.map(l => T(`f) ${l} CPU win % (all 5 styles)`, pd[l].cpuWinPctAll5, pd[l].winTarget.join('-'), pd[l].winPassAll5))
];
out.allTargetsPass = out.targets.every(t => t.result === 'PASS');
out.runtimeSec = +((Date.now() - t0) / 1000).toFixed(1);
console.log(JSON.stringify(out, null, 2));
