// PARKED, NOT SHIPPED: rejected in device test 2026-12-16. Unreachable from the shipped game; Classic is the only animation.
// V5.4 full-skeleton animation: pure state machine and clip analysis. No three.js import.
// pickClip() maps simulation state to one of the 19 AI.glb clips. Time warping makes a clip's key instant coincide
// with the simulation's key instant (jump apex), so physics, scoring and the lift stay simulation driven.
import {V4} from '../gameplay-systems/v4-config.mjs'
import {MOVES} from './moves53.mjs'

export const CLIPS=Object.freeze([
 '01_Dripling_Kosu_AI','02_Crossover_AI','03_Sicrayarak_Sut_AI','04_Gogus_Pasi_AI','05_Savunma_Kayma_AI','06_Ribaund_AI','07_Turnike_AI',
 '08_Smac_Cift_El_AI','09_Smac_Tek_El_AI','10_Smac_360_AI','11_Smac_Alley_Oop_AI','12_Step_Back_Sut_AI','13_Spin_Move_AI','14_Sert_Blok_AI',
 '15_Fadeaway_Sut_AI','16_Windmill_Smac_AI','17_Cengel_Sut_AI','18_Ankle_Breaker_Dusus_AI','19_Sevinme_Celebration_AI'])
const C=n=>CLIPS[n-1]
const sat=x=>x<0?0:x>1?1:x
export const wrap=x=>Math.atan2(Math.sin(x),Math.cos(x))
export const STRIDE_M=2.63            // metres per a.walk unit (duel.mjs: walk += speed*DT/2.63)
export const MAX_STRETCH=1.35         // a one-shot clip is never played faster than this relative to its natural speed
export const FADE={normal:.15,jump:.06,steal:.1}
// Simulation key instants (seconds into act.t). Read from duel.mjs locomotion(): the jump arc is
// shot .414*(1-((t-.52)/.36)^2); finish .66|1.075*(1-((t-.5)/span)^2); block/board .65*4u(1-u), u=(t-loadS)/(dur-loadS).
export const ACTION={
 shot:{key:.52,end:1.05},
 lay:{key:.50,end:V4.locks.finish},
 dunk:{key:.50,end:V4.locks.finish},
 block:{key:V4.block.loadS+(V4.locks.block-V4.block.loadS)/2,end:V4.locks.block},
 board:{key:V4.block.loadS+(V4.locks.board-V4.block.loadS)/2,end:V4.locks.board},
 steal:{key:V4.steal.windupS+V4.steal.activeS/2,end:V4.steal.endS}
}
export const MOVE_SECONDS={cross:V4.locks.crossCool-.14,inout:V4.locks.crossCool-.14,spin:MOVES.spin.crossS+.1,stepback:MOVES.stepback.burstS+.28}
export const WALK_ENTER=.6,WALK_EXIT=.35  // m/s hysteresis between idle and moving loops
export const FOLLOW_STEPBACK=.6           // s: a shot starting this soon after a step-back is the fadeaway
export const CELEBRATE_S=1.2

// ---------------------------------------------------------------- track stripping
// Keep rotations (the whole skeleton is driven by them) and the pelvis position. Scale and every other position
// track are dropped: the rig's own rest offsets stay, and no clip can move or lift the capsule.
export function keepTrack(trackName){
 const i=trackName.lastIndexOf('.'),node=trackName.slice(0,i),prop=trackName.slice(i+1)
 return prop==='quaternion'||(prop==='position'&&node==='pelvis')
}
export const stripTracks=tracks=>tracks.filter(t=>keepTrack(t.name))

