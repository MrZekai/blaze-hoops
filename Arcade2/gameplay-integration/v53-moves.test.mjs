import test from 'node:test'
import assert from 'node:assert/strict'
import {Duel,cpuCourt,dunkStyle} from './duel.mjs'
import {MOVES} from './moves53.mjs'
import {V4} from '../gameplay-systems/v4-config.mjs'
import {RIM_RADIUS,RIM_TUBE,BALL_RADIUS,frame,boardBox} from '../g1r/world.mjs'

// Captured from the V5.2 code (HEAD 517455d) before any V5.3 change: tap crossover, half court, seed 1 and 7.
// Row = [a.x,a.z,a.vx,a.vz,a.side,a.cross,a.cool,d.x,d.z,ball.x,ball.z] every 20 steps.
const BASELINE=[[[2.29467,0.49111,2.44161,4.06935,1,0,0,3.49467,0.79111,2.77404,0.38072],[2.80874,1.34791,3.32938,5.54897,-1,0.16333,0.30333,3.92208,1.50346,3.01744,1.53456],[3.37028,2.28381,3.29473,5.49122,-1,0,0.13667,4.35871,2.23118,3.16437,2.67742],[3.84407,3.07346,2.67054,4.4509,-1,0,0,4.79598,2.95997,3.5287,3.44316],[4.31504,3.85839,3.19548,5.3258,1,0.24667,0.38667,5.2333,3.68884,4.1893,4.24636],[4.93347,3.77735,3.90688,-2.70065,1,0.08,0.22,5.71959,3.64023,5.12504,3.50708],[5.54854,3.29497,3.26393,-2.68137,1,0,0.05333,6.22795,3.24138,5.41289,2.8302],[6.06962,2.86283,3.07417,-2.55913,1,0,0,6.73783,2.8182,5.92385,2.38596],[6.58039,2.43733,3.06098,-2.55063,1,0,0,7.24782,2.39332,6.3072,1.99258],[7.09045,2.0123,3.06007,-2.55004,1,0,0,7.75782,1.96833,6.71748,1.60638]],[[2.29467,0.49111,2.44161,4.06935,1,0,0,3.49467,0.79111,2.77404,0.38072],[2.80874,1.34791,3.32938,5.54897,-1,0.16333,0.30333,3.92208,1.50346,3.01744,1.53456],[3.37028,2.28381,3.29473,5.49122,-1,0,0.13667,4.35871,2.23118,3.16437,2.67742],[3.84407,3.07346,2.67054,4.4509,-1,0,0,4.79598,2.95997,3.5287,3.44316],[4.31504,3.85839,3.19548,5.3258,1,0.24667,0.38667,5.2333,3.68884,4.1893,4.24636],[4.93347,3.77735,3.90688,-2.70065,1,0.08,0.22,5.71959,3.64023,5.12504,3.50708],[5.54854,3.29497,3.26393,-2.68137,1,0,0.05333,6.22795,3.24138,5.41289,2.8302],[6.06962,2.86283,3.07417,-2.55913,1,0,0,6.73783,2.8182,5.92385,2.38596],[6.58039,2.43733,3.06098,-2.55063,1,0,0,7.24782,2.39332,6.3072,1.99258],[7.09045,2.0123,3.06007,-2.55004,1,0,0,7.75782,1.96833,6.71748,1.60638]]]
function make(seed=3,{first='you'}={}){
 const events=[],spec={matchId:'v53',difficulty:'Medium',players:['you','cpu1'],firstPossession:first,format:'half'}
 const g=new Duel(spec,cpuCourt(),{seed,emit:e=>events.push(e)})
 g.players[1].brain=null
 return {g,events,a:g.players[0],d:g.players[1]}
}
// Attacker faces +x (the hoop). Left of the attacker is world -z, so a swipe to world +z is a swipe to the right (side -1).
function place(a,d,{ax=4,az=0,dxo=1.2,dz=0,dvz=0,dvx=0,side=1}={}){
 Object.assign(a,{x:ax,z:az,vx:0,vz:0,fx:1,fz:0,side})
 Object.assign(d,{x:ax+dxo,z:dz,vx:dvx,vz:dvz,fx:-1,fz:0})
}
const idle={x:0,z:0}
function run(g,n,input=idle,probe){for(let i=0;i<n;i++){g.step(input);probe?.(i)}}
const kinds=(events,t)=>events.filter(e=>e.type===t)

