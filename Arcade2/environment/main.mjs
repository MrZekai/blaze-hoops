import * as T from 'three'
import {V,PI} from 'kit'
import {loadCourt,venues,FollowCamera,bounds} from 'environment'
import {characters} from 'actors'
import {PhysicalBall,releaseVelocity} from 'physics'
import {DT,COURT,clamp} from 'world'
const get=id=>document.getElementById(id)
const opt=new URLSearchParams(location.search),test=opt.has('test')
const renderer=new T.WebGLRenderer({antialias:true,powerPreference:'high-performance',preserveDrawingBuffer:test})
renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap
renderer.info.autoReset=false
document.body.prepend(renderer.domElement)
const follow=new FollowCamera(innerWidth/innerHeight),cam=follow.camera
let env,cast,time=0,sign=1,view=0,yaw=0,pitch=0,zoom=1,torque=0,shot,visible=true,dirty=0,swapping=false
let p=V(...bounds.spawn),goal=p.clone(),def=V(),steps=0
const views=['Follow','Orbit','Rim','Aerial','Sideline','Finish']
const dummy={p:[0,0,0],v:[0,0,0],time:0}
function size(){
 const dpr=Math.min(devicePixelRatio,Math.sqrt(1500000/(innerWidth*innerHeight)))
 renderer.setPixelRatio(dpr);renderer.setSize(innerWidth,innerHeight,false)
 cam.aspect=innerWidth/innerHeight;cam.updateProjectionMatrix();dirty=2
}
size();addEventListener('resize',size)
for(const v of venues)get('court').add(new Option('0'+(v.id+1)+'   /   '+v.name,v.id))
function setView(i){view=i;get('mode').textContent=views[i];yaw=0;pitch=0;zoom=1;follow.ready=false;dirty=2}
function reset(){
 sign=1;setView(0);shot=null;torque=time=steps=0;p.fromArray(bounds.spawn);goal.copy(p);visible=true
}
async function open(id){
 if(swapping)return
 swapping=true;get('load').style.display='grid'
 try{
  if(env){env.dispose();renderer.renderLists.dispose()}
  env=await loadCourt(id);cast=await characters(env);reset()
  get('court').value=id;get('cast').classList.add('active')
  draw(0,true);get('load').style.display='none'
 }catch(e){get('load').textContent='Unable to open court • '+e.message;console.error(e);throw e}
 finally{swapping=false}
}
function startShot(){
 const h=env.h[sign===1?0:1],q=[p.x,1.99,p.z]
 if(Math.hypot(q[0]-h.x,q[2])<1.6){q[0]=h.x;q[1]=4.6;q[2]=0}
 shot=new PhysicalBall(q,q[1]>4?[0,-.8,0]:releaseVelocity(q,h,53),env.h,1,[0,0,sign*10])
}
function tick(){
 if(shot)shot.step(DT)
 for(let i=0;i<env.goals.length;i++){
  const g=env.goals[i],h=g.h
  const impulse=torque>0&&i===(sign===1?0:1)?54:0
  g.load(impulse)
  if(!shot)h.angle+=h.omega*DT
  if(impulse||Math.abs(h.omega)>.0001||steps<35||(shot&&Math.abs(shot.p[0]-h.x)<1.9)||g.net.contact||g.settle>0){
    if(impulse||g.net.contact)g.settle=140
    g.net.step(shot||dummy,DT);g.settle=(g.settle||0)-1;g.refresh=true
  }
 }
 if(shot&&shot.time>2.75)shot=null
 torque=Math.max(0,torque-DT);steps++
}
function frame(dt,force=false){
 time+=dt
 p.lerp(goal,1-Math.exp(-dt*5))
 def.set(clamp(p.x+sign*2.15,-8.65,8.65),0,clamp(p.z*.54+(p.z>0?-.3:.3),-4.7,4.7))
 cast.place(p.toArray(),def.toArray(),sign)
 cast.hero.visible=cast.defender.visible=visible
 if(shot){cast.ball.position.fromArray(shot.p);cast.ball.quaternion.fromArray(shot.q)}
 else{
  const a=cast.hand();cast.ball.position.set(a.x+.09*sign,a.y-.198,a.z-.041*sign)
 }
 cast.ball.visible=cast.below.visible=visible||!!shot
 cast.below.position.set(cast.ball.position.x,.01,cast.ball.position.z)
 for(const g of env.goals)if(g.refresh){g.sync();g.refresh=false}
 if(view===0){
  follow.track(p.toArray(),def.toArray(),cast.ball.position.toArray(),sign,0,dt||1/60,yaw)
  cam.rotateX(pitch);cam.fov*=zoom
 }else{
  let tx=0,ty=1.38,tz=0,d=7.6,y=2.2,a=yaw+time*.135
  cam.fov=52*zoom
  if(view===2){tx=8*sign;ty=3.12;d=2.55;y=3.49;a=yaw-.6;cam.fov=42*zoom}
  if(view===3){d=5.5;y=12.8;ty=0;a=yaw+1.57;cam.fov=65*zoom}
  if(view===4){d=5.34;y=1.46;ty=1.52;a=yaw+1.82;tx=p.x}
  if(view===5){tx=8*sign;ty=2.02;d=4.83;y=1.58;a=yaw-.45;cam.fov=51*zoom}
  cam.position.set(clamp(tx-sign*d*Math.cos(a),-11.31,11.31),clamp(y+pitch*5,.4,13),clamp(tz+sign*d*Math.sin(a),-5.67,5.67))
  if(Math.abs(Math.abs(cam.position.x)-10.44)<.54&&Math.abs(cam.position.z)<.7&&cam.position.y<3.36)cam.position.z=cam.position.z<0?-.75:.75
  cam.lookAt(tx,ty,tz)
 }
 cam.updateProjectionMatrix()
}
function draw(dt,force=false){
 frame(dt,force);renderer.info.reset()
 env.draw(renderer,cam,time,force||dirty>0);dirty=Math.max(0,dirty-1)
}
let last=0,acc=0
function animate(now){
 requestAnimationFrame(animate)
 if(swapping||document.hidden)return
 let dt=Math.min(.075,Math.max(0,(now-last)/1000));last=now;acc+=dt
 while(acc>=DT){tick();acc-=DT}
 draw(dt)
}
get('mode').onclick=()=>setView((view+1)%views.length)
get('court').onchange=e=>open(+e.target.value)
get('turn').onclick=()=>{sign*=-1;shot=null;goal.x=clamp(goal.x,-6,6);dirty=2}
get('cast').onclick=()=>{visible=!visible;get('cast').classList.toggle('active',visible);dirty=2}
get('drop').onclick=startShot
get('flex').onclick=()=>{setView(2);torque=.34}
get('hide').onclick=()=>get('ui').hidden=true
let drag
const el=renderer.domElement
el.onpointerdown=e=>{
 if(get('ui').hidden){get('ui').hidden=false;return}
 drag=[e.clientX,e.clientY,yaw,pitch];el.setPointerCapture(e.pointerId)
}
el.onpointermove=e=>{
 if(!drag)return
 const dx=e.clientX-drag[0],dy=e.clientY-drag[1]
 yaw=drag[2]+dx/innerWidth*4
 pitch=clamp(drag[3]+dy/innerHeight,-.46,.53);dirty=2
}
el.onpointercancel=()=>drag=null
el.onpointerup=e=>{
 if(drag&&Math.hypot(e.clientX-drag[0],e.clientY-drag[1])<7){
 const ray=new T.Raycaster();ray.setFromCamera(new T.Vector2(2*e.clientX/innerWidth-1,1-2*e.clientY/innerHeight),cam)
 const hit=ray.ray.intersectPlane(new T.Plane(V(0,1,0),0),V())
 if(hit){goal.set(clamp(hit.x,-bounds.body.x,bounds.body.x),0,clamp(hit.z,-bounds.body.z,bounds.body.z))}
 }
 drag=null
}
el.onwheel=e=>zoom=clamp(zoom+e.deltaY*.0006,.76,1.22)
addEventListener('keydown',e=>{
 const k=e.key.toLowerCase()
 if(k==='h')get('ui').hidden=!get('ui').hidden
 if(k===' ')startShot()
 if(k==='r')get('turn').click()
 if(k==='c')get('mode').click()
 if('1234'.includes(k)&&k.length===1)open(+k-1)
})
await open(clamp(Number(opt.get('court'))||0,0,3))
if(test){
 window.capture=async(s,t=0)=>{
  let [n,angle,flags]=s.split('_')
  const id=+n[0],i=+n[1]
  if(id!==env.id)await open(id)
  reset();setView(i);yaw=Number(angle)||0;time=t;get('ui').hidden=!flags?.includes('ui');visible=!flags?.includes('bare')
  if(flags?.includes('west'))sign=-1
  if(flags?.includes('load')){torque=.28;for(let j=0;j<24;j++)tick()}
  draw(0,true)
  const info=renderer.info
  return {draws:info.render.calls,triangles:info.render.triangles,textures:info.memory.textures,
   subject:cast.ball.position.toArray(),camera:cam.position.toArray(),id:env.id}
 }
 window.lab={open,draw,tick,renderer,cam,setView,startShot,env:()=>env,step:d=>{for(let i=0;i<d;i++)tick()},load:()=>torque=.25,shot:()=>shot,view:(y,v,h)=>{yaw=y;pitch=v;time=h}}
 window.done=true
}else requestAnimationFrame(animate)