// ---------------------------------------------------------------- clip analysis (forward kinematics, no three.js)
const qmul=(a,b)=>[a[3]*b[0]+a[0]*b[3]+a[1]*b[2]-a[2]*b[1],a[3]*b[1]-a[0]*b[2]+a[1]*b[3]+a[2]*b[0],a[3]*b[2]+a[0]*b[1]-a[1]*b[0]+a[2]*b[3],a[3]*b[3]-a[0]*b[0]-a[1]*b[1]-a[2]*b[2]]
const qrot=(q,v)=>{const [x,y,z,w]=q,tx=2*(y*v[2]-z*v[1]),ty=2*(z*v[0]-x*v[2]),tz=2*(x*v[1]-y*v[0]);return [v[0]+w*tx+y*tz-z*ty,v[1]+w*ty+z*tx-x*tz,v[2]+w*tz+x*ty-y*tx]}
// bones: [{name,parent:name|null,p:[x,y,z],q:[x,y,z,w]}] rest local transforms.
export function makeRig(bones){
 const index=Object.fromEntries(bones.map((b,i)=>[b.name,i])),order=[],seen=new Set()
 const visit=i=>{if(seen.has(i))return;const p=bones[i].parent;if(p!=null&&index[p]!==undefined)visit(index[p]);seen.add(i);order.push(i)}
 bones.forEach((_,i)=>visit(i))
 return {bones,index,order,parent:bones.map(b=>b.parent!=null&&index[b.parent]!==undefined?index[b.parent]:-1)}
}
const LEGS=['thigh_l','calf_l','foot_l','thigh_r','calf_r','foot_r']
const ANIMATED=['pelvis','spine_01','spine_02','spine_03','neck_01','upperarm_l','lowerarm_l','upperarm_r','lowerarm_r','thigh_l','calf_l','foot_l','thigh_r','calf_r','foot_r']
export function analyzeClip(rig,clip){
 const {bones,index,order,parent}=rig,n0=bones.length
 const rot=new Array(n0).fill(null)
 let ref=null
 for(const t of clip.tracks){
  const i=t.name.lastIndexOf('.');if(t.name.slice(i+1)!=='quaternion')continue
  const b=index[t.name.slice(0,i)];if(b===undefined)continue
  rot[b]=t
  if(t.times.length>2&&(!ref||t.times.length>ref.times.length))ref=t
 }
 if(!ref)throw Error('Clip has no animated rotation: '+clip.name)
 const times=Array.from(ref.times),n=times.length,dt=n>1?(times[n-1]-times[0])/(n-1):.05
 const P=bones.map(()=>[0,0,0]),Q=bones.map(()=>[0,0,0,1])
 const id=Object.fromEntries(['pelvis','foot_l','foot_r','hand_l','hand_r','thigh_l','thigh_r'].map(k=>[k,index[k]]))
 const rise=new Float64Array(n),leg=new Float64Array(n),yaw=new Float64Array(n),activity=new Float64Array(n),legAct=new Float64Array(n)
 const legIdx=LEGS.map(k=>ANIMATED.indexOf(k))
 const animIdx=ANIMATED.map(k=>index[k]).filter(i=>i!==undefined)
 const pose=[]
 for(let k=0;k<n;k++){
  for(const i of order){
   const b=bones[i],t=rot[i]
   let q=b.q
   if(t){const m=t.times.length>2?Math.min(k,t.times.length-1):0;q=[t.values[m*4],t.values[m*4+1],t.values[m*4+2],t.values[m*4+3]]}
   const p=parent[i]
   if(p<0){P[i]=b.p.slice();Q[i]=q}else{const r=qrot(Q[p],b.p);P[i]=[r[0]+P[p][0],r[1]+P[p][1],r[2]+P[p][2]];Q[i]=qmul(Q[p],q)}
  }
  const py=P[id.pelvis][1]
  rise[k]=Math.max(P[id.hand_l][1],P[id.hand_r][1])-py
  leg[k]=py-Math.min(P[id.foot_l][1],P[id.foot_r][1])
  yaw[k]=Math.atan2(-(P[id.thigh_l][2]-P[id.thigh_r][2]),P[id.thigh_l][0]-P[id.thigh_r][0])
  pose.push(animIdx.map(i=>{const t=rot[i];const m=t.times.length>2?Math.min(k,t.times.length-1):0;return [t.values[m*4],t.values[m*4+1],t.values[m*4+2],t.values[m*4+3]]}))
 }
 for(let k=1;k<n;k++)yaw[k]=yaw[k-1]+wrap(yaw[k]-yaw[k-1])
 const poseDist=(i,j)=>{let s=0;for(let b=0;b<animIdx.length;b++){const p=pose[i][b],q=pose[j][b];s+=1-Math.abs(p[0]*q[0]+p[1]*q[1]+p[2]*q[2]+p[3]*q[3])}return s}
 for(let k=1;k<n;k++){
  let s=0,l=0
  for(let b=0;b<animIdx.length;b++){const p=pose[k][b],q=pose[k-1][b],r=2*Math.acos(Math.min(1,Math.abs(p[0]*q[0]+p[1]*q[1]+p[2]*q[2]+p[3]*q[3])));s+=r;if(legIdx.includes(b))l+=r}
  activity[k]=s/dt;legAct[k]=l/dt
 }
 activity[0]=activity[1];legAct[0]=legAct[1]
 const blur=src=>Float64Array.from(src,(_,k)=>{let s=0,c=0;for(let j=Math.max(0,k-2);j<=Math.min(n-1,k+2);j++){s+=src[j];c++}return s/c})
 const legSmooth=blur(legAct),smooth=blur(activity)
 const argmax=(arr,from,to)=>{let b=from;for(let k=from;k<=to;k++)if(arr[k]>arr[b])b=k;return b}
 const last=n-1-Math.max(1,Math.round(.05/dt))
 const kr=argmax(rise,0,last),ka=argmax(smooth,1,last)
 const mean=(arr,i,p)=>{let s=0;for(let k=i;k<i+p;k++)s+=arr[k];return s/p}
 const sorted=Array.from(smooth).sort((x,y)=>x-y),median=sorted[sorted.length>>1]
 // Distance-driven run loop: lowest seam mismatch relative to motion, with real motion in it.
 const legSorted=Array.from(legSmooth).sort((x,y)=>x-y),legHigh=legSorted[Math.floor(legSorted.length*.8)]
 const loop=(minS,maxS,cost,accept)=>{
  let best=null
  const lo=Math.max(2,Math.round(minS/dt)),hi=Math.round(maxS/dt)
  for(let p=lo;p<=hi;p++)for(let i=0;i+p<n;i++){
   const act=mean(smooth,i,p),seam=poseDist(i,i+p)+Math.abs(wrap(yaw[i+p]-yaw[i]))
   if(!accept(act,mean(legSmooth,i,p)))continue
   const c=cost(act,seam)
   if(!best||c<best.cost)best={s:times[i],p:p*dt,cost:c,act,seam}
  }
  return best
 }
 const run=loop(.5,1.1,(act,seam)=>seam/(act+1e-3),(act,legs)=>act>=median*.6&&legs>=legHigh*.5)
 const calm=loop(.8,1.6,(act,seam)=>act+20*seam,()=>true)
 // Stumble: from the first loss of leg extension to a deep collapse.
 const h0=Array.from(leg.slice(0,Math.min(n,10))).sort((x,y)=>x-y)[5]||leg[0]
 let i1=leg.findIndex(v=>v<.9*h0);if(i1<0)i1=kr
 let i2=leg.findIndex((v,k)=>k>i1&&v<.5*h0);if(i2<0)i2=Math.min(n-1,i1+8)
 const s1=Math.max(0,i1-Math.round(.2/dt))
 // First time the raised arms exceed a quarter of the body (celebration onset).
 let on=rise.findIndex(v=>v>.3);if(on<0)on=0
 const dur=clip.duration??times[n-1],plain={s:0,p:Math.min(1,dur)}
 return {name:clip.name,dur,n,dt,times,K:times[kr],Kpeak:rise[kr],Ka:times[ka],onset:times[on],
  stumble:{s:times[s1],e:times[Math.max(i2,s1+1)]},run:run||calm||plain,calm:calm||run||plain,yaw:Float64Array.from(yaw),
  yawAt(t){const f=sat(t/times[n-1])*(n-1),i=Math.min(n-2,Math.floor(f));return yaw[i]+(yaw[i+1]-yaw[i])*(f-i)},
  rise,leg,activity:smooth,legActivity:legSmooth}
}
export function analyzeClips(rig,clips){const m={};for(const c of clips)m[c.name]=analyzeClip(rig,c);return m}

