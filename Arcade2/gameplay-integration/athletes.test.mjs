import test from 'node:test'
import assert from 'node:assert/strict'
import {Duel,cpuCourt,gripPoint} from './duel.mjs'
import {frame,RIM_RADIUS} from '../g1r/world.mjs'

function play(speed){
 const events=[]
 const game=new Duel({players:['you','cpu1'],firstPossession:'you',format:'half',difficulty:'Easy',matchId:'v5'},cpuCourt(),{seed:21,emit:e=>events.push(e)})
 const [a,d]=game.players
 d.brain=null;d.z=3
 a.x=7.04;a.vx=speed;game.take(a);game.press('finish')
 return {game,a,d,events}
}
for(const speed of [0,4])test('Live rim and landing at '+speed+' m/s',()=>{
 const {game,a,events}=play(speed)
 assert.equal(a.act.twoHands,speed===0)
 for(let i=0;i<69;i++){
  game.step()
  if(i<63)assert.equal(game.state.scores[0],0)
 }
 assert.ok(a.act.grip)
 assert.equal(events.filter(e=>e.type==='Dunk').length,1)
 for(const h of game.court.h){
  assert.equal(h.x,8)
  for(const angle of [0,.17]){
   h.angle=angle
   for(const side of [-1,1]){
    const [x,y,z]=frame(h).toLocal(gripPoint(h,a,side))
    assert.ok(Math.abs(y)<1e-6&&Math.abs(Math.hypot(x,z)-RIM_RADIUS)<1e-6)
   }
  }
  h.angle=0
 }
 for(let i=0;i<35;i++)game.step()
 assert.equal(a.jump,0);assert.ok(a.landed>.8);assert.equal(a.act,null)
 const score=events.findIndex(e=>e.type==='Score')
 assert.ok(score>=0&&events.findIndex(e=>e.type==='scoreChanged')>score)
})
test('Blocked attempt cannot apply hinge torque or start a hang',()=>{
 const {game,a,d,events}=play(3)
 for(let i=0;i<51;i++)game.step()
 game.release(a,d,true)
 for(let i=0;i<35;i++){game.step();assert.deepEqual(game.loads(),[0,0])}
 assert.equal(events.filter(e=>e.type==='Dunk').length,0)
 assert.equal(a.impact.blocked,true);assert.ok(d.impact.p)
})
test('A rebound starts at the intercepted ball and is tucked before the first bounce',()=>{
 const {game,a}=play(0)
 a.act=null
 const p=[a.x+.1,1.34,a.z+.33]
 game.ball=game.court.release(p,[0,-1,0],21)
 game.send({type:'shotMissed',player:a.id,eventId:'shot21'})
 game.shot={a,id:21,loose:true}
 game.fly()
 assert.deepEqual(game.ball.p,a.caught)
 const start=game.ball.p.slice()
 game.step()
 assert.ok(Math.hypot(...start.map((v,i)=>v-game.ball.p[i]))<.045)
 for(let i=0;i<30;i++)game.step()
 assert.equal(a.caught,null)
})

test('Interrupted charge and buffered command do not fire on resume',()=>{
 const {game,a}=play(0)
 a.act=null;game.press('shot')
 for(let i=0;i<14;i++)game.step()
 game.press('finish')
 game.cancelInput()
 assert.equal(game.buffer,null)
 assert.equal(a.act,null)
 for(let i=0;i<103;i++)game.step()
 assert.equal(game.shot,null)
 assert.equal(game.state.attempts[0],0)
})
test('A clock cannot discard a legal shot already in flight',()=>{
 const {game,a,d}=play(0)
 a.act=null
 game.send({type:'tick',dt:11460});game.stepCount=11460*120/1000|0
 game.charge(a,.52)
 for(let i=0;i<63;i++)game.step()
 assert.equal(game.shot?.kind,'shot')
 for(let i=0;i<10;i++)game.step()
 assert.equal(game.shot?.kind,'shot')
 assert.equal(game.owner,a)
 assert.equal(game.dead,0)
 for(let i=0;i<250&&!game.state.attempts[0];i++)game.step()
 assert.equal(game.state.attempts[0],1)
})
test('An offensive command cannot turn into a defensive jump on a steal',()=>{
 const {game,a,d}=play(0)
 game.press('shot')
 assert.ok(game.buffer)
 game.turnover(d,'Steal')
 assert.equal(game.buffer,null)
 assert.equal(game.owner,d)
})