test('Tap crossover is unchanged: state after N steps matches the V5.2 capture',()=>{
 BASELINE.forEach((rows,k)=>{
  const seed=[1,7][k],{g,a,d}=make(seed)
  Object.assign(d,{x:a.x+1.2,z:.3})
  const got=[]
  for(let i=0;i<200;i++){
   if(i===20||i===90)g.press('cross')
   g.step({x:.6,z:i<100?1:-.5})
   if(i%20===19)got.push([a.x,a.z,a.vx,a.vz,a.side,a.cross,a.cool,d.x,d.z,g.ball.p[0],g.ball.p[2]].map(v=>+v.toFixed(5)))
  }
  assert.deepEqual(got,rows)
 })
})
test('Tap on a gesture button with an empty or degenerate dir is the plain crossover',()=>{
 for(const dir of [undefined,null,{x:0,z:0},{x:NaN,z:1}]){
  const {g,events,a,d}=make();place(a,d)
  assert.ok(g.press('cross',dir));assert.equal(a.side,-1);assert.ok(Math.abs(a.cross-.33)<1e-9);assert.equal(a.mv,null)
  assert.equal(kinds(events,'DribbleMove').length,0)
 }
})

test('Directional crossover: ball ends on the swiped side, short lateral burst, top speed capped at 6.6',()=>{
 for(const [dirZ,side] of [[1,-1],[-1,1]]){
  const {g,events,a,d}=make();place(a,d,{side:-side,dxo:3})
  assert.ok(g.press('cross',{x:0,z:dirZ}))
  assert.equal(a.side,side);assert.equal(a.cool,V4.locks.crossCool);assert.ok(Math.abs(a.cross-.33)<1e-9)
  let top=0;run(g,50,idle,()=>{top=Math.max(top,Math.hypot(a.vx,a.vz))})
  assert.ok(top<=6.6+1e-9,'top '+top)
  assert.ok(Math.sign(a.z)===dirZ&&Math.abs(a.z)>.5&&Math.abs(a.z)<1.8,'lateral '+a.z)
  assert.ok(Math.abs(a.x-4)<.3,'no forward drift '+a.x)
  assert.deepEqual(kinds(events,'DribbleMove').map(e=>e.move),['cross'])
 }
})
test('In-and-out: ball already on that side keeps its hand and still bursts',()=>{
 const {g,events,a,d}=make();place(a,d,{side:-1,dxo:3})
 assert.ok(g.press('cross',{x:0,z:1}))
 assert.equal(a.side,-1);assert.deepEqual(kinds(events,'DribbleMove').map(e=>e.move),['inout'])
 run(g,50);assert.ok(a.z>.5)
})
test('Moves share the crossover cooldown: no chaining faster than the tap crossover',()=>{
 const {g,a,d}=make();place(a,d,{dxo:3})
 assert.ok(g.press('cross',{x:0,z:1}))
 for(const dir of [{x:-1,z:0},{x:1,z:0},{x:0,z:-1},undefined])assert.equal(g.press('cross',dir),false)
 const {g:h,a:b,d:e}=make();place(b,e,{dxo:3})
 assert.ok(h.press('cross',{x:-1,z:0}));run(h,Math.round(V4.locks.crossCool*120)-3)
 assert.equal(h.press('cross',{x:0,z:1}),false)
})