let META={}
export const setMeta=m=>{META=m||{}}
export const getMeta=()=>META
const FALLBACK={dur:4,K:2,Ka:2,onset:1,stumble:{s:.8,e:1.3},run:{s:.5,p:.8},calm:{s:.5,p:1},yawAt:()=>0}
export const metaOf=name=>META[name]||FALLBACK

// ---------------------------------------------------------------- time warping
// Piecewise-linear map from simulation time to clip time. The clip's key instant K lands on the simulation key
// instant, the lead-in and follow-through play at most MAX_STRETCH times faster than natural speed, and the map
// is non-decreasing and clamped.
export function warpTime(meta,simKey,simEnd,t,K=meta.K){
 const pre=Math.min(K,simKey*MAX_STRETCH),post=Math.max(0,Math.min(meta.dur*.999-K,(simEnd-simKey)*MAX_STRETCH))
 let c
 if(t<=simKey)c=K-pre+pre*(Math.max(0,t)/simKey)
 else c=K+post*Math.min(1,(t-simKey)/(simEnd-simKey))
 return Math.min(meta.dur*.999,Math.max(0,c))
}
const phaseOf=(meta,time)=>Math.min(.999,Math.max(0,time/meta.dur))
export const warpPhase=(meta,simKey,simEnd,t,K=meta.K)=>phaseOf(meta,warpTime(meta,simKey,simEnd,t,K))
export const clipTimeOf=(meta,phase)=>phase*meta.dur
// Loop clip time for cursor u in [0,1) inside the analysed loop window.
export function loopTime(win,u){return win.s+(u-Math.floor(u))*win.p}

