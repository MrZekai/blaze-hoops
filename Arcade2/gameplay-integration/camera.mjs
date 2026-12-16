import {V} from 'runtime/kit.mjs'
import {clamp} from '../g1r/world.mjs'
import {DUNK_CAM,punchStep,punchEase,clampDunkGoal,holdAttack,fitDemand} from './feel59.mjs'
const smooth=(dt,k)=>1-Math.exp(-dt*k)
export function broadcast(court){
 const follow=court.follow,cam=follow.camera
 let close=0,aim=V(),heading=0,side=1,last=null,height=.4,punch=0,held=null
 const resize=()=>{cam.aspect=innerWidth/innerHeight;cam.updateProjectionMatrix()}
 function track(game,dt,home=false){
  const [a,d]=game.players,b=game.ball.p
  const p=V(a.x,0,a.z),def=V(d.x,0,d.z),ball=V(...b)
  const isNew=game!==last||p.distanceTo(lastPos)>5
  const dunk=game.players.find(p=>p.act?.kind==='dunk'&&p.act.t<.99)
  held=holdAttack(held,(game.shot?.a||game.owner)===a,!!dunk&&!home)
  const attack=held??((game.shot?.a||game.owner)===a)
  const finish=dunk?Math.sin(Math.PI*clamp((dunk.act.t-.04)/.96,0,1)):0
  close+=(finish-close)*smooth(dt,13)
  // V5.9 dunk punch-in: 0..1, in over ~0.25 s when any dunk starts, out over ~0.5 s once it is over (landing included).
  punch=punchStep(punch,dt,!!dunk&&!home)
  const zoom=punchEase(punch)
  const dist=p.distanceTo(def),courtEnd=game.half||attack?8:-8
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
  // One side of the court, even after a defensive board. Keep the attacking
  // lane on the same side of the screen when the teams change roles.
  const half=game.half&&!home
  if(half){
   const handler=attack?p:def,guard=attack?def:p
   const near=clamp(1-handler.distanceTo(V(8,0,0))/3.35,0,1)
   const lane=Math.atan2(-handler.z,Math.max(1.7,8-handler.x))
   turn=clamp(lane*.73,-.72,.72)-.32-(attack?.47:.79)*(1-clamp((dist-.85)/1.69,0,1))-near*.21-close*.47
   focus=handler.clone().lerp(target,.28+.16*near).lerp(guard,.15)
   if(game.shot?.loose)focus.lerp(ball,.29)
  }
  const delta=Math.atan2(Math.sin(turn-heading),Math.cos(turn-heading))
  heading+=isNew?delta:clamp(delta*smooth(dt,6),-dt*4.3,dt*4.3)
  if(isNew){follow.ready=false;follow.heading=heading}
  if(!half)follow.track(p.toArray(),def.toArray(),b,1,close,dt,heading)
  const narrow=clamp(1.46-cam.aspect,0,1)
  const aimHigh=shot?clamp((b[1]-1.9)*.26,0,1.05):0
  const desired=home?1.38:1.75+far*.98+(attack?0:.54)+close*.32+aimHigh*.34
  height+=(desired-height)*(isNew?1:smooth(dt,7))
  const camPos=cam.position
  if(half){
   const a0=attack?p:def,g0=attack?def:p
   const pivot=a0.clone().lerp(g0,attack?.045:.27)
   const span=3.01+far*1.17+narrow*1.42+(attack?0:.58)-close*.1
   const goal=V(pivot.x-span*Math.cos(heading),height-close*.31-DUNK_CAM.lower*zoom,pivot.z-span*Math.sin(heading))
   // Recede to keep the defender in front of the near plane on a blow-by.
   const nearest=(g0.x-goal.x)*Math.cos(heading)+(g0.z-goal.z)*Math.sin(heading)
   if(nearest<2.1){goal.x-=(2.1-nearest)*Math.cos(heading);goal.z-=(2.1-nearest)*Math.sin(heading)}
   // V5.9 dunk punch-in: move the camera DUNK_CAM.closer (20%) of its distance to the pivot toward it, after the blow-by recede.
   if(zoom>0){goal.x+=(pivot.x-goal.x)*DUNK_CAM.closer*zoom;goal.z+=(pivot.z-goal.z)*DUNK_CAM.closer*zoom}
   goal.z=clamp(goal.z,-5.62,5.62)
   goal.x=clamp(goal.x,-10,9.3)
   // Never inside a body and never outside the court shell, even at full punch-in.
   if(zoom>0)clampDunkGoal(goal,[p,def],{minX:-10,maxX:9.3,minZ:-5.62,maxZ:5.62})
   camPos.lerp(goal,isNew?1:smooth(dt,12))
  }else camPos.y=height
  if(!home&&!half){
   const extend=.58+far*.79+narrow*1.16
   camPos.x=clamp(camPos.x-Math.cos(heading)*extend*smooth(dt,13),-11.35,11.35)
   camPos.z=clamp(camPos.z-Math.sin(heading)*extend*smooth(dt,13),-5.67,5.67)
   if(Math.abs(Math.abs(camPos.x)-10.44)<.58&&Math.abs(camPos.z)<.72)camPos.z=camPos.z>0?.74:-.74
  }
  if(isNew)side=1
  const look=p.clone().lerp(focus,home?.24:clamp(1.8/Math.max(1,p.distanceTo(focus)),.17,.54))
  look.y=home?1.26:1.19+aimHigh+close*.72+far*.23
  if(half){
   look.copy(focus)
   look.y=1.24+aimHigh*.73+close*.65+far*.22
  }
  if(home)look.z+=cam.aspect>1?-.86:0
  if(!home)look.lerp(ball,game.shot?.loose?.22:shot?.14:.042)
  aim.lerp(look,isNew?1:smooth(dt,12))
  cam.lookAt(aim)
  // Fit both sets of feet, the high ball and the active rim after camera easing.
  cam.updateMatrixWorld(true)
  let demand=0,other=0
  const who=dunk||a,rest=who===a?d:a
  for(const [x,y,z,main] of [[who.x,.01,who.z,1],[rest.x,.01,rest.z,0],[who.x,1.99+who.jump,who.z,1],[rest.x,1.99+rest.jump,rest.z,0],[...b,1],[courtEnd,3.27,0,1]]){
   const v=V(x,y,z).applyMatrix4(cam.matrixWorldInverse)
   if(v.z>=-.45||home)continue
   const fit=Math.max(Math.abs(v.x)/(-v.z*cam.aspect*.88),Math.abs(v.y)/(-v.z*(v.y>0?.79:.85)))
   if(main)demand=Math.max(demand,fit);else other=Math.max(other,fit)
  }
  demand=fitDemand(demand,other,zoom)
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
