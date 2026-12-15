import {V} from 'runtime/kit.mjs'
import {clamp} from '../g1r/world.mjs'
const smooth=(dt,k)=>1-Math.exp(-dt*k)
export function broadcast(court){
 const follow=court.follow,cam=follow.camera
 let close=0,aim=V(),heading=0,side=1,last=null,height=.4
 const resize=()=>{cam.aspect=innerWidth/innerHeight;cam.updateProjectionMatrix()}
 function track(game,dt,home=false){
  const [a,d]=game.players,b=game.ball.p
  const p=V(a.x,0,a.z),def=V(d.x,0,d.z),ball=V(...b)
  const isNew=game!==last||p.distanceTo(lastPos)>5
  const attack=(game.shot?.a||game.owner)===a
  const dunk=game.players.find(p=>p.act?.kind==='dunk'&&p.act.t<.99)
  const finish=dunk?Math.sin(Math.PI*clamp((dunk.act.t-.04)/.96,0,1)):0
  close+=(finish-close)*smooth(dt,13)
  const dist=p.distanceTo(def),courtEnd=attack?8:-8
  const target=V(courtEnd,1.4,0)
  const shot=game.shot&&!game.shot.loose
  let focus
  if(attack)focus=target.clone().lerp(def,clamp(.14+dist*.024,0,.39))
  else focus=def.clone().lerp(target,shot?.75:.05)
  if(game.shot?.loose)focus=ball.clone()
  let dx=focus.x-a.x,dz=focus.z-a.z
  const far=clamp((dist-3)/6,0,1)
  if(attack&&Math.hypot(dx,dz)<1.36)dx=Math.max(.56,dx)
  let turn=Math.atan2(dz,dx)
  if(home)turn=0
  if(!attack&&dist<1.53&&!shot)turn=heading
  if(dunk)turn+=.47*close
  const delta=Math.atan2(Math.sin(turn-heading),Math.cos(turn-heading))
  heading+=isNew?delta:clamp(delta*smooth(dt,6),-dt*4.3,dt*4.3)
  if(isNew){follow.ready=false;follow.heading=heading}
  follow.track(p.toArray(),def.toArray(),b,1,close,dt,heading)
  const narrow=clamp(1.46-cam.aspect,0,1)
  const aimHigh=shot?clamp((b[1]-1.9)*.26,0,1.05):0
  const desired=home?1.38:1.75+far*.98+(attack?0:.54)+close*.32+aimHigh*.34
  height+=(desired-height)*(isNew?1:smooth(dt,7))
  const camPos=cam.position
  camPos.y=height
  if(!home){
   const extend=.58+far*.79+narrow*1.16
   camPos.x=clamp(camPos.x-Math.cos(heading)*extend*smooth(dt,13),-11.35,11.35)
   camPos.z=clamp(camPos.z-Math.sin(heading)*extend*smooth(dt,13),-5.67,5.67)
   if(Math.abs(Math.abs(camPos.x)-10.44)<.58&&Math.abs(camPos.z)<.72)camPos.z=camPos.z>0?.74:-.74
  }
  if(isNew)side=1
  const look=p.clone().lerp(focus,home?.24:clamp(1.8/Math.max(1,p.distanceTo(focus)),.17,.54))
  look.y=home?1.26:1.19+aimHigh+close*.72+far*.23
  if(home)look.z+=cam.aspect>1?-.86:0
  if(!home)look.lerp(ball,game.shot?.loose?.22:shot?.14:.042)
  aim.lerp(look,isNew?1:smooth(dt,12))
  cam.lookAt(aim)
  // Fit both sets of feet, the high ball and the active rim after camera easing.
  cam.updateMatrixWorld(true)
  let demand=0
  for(const [x,y,z] of [[a.x,.01,a.z],[d.x,.01,d.z],[a.x,1.99+a.jump,a.z],[d.x,1.99+d.jump,d.z],b,[courtEnd,3.27,0]]){
   const v=V(x,y,z).applyMatrix4(cam.matrixWorldInverse)
   if(v.z>=-.45||home)continue
   const xFit=Math.abs(v.x)/(-v.z*cam.aspect*.88),yFit=Math.abs(v.y)/(-v.z*(v.y>0?.79:.85))
   demand=Math.max(demand,xFit,yFit)
  }
  const fov=home?50+narrow*25:clamp(Math.atan(demand)*360/Math.PI,49+narrow*27-close*2.7,79+narrow*14)
  oldFov+=(fov-oldFov)*(isNew?1:smooth(dt,fov>oldFov?13:6))
  cam.fov=oldFov;cam.updateProjectionMatrix()
  lastPos.copy(p);last=game
  return cam
 }
 let oldFov=51,lastPos=V()
 return {track,resize,cam,axes(x,forward){
  const dir=cam.getWorldDirection(V());dir.y=0;dir.normalize()
  return {x:forward*dir.x-x*dir.z,z:forward*dir.z+x*dir.x}
 }}
}

