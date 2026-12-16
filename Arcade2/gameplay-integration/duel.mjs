// The same fixed-step court, actions, release and score path drive both sides.
import {MatchManager, seededRandom} from '../gameplay-systems/index.mjs'
import {PhysicalBall,releaseVelocity} from '../g1r/physics.mjs'
import {DT,G,BALL_RADIUS,RIM_RADIUS,COURT,basket,shotPoints,frame,clamp,mix} from '../g1r/world.mjs'

import {V3} from '../gameplay-systems/v3-config.mjs'
import {V4,rivalOf} from '../gameplay-systems/v4-config.mjs'
import {CourtBrain,canCpuShoot,guardTarget,profilePolicy} from './tactics.mjs'
import {MOVES,BLOCK55} from './moves53.mjs'

const sat=x=>clamp(x,0,1), length=Math.hypot
const gap=(a,b)=>length(a.x-b.x,a.z-b.z)
const vec=(x,z)=>{let l=length(x,z)||1;return [x/l,z/l]}
const meter=0.52
export const timing=t=>sat(t/meter*.65)
export const hoopDistance=a=>length(a.dir*COURT.hoopX-a.x,a.z)
// Choose once at gather. Use the same read for the button and for either player.
export function dunkStyle(a){
 const front=COURT.hoopX-a.dir*a.x,dist=length(front,a.z),speed=length(a.vx,a.vz)
 if(dist>=2.02)return null
 if(dist<.29&&a.vx*a.dir>1.2||front<-.04&&(dist<1.35||speed>1.65))return 'reverse'
 if(dist>=1.24&&(speed<=1.65||front*a.vx*a.dir-a.z*a.vz<.35*dist))return null
 if(dist>.3&&Math.abs(a.z)>front*.72)return 'side'
 return speed>1.65&&dist>.5?'drive':'power'
}
const ease=t=>{t=sat(t);return t*t*(3-2*t)}
export function at(a,side,height,forward){
 return [a.x+a.fz*side+a.fx*forward,height,a.z-a.fx*side+a.fz*forward]
}
// Palm contact lies on the live torus, including the hinge's tilt. Local
// +X is the player's left. The rendering and load paths use the same point.
export function gripPoint(h,a,side){
 const rim=frame(h),v=rim.toLocal([a.x,rim.center[1],a.z])
 const angle=Math.atan2(v[2],v[0])+side*(a.act.style==='reverse'?-1:1)*(a.act.twoHands?.56:.19)
 return rim.toWorld([Math.cos(angle)*RIM_RADIUS,0,Math.sin(angle)*RIM_RADIUS])
}
function player(id,i){
 return {id,i,dir:i?-1:1,fx:i?-1:1,fz:0,x:0,z:0,vx:0,vz:0,walk:0,side:1,cool:0,cross:0,jump:0,slow:0,act:null,mv:null,lastMove:null}
}
function move(a,x,z,speed,dt){
 const k=1-Math.exp(-dt*16),m=speed/Math.max(1,length(x,z))
 a.vx+=(m*x-a.vx)*k;a.vz+=(m*z-a.vz)*k
 a.x+=a.vx*dt;a.z+=a.vz*dt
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
// V4: pressure is distance based and visible before release. A defender who is not
// close (0.8 m) and not airborne within 1.2 m applies no pressure at all.
export function pressure(a,d){
 const S=V4.shot,sep=gap(a,d),air=d.act?.kind==='block'&&d.jump>.04
 let value=0
 if(sep<=S.pressureRadius)value=.55+.45*sat((S.pressureRadius-sep)/.5)
 if(air&&sep<=S.jumpPressureRadius)value=Math.max(value,.6+.4*sat((S.jumpPressureRadius-sep)/.6))
 const x=a.dir*8-a.x,z=-a.z,[u,v]=vec(x,z),front=(d.x-a.x)*u+(d.z-a.z)*v
 if(front<-.3)value*=.5
 return {value,state:value>0?'contested':'open',sep,airborne:air,contestJump:air&&sep<=S.contestJumpRadius}
}
export function greenHalf(dist,p){
 const S=V4.shot
 return Math.max(S.minGreenHalfS,S.greenHalfS*(1-S.pressureShrink*p)*(1-S.distanceShrinkPerM*Math.max(0,dist-S.distanceShrinkFromM)))
}
function begin(a,kind,t=0){a.act={kind,t,from:[a.x,a.z],side:a.side}}
const empty={x:0,z:0}
// Unit vector player -> hoop and its left-hand perpendicular (same handedness as at()'s lateral axis).
function axisToHoop(a){
 const [x,z]=vec(a.dir*COURT.hoopX-a.x,-a.z)
 return x||z?[x,z]:[a.dir,0]
}
const perpOf=(a,s)=>{const [ux,uz]=axisToHoop(a);return {x:uz*s,z:-ux*s}}
// V5.3 swipe-on-Dunk request. Granted only where the existing geometry already supports the style; else the automatic one runs.
function requestFinish(a,dir,dist){
 const none={style:null,granted:false,hand:0}
 const n=dir?length(dir.x,dir.z):0
 if(!(n>1e-6)||!Number.isFinite(n))return none
 const [ux,uz]=axisToHoop(a),px=uz,pz=-ux,f=(dir.x*ux+dir.z*uz)/n,l=(dir.x*px+dir.z*pz)/n
 const front=COURT.hoopX-a.dir*a.x,wide=Math.abs(a.z)
 const M=MOVES
 if(f>=M.forwardCut)return {style:'power',hand:0,granted:dist>.3&&dist<M.powerDist&&front>.1&&wide<=front*.72}
 if(f<=-M.forwardCut)return {style:'reverse',hand:0,granted:dist<1.35&&front<=.15}
 return {style:'side',hand:l>=0?1:-1,granted:dist>.3&&dist<M.powerDist&&front>.1}
}
// Side (+1 left / -1 right of the attacker's line to the hoop) the defender is committed to, else 0.
function commitSide(a,d){
 const [ux,uz]=axisToHoop(a),px=uz,pz=-ux
 const vl=d.vx*px+d.vz*pz,off=(d.x-a.x)*px+(d.z-a.z)*pz
 if(Math.abs(vl)>=MOVES.commitSpeed)return Math.sign(vl)
 if(length(d.vx,d.vz)<=MOVES.staticSpeed&&Math.abs(off)>=MOVES.leanM)return Math.sign(off)
 return 0
}
export class Duel{
 constructor(spec,court,{seed=Math.random()*4294967296>>>0,emit=()=>{},human='you',tutorial=false}={}){
  this.match=new MatchManager({...spec,streetRules:true});this.difficulty=spec.difficulty;this.state=this.match.state
  this.format=spec.format==='half'?'half':'full';this.half=this.format==='half'
  // Half court: both sides attack the east basket. Physics keeps both live baskets.
  this.court=this.half?Object.create(court,{h:{value:[court.h[0],court.h[0]]}}):court
  this.emit=emit;this.rand=seededRandom(seed)
  this.players=spec.players.map(player)
  if(this.half)for(const p of this.players){p.dir=1;p.fx=1}
  this.human=human;this.buffer=null;this.hitstop=0
  // V5.9 first-match tutorial: a throw-away sandbox whose match clock and shot clock never advance. Physics and rules are unchanged.
  this.tutorial=tutorial
  for(const a of this.players)if(a.id!==human){
   const profile=spec.profiles?.[a.id]??rivalOf(a.id)?.profile??'All-Rounder'
   a.profile=profile
   a.brain=new CourtBrain(spec.difficulty,{seed:seededRandom(seed+a.i>>>0)()*4294967296>>>0,profile})
  }
  this.stepCount=0;this.nextId=0;this.dead=0;this.shot=null;this.ball=null;this.time=0
  this.check(true)
  this.trace={player:this.owner.id,start:hoopDistance(this.owner),min:hoopDistance(this.owner),move:null,made:false}
 }
 get owner(){return this.players[this.state.players.indexOf(this.state.possession)]}
 get done(){return this.state.phase==='finished'}
 bound(a){
  const x=a.x,z=a.z
  a.x=clamp(x,this.half?V4.half.minX:-COURT.length*.5+.32,COURT.length*.5-.32)
  a.z=clamp(z,-COURT.width*.5+.32,COURT.width*.5-.32)
  if((x-a.x)*a.vx>0)a.vx=0
  if((z-a.z)*a.vz>0)a.vz=0
 }
 // Keep the whole ball inside. Loose balls rebound, controlled balls slide along the line.
 wall(b,free=false){
  const {p,v}=b,x=p[0],z=p[2],edge=COURT.width*.5-BALL_RADIUS
  p[0]=clamp(x,(this.half?V4.half.halfLine:-COURT.length*.5)+BALL_RADIUS,COURT.length*.5-BALL_RADIUS)
  p[2]=clamp(z,-edge,edge)
  if((x-p[0])*v[0]>0)v[0]*=free?-.69:0
  if((z-p[2])*v[2]>0)v[2]*=free?-.69:0
  return x!==p[0]||z!==p[2]
 }
 hint(mode){if(this.half)this.emit({type:'HalfCourtCameraHint',mode,hoop:[COURT.hoopX,3.05,0],attacker:this.owner.id,defender:this.players[1-this.owner.i].id,checkSpot:[V4.half.checkX,0,0]})}
 check(first=false){
  const a=this.owner,d=this.players[1-a.i],s=a.dir
  if(this.half){
   Object.assign(a,{x:V4.half.checkX,z:0,fx:1,fz:0})
   Object.assign(d,{x:V4.half.defenderX,z:0,fx:-1,fz:0})
  }else{
   Object.assign(a,{x:s*(first?1.32:-5.52),z:-1.23*s,fx:s,fz:0})
   Object.assign(d,{x:a.x+2.42*s,z:-.24*s,fx:-s,fz:0})
  }
  for(const p of this.players)Object.assign(p,{vx:0,vz:0,jump:0,act:null,cross:0,cool:0,slow:0,landed:-1,caught:null,impact:null})
  this.take(a)
  this.hint('check')
  if(this.trace?.player===a.id){this.trace.start=hoopDistance(a);this.trace.min=this.trace.start}
 }
 take(a){
  this.shot=null
  a.securedAt=this.time;a.faked=false;a.caught=null
  this.ball=this.court.release(at(a,.46*a.side,.88,.34),[0,-3.46,0],0);this.wall(this.ball)
  for(const p of this.players){p.brain?.reset();p.plan=null;p.cmd=empty}
 }
 send(input){
  const {events,state}=this.match.dispatch(input)
  this.state=state
  for(const e of events){
   if(e.type==='possessionChanged')this.buffer=null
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
   if(e.type==='clearRequired')this.hint('clear')
   if(e.type==='ballCleared')this.hint('live')
   if(e.type==='matchEnded')this.dead=1
  }
 }
 turnover(to,reason){
  const rebound=reason==='Rebound'
  // Half court: a steal must also be taken back beyond the arc, like a defensive board.
  this.send({type:rebound?'defensiveRebound':'turnover',player:rebound?to.id:this.owner.id,eventId:'loss'+ ++this.nextId,...(!rebound&&this.half?{clear:true}:{})})
  this.emit({type:reason,player:to.id})
  this.take(to)
 }
 observe(a,d){
  const p=this.ball.p,has=a===this.owner&&!this.shot,other=!has&&!this.shot
  const dist=hoopDistance(a),sep=gap(a,d),lane=1-challenge(a,d),outside=shotPoints([a.x,0,a.z],this.court.h[a.i])===3
  const exposed=has&&sep<1.46&&((d.x-a.x)*a.fz-(d.z-a.z)*a.fx)*a.side>-.1
  const shooting=d.act?.kind==='shot'||d.act?.kind==='pump'
  return {has,other,dist,sep,lane,outside,exposed,o:{hasBall:has,opponentHasBall:other,distanceToHoop:dist,distanceToOpponent:sep,
   openLane:exposed?lane*.49:lane,shotQuality:sat((8.5-dist)/5)*(.16+.84*lane),
   // A pump fake looks exactly like the start of a shot. CPU sees only that visible motion.
   opponentShot:shooting?sat(d.act.t*5+.42):d.act?.gather?1:0,
   // V4: the same OPEN/CONTESTED read the human gets on the HUD.
   shotOpen:has?pressure(a,d).state==='open':undefined,
   looseBallDistance:length(a.x-p[0],a.z-p[2]),shotClockMs:this.state.shotClockMs,
   remainingMs:this.state.phase==='regulation'?this.state.remainingMs:null,backcourt:a.x*a.dir<=0,outside,clearRequired:this.state.clearRequired===a.id,opponentOnFire:this.state.onFire[d.i],opponentDistanceToHoop:hoopDistance(d),opponentSpeed:length(d.vx,d.vz)}}
 }
 cpu(a,d){
  const now=this.state.elapsedMs,p=this.ball.p
  const {has,other,dist,sep,lane,outside,exposed,o:observation}=this.observe(a,d)
  const clearing=observation.clearRequired
  const decision=a.brain.update(now,observation),policy=a.brain.policy??profilePolicy(this.difficulty,a.profile??'All-Rounder')
  if(decision){
   let {action,mistaken}=decision
   if(other&&action==='Steal'){
    const side=((a.x-d.x)*d.fz-(a.z-d.z)*d.fx)*d.side
    if(d.act||d.cross>0||a.act||a.cool>0||this.time-d.securedAt<policy.checkSpaceS||
       this.time-(a.lastSwipe??-Infinity)<policy.swipeGapS||side<-.05||observation.looseBallDistance>.92)action='Guard'
   }
   this.emit({type:'Decision',player:a.id,action,ownership:decision.ownership,mistaken,reactionMs:decision.actualReactionMs??decision.reactionMs,learned:a.brain.defenseHint??null,profile:a.profile})
   a.plan={action,mistaken,side:Math.abs(a.z)>3?-Math.sign(a.z):a.plan?.side??(Math.abs(d.z-a.z)>.15?-Math.sign(d.z-a.z):this.rand()<.5?1:-1)}
   if(has&&!clearing&&!a.act&&['Shoot','Finish'].includes(action)){
    // Revalidate at execution, not just at observation. Both players share physical release.
    if(dist<=policy.finishRange||(action==='Finish'&&dist<=3.1)){
     // V5.6 Easy/Medium only (finishYield is absent on Hard): with a defender walling the rim inside 1.5 m, sometimes pull up or keep the dribble instead of finishing.
     if(policy.finishYield&&this.walled(a,d)&&this.rand()<policy.finishYield){
      if(this.rand()<policy.yieldPull&&canCpuShoot({distance:dist,outside,backcourt:observation.backcourt,shotClockMs:observation.shotClockMs,remainingMs:observation.remainingMs}))this.charge(a,meter+(this.rand()+this.rand()-1)*policy.aimError)
      else a.plan.action='Drive'
     }else this.finish(a)
    }
    else if(canCpuShoot({distance:dist,outside,backcourt:observation.backcourt,shotClockMs:observation.shotClockMs,remainingMs:observation.remainingMs})
     // Same visible ShotContext the human sees: better CPUs pass on contested looks unless the clock is short.
     &&(this.shotContext(a,d).state==='open'||Math.min(observation.shotClockMs,observation.remainingMs??Infinity)<=3400||this.rand()<(policy.contestedShot??1))){
     // A close defender may get a pump fake first (same 0.20 s tap rule as the human).
     const fake=sep<1.6&&!a.faked&&this.rand()<(policy.pumpFake??0)
     if(fake){this.charge(a,null);a.plan.pump=true;a.faked=true}
     else this.charge(a,meter+(this.rand()+this.rand()-1)*policy.aimError+(mistaken?policy.aimError*.55:0))
    }else a.plan.action='Drive'
   }else if(has&&action==='Crossover'){
    if(exposed||lane<.72){const c=commitSide(a,d);if(c)this.skill(a,perpOf(a,-c));else this.cross(a)}
    if(exposed&&Math.abs(d.z-a.z)>.4)a.plan.side=-Math.sign(d.z-a.z||a.dir)
   }
   else if(other&&action==='Contest'&&sep<2.1)this.defend(a,'block')
   else if(other&&action==='Steal'&&sep<1.1)this.defend(a,'steal')
  }
  const plan=a.plan
  if(!plan)return empty
  if(plan.pump===true&&a.act?.kind==='shot'&&a.act.t>=.08&&!a.act.released){this.pump(a);plan.pump='wait';plan.waitFrom=this.time}
  if(plan.pump==='wait'&&!a.act){
   // After the fake: shoot once the defender has left the floor and landed, or attack the rim.
   const bit=d.act?.kind==='block',landed=!d.act&&d.cool>0
   if(landed||!bit&&this.time-plan.waitFrom>.55){plan.pump=null
    if(landed)this.charge(a,meter+(this.rand()+this.rand()-1)*policy.aimError);else plan.action='Drive'}
   else return empty
  }
  let tx,tz
  if(this.shot){
   tx=p[0];tz=p[2]
   const target=this.shot.target,s0=this.shot.a,hx=s0.dir*8
   if(!this.shot.loose){
    // Ball in the air: hold rebounding position ~1.7 m in front of the rim, on the shooter's side.
    const [u,v]=vec(s0.x-hx,s0.z);tx=hx+u*1.7;tz=v*1.7
   }
   // Then the predicted drop point (same ReboundTarget the human sees), then the ball itself.
   else if(target&&length(a.x-target.x,a.z-target.z)>.35&&length(a.x-p[0],a.z-p[2])>.9){tx=target.x;tz=target.z}
   if(this.shot.loose&&gap(a,{x:p[0],z:p[2]})<V4.rebound.boardRadius-.05&&p[1]>1.2&&p[1]<2.9&&this.ball.v[1]<.5)this.defend(a,'board')
  }else if(has){
   if(clearing){tx=this.half?V4.half.clearX:a.dir*8;tz=this.half?a.z*.6:0}
   else if(plan.action==='Hold')return empty
   else{
    tx=a.dir*6.9;tz=0
    if(plan.action==='Crossover'||lane<.55&&dist>2.65){
     const side=plan.side;tx=a.x+1.6*a.dir;tz=clamp(a.z+side*2.15,-3.9,3.9)
    }
   }
  }else{
   const target=guardTarget({level:this.difficulty,attacker:d,defender:a,plan,onFire:this.state.onFire[d.i],learned:a.brain.defenseHint??null,policy})
   tx=target.x;tz=target.z
   if(this.time-d.securedAt<policy.checkSpaceS&&!d.act&&hoopDistance(d)>2.6){
    const [u,v]=vec(d.dir*COURT.hoopX-d.x,-d.z)
    tx=d.x+u*1.16;tz=d.z+v*1.16
   }
  }
  return {x:(tx-a.x)*1.5,z:(tz-a.z)*1.5}
 }
 // A defender between the ball handler and the rim, within 1.5 m and roughly on the line (same geometry for any seat).
 walled(a,d){
  const [ux,uz]=vec(a.dir*COURT.hoopX-a.x,-a.z),rx=d.x-a.x,rz=d.z-a.z,along=rx*ux+rz*uz
  return length(rx,rz)<1.5&&along>0&&Math.abs(rx*uz-rz*ux)<.8
 }
 cross(a){
  if(a.act||a.cross>0||a.cool>0)return false
  a.side*=-1;a.cross=.33;a.cool=V4.locks.crossCool;return true
 }
 // V5.3 dribble move (ball handler, no act). dir is a world vector; the same code serves the human and the CPU.
 skill(a,dir){
  const n=dir?length(dir.x,dir.z):0
  if(!(n>1e-6)||!Number.isFinite(n))return this.cross(a)
  if(a.act||a.cross>0||a.cool>0)return false
  const d=this.players[1-a.i],M=MOVES,dx=dir.x/n,dz=dir.z/n
  const [ux,uz]=axisToHoop(a),px=uz,pz=-ux
  const f=dx*ux+dz*uz,l=dx*px+dz*pz
  let move,side=0,vx=dx,vz=dz,cfg
  if(f>=M.forwardCut){
   move='spin';cfg=M.spin
   const off=(d.x-a.x)*px+(d.z-a.z)*pz
   side=Math.abs(off)>=.08?-Math.sign(off):-a.side
   const bx=dx+px*side*cfg.passBias,bz=dz+pz*side*cfg.passBias,bl=length(bx,bz)
   vx=bx/bl;vz=bz/bl;a.side=side;a.cross=cfg.crossS
  }else if(f<=-M.forwardCut){
   move='stepback';cfg=M.stepback
   vx=-ux;vz=-uz
  }else{
   side=l>=0?1:-1;move=a.side===side?'inout':'cross';cfg=M[move]
   a.side=side;a.cross=M.crossS
  }
  // Break ankles first: it reads the defender as he is before the move starts.
  const family=move==='spin'?'spin':move==='stepback'?'stepback':'lateral'
  const spam=a.lastMove&&a.lastMove.family===family&&this.time-a.lastMove.t<M.repeatLockS
  let broken=false
  if(!spam&&gap(a,d)<=M.reachM){
   if(move==='stepback'){
    const [cx,cz]=vec(a.x-d.x,a.z-d.z)
    broken=d.vx*cx+d.vz*cz>=M.commitSpeed
   }else broken=commitSide(a,d)===-side
  }
  a.lastMove={family,t:this.time}
  a.cool=V4.locks.crossCool
  let speed=cfg.speed,impulse=cfg.impulse
  if(move==='stepback'){speed=M.stepback.hopM/(M.stepback.burstS+1/16);impulse=speed}
  speed=Math.min(speed,M.maxSpeed)
  if(move==='stepback'){a.vx=vx*impulse;a.vz=vz*impulse}
  else{a.vx+=vx*impulse;a.vz+=vz*impulse}
  const sp=length(a.vx,a.vz)
  if(sp>M.maxSpeed){a.vx*=M.maxSpeed/sp;a.vz*=M.maxSpeed/sp}
  a.mv={x:vx,z:vz,speed,t:cfg.burstS}
  this.emit({type:'DribbleMove',player:a.id,move})
  if(broken){d.slow=Math.max(d.slow,M.stumbleS);this.emit({type:'AnkleBreaker',by:a.id,on:d.id,move})}
  return true
 }
 // V5.5 block lunge. Same rule for both players: when a block starts with the ball handler inside range, the blocker
 // faces the ball and is carried toward where the ball will be at the peak of the jump (never through the shooter).
 lungeStart(a){
  const o=this.owner,K=BLOCK55
  if(!o||o===a||gap(a,o)>K.lungeRangeM)return
  const b=this.ball.p,T=V4.locks.block*.5+V4.block.loadS*.5
  let px,pz
  if(this.shot&&!this.shot.loose){px=b[0]+this.ball.v[0]*T;pz=b[2]+this.ball.v[2]*T}
  else if(o.act?.end){const f=sat((o.act.t+T)/.5);px=b[0]+(o.act.end[0]-o.x)*f;pz=b[2]+(o.act.end[1]-o.z)*f}
  else{px=b[0]+o.vx*T;pz=b[2]+o.vz*T}
  if(length(b[0]-a.x,b[2]-a.z)>.06){const [fx,fz]=vec(b[0]-a.x,b[2]-a.z);a.fx=fx;a.fz=fz}
  const dist=length(px-a.x,pz-a.z)
  if(dist<.01)return
  const [ux,uz]=vec(px-a.x,pz-a.z)
  a.act.lunge={ux,uz,total:Math.min(K.lungeMaxM,dist),done:0,moved:0}
  this.emit({type:'BlockLunge',player:a.id,distance:+a.act.lunge.total.toFixed(3)})
 }
 lungeStep(a,act){
  const L=act.lunge,K=BLOCK55,s=ease((act.t-V4.block.loadS)/K.lungeWindowS)
  const inc=L.total*(s-L.done);L.done=s
  if(inc<=0)return
  const o=this.owner;let x=a.x+L.ux*inc,z=a.z+L.uz*inc
  if(o&&o!==a){
   const before=gap(a,o),after=length(x-o.x,z-o.z)
   // Never pass through the shooter's body: stop at the contact distance (or do not move closer at all if already inside it).
   if(after<K.capsuleM&&after<before){
    if(before<=K.capsuleM){x=a.x;z=a.z}
    else{const [nx,nz]=vec(x-o.x,z-o.z);x=o.x+nx*K.capsuleM;z=o.z+nz*K.capsuleM}
   }
  }
  const px=a.x,pz=a.z;a.x=x;a.z=z;this.bound(a)
  L.moved+=length(a.x-px,a.z-pz)
 }
 defend(a,kind){
  if(a.act||a.cool>0)return false
  const L=V4.locks
  begin(a,kind)
  if(kind==='block'){this.emit({type:'BlockTry',player:a.id});this.lungeStart(a)}
  a.cool=kind==='steal'?L.stealCool:kind==='board'?L.boardCool:0
  if(kind==='steal'){
   a.lastSwipe=this.time
   a.act.swipe=vec(this.ball.p[0]-a.x,this.ball.p[2]-a.z)
   const victim=this.players[1-a.i]
   this.emit({type:'StealWindup',player:a.id,target:victim.id,windupMs:Math.round(V4.steal.windupS*1000),activeMs:Math.round(V4.steal.activeS*1000)})
  }
  return true
 }
 shotContext(a,d=this.players[1-a.i],over=null){
  const p=over??pressure(a,d),dist=hoopDistance(a),half=greenHalf(dist,p.value)
  return {player:a.id,state:p.state,pressure:p.value,distance:dist,greenWidth:half*2,greenStart:meter-half,greenEnd:meter+half,contestJump:p.contestJump}
 }
 publishContext(a,force=false){
  const c=this.shotContext(a),last=a.act?.context
  if(force||!last||last.state!==c.state||Math.abs(last.greenWidth-c.greenWidth)>.008){
   if(a.act)a.act.context=c
   this.emit({type:'ShotContext',...c})
  }
  return c
 }
 charge(a,auto=null){
  if(a.act||a.cool>.48||this.state.clearRequired===a.id)return false
  a.caught=null;begin(a,'shot');Object.assign(a.act,{gather:true,start:this.ball.p.slice(),auto})
  this.publishContext(a,true)
  return true
 }
 pump(a){
  const act=a.act
  act.kind='pump';act.gather=false;act.pumpAt=act.t
  this.emit({type:'PumpFake',player:a.id,heldMs:Math.round(act.t*1000),recoverMs:Math.round(V4.input.pumpFakeRecoverS*1000)})
 }
 finish(a,dir){
  if(a.act||a.cool>.48||this.state.clearRequired===a.id)return false
  const dist=hoopDistance(a)
  if(dist>3.1)return this.charge(a,meter-.09)
  const auto=dunkStyle(a),req=requestFinish(a,dir,dist),hx=a.dir*COURT.hoopX
  const style=req.granted?req.style:auto
  a.caught=null;begin(a,style?'dunk':'lay')
  const reverse=style==='reverse',side=style==='side'
  const flank=Math.sign(Math.abs(a.z)>.08?a.z:a.vz||-a.side*a.dir)
  // A baseline drop step gets the shoulders in front of the glass before rising.
  // At dead centre use the stance, since the vector to the rim has zero length.
  const [nx,nz]=reverse?vec(-.23*a.dir,flank):dist<.29?[-a.dir,0]:vec(a.x-hx,a.z)
  const offset=style?(reverse?.385:side?.435:.41):clamp(dist*.55,.58,.85)
  const end=[hx+nx*offset,nz*offset]
  const hand=side?(req.granted&&req.hand?req.hand:-flank*a.dir):style==='drive'?a.side:-1
  const plant=reverse?clamp(.135+.076*length(end[0]-a.x,end[1]-a.z),.165,.26):style==='power'?.17:.15
  Object.assign(a.act,{style,hand,plant,requested:req.style,granted:req.granted,gather:true,twoHands:reverse||style==='power',
   start:this.ball.p.slice(),end,u:reverse?nx:-nx,v:reverse?nz:-nz})
  return true
 }
 attempt(a,button,dir){
  if(this.shot){
   if(button==='cross'||!this.shot.loose&&this.shot.a===a)return true
   return this.defend(a,this.shot.loose?'board':'block')
  }
  if(a!==this.owner)return this.defend(a,button==='cross'?'steal':'block')
  if(button==='cross')return dir?this.skill(a,dir):this.cross(a)
  if(button==='shot')return this.charge(a)
  if(button==='finish')return this.finish(a,dir)
  return false
 }
 cancelInput(){
  this.buffer=null
  const a=this.players.find(p=>p.id===this.human)
  if(a?.act?.kind==='shot'&&!a.act.released&&a.act.auto===null){
   a.act=null;a.jump=0;a.landed=this.time
   this.ball=this.court.release(at(a,.46*a.side,.88,.34),[0,-3.46,0],0);this.wall(this.ball)
  }
 }
 press(button,dir){
  if(this.done)return false
  const a=this.players.find(p=>p.id===this.human)
  if(!a)return false
  if(button==='release'){
   if(a.act?.kind==='shot'&&!a.act.released&&a.act.auto===null){
    if(a.act.t<V4.input.pumpFakeWindowS)this.pump(a);else a.act.auto=a.act.t
   }else if(this.buffer?.button==='shot')this.buffer.release=true
   return true
  }
  // V5.5: a block press inside the first 0.12 s of the same player's block is ignored (not buffered): mashing must not queue a second jump.
  if(a.act?.kind==='block'&&a.act.t<BLOCK55.repressIgnoreS&&button!=='cross'&&(this.shot?!this.shot.loose&&this.shot.a!==a:a!==this.owner))return false
  // V4: a command pressed during a lock, cooldown or dead ball is held for 150 ms
  // and applied on the first eligible fixed step, instead of being dropped.
  if(this.dead>0||!this.attempt(a,button,dir)){const why=this.denial(a,button);this.buffer={button,dir,at:this.time,release:false,reason:why.reason,lockMs:why.lockMs};return false}
  this.buffer=null;return true
 }
 // V5.9 diagnostics only: why a press could not be applied right now (reported with BufferExpired). Never changes behaviour.
 denial(a,button){
  if(this.dead>0)return {reason:'dead-ball',lockMs:Math.round(this.dead*1000)}
  if(!a)return {reason:'no-player',lockMs:0}
  if(a.act)return {reason:'busy:'+a.act.kind,lockMs:0}
  if(this.state.clearRequired===a.id&&(button==='shot'||button==='finish'))return {reason:'clear-required',lockMs:0}
  const own=this.shot?!this.shot.loose&&this.shot.a===a:a===this.owner
  if(a.cool>0||a.cross>0)return {reason:own?'cooldown:ball-handler':'cooldown:defense',lockMs:Math.round(Math.max(a.cool,a.cross)*1000)}
  return {reason:'other',lockMs:0}
 }
 flush(){
  const b=this.buffer
  if(!b)return
  if(this.time-b.at>V4.input.bufferS+1e-9){this.buffer=null;this.emit({type:'BufferExpired',button:b.button,reason:b.reason,lockMs:b.lockMs});return}
  const a=this.players.find(p=>p.id===this.human)
  if(!a||!this.attempt(a,b.button,b.dir)){if(a&&this.dead<=0)b.reason=this.denial(a,b.button).reason;return}
  this.buffer=null
  this.emit({type:'BufferedInput',player:a.id,button:b.button,delayMs:Math.round((this.time-b.at)*1000)})
  if(b.release&&a.act?.kind==='shot')this.pump(a)
 }
 locomotion(a,d,cmd){
  a.cool=Math.max(0,a.cool-DT);a.cross=Math.max(0,a.cross-DT);a.slow=Math.max(0,a.slow-DT)
  const old=a.walk,act=a.act,own=a===this.owner,L=V4.locks,wasAir=a.jump
  if(act)act.t+=DT
  const kind=act?.kind,t=act?.t||0
  if(kind==='dunk'||kind==='lay'){
   // V4: the finishing lock is 0.85 s and control returns on landing.
   const reverse=act.style==='reverse',power=act.style==='power'
   const k=reverse?ease(t/act.plant):power?ease(t/.30):ease((t-.035)/.465)
   a.x=act.from[0]*(1-k)+act.end[0]*k;a.z=act.from[1]*(1-k)+act.end[1]*k
   a.vx=a.vz=0;face(a,act.u,act.v)
   const span=t<.50?.50-act.plant:.35
   a.jump=(kind==='dunk'?1.075:.66)*Math.max(0,1-((t-.50)/span)**2)
   if(act.grip&&!act.blocked){
    // Load the fingers before releasing. The fall starts from the actual
    // supported pose. Preserve V4's return of control at 850 ms.
    const hang=sat((t-.55)/.15),fall=sat((t-.70)/(L.finish-.70))
    a.jump=(1.053-.17*hang)*(1-fall*fall)
   }
   if(t>L.finish)a.act=null
  }else{
   let speed=kind==='shot'||kind==='pump'?.28:kind==='steal'?2.8:kind==='block'?2.35:a.cross>0?6.6:5.1
   // V5.9: no slowdown while boarding, and one shared loose-ball chase speed (V4.rebound.chaseSpeed) for both players while the ball is loose.
   if(this.shot?.loose&&(!act||kind==='board'))speed=Math.max(speed,V4.rebound.chaseSpeed)
   let cx=cmd.x||0,cz=cmd.z||0
   if(a.mv){a.mv.t-=DT;if(a.mv.t>1e-9&&!act){cx=a.mv.x;cz=a.mv.z;speed=a.mv.speed}else a.mv=null}
   if(a.slow>0)speed*=L.stealMissSpeed
   if(kind==='steal'){const S=V4.steal;if(t>=S.windupS&&t<S.windupS+S.activeS)act.swipe=vec(this.ball.p[0]-a.x,this.ball.p[2]-a.z);move(a,act.swipe[0],act.swipe[1],t<S.windupS?1.6:t<S.windupS+S.activeS?3.2:.26,DT)}
   else move(a,cx,cz,speed,DT)
   if(kind==='block'&&act.lunge&&t>V4.block.loadS)this.lungeStep(a,act)
   a.walk+=length(a.vx,a.vz)*DT/2.63
   if(Math.floor(old*2)!==Math.floor(a.walk*2))this.emit({type:'Step',speed:length(a.vx,a.vz)})
   const F=V4.facing,sp=length(a.vx,a.vz)
   if(a.caught)face(a,a.caught[0]-a.x,a.caught[2]-a.z)
   else if(this.shot&&(!act||kind==='board'))face(a,this.ball.p[0]-a.x,this.ball.p[2]-a.z)
   else if(own){
    if(!act&&!a.mv&&sp>F.carrierSpeed&&hoopDistance(a)>F.carrierHoopDistance)face(a,a.vx,a.vz)
    else face(a,a.dir*8-a.x,-a.z)
   }
   else if(!act&&sp>F.defenderSpeed&&gap(a,d)>F.defenderGap)face(a,a.vx,a.vz)
   else face(a,d.x-a.x,d.z-a.z)
   if(kind==='shot'){
    const center=.52
    a.jump=.414*Math.max(0,1-((t-center)/.36)**2)
    if(act.released&&t>Math.max(center+.53,act.apex+.29))a.act=null
   }else if(kind==='pump'){
    a.jump=0
    if(t-act.pumpAt>=V4.input.pumpFakeRecoverS)a.act=null
   }else if(kind==='block'||kind==='board'){
    // Takeoff from the floor after a short load: no instant reach on the first frame.
    const dur=kind==='block'?L.block:L.board,u=sat((t-V4.block.loadS)/(dur-V4.block.loadS))
    // V5.6: the block rises faster than it falls (same peak .65 at the same instant, same lock). riseP=2 is the old parabola.
    a.jump=kind==='block'&&u<.5?.65*(1-(1-2*u)**V4.block.riseP):.65*4*u*(1-u)
    if(t>dur){a.act=null;if(kind==='block')a.cool=L.blockCool}
   }else{
    a.jump=0
    if(kind==='steal'&&t>V4.steal.endS){if(!act.hit)a.slow=L.stealMissSlowS;a.act=null}
   }
  }
  if(wasAir>0&&a.jump===0)a.landed=this.time
  this.bound(a)
 }
 release(a,d,blocked=false){
  const act=a.act,kind=act.kind,h=this.court.h[a.i]
  const p=this.ball.p.slice(),dist=hoopDistance(a)
  let pr=pressure(a,d)
  // V5.5 contest: a hand near the ball at the release instant that is not a clean block still costs the shooter.
  const contest=!blocked&&this.contested(a,d,kind,act,p)
  if(contest&&kind==='shot')pr={...pr,value:1,state:'contested',contestJump:true}
  let missChance=0,missed=false
  if(contest&&kind==='lay')missChance=BLOCK55.missLay
  else if(contest&&kind==='dunk')missChance=BLOCK55.missDunk
  if(missChance>0)missed=this.rand()<missChance
  const missSign=missed?(this.rand()<.5?-1:1):0
  let velocity,feedback,err=act.auto-meter,ctx=null
  const noise=()=>this.rand()+this.rand()-1
  if(kind==='dunk'){
   const c=frame(h).center
   const [mx,mz]=vec(c[0]-p[0],c[2]-p[2])
   velocity=[(c[0]-p[0]-mz*missSign*BLOCK55.missOffsetM)*9,-3.3,(c[2]-p[2]+mx*missSign*BLOCK55.missOffsetM)*9]
   feedback=act.style==='reverse'?'REVERSE':act.style==='side'?(act.hand>0?'LEFT HAND':'RIGHT HAND'):act.twoHands?'TWO HANDS':'POWER FINISH'
  }else{
   const lay=kind==='lay',tight=lay?.05:.034+Math.max(0,dist-4)*.008,S=V4.shot
   const spread=tight+pr.value*S.pressureSpread+(pr.contestJump?S.contestJumpSpread:0)+Math.max(0,dist-7.7)*.066
   ctx=lay?null:this.shotContext(a,d,pr)
   const half=ctx?(ctx.greenWidth/2):0,green=!lay&&Math.abs(err)<=half+1e-9
   // Every release inside the green is the same accuracy class; both edges are symmetric.
   const off=green?0:Math.sign(err)*(Math.abs(err)-half)
   // Outside the green the miss grows quickly (offGreenGain); inside it there is no timing error.
   const timingError=lay?0:clamp(off*S.offGreenGain,-.38,.38)*(.84+dist*.064)
   const longitudinal=timingError+noise()*spread*1.8
   const lateral=noise()*spread+timingError*.23
   if(lay||length(h.x-p[0],p[2])<.31){
    // High-enough ballistic arc to enter the rim sensor from above; both players share it.
    const c=frame(h).center,[ux,uz]=vec(c[0]-p[0],c[2]-p[2]);
    const apex=Math.max(c[1],p[1])+.48,vy=Math.sqrt(2*G*(apex-p[1])),flight=vy/G+Math.sqrt(2*(apex-c[1])/G);
    velocity=[(c[0]-p[0]+longitudinal*ux-lateral*uz-uz*missSign*BLOCK55.missOffsetM)/flight,vy,(c[2]-p[2]+longitudinal*uz+lateral*ux+ux*missSign*BLOCK55.missOffsetM)/flight]
   }else velocity=releaseVelocity(p,h,52,longitudinal,lateral)
   feedback=lay?'LAYUP':green?'PERFECT':err<0?'EARLY':'LATE'
  }
  if(blocked){velocity=[-a.fx*2.4,-2.91,-a.fz*2.4];feedback='BLOCKED'}
  if(contest)this.emit({type:'Contest',player:d.id,shooter:a.id,kind,missed})
  const shotId=++this.nextId
  const shotDist=length(a.dir*8-act.from[0],act.from[1]),basePoints=shotPoints([act.from[0],0,act.from[1]],h)-1
  if(this.trace?.player===a.id)this.trace.move=basePoints===2?'Shooter':kind==='dunk'||kind==='lay'||shotDist<=3.1||this.trace.start-this.trace.min>=1.8?'Drive':'Other'
  this.shot={id:shotId,a,points:basePoints,loose:false,kind,blocked,target:null}
  this.ball=this.court.release(p,velocity,shotId,[-a.fz*13,0,a.fx*13])
  this.emit({type:'Release',player:a.id,kind,style:act.style,requested:act.requested,feedback,quality:pr.value,contested:pr.state==='contested',contestJump:pr.contestJump,green:ctx?ctx.greenWidth:null,timingErrorMs:Math.round(err*1000)||0,shotId,position:p,distance:shotDist,basePoints,backcourt:act.from[0]*a.dir<=0,shotClockMs:this.state.shotClockMs,remainingMs:this.state.phase==='regulation'?this.state.remainingMs:null})
  if(blocked)this.impact(d,a,p)
  act.released=true;act.apex=act.t;act.blocked=blocked;act.missed=missed;act.releasePos=p.slice()
 }
 // The defender's block hand is within contestM of the ball at release (and no clean block). Power dunks from inside 1 m are immune.
 contested(a,d,kind,act,p){
  if(d.act?.kind!=='block'||d.act.t<V4.block.loadS)return false
  if(kind==='dunk'&&act.style==='power'&&length(a.dir*8-act.from[0],act.from[1])<=1.0)return false
  const h=this.reach(d)
  return length(h[0]-p[0],h[1]-p[1],h[2]-p[2])<BLOCK55.contestM
 }
 impact(d,a,p){
  d.impact={at:this.time,p:p.slice()};a.impact={at:this.time,blocked:true}
  if(a.act)a.act.blocked=true
  this.emit({type:'Block',player:d.id})
  this.emit({type:'BlockImpact',player:d.id,shooter:a.id,position:p.slice(),hitstopMs:V4.block.hitstopMs})
  this.hitstop=V4.block.hitstopMs/1000
 }
 gather(a,d){
  const act=a.act,t=act.t,k=act.kind
  if(k==='shot'){
   // Gather at the right hip, set in front of the shooting eye, then
   // extend toward the basket. Use the same path for timed and CPU shots.
   const load=sat(t/.134),lift=sat((t-.085)/.238),drive=sat((t-.292)/.228)
   const start=mix(act.start,at(a,-.143,1.038,.402),load*load*(3-2*load))
   const set=mix(start,at(a,-.129,1.845,.349),lift*lift*(3-2*lift))
   const high=at(a,-.131,V4.shot.setPointY-.046,.454)
   this.ball.p=mix(set,high,drive*drive*(2-drive))
   this.ball.p[1]+=a.jump
   this.ball.p[0]+=a.fx*.066*Math.sin(Math.PI*lift)
   this.ball.p[2]+=a.fz*.066*Math.sin(Math.PI*lift)
  }else{
   const pocket=mix(act.start,at(a,a.side*.16,1.08+Math.min(t,.17)*.72,.44),sat(t/.15))
   if(k==='dunk'){
    const reverse=act.style==='reverse',side=act.style==='side'
    const c=frame(this.court.h[a.i]).center
    const [nx,nz]=vec(act.end[0]-c[0],act.end[1]-c[2])
    // Lift outside the net, clear the top of the iron, then turn the wrist over.
    // On a reverse the ball travels overhead from in front of the chest.
    const radius=reverse?.64:side?.46:.43,lateral=reverse?0:act.twoHands?a.side*.26:act.hand*.24
    const high=at(a,lateral,2.16+a.jump,reverse?.25:.015)
    const lift=ease((t-act.plant+.045)/(.455-act.plant))
    const over=ease((t-.37)/.058),down=ease((t-.428)/.112)
    high[0]+=(c[0]+nx*radius-high[0])*over
    high[2]+=(c[2]+nz*radius-high[2])*over
    const above=mix(pocket,high,lift)
    // Gather to the side of the face and keep the rising ball outside the net.
    const r=length(above[0]-c[0],above[2]-c[2])
    const clearance=(RIM_RADIUS+BALL_RADIUS+.025)*ease((above[1]-2.08)/.39)
    if(r<clearance){
     above[0]=c[0]+clearance*(r>.001?(above[0]-c[0])/r:nx)
     above[2]=c[2]+clearance*(r>.001?(above[2]-c[2])/r:nz)
    }
    this.ball.p=mix(above,[c[0]+nx*.054,c[1]+.164,c[2]+nz*.054],down)
    this.ball.p[1]+=(reverse?.156:.112)*Math.sin(Math.PI*sat((t-.39)/.15))
   }else{
    const high=mix(pocket,at(a,-.184,2.08+a.jump,.24),ease((t-.13)/.34))
    high[1]+=.05*Math.sin(Math.PI*sat((t-.38)/.16))
    this.ball.p=mix(high,at(a,-.135,2.77,.33),ease((t-.38)/.16))
   }
  }
  if(k==='shot')this.publishContext(a)
  this.wall(this.ball)
  if(this.canBlock(d,k,t)){this.release(a,d,true);return}
  if(k==='shot'&&act.auto===null&&t>=.82)act.auto=.82
  if(k==='shot'?act.auto!==null&&t>=Math.max(.36,act.auto):t>=.54)this.release(a,d)
 }
 hold(a){
  // Pump fake: the ball stays in both hands at chest height.
  const b=this.ball
  const fake=Math.sin(Math.PI*sat((a.act.t-a.act.pumpAt)/V4.input.pumpFakeRecoverS))
  b.p=at(a,a.side*.12,1.18+.29*fake,.36+.025*fake);b.v=[0,0,0];b.events.length=0
  this.court.advance(null)
 }
 dribble(a){
  const b=this.ball
  if(a.caught){
   const f=sat((this.time-a.securedAt)/.23)
   const tuck=at(a,.09*a.side,1.17+a.jump,.39)
   const to=at(a,.43*a.side,.88,.34)
   b.p=mix(mix(a.caught,tuck,sat(f*1.72)),to,sat((f-.55)/.45))
   if(f<1){this.court.advance(null);return}
   a.caught=null
  }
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
  if(a.act?.kind==='steal')return [a.x+a.act.swipe[0]*V4.steal.arm,clamp(p[1],V4.steal.handLow,1.45),a.z+a.act.swipe[1]*V4.steal.arm]
  // Follow the ball with the visible hand. Reaching forward costs vertical reach.
  const r=Math.min(V4.block.arm,length(p[0]-a.x,p[2]-a.z))
  const ceiling=1.56+a.jump+Math.sqrt(.68**2-Math.max(0,r-.11)**2)
  return [a.x+x*r,clamp(p[1]+.035,1.64+a.jump,ceiling),a.z+z*r]
 }
 canBlock(d,kind,t){
  const B=V4.block,p=this.ball.p,shot=kind==='shot'
  if(d.act?.kind!=='block'||d.act.t<B.loadS||d.jump<.055||d.act.t>.47)return false
  if(t<(shot?B.gatherFrom:B.finishFrom)||p[1]<(shot?B.minBallY:B.finishMinY))return false
  if((p[0]-d.x)*d.fx+(p[2]-d.z)*d.fz<-.04)return false
  const hand=this.reach(d)
  return hand[1]>=p[1]-B.under&&length(hand[0]-p[0],hand[1]-p[1],hand[2]-p[2])<(shot?B.reach:B.finishReach)
 }
 // Physics look-ahead on a copy of the live ball: where it comes down to a catchable height.
 predict(){
  const b=this.ball,R=V4.rebound
  const c=new PhysicalBall(b.p,b.v,b.hoops,-1,b.spin)
  for(let t=0;t<R.predictMaxS;t+=DT){
   c.step(DT);this.wall(c,true)
   if(c.v[1]<0&&c.p[1]<=R.catchHeight&&c.time>.12)break
  }
  return {x:+c.p[0].toFixed(3),z:+c.p[2].toFixed(3),timeMs:Math.round(c.time*1000)}
 }
 retarget(reason){
  const s=this.shot
  s.target=this.predict()
  this.emit({type:'ReboundTarget',shotId:s.id,reason,...s.target})
 }
 boxOut(){
  const s=this.shot,T=s?.target,B=V4.boxOut
  if(!T)return
  for(const P of this.players){
   const R=this.players[1-P.i]
   if(P.act&&P.act.kind!=='board'||gap(P,R)>B.contact||gap(P,T)>=gap(R,T))continue
   const dx=T.x-R.x,dz=T.z-R.z,l2=dx*dx+dz*dz||1,k=clamp(((P.x-R.x)*dx+(P.z-R.z)*dz)/l2,0,1)
   if(length(R.x+dx*k-P.x,R.z+dz*k-P.z)>B.radius)continue
   const [u,v]=vec(dx,dz)
   R.x-=u*B.push*DT;R.z-=v*B.push*DT;R.vx*=.9;R.vz*=.9;this.bound(R)
   if(!s.boxed?.includes(P.id)){(s.boxed??=[]).push(P.id);this.emit({type:'BoxOut',player:P.id,opponent:R.id,shotId:s.id})}
  }
 }
 fly(){
  const b=this.ball,s=this.shot,n=b.events.length
  const d=this.players[1-s.a.i]
  if(!s.loose&&!s.blocked&&b.v[1]>0&&b.time<.38&&this.canBlock(d,s.kind,Infinity)){
   b.v=[-s.a.fx*2.4,-2.91,-s.a.fz*2.4]
   s.blocked=true;this.impact(d,s.a,b.p)
  }
  this.court.advance(b,this.loads())
  const wall=this.wall(b,true)
  if(wall)this.emit({type:'WallBounce',shotId:s.id})
  let bounced=false
  for(const e of b.events.slice(n)){
   this.emit(e)
   if(e.type==='Score'&&!s.loose&&e.hoop===this.court.h[s.a.i].id&&e.shotId===s.id){
    this.send({type:'shotMade',points:s.points,player:s.a.id,eventId:'shot'+s.id})
    this.shot=null;return
   }
   if(e.type==='Rim'||e.type==='Board')bounced=true
  }
  const [x,y,z]=b.p
  if(!s.loose&&(s.blocked||wall||b.time>3.5||(y<2.74&&b.v[1]<0&&b.time>.16))){
   this.send({type:'shotMissed',player:s.a.id,eventId:'shot'+s.id})
   s.loose=true;this.emit({type:'Miss',player:s.a.id})
   this.retarget('miss')
  }else if(s.loose&&(bounced||wall))this.retarget('bounce')
  if(!s.loose)return
  this.boxOut()
  const R=V4.rebound
  const nearest=this.players.map(a=>[a,length(a.x-x,a.z-z)])
    .filter(([a,r])=>r<(a.act?.kind==='board'?R.boardRadius:R.groundRadius)&&y<1.75+a.jump&&a.jump<y+.15)
    .filter(([a,r])=>{
     // A wider search radius helps the AI get there. Securing the ball
     // still requires actual shoulder-to-ball distance, on either team.
     const air=a.act?.kind==='board',reach=air?.892:.744
     const front=(x-a.x)*a.fx+(z-a.z)*a.fz
     const chest=clamp(y,.74+a.jump,1.59+a.jump)
     return front>=-.33&&length(Math.max(0,r-.09),y-chest)<=reach
    })
    .sort((a,b)=>a[1]-b[1])[0]
  if(nearest){
   const a=nearest[0],contact=b.p.slice()
   if(a!==s.a)this.turnover(a,'Rebound')
   else{this.send({type:'offensiveRebound',player:a.id,eventId:'oreb'+ ++this.nextId});this.take(a);this.emit({type:'Rebound',player:a.id})}
   a.caught=contact;this.ball.p=contact.slice();a.catchAir=a.jump
  }
 }
 loads(){
  const torque=this.players.map(a=>{
   const t=a.act?.t
   if(a.act?.kind!=='dunk'||!a.act.released||a.act.blocked||t<.551||t>.711)return 0
   const h=this.court.h[a.i],lever=RIM_RADIUS*(1+Math.abs(a.fx))
   for(const side of a.act.twoHands?[-1,1]:[a.act.hand]){
    const anchor=gripPoint(h,a,side),shoulder=at(a,.21*side,1.51+a.jump,.055)
    if(length(...anchor.map((v,i)=>v-shoulder[i]))>.685)return 0
   }
   if(!a.act.grip){a.act.grip=true;this.emit({type:'Dunk',player:a.id,style:a.act.style,requested:a.act.requested,hand:a.act.twoHands?0:a.act.hand,missed:!!a.act.missed})}
   return lever*175*Math.sin(Math.PI*(t-.551)/.16)
  })
  // Torques are per live basket. In half court both players hang on the east rim.
  return this.half?[torque[0]+torque[1],0]:torque
 }
 step(input=empty){
  if(this.done&&this.dead<=0)return
  this.time+=DT
  if(this.dead>0){
   this.dead=Math.max(0,this.dead-DT)
   for(const a of this.players)if(a.act)this.locomotion(a,this.players[1-a.i],empty)
   this.court.advance(this.ball,this.loads());this.wall(this.ball,true)
   if(!this.dead&&!this.done)this.check()
   return
  }
  // A ball released before the horn must reach a physical outcome.
  // Reserve the last tick until the make or miss, without debiting
  // the next possession for flight time or replaying a clock event.
  let dt=Math.floor((this.stepCount+1)*1000/120)-this.state.elapsedMs
  const clock=this.state.phase==='regulation'?Math.min(this.state.remainingMs,this.state.shotClockMs):this.state.shotClockMs
  if(this.shot&&!this.shot.loose&&clock<=dt)dt=0
  else this.stepCount++
  if(this.shot&&dt>0&&this.state.phase==='regulation'&&this.state.remainingMs<=dt&&this.state.scores[0]===this.state.scores[1]){
   // No retroactive buzzer basket may become a sudden-death winner.
   this.shot=null;this.dead=.58
  }
  if(this.tutorial)dt=0
  if(dt)this.send({type:'tick',dt})
  if(this.done||this.dead)return
  this.flush()
  const a=this.owner,d=this.players[1-a.i]
  const cmds=this.players.map(p=>p.brain?this.cpu(p,this.players[1-p.i]):input)
  for(const p of this.players)this.locomotion(p,this.players[1-p.i],cmds[p.i])
  const sep=gap(a,d)
  if(sep<.65){
   let [x,z]=sep>.001?vec(a.x-d.x,a.z-d.z):[a.dir,0]
   // The finish has a planted take-off and a fixed rim contact, so a closing
   // defender cannot shift the dunker's head or hands through the backboard.
   const f=.65-sep,push=a.act?.kind==='dunk'?0:f*.5
   a.x+=x*push;a.z+=z*push;d.x-=x*(f-push);d.z-=z*(f-push);this.bound(a);this.bound(d)
  }
  if(this.trace?.player===a.id)this.trace.min=Math.min(this.trace.min,hoopDistance(a))
  if(this.shot){this.fly();return}
  if(a.act?.kind==='pump'){this.hold(a);this.wall(this.ball)}
  else if(a.act?.gather&&!a.act.released){
   this.gather(a,d)
   if(this.shot)this.fly()
   else this.court.advance(null)
  }else{
   this.dribble(a)
   if(this.wall(this.ball)&&this.time-(this.lastEdge??-1)>.65){
    this.lastEdge=this.time;this.emit({type:'Boundary',player:a.id})
   }
   if(this.state.clearRequired===a.id&&shotPoints([a.x,0,a.z],this.court.h[d.i])===3&&shotPoints(this.ball.p,this.court.h[d.i],BALL_RADIUS)===3)this.send({type:'ballCleared',player:a.id,eventId:'clear'+ ++this.nextId})
   const S=V4.steal
   if(d.act?.kind==='steal'&&!d.act.hit&&d.act.t>S.windupS&&d.act.t<S.windupS+S.activeS&&a.cross<=0&&this.time-a.securedAt>.42){
    const hand=this.reach(d)
    const forward=d.fx*d.act.swipe[0]+d.fz*d.act.swipe[1]
    // Shielding: the ball is on the far side of the carrier's body from the reaching defender.
    const lateral=(d.x-a.x)*a.fz-(d.z-a.z)*a.fx
    const shielded=Math.abs(lateral)>S.shieldLateral&&Math.sign(lateral)!==Math.sign(a.side)
    if(forward>.47&&!shielded&&length(...this.ball.p.map((v,i)=>v-hand[i]))<S.reach){d.act.hit=true;this.turnover(d,'Steal')}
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
