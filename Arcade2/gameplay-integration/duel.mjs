// The same fixed-step court, actions, release and score path drive both sides.
import {MatchManager, seededRandom} from '../gameplay-systems/index.mjs'
import {PhysicalBall,releaseVelocity} from '../g1r/physics.mjs'
import {DT,G,BALL_RADIUS,COURT,basket,shotPoints,frame,clamp,mix} from '../g1r/world.mjs'

import {V3} from '../gameplay-systems/v3-config.mjs'
import {CourtBrain,canCpuShoot,guardTarget} from './tactics.mjs'

const sat=x=>clamp(x,0,1), length=Math.hypot
const gap=(a,b)=>length(a.x-b.x,a.z-b.z)
const vec=(x,z)=>{let l=length(x,z)||1;return [x/l,z/l]}
const meter=0.52
export const timing=t=>sat(t/meter*.65)
export const hoopDistance=a=>length(a.dir*COURT.hoopX-a.x,a.z)
export function at(a,side,height,forward){
 return [a.x+a.fz*side+a.fx*forward,height,a.z-a.fx*side+a.fz*forward]
}
function player(id,i){
 return {id,i,dir:i?-1:1,fx:i?-1:1,fz:0,x:0,z:0,vx:0,vz:0,walk:0,side:1,cool:0,cross:0,jump:0,act:null}
}
function move(a,x,z,speed,dt){
 const k=1-Math.exp(-dt*16),m=speed/Math.max(1,length(x,z))
 a.vx+=(m*x-a.vx)*k;a.vz+=(m*z-a.vz)*k
 a.x+=a.vx*dt;a.z+=a.vz*dt
}
function bound(a){
 a.x=clamp(a.x,-COURT.length*.5+.32,COURT.length*.5-.32)
 a.z=clamp(a.z,-COURT.width*.5+.32,COURT.width*.5-.32)
}
function face(a,x,z){
 if(length(x,z)<.06)return
 let diff=Math.atan2(a.fx*z-a.fz*x,a.fx*x+a.fz*z)
 const r=Math.atan2(a.fz,a.fx)+clamp(diff,-.12,.12)
 a.fx=Math.cos(r);a.fz=Math.sin(r)
}
function challenge(a,d){
 const x=a.dir*8-a.x,z=-a.z,[u,v]=vec(x,z)
 const front=(d.x-a.x)*u+(d.z-a.z)*v
 const across=Math.abs((d.z-a.z)*u-(d.x-a.x)*v)
 return sat((2.3-front)/1.7)*sat((front+.32)/.72)*sat(1-across/1.22)
}
function begin(a,kind,t=0){a.act={kind,t,from:[a.x,a.z],side:a.side}}
const empty={x:0,z:0}
export class Duel{
 constructor(spec,court,{seed=Math.random()*4294967296>>>0,emit=()=>{},human='you'}={}){
  this.match=new MatchManager({...spec,streetRules:true});this.difficulty=spec.difficulty;this.state=this.match.state
  this.court=court;this.emit=emit;this.rand=seededRandom(seed)
  this.players=spec.players.map(player)
  this.human=human
  for(const a of this.players)if(a.id!==human)a.brain=new CourtBrain(spec.difficulty,{seed:seededRandom(seed+a.i>>>0)()*4294967296>>>0})
  this.stepCount=0;this.nextId=0;this.dead=0;this.shot=null;this.ball=null;this.time=0
  this.check(true)
  this.trace={player:this.owner.id,start:hoopDistance(this.owner),min:hoopDistance(this.owner),move:null,made:false}
 }
 get owner(){return this.players[this.state.players.indexOf(this.state.possession)]}
 get done(){return this.state.phase==='finished'}
 check(first=false){
  const a=this.owner,d=this.players[1-a.i],s=a.dir
  Object.assign(a,{x:s*(first?1.32:-5.52),z:-1.23*s,fx:s,fz:0})
  Object.assign(d,{x:a.x+2.42*s,z:-.24*s,fx:-s,fz:0})
  for(const p of this.players)Object.assign(p,{vx:0,vz:0,jump:0,act:null,cross:0,cool:0})
  this.take(a)
  if(this.trace?.player===a.id){this.trace.start=hoopDistance(a);this.trace.min=this.trace.start}
 }
 take(a){
  this.shot=null
  a.securedAt=this.time
  this.ball=this.court.release(at(a,.46*a.side,.88,.34),[0,-3.46,0],0)
  for(const p of this.players){p.brain?.reset();p.plan=null;p.cmd=empty}
 }
 send(input){
  const {events,state}=this.match.dispatch(input)
  this.state=state
  for(const e of events){
   if(e.type==='scoreChanged'&&this.trace?.player===e.player)this.trace.made=true
   if((e.type==='possessionChanged'||e.type==='matchEnded')&&this.trace){
    const t=this.trace,att=this.players.find(p=>p.id===t.player),def=this.players[1-att.i]
    const move=t.move??(t.start-t.min>=1.8?'Drive':'Other')
    def.brain?.learn?.({move,stopped:!t.made});this.emit({type:'PossessionComplete',player:att.id,move,stopped:!t.made})
    this.trace=e.type==='matchEnded'?null:{player:e.to,start:hoopDistance(this.owner),min:hoopDistance(this.owner),move:null,made:false}
   }
   this.emit(e)
   if(e.type==='possessionChanged'&&e.reason!=='Turnover'){
    this.dead=e.reason==='MadeBasket'?.91:.58
    if(e.reason==='ShotClockExpired')this.shot=null
   }
   if(e.type==='matchEnded')this.dead=1
  }
 }
 turnover(to,reason){
  this.send({type:reason==='Rebound'?'defensiveRebound':'turnover',player:reason==='Rebound'?to.id:this.owner.id,eventId:'loss'+ ++this.nextId})
  this.emit({type:reason,player:to.id})
  this.take(to)
 }
 cpu(a,d){
  const now=this.state.elapsedMs,p=this.ball.p,has=a===this.owner&&!this.shot,other=!has&&!this.shot
  const dist=hoopDistance(a),sep=gap(a,d),lane=1-challenge(a,d),outside=shotPoints([a.x,0,a.z],this.court.h[a.i])===3
  const clearing=this.state.clearRequired===a.id
  const exposed=has&&sep<1.46&&((d.x-a.x)*a.fz-(d.z-a.z)*a.fx)*a.side>-.1
  const observation={hasBall:has,opponentHasBall:other,distanceToHoop:dist,distanceToOpponent:sep,
   openLane:exposed?lane*.49:lane,shotQuality:sat((8.5-dist)/5)*(.16+.84*lane),
   opponentShot:d.act?.kind==='shot'?sat(d.act.t*5+.42):d.act?.gather?1:0,
   looseBallDistance:length(a.x-p[0],a.z-p[2]),shotClockMs:this.state.shotClockMs,
   remainingMs:this.state.phase==='regulation'?this.state.remainingMs:null,backcourt:a.x*a.dir<=0,outside,clearRequired:clearing,opponentOnFire:this.state.onFire[d.i],opponentDistanceToHoop:hoopDistance(d),opponentSpeed:length(d.vx,d.vz)}
  const decision=a.brain.update(now,observation),policy=V3.tactics[this.difficulty]??V3.tactics.Medium
  if(decision){
   const {action,mistaken}=decision
   this.emit({type:'Decision',player:a.id,action,ownership:decision.ownership,mistaken,reactionMs:decision.actualReactionMs??decision.reactionMs,learned:a.brain.defenseHint??null})
   a.plan={action,mistaken,side:Math.abs(a.z)>3?-Math.sign(a.z):a.plan?.side??(Math.abs(d.z-a.z)>.15?-Math.sign(d.z-a.z):this.rand()<.5?1:-1)}
   if(has&&!clearing&&!a.act&&['Shoot','Finish'].includes(action)){
    // Revalidate at execution, not just at observation. Both players share physical release.
    if(dist<=policy.finishRange||(action==='Finish'&&dist<=3.1))this.finish(a)
    else if(canCpuShoot({distance:dist,outside,backcourt:observation.backcourt,shotClockMs:observation.shotClockMs,remainingMs:observation.remainingMs})){
     this.charge(a,meter+(this.rand()+this.rand()-1)*policy.aimError+(mistaken?policy.aimError*.55:0))
    }else a.plan.action='Drive'
   }else if(has&&action==='Crossover'){
    if(exposed||lane<.72)this.cross(a)
    if(exposed&&Math.abs(d.z-a.z)>.4)a.plan.side=-Math.sign(d.z-a.z||a.dir)
   }
   else if(other&&action==='Contest'&&sep<2.1)this.defend(a,'block')
   else if(other&&action==='Steal'&&sep<1.1)this.defend(a,'steal')
  }
  const plan=a.plan
  if(!plan)return empty
  let tx,tz
  if(this.shot){
   tx=p[0];tz=p[2]
   if(this.shot.loose&&gap(a,{x:tx,z:tz})<.97&&p[1]>1.45&&p[1]<2.52)this.defend(a,'board')
  }else if(has){
   if(clearing){tx=a.dir*8;tz=0}
   else if(plan.action==='Hold')return empty
   else{
    tx=a.dir*6.9;tz=0
    if(plan.action==='Crossover'||lane<.55&&dist>2.65){
     const side=plan.side;tx=a.x+1.6*a.dir;tz=clamp(a.z+side*2.15,-3.9,3.9)
    }
   }
  }else{
   const target=guardTarget({level:this.difficulty,attacker:d,defender:a,plan,onFire:this.state.onFire[d.i],learned:a.brain.defenseHint??null})
   tx=target.x;tz=target.z
  }
  return {x:(tx-a.x)*1.5,z:(tz-a.z)*1.5}
 }
 cross(a){
  if(a.act||a.cross>0||a.cool>0)return
  a.side*=-1;a.cross=.33;a.cool=.47
 }
 defend(a,kind){
  if(a.act||a.cool>0)return
  begin(a,kind);a.cool=kind==='steal'?1.04:.82
  if(kind==='steal')a.act.swipe=vec(this.ball.p[0]-a.x,this.ball.p[2]-a.z)
 }
 charge(a,auto=null){
  if(a.act||a.cool>.48||this.state.clearRequired===a.id)return
  begin(a,'shot');Object.assign(a.act,{gather:true,start:this.ball.p.slice(),auto})
 }
 finish(a){
  if(a.act||a.cool>.48||this.state.clearRequired===a.id)return
  const dist=hoopDistance(a)
  if(dist>3.1){this.charge(a,meter-.09);return}
  const speed=length(a.vx,a.vz),kind=dist<2.02&&dist>.35&&(speed>1.65||dist<1.24)?'dunk':'lay'
  begin(a,kind)
  const [u,v]=vec(a.dir*8-a.x,-a.z)
  const offset=kind==='dunk'?.41:Math.min(.85,Math.max(.58,dist*.55))
  Object.assign(a.act,{gather:true,twoHands:kind==='dunk'&&speed<1.7,start:this.ball.p.slice(),end:[a.dir*8-u*offset,-v*offset],u,v})
 }
 press(button){
  if(this.done||this.dead>0)return
  const a=this.players.find(p=>p.id===this.human)
  if(!a)return
  if(button==='release'){
   if(a.act?.kind==='shot'&&!a.act.released)a.act.auto=a.act.t
   return
  }
  if(this.shot){if(button!=='cross')this.defend(a,this.shot.loose?'board':'block');return}
  if(a!==this.owner){this.defend(a,button==='cross'?'steal':'block');return}
  if(button==='cross')this.cross(a)
  if(button==='shot')this.charge(a)
  if(button==='finish')this.finish(a)
 }
 locomotion(a,d,cmd){
  a.cool=Math.max(0,a.cool-DT);a.cross=Math.max(0,a.cross-DT)
  const old=a.walk,act=a.act,own=a===this.owner
  if(act)act.t+=DT
  const kind=act?.kind,t=act?.t||0
  if(kind==='dunk'||kind==='lay'){
   let k=sat((t-.05)/.49);k=k*k*(3-2*k)
   a.x=act.from[0]*(1-k)+act.end[0]*k;a.z=act.from[1]*(1-k)+act.end[1]*k
   a.vx=a.vz=0;a.fx=act.u;a.fz=act.v
   a.jump=(kind==='dunk'?1.075:.66)*Math.max(0,1-((t-.54)/.425)**2)
   if(t>1.12)a.act=null
  }else{
   const speed=kind==='shot'?.28:kind==='steal'?2.8:kind==='block'||kind==='board'?2.35:a.cross>0?6.6:5.1
   if(kind==='steal')move(a,act.swipe[0],act.swipe[1],t<.22?2.45:.26,DT)
   else move(a,cmd.x||0,cmd.z||0,speed,DT)
   a.walk+=length(a.vx,a.vz)*DT/2.63
   if(Math.floor(old*2)!==Math.floor(a.walk*2))this.emit({type:'Step',speed:length(a.vx,a.vz)})
   if(this.shot&&!act)face(a,this.ball.p[0]-a.x,this.ball.p[2]-a.z)
   else if(own)face(a,a.dir*8-a.x,-a.z)
   else face(a,d.x-a.x,d.z-a.z)
   if(kind==='shot'){
    const center=.52
    a.jump=.414*Math.max(0,1-((t-center)/.36)**2)
    if(act.released&&t>Math.max(center+.53,act.apex+.29))a.act=null
   }else if(kind==='block'||kind==='board'){
    a.jump=.65*Math.max(0,1-((t-.34)/.30)**2)
    if(t>.75)a.act=null
   }else{a.jump=0;if(kind==='steal'&&t>.39)a.act=null}
  }
  bound(a)
 }
 release(a,d,blocked=false){
  const act=a.act,kind=act.kind,h=this.court.h[a.i]
  const p=this.ball.p.slice(),q=challenge(a,d),dist=hoopDistance(a)
  let velocity,feedback,err=act.auto-meter
  const noise=()=>this.rand()+this.rand()-1
  if(kind==='dunk'){
   const c=frame(h).center
   velocity=[(c[0]-p[0])*9,-3.3,(c[2]-p[2])*9]
   feedback=act.twoHands?'TWO HANDS':'POWER FINISH'
  }else{
   const lay=kind==='lay',tight=lay?.05:.034+Math.max(0,dist-4)*.008
   const spread=tight+q*.17+Math.max(0,dist-7.7)*.066
   const timingError=lay?0:clamp(err,-.38,.38)*(.84+dist*.064)
   const longitudinal=timingError+noise()*spread*1.8
   const lateral=noise()*spread+timingError*.23
   if(lay||length(h.x-p[0],p[2])<.31){
    // High-enough ballistic arc to enter the rim sensor from above; both players share it.
    const c=frame(h).center,[ux,uz]=vec(c[0]-p[0],c[2]-p[2]);
    const apex=Math.max(c[1],p[1])+.48,vy=Math.sqrt(2*G*(apex-p[1])),flight=vy/G+Math.sqrt(2*(apex-c[1])/G);
    velocity=[(c[0]-p[0]+longitudinal*ux-lateral*uz)/flight,vy,(c[2]-p[2]+longitudinal*uz+lateral*ux)/flight]
   }else velocity=releaseVelocity(p,h,52,longitudinal,lateral)
   feedback=lay?'LAYUP':Math.abs(err)<.05?'PERFECT':err<0?'EARLY':'LATE'
  }
  if(blocked){velocity=[-a.fx*2.4,-2.91,-a.fz*2.4];feedback='BLOCKED'}
  const shotId=++this.nextId
  const shotDist=length(a.dir*8-act.from[0],act.from[1]),basePoints=shotPoints([act.from[0],0,act.from[1]],h)-1
  if(this.trace?.player===a.id)this.trace.move=basePoints===2?'Shooter':kind==='dunk'||kind==='lay'||shotDist<=3.1||this.trace.start-this.trace.min>=1.8?'Drive':'Other'
  this.shot={id:shotId,a,points:basePoints,loose:false,kind,blocked}
  this.ball=this.court.release(p,velocity,shotId,[-a.fz*13,0,a.fx*13])
  this.emit({type:'Release',player:a.id,kind,feedback,quality:q,shotId,position:p,distance:shotDist,basePoints,backcourt:act.from[0]*a.dir<=0,shotClockMs:this.state.shotClockMs,remainingMs:this.state.phase==='regulation'?this.state.remainingMs:null})
  if(blocked)this.emit({type:'Block',player:d.id})
  act.released=true;act.apex=act.t;act.blocked=blocked
 }
 gather(a,d){
  const act=a.act,t=act.t,k=act.kind
  const u=sat(t/(k==='shot'?.47:.54)),rise=u*u*(3-2*u)
  let end
  if(k==='dunk'){
   const c=frame(this.court.h[a.i]).center
   end=[c[0]-.028*a.fx,3.277,c[2]-.028*a.fz]
  }else if(k==='lay')end=at(a,-.135,2.77,.33)
  else end=at(a,-.092,2.025+a.jump,.321)
  let center=at(a,a.side*.16,1.08+Math.min(t,.17)*.72,.44)
  this.ball.p=mix(mix(act.start,center,sat(t/.15)),end,rise)
  if(d.act?.kind==='block'&&t>.18&&this.ball.p[1]>1.45&&length(...this.ball.p.map((x,i)=>x-this.reach(d)[i]))<.252){this.release(a,d,true);return}
  if(k==='shot'&&act.auto===null&&t>=.82)act.auto=.82
  if(k==='shot'?act.auto!==null&&t>=Math.max(.36,act.auto):t>=.54)this.release(a,d)
 }
 dribble(a){
  const b=this.ball
  if(b.v[1]>0&&b.p[1]>=.88||b.v[1]<0&&b.p[1]>.95||b.grounded){
   b.p[1]=.88;b.v[1]=-3.46;b.events.length=0
  }
  const lateral=a.side*.46*(1-2*sat(a.cross/.33))
  const p=at(a,lateral,0,.32+(a.cross>0?.15:0))
  b.v[0]=(p[0]-b.p[0])*25;b.v[2]=(p[2]-b.p[2])*25
  const n=b.events.length
  this.court.advance(b)
  for(let i=n;i<b.events.length;i++)if(b.events[i].type==='Floor')this.emit({...b.events[i],type:'Dribble'})
 }
 reach(a){
  const p=this.ball.p
  const [x,z]=vec(p[0]-a.x,p[2]-a.z)
  if(a.act?.kind==='steal')return [a.x+a.act.swipe[0]*.63,clamp(p[1],.68,1.45),a.z+a.act.swipe[1]*.63]
  return [a.x+x*.42,2.04+a.jump,a.z+z*.42]
 }
 fly(){
  const b=this.ball,s=this.shot,n=b.events.length
  const d=this.players[1-s.a.i]
  if(!s.loose&&d.act?.kind==='block'&&b.v[1]>0&&b.time<.38){
   const hand=this.reach(d)
   if(length(...b.p.map((x,i)=>x-hand[i]))<.252){
    b.v=[-s.a.fx*2.4,-2.91,-s.a.fz*2.4]
    s.blocked=true;this.emit({type:'Block',player:d.id})
   }
  }
  this.court.advance(b,this.loads())
  for(const e of b.events.slice(n)){
   this.emit(e)
   if(e.type==='Score'&&!s.loose&&e.hoop===this.court.h[s.a.i].id&&e.shotId===s.id){
    this.send({type:'shotMade',points:s.points,player:s.a.id,eventId:'shot'+s.id})
    this.shot=null;return
   }
  }
  const [x,y,z]=b.p,out=Math.abs(x)>9.5||Math.abs(z)>5
  if(!s.loose&&(s.blocked||out||b.time>3.5||(y<2.74&&b.v[1]<0&&b.time>.16))){
   this.send({type:'shotMissed',player:s.a.id,eventId:'shot'+s.id})
   s.loose=true;this.emit({type:'Miss',player:s.a.id})
  }
  if(out){
   this.send({type:'turnover',player:this.owner.id,eventId:'out'+s.id})
   this.shot=null;this.dead=.72;this.emit({type:'Out'});return
  }
  if(!s.loose)return
  const nearest=this.players.map(a=>[a,length(a.x-x,a.z-z)])
    .filter(([a,r])=>r<(a.act?.kind==='board'?1.02:.78)&&y<1.75+a.jump&&a.jump<y+.15)
    .sort((a,b)=>a[1]-b[1])[0]
  if(nearest){
   const a=nearest[0]
   if(a!==s.a)this.turnover(a,'Rebound')
   else{this.send({type:'offensiveRebound',player:a.id,eventId:'oreb'+ ++this.nextId});this.take(a);this.emit({type:'Rebound',player:a.id})}
  }
 }
 loads(){
  return this.players.map(a=>{
   const t=a.act?.t
   if(a.act?.kind!=='dunk'||!a.act.released||a.act.blocked||t<.551||t>.711)return 0
   const c=frame(this.court.h[a.i]).center
   const lever=.234*(1+Math.abs(a.fx))
   const dist=length(a.x-c[0],a.z-c[2])
   if(length(dist-.234,c[1]-1.51-a.jump)>.67)return 0
   if(!a.act.grip){a.act.grip=true;this.emit({type:'Dunk',player:a.id})}
   return lever*175*Math.sin(Math.PI*(t-.551)/.16)
  })
 }
 step(input=empty){
  if(this.done&&this.dead<=0)return
  this.time+=DT
  if(this.dead>0){
   this.dead=Math.max(0,this.dead-DT)
   for(const a of this.players)if(a.act)this.locomotion(a,this.players[1-a.i],empty)
   this.court.advance(this.ball,this.loads())
   if(!this.dead&&!this.done)this.check()
   return
  }
  const dt=Math.floor(++this.stepCount*1000/120)-this.state.elapsedMs
  if(this.shot&&this.state.phase==='regulation'&&this.state.remainingMs<=dt&&this.state.scores[0]===this.state.scores[1]){
   // No retroactive buzzer basket may become a sudden-death winner.
   this.shot=null;this.dead=.58
  }
  this.send({type:'tick',dt})
  if(this.done||this.dead)return
  const a=this.owner,d=this.players[1-a.i]
  const cmds=this.players.map(p=>p.brain?this.cpu(p,this.players[1-p.i]):input)
  for(const p of this.players)this.locomotion(p,this.players[1-p.i],cmds[p.i])
  const sep=gap(a,d)
  if(sep<.65){
   let [x,z]=sep>.001?vec(a.x-d.x,a.z-d.z):[a.dir,0]
   let f=(.65-sep)*.5
   a.x+=x*f;a.z+=z*f;d.x-=x*f;d.z-=z*f;bound(a);bound(d)
  }
  if(this.trace?.player===a.id)this.trace.min=Math.min(this.trace.min,hoopDistance(a))
  if(this.shot){this.fly();return}
  if(a.act?.gather&&!a.act.released){
   this.gather(a,d)
   if(this.shot)this.fly()
   else this.court.advance(null)
  }else{
   this.dribble(a)
   if(this.state.clearRequired===a.id&&shotPoints([a.x,0,a.z],this.court.h[d.i])===3&&shotPoints(this.ball.p,this.court.h[d.i],BALL_RADIUS)===3)this.send({type:'ballCleared',player:a.id,eventId:'clear'+ ++this.nextId})
   if(Math.abs(this.ball.p[0])>COURT.length*.5||Math.abs(this.ball.p[2])>COURT.width*.5){this.send({type:'turnover',player:a.id,eventId:'out'+ ++this.nextId});this.shot=null;this.dead=.72;this.emit({type:'Out'});return}
   if(d.act?.kind==='steal'&&d.act.t>.138&&d.act.t<.228&&a.cross<=0&&this.time-a.securedAt>.42){
    const hand=this.reach(d)
    const forward=d.fx*d.act.swipe[0]+d.fz*d.act.swipe[1]
    if(forward>.47&&length(...this.ball.p.map((v,i)=>v-hand[i]))<.202)this.turnover(d,'Steal')
   }
  }
 }
}
// Off-camera bracket matches have the same sensors, movement and clocks.
// They don't allocate any GPU resources, crowd or rendered cloth.
export function cpuCourt(){
 const h=[basket(8,1,'east'),basket(-8,-1,'west')]
 return {h,release:(p,v,id,spin)=>new PhysicalBall(p,v,h,id,spin),advance:b=>b?.step(DT)}
}
export function cpuFixture(spec){
 let seed=123
 for(const c of spec.matchId)seed=(Math.imul(seed,31)+c.charCodeAt(0))>>>0
 const duel=new Duel(spec,cpuCourt(),{seed,human:null})
 for(let i=0;i<120*600&&!duel.done;i++)duel.step()
 return duel.match.result()
}

