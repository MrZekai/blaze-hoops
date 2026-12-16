// V5.9 dunk impact package: pure, DOM-free helpers. Nothing here reads or writes physics or scoring state.
// Hit-stop is a time scale on how much simulation time a real frame feeds the fixed 120 Hz loop. The step sequence, the inputs
// and therefore every physical result are identical with and without it (see v59-dunk.test.mjs).
export const HIT_STOP=Object.freeze({scale:.25,seconds:.16})
export function createHitStop({scale=HIT_STOP.scale,seconds=HIT_STOP.seconds}={}){
 let left=0
 return {
  get active(){return left>0},
  get left(){return left},
  trigger(){left=seconds},
  clear(){left=0},
  // delta: real seconds of this frame. Returns the simulation/visual seconds to feed the fixed-step accumulator.
  scale(delta){
   if(!(delta>0))return 0
   if(left<=0)return delta
   const slow=Math.min(left,delta)
   left-=slow
   return slow*scale+(delta-slow)
  }
 }
}
// Rim spring (visual only). A made dunk kicks the rim down by ~13 degrees; it rings out over ~0.5 s. The curve never goes above
// the resting rim: angle(t) = K e^{-decay t} (1 - cos 2 pi hz t) / 2, K chosen so the first peak equals peakDeg.
export const RIM_SPRING=Object.freeze({peakDeg:13,hz:7,decay:5.2,seconds:.5})
const RAD=Math.PI/180
const peaks=new WeakMap()
function peakOf(S){
 let p=peaks.get(S)
 if(p===undefined){p=0;for(let k=1;k<=400;k++){const u=k/400*.3;p=Math.max(p,Math.exp(-S.decay*u)*(1-Math.cos(2*Math.PI*S.hz*u))/2)}peaks.set(S,p)}
 return p
}
export function springCurve(t,S=RIM_SPRING){
 if(!(t>0)||t>=S.seconds*1.4)return 0
 return S.peakDeg*RAD*Math.exp(-S.decay*t)*(1-Math.cos(2*Math.PI*S.hz*t))/2/peakOf(S)
}
export function createRimSpring(S=RIM_SPRING){
 let t=-1
 return {
  get active(){return t>=0},
  get time(){return t},
  trigger(){t=0},
  stop(){t=-1},
  // Returns the extra visual rim angle in radians for this frame (0 when idle).
  update(dt){
   if(t<0)return 0
   t+=dt>0?Math.min(dt,.1):0
   if(t>=S.seconds*1.4){t=-1;return 0}
   return springCurve(t,S)
  }
 }
}
// The physical hinge (duel/court) may already be dipped by the dunker's grip. The spring never stacks on top of it:
// the drawn extra angle is only what is missing to reach max(physical, spring), so the rim never exceeds ~peakDeg from the spring.
export const extraAngle=(spring,physical)=>Math.max(0,spring-Math.max(0,physical||0))
// Dunk camera: ease ~20% closer and slightly lower over ~0.25 s, ease back over ~0.5 s once the dunk is over.
export const DUNK_CAM=Object.freeze({closer:.2,lower:.14,inSeconds:.25,outSeconds:.5,minPlayerDist:1.6})
export const punchStep=(p,dt,on,C=DUNK_CAM)=>Math.min(1,Math.max(0,p+(on?dt/C.inSeconds:-dt/C.outSeconds)))
export const punchEase=p=>p*p*(3-2*p)
// Keep the camera out of both bodies and inside the court shell after the dolly. goal is {x,z}; bounds the existing camera limits.
export function clampDunkGoal(goal,bodies,bounds,C=DUNK_CAM){
 for(const q of bodies){
  const dx=goal.x-q.x,dz=goal.z-q.z,d=Math.hypot(dx,dz)
  if(d<C.minPlayerDist){
   if(d>1e-6){goal.x=q.x+dx/d*C.minPlayerDist;goal.z=q.z+dz/d*C.minPlayerDist}
   else goal.x=q.x-C.minPlayerDist
  }
 }
 goal.x=Math.min(bounds.maxX,Math.max(bounds.minX,goal.x))
 goal.z=Math.min(bounds.maxZ,Math.max(bounds.minZ,goal.z))
 return goal
}
// Edge glow: 0.2 s orange inset shadow. Skipped on Graphics: Performance and under prefers-reduced-motion.
export const GLOW_SECONDS=.2
export const glowAllowed=(graphics,reducedMotion=false)=>graphics!=='performance'&&!reducedMotion
// Possession framing hold: while a dunk is in the air or hanging, the camera keeps the attack/defence framing it had when the dunk began
// (a make flips possession; without the hold the camera would swing to the next attacker before the dunker lands).
export const holdAttack=(held,raw,dunking)=>dunking?(held===null||held===undefined?raw:held):null
// FOV fit during the dunk: the dunker, the ball and the rim must fit; the other player may leave the frame, faded in as the punch eases out.
export const fitDemand=(dunkerDemand,otherDemand,zoom)=>Math.max(dunkerDemand,otherDemand*(1-zoom))
// Landing ring: starts wide when the ball comes loose and shrinks to its resting size exactly when the ball is predicted to come down.
export const LANDING_RING=Object.freeze({start:2.6,end:1})
export const ringScale=(remainingS,totalS,R=LANDING_RING)=>{
 if(!(totalS>0))return R.end
 const f=Math.min(1,Math.max(0,remainingS/totalS))
 return R.end+(R.start-R.end)*f
}
