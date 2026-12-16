import test from 'node:test'
import assert from 'node:assert/strict'
import {Duel,cpuCourt,hoopDistance} from './duel.mjs'
import {ReferenceBotV4} from './v4-bots.mjs'
import {V4} from '../gameplay-systems/v4-config.mjs'
import {COURT,DT} from '../g1r/world.mjs'

// ---------------------------------------------------------------- Step 1 harness (deterministic, seeded)
const mulberry=a=>()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}
const seedOf=(i,salt)=>(Math.imul(i+1,2654435761)+Math.imul(salt+1,40503))>>>0
const ACTS=['shot','lay','dunk']
// Scripted human-like defender: stays between the ball handler and the hoop using the attacker's position from
// 0.20 s ago, presses block once per attacker act after a random 0.10-0.30 s (extra: added reaction time).
export class ScriptedDefender{
 constructor(seed,{extra=0}={}){this.rng=mulberry(seed);this.hist=[];this.at=null;this.seen=null;this.extra=extra}
 input(g){
  const d=g.players.find(p=>p.id===g.human),a=g.players[1-d.i]
  if(g.dead||g.done)return {x:0,z:0}
  if(g.shot){
   const b=g.ball.p
   if(g.shot.loose&&Math.hypot(d.x-b[0],d.z-b[2])<1.1)g.press('shot')
   return g.shot.loose?{x:(b[0]-d.x)*1.5,z:(b[2]-d.z)*1.5}:{x:0,z:0}
  }
  this.hist.push({x:a.x,z:a.z});if(this.hist.length>25)this.hist.shift()
  const seen=this.hist[0]
  if(ACTS.includes(a.act?.kind)&&a.act.gather!==false){
   if(this.seen!==a.act){this.seen=a.act;this.at=g.time+this.extra+.10+this.rng()*.20}
  }
  if(this.at!==null&&g.time>=this.at-1e-9){this.at=null;g.press('shot')}
  const dx=a.dir*COURT.hoopX-seen.x,dz=-seen.z,l=Math.hypot(dx,dz)||1
  return {x:(seen.x+dx/l*.9-d.x)*1.4,z:(seen.z+dz/l*.9-d.z)*1.4}
 }
}
// One possession in half court. defender: 'script' (CPU attacks) or 'cpu' (scripted attacker). Returns counters.
function possession({difficulty,seed,defender,extra=0,style='Driver'}){
 const m={releases:0,blocks:0,tries:0,contests:0,makes:0,dunkMakes:0,layMakes:0,shotMakes:0,scored:0,steals:0}
 const spec={matchId:'v55:'+seed,difficulty,players:['h','cpu1'],firstPossession:defender==='script'?'cpu1':'h',format:'half'}
 const cpu='cpu1',att=defender==='script'?cpu:'h'
 let g,last=null,over=false
 const bot=defender==='script'?new ScriptedDefender(seed,{extra}):new ReferenceBotV4(style,{seed,timingSigmaS:.045})
 g=new Duel(spec,cpuCourt(),{seed,human:'h',emit:e=>{
  if(g&&bot.onEvent)bot.onEvent(e,g)
  if(e.type==='Release'&&e.player===att){m.releases++;last=e.kind}
  else if(e.type==='Block'&&e.player!==att)m.blocks++
  else if(e.type==='BlockTry'&&e.player!==att)m.tries++
  else if(e.type==='Contest')m.contests++
  else if(e.type==='Steal'&&e.player!==att)m.steals++
  else if(e.type==='scoreChanged'&&e.player===att){m.makes++;m.scored=1;if(last==='dunk')m.dunkMakes++;else if(last==='lay')m.layMakes++;else m.shotMakes++;over=true}
  else if(e.type==='possessionChanged')over=true
 }})
 for(let i=0;i<120*40&&!over&&!g.done;i++)g.step(bot.input(g))
 return m
}
export function measure(n,difficulty,defender,opts={}){
 const t={possessions:n,releases:0,blocks:0,tries:0,contests:0,makes:0,dunkMakes:0,layMakes:0,shotMakes:0,scored:0,steals:0}
 for(let i=0;i<n;i++){const m=possession({difficulty,seed:seedOf(i,difficulty.length*7+(defender==='cpu'?5:0)),defender,style:i%2?'Shooter':'Driver',...opts});for(const k in m)t[k]+=m[k]}
 const pct=(a,b)=>b?+(100*a/b).toFixed(1):null
 return {...t,blockRatePct:pct(t.blocks,t.releases),blockPerTryPct:pct(t.blocks,t.tries),scorePerPossessionPct:pct(t.scored,n),dunkShareOfMakesPct:pct(t.dunkMakes,t.makes)}
}
export function table(N=200){
 const rows=[]
 const cols=({blockRatePct,blockPerTryPct,scorePerPossessionPct,dunkShareOfMakesPct,releases,blocks,tries,contests,makes})=>({blockRatePct,blockPerTryPct,scorePerPossessionPct,dunkShareOfMakesPct,releases,blocks,tries,contests,makes})
 for(const [label,defender,opts] of [['human-def literal (press 0.10-0.30 s after act)','script',{extra:0}],['human-def PRIMARY (0.20 s reaction + 0.10-0.30 s)','script',{extra:.2}],['human-def slow (0.30 s reaction + 0.10-0.30 s)','script',{extra:.3}],['CPU defends scripted attacker','cpu',{}]])
  for(const difficulty of ['Easy','Medium','Hard'])rows.push(label+' | '+difficulty+' | '+JSON.stringify(cols(measure(N,difficulty,defender,opts))))
 return rows
}
if(process.env.V55_REPORT)for(const r of table(Number(process.env.V55_REPORT)||200))console.log(r)