test('Step-back: about 1.0 m straight away from the hoop, facing it, then a shot starts at once',()=>{
 const {g,events,a,d}=make();place(a,d,{dxo:3})
 assert.ok(g.press('cross',{x:-1,z:0}))
 assert.equal(a.cross,0,'no crossover pose window')
 run(g,10);assert.equal(g.press('shot'),true,'shot charge is not blocked by the move cooldown')
 assert.equal(a.act.kind,'shot')
 const {g:h,a:b,d:e}=make();place(b,e,{dxo:3})
 h.press('cross',{x:-1,z:0});run(h,120)
 const hop=4-b.x
 assert.ok(Math.abs(hop-MOVES.stepback.hopM)<.08,'hop '+hop)
 assert.ok(Math.abs(b.z)<1e-6);assert.ok(b.fx>.99,'faces the hoop')
 assert.deepEqual(kinds(events,'DribbleMove').map(e=>e.move),['stepback'])
})
test('Step-back from an angle goes straight away from the hoop and keeps facing it',()=>{
 const {g,a,d}=make();place(a,d,{ax:5,dxo:3,az:2});Object.assign(a,{fx:Math.cos(.3),fz:-Math.sin(.3)})
 const hx=8,u=[(hx-5)/Math.hypot(hx-5,-2),(0-2)/Math.hypot(hx-5,-2)]
 g.press('cross',{x:-u[0],z:-u[1]});run(g,120)
 const mx=a.x-5,mz=a.z-2,len=Math.hypot(mx,mz)
 assert.ok(Math.abs(len-1)<.1,'len '+len);assert.ok((mx*-u[0]+mz*-u[1])/len>.99)
 assert.ok(a.fx*u[0]+a.fz*u[1]>.99,'facing the hoop, fx='+a.fx)
})
test('Step-back respects the clear-the-arc rule: shot refused while a clear is required',()=>{
 const {g,a,d}=make();place(a,d,{dxo:3})
 assert.ok(g.press('cross',{x:-1,z:0}))
 run(g,10)
 g.state.clearRequired='you'   // the flag is set directly; the rule itself is enforced by the existing charge()/finish() guards
 assert.equal(g.press('shot'),false);assert.equal(g.press('finish',{x:1,z:0}),false);assert.equal(a.act,null)
 g.state.clearRequired=null;assert.equal(g.press('shot'),true)
})

test('Spin: ~0.3 s burst toward the hoop, passes away from the defender, far hand, steals fail meanwhile',()=>{
 const {g,events,a,d}=make();place(a,d,{dxo:1.4,dz:.5})
 assert.ok(g.press('cross',{x:1,z:0}))
 assert.ok(Math.abs(a.cross-MOVES.spin.crossS)<1e-9);assert.equal(a.side,1,'ball switched to the hand away from the defender (his z=+.5, pass on z-)')
 let top=0;run(g,60,idle,()=>{top=Math.max(top,Math.hypot(a.vx,a.vz))})
 assert.ok(top<=6.6+1e-9);assert.ok(a.x-4>1.2,'forward '+(a.x-4));assert.ok(a.z<-.3,'passed on the far side '+a.z)
 assert.deepEqual(kinds(events,'DribbleMove').map(e=>e.move),['spin'])
 // Mirror: defender on the other side, pass on the other side.
 const m=make();place(m.a,m.d,{dxo:1.4,dz:-.5});m.g.press('cross',{x:1,z:0});run(m.g,60)
 assert.equal(m.a.side,-1);assert.ok(m.a.z>.3)
})
test('Steal attempts fail while the spin window is open, and succeed when that window is removed',()=>{
 const trial=zeroCross=>{
  const {g,events,a,d}=make();place(a,d,{dxo:1.1})
  run(g,30);a.securedAt=-9
  g.defend(d,'steal');run(g,24)
  g.press('cross',{x:1,z:0});if(zeroCross)a.cross=0
  run(g,60)
  return kinds(events,'Steal').length
 }
 assert.equal(trial(false),0)
 assert.equal(trial(true),1,'control: same motion, no cross window, the steal lands')
})