// ---------------------------------------------------------------- per-player tags (set from game events)
export function newTag(){return {move:null,at:-9,stepAt:NaN,stumbleAt:-9,scoredAt:-9,moving:false}}
export function noteEvent(tags,e,time){
 const get=id=>id==null?null:(tags[id]??(tags[id]=newTag()))
 if(e.type==='DribbleMove'){const t=get(e.player);if(t){t.move=e.move;t.at=time;if(e.move==='stepback')t.stepAt=time}}
 else if(e.type==='AnkleBreaker'){const t=get(e.on);if(t)t.stumbleAt=time}
 else if(e.type==='scoreChanged'){const t=get(e.player);if(t)t.scoredAt=time}
}
const NOTAG=Object.freeze(newTag())

function put(out,clip,seg,phase,loop,rate,drive,fade,ball,t0=0,t1=0){
 out.clip=clip;out.seg=seg;out.phase=phase;out.loop=loop;out.rate=rate;out.drive=drive;out.fade=fade;out.ball=ball
 out.t0=t0;out.t1=t1;out.key=clip+'|'+seg
 return out
}
// One-shot clip time warped so the clip key instant K meets the simulation key instant; t0/t1 are the clip times at the
// start and end of the simulated action (used for the heading residual).
function warped(out,clip,m,simKey,simEnd,t,K,fade,ball){
 return put(out,clip,'main',phaseOf(m,warpTime(m,simKey,simEnd,t,K)),false,1,'phase',fade,ball,warpTime(m,simKey,simEnd,0,K),warpTime(m,simKey,simEnd,simEnd,K))
}
const dunkClip=(a,game)=>{
 const st=a.act.style
 if(game.state?.onFire?.[a.i])return C(16)
 return st==='power'?C(8):st==='reverse'?C(10):C(9)
}