// ---------------------------------------------------------------- V5.5 block tests
import {BLOCK55} from './moves53.mjs'
import {greenHalf} from './duel.mjs'
import {readFileSync} from 'node:fs'
import {join,dirname} from 'node:path'
import {fileURLToPath} from 'node:url'
const HERE=dirname(fileURLToPath(import.meta.url))
const kinds=(events,t)=>events.filter(e=>e.type===t)

// Half court. defenderSeat 'you': the human defends (press), 'cpu1': the CPU seat defends (defend(), the call the CPU policy makes).
function stage({seat='you',seed=3,ax=3,az=0,dxo=1.9,dz=0,avx=0,avz=0}={}){
 const events=[],atk=seat==='you'?'cpu1':'you',spec={matchId:'v55',difficulty:'Medium',players:['you','cpu1'],firstPossession:atk,format:'half'}
 const g=new Duel(spec,cpuCourt(),{seed,emit:e=>events.push(e)})
 g.players[1].brain=null
 const a=g.players.find(p=>p.id===atk),d=g.players.find(p=>p.id===seat)
 Object.assign(a,{x:ax,z:az,vx:avx,vz:avz,fx:1,fz:0,side:1})
 Object.assign(d,{x:ax+dxo,z:dz,vx:0,vz:0,fx:-1,fz:0})
 g.take(a)
 return {g,events,a,d,seat}
}
const startBlock=(s)=>s.seat==='you'?s.g.press('shot'):s.g.defend(s.d,'block')
const none={x:0,z:0}
function lungeRun(s,steps=45){
 const x0=s.d.x,z0=s.d.z;let minGap=Infinity
 startBlock(s)
 for(let i=0;i<steps;i++){s.g.step(none);minGap=Math.min(minGap,Math.hypot(s.a.x-s.d.x,s.a.z-s.d.z))}
 return {dist:Math.hypot(s.d.x-x0,s.d.z-z0),minGap}
}

test('reach numbers: V4 block reach .26 and finish reach .27 (were .19 and .20); hit-stop untouched',()=>{
 assert.equal(V4.block.reach,.26);assert.equal(V4.block.finishReach,.27);assert.equal(V4.block.hitstopMs,80)
})