test('Ankle breaker: defender committed the wrong way inside reach is slowed 0.45 s and an event is emitted',()=>{
 const {g,events,a,d}=make();place(a,d,{dvz:-1.6})   // moving to world -z = the attacker's left; the attacker goes right (+z)
 g.press('cross',{x:0,z:1})
 const ab=kinds(events,'AnkleBreaker');assert.equal(ab.length,1)
 assert.deepEqual(ab[0],{type:'AnkleBreaker',by:'you',on:'cpu1',move:'cross'})
 assert.ok(Math.abs(d.slow-MOVES.stumbleS)<1e-9)
})
test('Ankle breaker: not when the defender reads the move, is out of reach, or is not committed',()=>{
 const cases={
  reads:{dvz:1.6},                 // same way as the move
  far:{dvz:-1.6,dxo:2.4},          // outside 1.7 m
  centred:{dvz:0,dz:0},            // no velocity, no lean
  slowDrift:{dvz:-.5,dz:0},        // below the commit speed
  leanSame:{dz:.4},                // leaning toward the move side
 }
 for(const [name,opts] of Object.entries(cases)){
  const {g,events,a,d}=make();place(a,d,opts);g.press('cross',{x:0,z:1})
  assert.equal(kinds(events,'AnkleBreaker').length,0,name);assert.equal(d.slow,0,name)
 }
 const lean=make();place(lean.a,lean.d,{dz:-.4});lean.g.press('cross',{x:0,z:1})
 assert.equal(kinds(lean.events,'AnkleBreaker').length,1,'a static defender leaning the other way is beaten')
})
test('Ankle breaker: the same move family inside 1.2 s never breaks again; a different move can; later it can again',()=>{
 const {g,events,a,d}=make();place(a,d,{dvz:-1.6,dxo:1.4})
 g.press('cross',{x:0,z:1});assert.equal(kinds(events,'AnkleBreaker').length,1)
 run(g,60)                                   // cooldown over, 0.5 s
 d.vz=1.6;d.x=a.x+1.4;d.z=a.z                // now committed against a cross to the left
 g.press('cross',{x:0,z:-1})
 assert.equal(kinds(events,'DribbleMove').length,2);assert.equal(kinds(events,'AnkleBreaker').length,1,'spam inside 1.2 s')
 run(g,60);d.x=a.x+1.4;d.z=a.z;d.vx=-2;d.vz=0 // 1.0 s after the first: a lunging defender, a step-back is a different move
 g.press('cross',{x:-1,z:0});assert.equal(kinds(events,'AnkleBreaker').length,2)
 assert.equal(kinds(events,'AnkleBreaker')[1].move,'stepback')
 run(g,150);d.x=a.x+1.4;d.z=a.z;d.vz=-1.6;d.vx=0;a.side=1  // > 1.2 s since the first lateral move
 g.press('cross',{x:0,z:1});assert.equal(kinds(events,'AnkleBreaker').length,3)
})
test('Ankle breaker: spin passes the defender who shaded the other side; step-back beats a lunge but not a retreat',()=>{
 const s=make();place(s.a,s.d,{dxo:1.3,dz:.5});s.g.press('cross',{x:1,z:0})
 assert.equal(kinds(s.events,'AnkleBreaker')[0]?.move,'spin')
 const r=make();place(r.a,r.d,{dxo:1.3,dz:.5,dvx:1.5});r.g.press('cross',{x:-1,z:0})
 assert.equal(kinds(r.events,'AnkleBreaker').length,0,'retreating defender reads a step-back')
 const l=make();place(l.a,l.d,{dxo:1.3,dvx:-2});l.g.press('cross',{x:-1,z:0})
 assert.equal(kinds(l.events,'AnkleBreaker')[0]?.move,'stepback')
})
test('A stumbling defender really moves slower (existing steal-miss multiplier)',()=>{
 const free=make();place(free.a,free.d,{dxo:1.4});run(free.g,30,{x:1,z:0})
 const hit=make();place(hit.a,hit.d,{dxo:1.4,dvz:-1.6});hit.g.press('cross',{x:0,z:1});run(hit.g,30,{x:1,z:0})
 assert.ok(hit.d.vx<free.d.vx*.8||hit.d.x<free.d.x)
})

