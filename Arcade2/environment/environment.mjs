import * as T from 'three'
import {glb,pictures,V,group,mesh,flat,PI,TAU,free} from 'kit'
import {surface,pair} from 'court'
import {furnishings,brooklyn} from 'street'
import {destination} from 'districts'
import {DT,COURT,frame,boardBox,netAnchors} from 'world'
export const venues=[
 {id:0,name:'Brooklyn Underground',sky:'river',maps:['brick','paint','wild'],ground:'#645151',inside:'#725d56',key:'#d06a38',out:'#433839',accent:'#ff8a37',pad:'#231e29',light:0xffba70,ambient:0xffefd7,fog:0xe9a080,wet:.44,sun:[14,5.2,6],horizon:.067},
 {id:1,name:'Sunset Coast',sky:'shore',maps:[],ground:'#3a868d',inside:'#30777d',key:'#e46c44',out:'#193358',accent:'#ffbc6c',pad:'#17284e',light:0xffb76b,ambient:0xffebee,fog:0xffab8f,wet:.36,sun:[13,6,-6],horizon:.214},
 {id:2,name:'Neon District',sky:'neon',maps:['shop','wild','towers'],ground:'#293962',inside:'#314679',key:'#ba2247',out:'#161e41',accent:'#ff7a36',pad:'#b82235',light:0xffdeee,ambient:0xd9d9ff,fog:0x492966,wet:.72,sun:[-5,13,7],horizon:.178},
 {id:3,name:'Skyline Rooftop',sky:'roof',maps:['towers'],ground:'#485165',inside:'#55546a',key:'#b4583a',out:'#2a3146',accent:'#f68d48',pad:'#141927',light:0xffba71,ambient:0xffe6ec,fog:0xe19a9e,wet:.52,sun:[12,7,6],horizon:.363}
]
export const bounds={body:{x:COURT.length/2-.28,z:COURT.width/2-.28},camera:{x:11.42,z:5.72,minY:.35,maxY:13},spawn:[1.32,0,-1.23]}
function backdrop(scene,c,map){
 const g=new T.PlaneGeometry(1,1,160,1),p=g.attributes.position,uv=g.attributes.uv
 for(let i=0;i<p.count;i++){
   let u=uv.getX(i),v=uv.getY(i),a=(u-.5)*TAU
   p.setXYZ(i,85*Math.cos(a),(v-c.horizon)*87,85*Math.sin(a))
   let k=(u-.5)*2+(c.id===0?.603:.5)
   if(c.id===0)k=1-k
   uv.setXY(i,k,v)
 }
 map.wrapS=T.MirroredRepeatWrapping
 const m=flat('#fff',{map,side:T.DoubleSide,fog:false,depthWrite:false})
 const dome=mesh(scene,g,m);dome.renderOrder=-5;dome.frustumCulled=false
 dome.onBeforeRender=(renderer,scene,cam)=>{dome.position.copy(cam.position);dome.updateMatrixWorld()}
 return dome
}
export async function loadCourt(id=0){
 const c=venues[id],scene=new T.Scene(),night=id===2
 if(!c)throw new RangeError('Unknown court')
 const [tex,details,gear]=await Promise.all([pictures([...c.maps,c.sky,'diff','nor_gl','botany']),glb('forge'),glb('courtside')])
 const root=group(scene);root.name=c.name
 details.scene.traverse(o=>{if(o.isMesh&&o.material.name==='Amber')o.material=flat('#fff6de')})
 scene.background=new T.Color(c.fog);scene.fog=new T.FogExp2(c.fog,night?.017:.0125)
 const dome=backdrop(scene,c,tex[c.sky])
 scene.add(new T.HemisphereLight(c.ambient,night?0x9367be:0x928397,night?1.32:1.75))
 const sun=new T.DirectionalLight(c.light,night?1.74:3.34)
 sun.position.fromArray(c.sun);sun.castShadow=true;sun.shadow.mapSize.set(1024,1024)
 Object.assign(sun.shadow.camera,{left:-13,right:13,bottom:-11,top:11,near:.25,far:41})
 sun.shadow.normalBias=.019;sun.shadow.bias=-.0002;sun.shadow.camera.updateProjectionMatrix();scene.add(sun)
 const fill=new T.DirectionalLight(night?0x739eff:0xd3dbff,night?1.44:.95)
 fill.position.set(-5,5,-4);scene.add(fill)
 if(night)for(let s of [-1,1]){
   const n=new T.PointLight(s<0?0xff188e:0x11acff,111,14,2);n.position.set(1,3.8,5.3*s);scene.add(n)
 }
 details.scene.add(gear.scene)
 const floor=surface(scene,c,tex),goals=pair(root,c,tex,gear.scene),street=furnishings(root,c,tex,details.scene)
 if(id===0)brooklyn(street,tex,details.scene)
 else destination(street,tex,c)
 street.done()
 const h=goals.map(x=>x.h)
 const ports=()=>goals.map(({h})=>({id:h.id,center:frame(h).center,board:boardBox(h),anchors:netAnchors(h),hinge:frame(h).pivot}))
 return {id,c,scene,root,goals,h,ports,bounds,street,
  draw(renderer,cam,t,force=false){street.updateCrowd?.(t);floor.reflect(renderer,cam,t,force);renderer.render(scene,cam)},
  dispose(){floor.dispose();free(scene);free(details.scene);for(const t of Object.values(tex))t.dispose()}}
}
// The viewer and the production host use the same camera. Change attack only
// after control has transferred. Input remains in court coordinates throughout.
export class FollowCamera{
 constructor(aspect){
  this.camera=new T.PerspectiveCamera(51,aspect,.05,160)
  this.heading=0;this.side=1;this.ready=false
 }
 track(player,defender,ball,sign=1,close=0,dt=1/60,yaw=0){
  const cam=this.camera, b=bounds.camera
  const p=V(...player),def=V(...defender),target=V(sign*COURT.hoopX,2.1,0)
  const angle=(sign===1?0:PI)+yaw
  let delta=Math.atan2(Math.sin(angle-this.heading),Math.cos(angle-this.heading))
  const k=this.ready?1-Math.exp(-dt*7):1;this.heading+=delta*k
  const h=this.heading,wide=Math.max(0,1.64-cam.aspect)
  const d=3.43+wide*1.52-close*.71
  if(p.z*sign>.55)this.side=-1
  if(p.z*sign<-.55||!this.ready&&p.z*sign<=.55)this.side=1
  const shoulder=.76*this.side
  const pos=V(-d*Math.cos(h)-shoulder*Math.sin(h),1.36+close*.37,d*-Math.sin(h)+shoulder*Math.cos(h)).add(V(p.x,0,p.z))
  pos.x=T.MathUtils.clamp(pos.x,-b.x,b.x);pos.z=T.MathUtils.clamp(pos.z,-b.z,b.z)
  // Slide along the baseline when the rear wall limits the viewing distance.
  const dx=Math.abs(pos.x-p.x),dz=pos.z-p.z
  if(dx*dx+dz*dz<9.61){
    const spread=Math.sqrt(9.61-dx*dx)
    const direction=Math.abs(p.z)>2.35?-Math.sign(p.z):Math.sign(dz||1)
    pos.z=p.z+direction*spread
  }
  if(Math.abs(Math.abs(pos.x)-10.44)<.54&&Math.abs(pos.z)<.7)pos.z=pos.z<0?-.75:.75
  if(Math.abs(Math.abs(pos.x)-8.6)<1.17&&Math.abs(pos.z)<1.06)pos.y=Math.min(pos.y,2.44)
  cam.position.lerp(pos,this.ready?1-Math.exp(-dt*13):1)
  if(Math.abs(Math.abs(cam.position.x)-10.44)<.54&&Math.abs(cam.position.z)<.7)cam.position.z=cam.position.z<0?-.75:.75
  const look=V(p.x,1.32,p.z).lerp(def,.16).lerp(target,Math.min(.18,1.28/Math.max(1,p.distanceTo(target))))
  look.y=1.30+Math.max(0,ball[1]-2)*.24+close*.64
  cam.lookAt(look)
  const distance=Math.max(1,Math.hypot(cam.position.x-p.x,cam.position.z-p.z))
  const tilt=Math.atan2(look.y-cam.position.y,Math.hypot(cam.position.x-look.x,cam.position.z-look.z))
  const feet=Math.atan2(cam.position.y,distance)+tilt
  cam.fov=Math.min(82,Math.max(49+wide*18-close*1.5,feet*360/PI+4))
  cam.updateProjectionMatrix()
  this.ready=true
  return cam
 }
}