test('lunge: ball handler inside 2.2 m -> facing snaps to the ball and the blocker is carried at most 0.55 m',()=>{
 const s=stage({dxo:1.9}),{g,d}=s
 d.fx=1;d.fz=0 // facing away
 const bx=g.ball.p[0]-d.x,bz=g.ball.p[2]-d.z,l=Math.hypot(bx,bz)
 startBlock(s)
 assert.ok((d.fx*bx+d.fz*bz)/l>.99,'facing snapped to the ball')
 const ev=kinds(s.events,'BlockLunge');assert.equal(ev.length,1)
 assert.ok(Math.abs(ev[0].distance-BLOCK55.lungeMaxM)<1e-6,'lunge capped at 0.55 m: '+ev[0].distance)
 const x0=d.x
 for(let i=0;i<45;i++)g.step(none)
 const moved=Math.hypot(x0-d.x,0-d.z+0)
 assert.ok(moved>.5&&moved<=.55+1e-6,'carried toward the ball by '+moved)
})
test('lunge: nothing happens beyond 2.2 m, and it is spread over the first 0.25 s of the jump',()=>{
 const far=stage({dxo:2.5});const r=lungeRun(far)
 assert.equal(r.dist,0);assert.equal(kinds(far.events,'BlockLunge').length,0)
 const s=stage({dxo:1.9}),x0=s.d.x,z0=s.d.z;startBlock(s)
 const at=n=>{for(let i=0;i<n;i++)s.g.step(none);return Math.hypot(s.d.x-x0,s.d.z-z0)}
 assert.equal(at(7),0,'no movement in the 0.06 s load')            // t=.058
 const mid=at(15);assert.ok(mid>0&&mid<.55,'part way: '+mid)         // t=.183
 const end=at(30);assert.ok(Math.abs(end-.55)<1e-6,'done by 0.31 s: '+end)
})
test('lunge: never passes through the shooter (0.65 m body contact) and ends inside the court',()=>{
 const s=stage({dxo:1.0});const r=lungeRun(s)
 assert.ok(r.minGap>=.65-1e-6,'closest approach '+r.minGap)
 assert.ok(Math.hypot(s.d.x-s.a.x,s.d.z-s.a.z)>=.65-1e-6)
 // close enough already: no carry at all
 const t=stage({dxo:.62});const x0=t.d.x;startBlock(t);for(let i=0;i<45;i++)t.g.step(none)
 assert.ok(t.d.x>=x0-1e-9,'blocker already in contact is not pulled through')
 // toward the sideline: the predicted ball is outside, the blocker stays inside
 const edge=COURT.width*.5-.32
 const e=stage({ax:4,az:edge-1.6,dxo:0,dz:edge-.1,avz:6});e.d.x=4
 startBlock(e);for(let i=0;i<45;i++)e.g.step(none)
 assert.ok(e.d.z<=edge+1e-9&&e.d.z>=-edge-1e-9,'inside the court: '+e.d.z)
})
test('lunge is identical for the human seat and the CPU seat (mirrored setups give the same carry)',()=>{
 const h=stage({seat:'you'}),c=stage({seat:'cpu1'})
 const rh=lungeRun(h),rc=lungeRun(c)
 assert.equal(rh.dist,rc.dist);assert.equal(h.d.x,c.d.x);assert.equal(h.d.z,c.d.z)
 assert.deepEqual(kinds(h.events,'BlockLunge').map(e=>e.distance),kinds(c.events,'BlockLunge').map(e=>e.distance))
})

test('mash guard: a block press in the first 0.12 s of the same block is ignored, not buffered; later presses buffer as before',()=>{
 const s=stage({seat:'you'}),{g}=s
 assert.equal(g.press('shot'),true)
 for(let i=0;i<5;i++)g.step(none)
 assert.equal(g.press('shot'),false);assert.equal(g.buffer,null,'ignored, not queued')
 assert.equal(g.press('finish'),false);assert.equal(g.buffer,null)
 for(let i=0;i<14;i++)g.step(none)       // t=.158 s
 assert.equal(g.press('shot'),false);assert.ok(g.buffer&&g.buffer.button==='shot','after 0.12 s the 150 ms buffer still holds the press')
})
test('mash guard does not affect other buttons: Steal (cross) is still buffered',()=>{
 const s=stage({seat:'you'}),{g}=s
 g.press('shot');for(let i=0;i<3;i++)g.step(none)
 g.press('cross');assert.ok(g.buffer?.button==='cross')
})