test('Every move keeps the player and ball inside the court, at every edge and corner',()=>{
 const dirs=[{x:1,z:0},{x:-1,z:0},{x:0,z:1},{x:0,z:-1},{x:1,z:1},{x:-1,z:-1}]
 for(const [ax,az] of [[.4,0],[.4,4.5],[.4,-4.5],[8.9,4.6],[8.9,-4.6],[9.0,0],[4,4.6],[4,-4.6]])for(const dir of dirs){
  const {g,a,d}=make();place(a,d,{ax,az,dxo:-1.5,dz:az});if(ax>8)d.x=ax-1.5
  g.press('cross',dir)
  run(g,90,{x:dir.x,z:dir.z},()=>{
   assert.ok(a.x>=.32-1e-9&&a.x<=9.18+1e-9&&Math.abs(a.z)<=4.68+1e-9,[ax,az,dir.x,dir.z,a.x,a.z].join())
   assert.ok(g.ball.p[0]>=.12&&g.ball.p[0]<=9.38&&Math.abs(g.ball.p[2])<=4.88)
  })
 }
})

test('Human and CPU get identical displacement from the same move and inputs',()=>{
 const dirs=[{x:0,z:1},{x:0,z:-1},{x:-1,z:0},{x:1,z:0},{x:.7,z:.7}]
 for(const dir of dirs){
  const h=make(5)
  place(h.a,h.d,{dxo:1.2,dz:.2,dvz:-1.2});h.g.press('cross',dir)
  // CPU side: same duel, human id removed, both brains replaced by a still stub, move issued through the same function.
  const spec={matchId:'v53',difficulty:'Medium',players:['you','cpu1'],firstPossession:'you',format:'half'}
  const g=new Duel(spec,cpuCourt(),{seed:5,human:null});g.cpu=()=>idle
  const [a,d]=g.players;place(a,d,{dxo:1.2,dz:.2,dvz:-1.2});g.skill(a,dir)
  const hist=[];for(let i=0;i<90;i++){h.g.step(idle);g.step(idle);hist.push([h.a.x,h.a.z,h.a.vx,h.a.vz,h.a.side,h.d.slow,g.players[0].x,g.players[0].z,g.players[0].vx,g.players[0].vz,g.players[0].side,g.players[1].slow])}
  for(const r of hist){assert.deepEqual(r.slice(0,6),r.slice(6))}
 }
})
test('CPU full game: dribble moves appear, nothing moves faster than 6.6 m/s, no ankle-breaker spam',()=>{
 let moves=0,breaks=0,top=0
 for(const seed of [11,12,13]){
  const events=[]
  const spec={matchId:'cpu-'+seed,difficulty:'Hard',players:['cpu1','cpu2'],firstPossession:'cpu1',format:'half'}
  const g=new Duel(spec,cpuCourt(),{seed,human:null,emit:e=>events.push(e)})
  for(let i=0;i<120*180&&!g.done;i++){g.step();for(const p of g.players)top=Math.max(top,Math.hypot(p.vx,p.vz))}
  moves+=kinds(events,'DribbleMove').length;breaks+=kinds(events,'AnkleBreaker').length
  for(const e of kinds(events,'AnkleBreaker'))assert.ok(e.by!==e.on)
 }
 assert.ok(moves>0,'CPU used the directional crossover at least once');assert.ok(top<=6.6+1e-9,'top '+top)
 assert.ok(breaks<=moves)
})

test('Determinism: same seed and same inputs give the same state',()=>{
 const script=g=>{
  const [a,d]=g.players;place(a,d,{dxo:1.3,dz:.4})
  const log=[]
  for(let i=0;i<400;i++){
   if(i===5)g.press('cross',{x:0,z:1});if(i===60)g.press('cross',{x:-1,z:0});if(i===150)g.press('cross',{x:1,z:.2});if(i===260)g.press('finish',{x:1,z:0})
   g.step({x:Math.sin(i/30),z:Math.cos(i/45)})
   if(i%25===0)log.push([a.x,a.z,a.vx,a.vz,a.side,a.cross,d.x,d.z,d.slow,g.ball.p[0],g.ball.p[2],g.time].map(v=>+v.toFixed(9)))
  }
  return JSON.stringify(log)
 }
 const x=make(9),y=make(9);x.d.brain=y.d.brain=null
 assert.equal(script(x.g),script(y.g))
})