// pickClip(a,game,tag,out) -> {clip,seg,phase|null,loop,rate,drive,fade,ball,key,t0,t1}
// phase is the warped clip phase [0,.999] for one-shot actions, null for loops (the caller advances a cursor).
// drive: 'phase' (one-shot), 'dist' (advance by a.walk) or 'time'. ball: which hand-to-ball contact the pose needs.
export function pickClip(a,game,tag=NOTAG,out={}){
 const act=a.act,kind=act?.kind,now=game.time,t=act?.t||0
 if(kind){
  if(kind==='shot'||kind==='pump'){
   const after=Number.isFinite(tag.stepAt)&&(now-t)-tag.stepAt<=FOLLOW_STEPBACK&&(now-t)>=tag.stepAt
   const clip=after?C(15):C(3),m=metaOf(clip),A=ACTION.shot,ball=act.released?'none':'shoot'
   if(kind==='shot')return warped(out,clip,m,A.key,A.end,t,m.K,FADE.jump,ball)
   // The pump rises toward the set point like a shot and returns: its peak equals the shot's time at pumpAt.
   const hi=warpTime(m,A.key,A.end,act.pumpAt),lo=warpTime(m,A.key,A.end,0)
   const x=t<=act.pumpAt?t/Math.max(1e-6,act.pumpAt):1-(t-act.pumpAt)/V4.input.pumpFakeRecoverS
   return put(out,clip,'main',phaseOf(m,lo+(hi-lo)*Math.max(0,x)),false,1,'phase',FADE.jump,ball,lo,lo)
  }
  if(kind==='lay'||kind==='dunk'){
   const clip=kind==='lay'?C(7):dunkClip(a,game),m=metaOf(clip),A=ACTION[kind]
   const ball=act.released?(kind==='dunk'&&act.grip&&!act.blocked?'rim':'none'):'finish'
   return warped(out,clip,m,A.key,A.end,t,m.K,FADE.jump,ball)
  }
  if(kind==='block'||kind==='board'){
   const clip=kind==='block'?C(14):C(6),m=metaOf(clip),A=ACTION[kind]
   return warped(out,clip,m,A.key,A.end,t,m.K,FADE.jump,kind)
  }
  if(kind==='steal'){
   const m=metaOf(C(5)),A=ACTION.steal
   return warped(out,C(5),m,A.key,A.end,t,m.K,FADE.steal,'steal')
  }
 }
 // Defender stumbling after an ankle breaker (a.slow from a missed steal is not a stumble).
 const since=now-tag.stumbleAt
 if(a.slow>0&&since>=0&&since<=MOVES.stumbleS+.15){
  const m=metaOf(C(18)),x=sat(since/MOVES.stumbleS)
  return put(out,C(18),'main',phaseOf(m,m.stumble.s+(m.stumble.e-m.stumble.s)*x),false,1,'phase',FADE.jump,'none',m.stumble.s,m.stumble.e)
 }
 // Made basket by this player during the dead-ball pause.
 if(game.dead>0&&now-tag.scoredAt>=0&&now-tag.scoredAt<CELEBRATE_S){
  const m=metaOf(C(19)),s=Math.max(0,m.onset-.15),e=Math.min(m.dur*.99,s+CELEBRATE_S)
  return put(out,C(19),'main',phaseOf(m,Math.min(e,s+(now-tag.scoredAt))),false,1,'phase',FADE.normal,'none',s,e)
 }
 // Dribble moves: the event tag, else the bare a.cross countdown (a tap crossover emits no event).
 let move=null,elapsed=0
 if(tag.move&&now-tag.at>=0&&now-tag.at<MOVE_SECONDS[tag.move]){move=tag.move;elapsed=now-tag.at}
 else if(a.cross>0){move='cross';elapsed=Math.max(0,MOVES.crossS-a.cross)}
 if(move){
  const total=MOVE_SECONDS[move]
  if(move==='stepback'){
   const m=metaOf(C(12)),pre=Math.min(m.K,ACTION.shot.key*MAX_STRETCH),x=sat(elapsed/total),s0=m.K-pre
   return put(out,C(12),'main',phaseOf(m,s0+pre*.55*x),false,1,'phase',FADE.jump,'dribble',s0,s0+pre*.55)
  }
  const clip=move==='spin'?C(13):C(2),m=metaOf(clip),key=total*.45
  return warped(out,clip,m,key,total,elapsed,m.Ka,FADE.normal,'dribble')
 }
 const speed=Math.hypot(a.vx||0,a.vz||0)
 const moving=tag.moving?speed>WALK_EXIT:speed>WALK_ENTER
 if(tag!==NOTAG)tag.moving=moving
 const holder=a===game.owner&&!game.shot
 const ball=holder&&!game.dead?(a.caught?'hold':'dribble'):'none'
 if(holder)return moving?put(out,C(1),'run',null,true,1,'dist',FADE.normal,ball):put(out,C(1),'calm',null,true,.6,'time',FADE.normal,ball)
 return moving?put(out,C(5),'run',null,true,1,'dist',FADE.normal,'none'):put(out,C(5),'calm',null,true,.6,'time',FADE.normal,'none')
}

// Cursor update for loop clips: returns the new cursor. dist: cycles per a.walk unit; time: cycles per second = rate/period.
export function advanceCursor(u,pick,meta,dWalk,dt){
 if(!pick.loop)return u
 const win=pick.seg==='calm'?meta.calm:meta.run
 const d=pick.drive==='dist'?Math.max(0,dWalk)*pick.rate:Math.max(0,dt)*pick.rate/win.p
 const v=u+d
 return v-Math.floor(v)
}
export const loopPhase=(meta,seg,u)=>phaseOf(meta,loopTime(seg==='calm'?meta.calm:meta.run,u))
