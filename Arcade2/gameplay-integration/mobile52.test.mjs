import test from 'node:test'
import assert from 'node:assert/strict'
import {Duel,cpuCourt,dunkStyle} from './duel.mjs'
import {RIM_RADIUS,RIM_TUBE,BALL_RADIUS,frame,boardBox} from '../g1r/world.mjs'
import {V4} from '../gameplay-systems/v4-config.mjs'
import {matchLog,lastReport} from './match-log.mjs'
import {memoryStorage} from '../gameplay-systems/index.mjs'

function setup(firstPossession='you',difficulty='Medium'){
 const events=[],spec={matchId:'mobile52',difficulty,players:['you','cpu1'],firstPossession,format:'half'}
 const g=new Duel(spec,cpuCourt(),{seed:1,emit:e=>events.push(e)})
 return {g,events,spec}
}

test('Dribble, crossover and loose rebounds stay live in all corners',()=>{
 for(const x of [-1,1])for(const z of [-1,1]){
  const {g,events}=setup()
  const [a,d]=g.players;d.brain=null;d.z=-4*z
  for(let i=0;i<340;i++){
   if(i===290)g.press('cross')
   g.step({x,z})
   assert.ok(g.ball.p[0]>=.12&&g.ball.p[0]<=9.38&&Math.abs(g.ball.p[2])<=4.88)
   assert.ok(a.x>=.32&&a.x<=9.18&&Math.abs(a.z)<=4.68)
  }
  assert.equal(g.owner,a);assert.equal(g.dead,0)
  const b={p:[x*15,1,z*10],v:[x*3,1,z*7]}
  assert.ok(g.wall(b,true));assert.ok(x*b.v[0]<0&&z*b.v[2]<0)
  assert.ok(!events.some(e=>e.type==='Out'||e.type==='possessionChanged'))
 }
})
test('CPU has a grace period, recovers between swipes and respects shields',()=>{
 for(const difficulty of ['Easy','Medium','Hard']){
  const {g,events}=setup('you',difficulty)
  const [a,d]=g.players,policy=V4.cpu[difficulty]
  d.brain.update=()=>({action:'Steal'})
  const tries=[]
  for(let i=0;i<1080;i++){
   if(d.act?.kind==='steal')d.act=null
   d.cool=0;d.x=a.x+.75;d.z=i<300?.32:0
   g.time=i/120;g.cpu(d,a)
   if(d.act?.kind==='steal')tries.push(g.time)
  }
  assert.ok(tries.length>=2&&tries[0]>=Math.max(2.5,policy.checkSpaceS))
  for(let i=1;i<tries.length;i++)assert.ok(tries[i]-tries[i-1]>=policy.swipeGapS)
  assert.equal(events.filter(e=>e.type==='StealWindup').length,tries.length)
 }
})
test('Human block can meet a dunk under the rim but cannot reach from far away',()=>{
 for(const near of [false,true]){
  const {g,events}=setup('cpu1')
  const [d,a]=g.players;a.brain=null
  Object.assign(a,{x:6.34,z:0,vx:4,fx:1});Object.assign(d,{x:7.85,z:near?0:2,fx:-1})
  g.take(a);g.finish(a)
  for(let i=0;i<100;i++){if(i===18)assert.ok(g.press('shot'));g.step()}
  assert.equal(events.filter(e=>e.type==='BlockImpact'&&e.player==='you').length,Number(near))
  assert.equal(g.state.scores[1],near?0:1)
 }
})
test('Both sides, directly under the rim, reverse and driving: no ball through glass or iron',()=>{
 const styles=new Set(),hands=new Set()
 for(let i=-10;i<=6;i++)for(let j=-10;j<=10;j++)for(const sp of [0,4])for(const hand of [-1,1]){
  const dx=i*.192,z=j*.192,l=Math.hypot(dx,z)||1
  const {g,events}=setup(),[a,d]=g.players
  d.brain=null;d.z=-4
  Object.assign(a,{x:8+dx,z,vx:-sp*dx/l,vz:-sp*z/l,fx:dx||z?-dx/l:1,fz:-z/l,side:hand})
  const style=dunkStyle(a)
  if(!style){assert.ok(l>=1.24&&!!(dx||z));continue}
  g.take(a);g.press('finish')
  styles.add(style);if(style==='side')hands.add(a.act.hand)
  const h=g.court.h[0],board=boardBox(h)
  for(let step=0;step<115;step++){
   g.step()
   if(a.act&&!a.act.released){
    const p=g.ball.p,[x,y,q]=frame(h).toLocal(p),r=Math.hypot(x,q)
    assert.ok(Math.hypot(y,r-RIM_RADIUS)>=RIM_TUBE+BALL_RADIUS)
    if(y>-.42&&y<0)assert.ok(r>=RIM_RADIUS+BALL_RADIUS)
    assert.ok(Math.hypot(...p.map((v,k)=>Math.max(0,v-board.hi[k],board.lo[k]-v)))>=BALL_RADIUS)
   }
  }
  assert.equal(g.state.scores[0],1)
  assert.equal(events.filter(e=>e.type==='Dunk'&&e.style===style).length,1)
 }
 assert.deepEqual([...styles].sort(),['drive','power','reverse','side'])
 assert.equal(hands.size,2)
})
test('Offline report retains errors, excludes pause time and limits recent events',()=>{
 const {g,spec}=setup(),store=memoryStorage(),log=matchLog(store,g,spec)
 log.frame(20);log.frame(60);log.resume();log.frame(4020);log.frame(4060)
 for(let i=0;i<100;i++)log.record({type:'BlockTry',player:'you'})
 log.error('test failure')
 const report=lastReport(store)
 assert.match(report,/25.0/);assert.match(report,/test failure/);assert.match(report,/BlockTry":100/)
 assert.equal(report.split('gap=').length,65)
})