test('Buffered gesture keeps its direction (existing 150 ms rule unchanged)',()=>{
 const {g,events,a,d}=make();place(a,d,{dxo:3})
 assert.ok(g.press('cross',{x:0,z:1}))
 run(g,Math.round(V4.locks.crossCool*120)-8)      // 8 ticks (67 ms) before the lock ends
 assert.equal(g.press('cross',{x:-1,z:0}),false)  // buffered with its direction
 assert.deepEqual(g.buffer.dir,{x:-1,z:0})
 run(g,12)
 assert.deepEqual(kinds(events,'DribbleMove').map(e=>e.move),['cross','stepback'])
 assert.equal(kinds(events,'BufferedInput').length,1)
 // A buffered command that waits more than 150 ms still expires.
 const e2=make();place(e2.a,e2.d,{dxo:3});e2.g.press('cross',{x:0,z:1});e2.g.press('cross',{x:-1,z:0});run(e2.g,30)
 assert.equal(kinds(e2.events,'BufferExpired').length,1)
})

// ---------- Task C: finish requests ----------
const finishAt=(x,z,{vx=0,vz=0,dir,side=1,fx,fz}={})=>{
 const m=make();const {g,a,d}=m,dx=x-8,l=Math.hypot(dx,z)||1
 d.brain=null;d.z=-4
 Object.assign(a,{x,z,vx,vz,fx:fx??(dx||z?-dx/l:1),fz:fz??-z/l,side})
 g.take(a)
 const auto=dunkStyle(a),ok=g.press('finish',dir)
 return {...m,auto,ok}
}
test('Dunk: a tap picks exactly today\'s automatic style, and requested is empty',()=>{
 for(const [x,z,vx] of [[7.1,0,0],[7.1,0,-4],[7.4,1.2,0],[8.1,.4,0],[6.2,0,0]]){
  const {a,auto,ok,events,g}=finishAt(x,z,{vx})
  assert.ok(ok);assert.equal(a.act.style,auto);assert.equal(a.act.requested,null)
  run(g,115);const dunks=kinds(events,'Dunk');if(auto)assert.equal(dunks[0].requested,null)
 }
})
test('Dunk: forward request grants power inside the power distance',()=>{
 const {a,auto,events,g}=finishAt(7.1,0,{vx:-4,dir:{x:1,z:0}})
 assert.equal(auto,'drive');assert.equal(a.act.style,'power');assert.equal(a.act.requested,'power');assert.equal(a.act.granted,true)
 run(g,115);assert.equal(kinds(events,'Dunk')[0].style,'power');assert.equal(kinds(events,'Dunk')[0].requested,'power');assert.equal(g.state.scores[0],1)
 assert.equal(kinds(events,'Release').at(-1).requested,'power')
})
test('Dunk: sideways request gives a one-hand dunk with the hand on the swiped side',()=>{
 for(const [dirZ,hand] of [[1,-1],[-1,1]]){
  const {a,events,g}=finishAt(7.0,0,{dir:{x:0,z:dirZ}})
  assert.equal(a.act.style,'side');assert.equal(a.act.hand,hand);assert.equal(a.act.requested,'side')
  run(g,115);assert.equal(kinds(events,'Dunk')[0].hand,hand);assert.equal(g.state.scores[0],1)
 }
})
test('Dunk: backward request grants a reverse next to the rim',()=>{
 const {a,auto,events,g}=finishAt(7.88,.1,{dir:{x:-.77,z:.64}})
 assert.equal(auto,'power');assert.equal(a.act.style,'reverse');assert.equal(a.act.requested,'reverse')
 run(g,115);assert.equal(kinds(events,'Dunk')[0].style,'reverse');assert.equal(g.state.scores[0],1)
})
test('Dunk: requests are refused (automatic style kept) where the geometry does not allow them',()=>{
 const refused=[
  ['power too far',6.6,0,{x:1,z:0},'power'],
  ['power wide angle',7.6,2.0,{x:1,z:-1},'power'],
  ['side too far',6.4,0,{x:0,z:1},'side'],
  ['side behind the rim',8.5,0,{x:0,z:1},'side'],
  ['reverse from outside',6.8,0,{x:-1,z:0},'reverse'],
  ['reverse far out',5.0,0,{x:-1,z:0},'reverse'],
 ]
 for(const [name,x,z,dir,want] of refused){
  const {a,auto,ok,events,g}=finishAt(x,z,{dir})
  assert.ok(ok,name);assert.equal(a.act.requested,want,name);assert.equal(a.act.granted,false,name)
  assert.equal(a.act.style,auto,name+' falls back to '+auto)
  assert.equal(a.act.kind,auto?'dunk':'lay',name)
 }
})
test('Dunk: a swipe outside finishing range is still the pull-up shot',()=>{
 const {a,ok}=finishAt(3,0,{dir:{x:1,z:0}})
 assert.ok(ok);assert.equal(a.act.kind,'shot')
})
test('Dunk: every requested style, from every spot, stays clear of rim and backboard and still scores',()=>{
 let granted=0,refusedN=0;const grantedBy={};const styles=new Set()
 for(let i=-10;i<=6;i++)for(let j=-10;j<=10;j+=1)for(const sp of [0,4])for(const req of ['f','b','l','r']){
  const dx=i*.192,z=j*.192,l=Math.hypot(dx,z)||1
  const m=make(1);const {g,events}=m,[a,d]=g.players
  d.brain=null;d.z=-4
  const ux=(dx||z)?-dx/l:1,uz=(dx||z)?-z/l:0     // toward the rim
  Object.assign(a,{x:8+dx,z,vx:-sp*dx/l,vz:-sp*z/l,fx:ux,fz:uz,side:1})
  const dir={f:{x:ux,z:uz},b:{x:-ux,z:-uz},l:{x:-uz,z:ux},r:{x:uz,z:-ux}}[req]
  if(!(dx||z)&&req!=='f'&&req!=='b')continue
  const auto=dunkStyle(a)
  g.take(a);g.press('finish',dir)
  const style=a.act.style;styles.add(a.act.requested)
  if(a.act.granted){granted++;grantedBy[style]=(grantedBy[style]||0)+1;assert.equal(style,a.act.requested)}else{refusedN++;assert.equal(style,auto)}
  if(!style)continue
  const h=g.court.h[0],board=boardBox(h)
  for(let step=0;step<115;step++){
   g.step()
   if(a.act&&!a.act.released){
    const p=g.ball.p,[x,y,q]=frame(h).toLocal(p),r=Math.hypot(x,q)
    assert.ok(Math.hypot(y,r-RIM_RADIUS)>=RIM_TUBE+BALL_RADIUS,'rim '+[i,j,sp,req])
    if(y>-.42&&y<0)assert.ok(r>=RIM_RADIUS+BALL_RADIUS,'inside rim '+[i,j,sp,req])
    assert.ok(Math.hypot(...p.map((v,k)=>Math.max(0,v-board.hi[k],board.lo[k]-v)))>=BALL_RADIUS,'board '+[i,j,sp,req])
   }
  }
  assert.equal(g.state.scores[0],1,'scores '+[i,j,sp,req])
 }
 assert.ok(granted>100&&refusedN>100,granted+' granted, '+refusedN+' refused')
 assert.deepEqual(Object.keys(grantedBy).sort(),['power','reverse','side'],JSON.stringify(grantedBy))
 assert.deepEqual([...styles].sort(),['power','reverse','side'])
})