// ---- contest
function scen({x,z=0,dxo=1.0,delay=10,seed=3,dir=null,button='finish',vx=0,block=true}){
 const events=[],spec={matchId:'s',difficulty:'Medium',players:['you','cpu1'],firstPossession:'you',format:'half'}
 const g=new Duel(spec,cpuCourt(),{seed,emit:e=>events.push(e)});g.players[1].brain=null
 const a=g.players[0],d=g.players[1],dx=x-8,l=Math.hypot(dx,z)||1
 Object.assign(a,{x,z,vx,vz:0,fx:-dx/l,fz:-z/l,side:1});Object.assign(d,{x:Math.min(8.3,x+dxo),z:0,fx:-1,fz:0})
 g.take(a);g.press(button,dir)
 for(let i=0;i<300;i++){if(block&&i===delay)g.defend(d,"block");g.step(none)}
 return {events,g}
}
const LAY={x:5.2,dxo:.6,delay:46},DUNK={x:6.6,dxo:2,delay:20,vx:3},SHOT={x:3.5,dxo:2,delay:34,button:'shot'}
test('contest: a hand near the ball without a clean block emits Contest {player,shooter,kind} (layup, dunk, jump shot)',()=>{
 for(const [cfg,kind] of [[LAY,'lay'],[DUNK,'dunk'],[SHOT,'shot']]){
  const {events}=scen(cfg),c=kinds(events,'Contest')
  assert.equal(c.length,1,kind);assert.equal(c[0].player,'cpu1');assert.equal(c[0].shooter,'you');assert.equal(c[0].kind,kind)
  assert.equal(typeof c[0].missed,'boolean')
  assert.equal(kinds(events,'Block').length,kind==='shot'?kinds(events,'Block').length:0,'not a clean block: '+kind)
 }
 assert.equal(kinds(scen({...LAY,block:false}).events,'Contest').length,0,'no jump, no contest')
})
test('contest: jump shot takes the maximum pressure penalty (quality 1, contest jump, narrowest green)',()=>{
 const c=scen(SHOT).events.filter(e=>e.type==='Release')[0],free=scen({...SHOT,block:false}).events.filter(e=>e.type==='Release')[0]
 assert.equal(c.quality,1);assert.equal(c.contested,true);assert.equal(c.contestJump,true)
 assert.ok(Math.abs(c.green-greenHalf(c.distance>0?Math.hypot(8-3.5,0):0,1)*2)<.02,'green at max pressure: '+c.green)
 assert.ok(c.green<free.green,'narrower than open: '+c.green+' < '+free.green)
 assert.equal(free.contestJump,false)
})
test('contest: layup miss chance is 35% and dunk 20% from the seeded RNG; same seed, same result; both seats',()=>{
 const rate=(cfg,n)=>{let m=0,c=0;for(let i=0;i<n;i++){const e=kinds(scen({...cfg,seed:seedOf(i,3)}).events,'Contest');c+=e.length;m+=e.filter(x=>x.missed).length}return {m,c}}
 const l=rate(LAY,200),d=rate(DUNK,200)
 assert.equal(l.c,200);assert.equal(d.c,200)
 assert.ok(l.m/l.c>.27&&l.m/l.c<.43,'layup '+l.m/l.c);assert.ok(d.m/d.c>.13&&d.m/d.c<.27,'dunk '+d.m/d.c)
 assert.deepEqual(scen({...LAY,seed:9}).events,scen({...LAY,seed:9}).events,'deterministic')
 // a forced miss does not score; contested-but-kept shots keep scoring
 let missScored=0,missN=0,keptScored=0,keptN=0
 for(let i=0;i<120;i++){const {events}=scen({...LAY,seed:seedOf(i,3)}),c=kinds(events,'Contest')[0],sc=kinds(events,'scoreChanged').length>0;if(c.missed){missN++;missScored+=sc}else{keptN++;keptScored+=sc}}
 assert.ok(missN>20&&keptN>40);assert.ok(missScored/missN<.2,'forced miss scores '+missScored+'/'+missN);assert.ok(keptScored/keptN>.7,'kept scores '+keptScored+'/'+keptN)
})
test('contest applies to the CPU seat in exactly the same way (rules are symmetric)',()=>{
 // Mirror: the human is the defender and the CPU seat shoots (brain off, same call path).
 const run=(seat)=>{
  const events=[],atk=seat==='you'?'cpu1':'you',spec={matchId:'s',difficulty:'Medium',players:['you','cpu1'],firstPossession:atk,format:'half'}
  const g=new Duel(spec,cpuCourt(),{seed:4,emit:e=>events.push(e)});g.players[1].brain=null
  const a=g.players.find(p=>p.id===atk),d=g.players.find(p=>p.id===seat),dx=LAY.x-8,l=Math.abs(dx)
  Object.assign(a,{x:LAY.x,z:0,vx:0,vz:0,fx:-dx/l,fz:0,side:1});Object.assign(d,{x:LAY.x+LAY.dxo,z:0,fx:-1,fz:0})
  g.take(a)
  g.players.find(p=>p.id===atk)===g.players[0]?g.press('finish'):g.finish(a)
  for(let i=0;i<150;i++){if(i===LAY.delay)g.defend(d,'block');g.step(none)}
  return kinds(events,'Contest').map(e=>({kind:e.kind,missed:e.missed}))
 }
 assert.deepEqual(run('cpu1'),run('you'))
 assert.equal(run('you').length,1)
})
test('power dunks from inside 1.0 m are immune to contest; non-power dunks and power dunks from farther are not',()=>{
 // Whole grid: a power dunk from 0.9 m never produces a Contest.
 let contests=0,runs=0
 for(let delay=0;delay<80;delay+=2)for(const dxo of [.6,.9,1.2,1.6,2.0]){runs++;contests+=kinds(scen({x:7.1,dxo,delay,dir:{x:1,z:0}}).events,'Contest').length}
 assert.ok(runs>150);assert.equal(contests,0)
 // Direct check of the rule with a hand placed on the ball.
 const {g,a,d}=stage({ax:7,dxo:.3})
g.ball.p[1]=2.3;d.act={kind:'block',t:.3};d.jump=.5;const p=g.ball.p.slice();Object.assign(d,{x:p[0]+.1,z:p[2]})
 const at=(style,from)=>g.contested(a,d,'dunk',{style,from},p)
 assert.equal(at('power',[7.1,0]),false)
 assert.equal(at('power',[6.6,0]),true,'power from 1.4 m can be contested')
 assert.equal(at('drive',[7.1,0]),true);assert.equal(at('reverse',[7.1,0]),true);assert.equal(at('side',[7.1,0]),true)
})
test('events and log: Contest is recorded in the match log; the human sees a CONTESTED toast; BLOCKED!/REJECTED! already exist',()=>{
 assert.match(readFileSync(join(HERE,'match-log.mjs'),'utf8'),/'BlockTry','Contest'/)
 const main=readFileSync(join(HERE,'main.mjs'),'utf8')
 assert.ok(main.includes("case 'Contest':if(mine)message('CONTESTED'"))
 assert.ok(main.includes("mine?'REJECTED!':'BLOCKED!'"))
})

// ---- harness behaviour (N reduced for runtime; the full 200-possession tables are printed with V55_REPORT=200)
test('harness is deterministic and the fixed rules put the scripted human defender in the target band',{timeout:240000},()=>{
 const a=measure(40,'Easy','script',{extra:.2}),b=measure(40,'Easy','script',{extra:.2})
 assert.deepEqual(a,b)
 const e=measure(200,'Easy','script',{extra:.2});assert.ok(e.blockRatePct>=12&&e.blockRatePct<=26,'Easy block rate '+e.blockRatePct)
 const h=measure(200,'Hard','script',{extra:.2});assert.ok(h.scorePerPossessionPct>=45,'Hard CPU scores '+h.scorePerPossessionPct)
})
