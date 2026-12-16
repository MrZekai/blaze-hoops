import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Duel,cpuCourt} from './duel.mjs'
import {V4} from '../gameplay-systems/v4-config.mjs'
import {LANDING_RING,ringScale} from './feel59.mjs'
import {matchLog} from './match-log.mjs'

const src=f=>readFileSync(new URL(f,import.meta.url),'utf8')
const main=src('./main.mjs'),duel=src('./duel.mjs')
const mk=(first='you',seed=5)=>{
 const events=[]
 let g;g=new Duel({matchId:'r59',difficulty:'Medium',players:['you','cpu1'],firstPossession:first,format:'half'},cpuCourt(),{seed,human:'you',emit:e=>events.push(e)})
 for(const p of g.players)p.brain=null
 return {g,events}
}
// A loose ball far from both players (so neither catches it) while they run.
const loosen=g=>{g.shot={id:1,a:g.players[1],points:2,loose:true,kind:'shot',blocked:false,target:null};g.ball.p=[0,2.4,-4.8];g.ball.v=[0,0,0]}
const topSpeed=(g,a,d,act)=>{
 a.x=-6;a.z=3;a.vx=a.vz=0;d.x=6;d.z=-3
 if(act)assert.equal(g.defend(a,act),true)
 let top=0
 for(let i=0;i<60;i++){g.locomotion(a,d,{x:1,z:0});top=Math.max(top,Math.hypot(a.vx,a.vz))}
 return top
}

test('config: one shared loose-ball chase speed, modest (<= 6.2 m/s) and not below the old 5.1 run speed',()=>{
 assert.ok(V4.rebound.chaseSpeed>=5.1&&V4.rebound.chaseSpeed<=6.2,String(V4.rebound.chaseSpeed))
 assert.match(duel,/V4\.rebound\.chaseSpeed/)
})
test('Board is no longer slowed to 2.35 m/s (it used to share the block slowdown)',()=>{
 const {g}=mk();loosen(g)
 const top=topSpeed(g,g.players[0],g.players[1],'board')
 assert.ok(top>4.9,'boarding speed '+top.toFixed(2)+' (was 2.35)')
 assert.ok(top<=V4.rebound.chaseSpeed+.05)
})
test('Block keeps its 2.35 m/s slowdown (unchanged)',()=>{
 const {g}=mk('cpu1')
 const top=topSpeed(g,g.players[0],g.players[1],'block')
 assert.ok(top<=2.4,'block speed '+top.toFixed(2))
})
test('both players get exactly the same loose-ball speed (human and CPU share one locomotion path)',()=>{
 const {g}=mk();loosen(g)
 const a=topSpeed(g,g.players[0],g.players[1],null),b=topSpeed(g,g.players[1],g.players[0],null)
 assert.ok(Math.abs(a-b)<1e-9,a+' vs '+b)
 assert.ok(Math.abs(a-V4.rebound.chaseSpeed)<.05,'free chase reaches the configured speed '+a)
 const c=topSpeed(g,g.players[0],g.players[1],'board'),d=topSpeed(g,g.players[1],g.players[0],'board')
 assert.ok(Math.abs(c-d)<1e-9)
})
test('the chase speed applies only while the ball is loose: a live dribbler still runs at 5.1',()=>{
 const {g}=mk('you')
 const top=topSpeed(g,g.players[0],g.players[1],null)
 assert.ok(Math.abs(top-5.1)<.05,'dribbling '+top)
})

test('landing ring: wide when the ball comes loose, shrinks to the resting size at touchdown, never grows',()=>{
 assert.equal(ringScale(1,1),LANDING_RING.start);assert.equal(ringScale(0,1),LANDING_RING.end)
 assert.equal(ringScale(-.2,1),LANDING_RING.end);assert.equal(ringScale(5,1),LANDING_RING.start)
 assert.equal(ringScale(.5,0),LANDING_RING.end,'no valid prediction: resting size')
 let prev=Infinity;for(let t=1;t>=0;t-=.05){const s=ringScale(t,1);assert.ok(s<=prev+1e-12);prev=s}
 assert.match(main,/case 'ReboundTarget':ringAt=\{t:game\.time,total:e\.timeMs\/1000\}/)
 assert.match(main,/ringScale\(ringAt\.total-\(game\.time-ringAt\.t\),ringAt\.total\)/)
 assert.match(main,/const target=game\.shot\?\.loose\?game\.shot\.target:null\s+marker\.visible=!!target/,'hidden unless the ball is loose with a target')
 assert.equal((main.match(/new T\.RingGeometry/g)||[]).length,1,'still a single ring mesh (one draw call)')
})

test('expired presses carry a reason and the lock time: a block pressed during the post-block cooldown is not applied and says why',()=>{
 const {g,events}=mk('cpu1')
 g.players[0].x=0;g.players[1].x=1;g.players[0].z=g.players[1].z=0
 g.players[0].cool=.45
 assert.equal(g.press('shot'),false)
 for(let i=0;i<30;i++)g.step({x:0,z:0})
 const ex=events.find(e=>e.type==='BufferExpired')
 assert.ok(ex,'expired');assert.equal(ex.button,'shot');assert.equal(ex.reason,'cooldown:defense');assert.ok(ex.lockMs>V4.input.bufferS*1000,'lock longer than the 150 ms window: '+ex.lockMs)
})
test('expired press during a dead ball and during an action are classified',()=>{
 {const {g,events}=mk();g.dead=.6;g.press('cross');for(let i=0;i<120;i++)g.step({x:0,z:0})
  assert.equal(events.find(e=>e.type==='BufferExpired')?.reason,'dead-ball')}
 {const {g,events}=mk('cpu1');const a=g.players[0]
  assert.equal(g.defend(a,'block'),true);a.act.t=.15;g.press('shot')
  for(let i=0;i<30;i++)g.step({x:0,z:0})
  assert.match(events.find(e=>e.type==='BufferExpired')?.reason??'',/^busy:/)}
})
test('match log reports expired presses by reason',()=>{
 const store={s:{},setItem(k,v){this.s[k]=v},getItem(k){return this.s[k]??null}}
 const {g}=mk();const log=matchLog(store,g,{difficulty:'Medium',players:['you','cpu1']})
 log.record({type:'BufferExpired',button:'shot',reason:'cooldown:defense',lockMs:450})
 log.record({type:'BufferExpired',button:'shot',reason:'cooldown:defense',lockMs:300})
 log.record({type:'BufferExpired',button:'cross',reason:'dead-ball',lockMs:400})
 assert.match(log.report(),/Expired presses: 3 \{"shot cooldown:defense":2,"cross dead-ball":1\}/)
})
