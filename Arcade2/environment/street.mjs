import * as T from 'three'
import {V,PI,TAU,group,kit,mesh,std,flat,canvas,random,radial,decal,glow,batch} from 'kit'
const {face,box,beam}=kit()

function atlas(map,x,y,w,h,tint='#fff'){
 const t=map.clone();t.offset.set(x,1-y-h);t.repeat.set(w,h);t.needsUpdate=true
 return flat(tint,{map:t,side:T.DoubleSide,alphaTest:.47})
}
export function furnishings(root,c,t,forge){
 const r=random(1948),night=c.id===2,solid=group(root),ornament=group(root),lights=group(root)
 const metal=std('#41424a',{metalness:.43,roughness:.48}),al=std('#88858b',{metalness:.53,roughness:.33})
 const wood=std('#aa6540',{roughness:.73}),stone=std('#908780',{map:t.diff,roughness:.84})
 const lamp=flat('#fff2d6'),shine=radial(),pink=flat('#ff62ca'),ice=flat('#54ebff')
 let steelMesh=canvas(256,256,g=>{
   for(let i=-1;i<=1;i++)for(let d of [-1,1]){
    g.beginPath();g.moveTo(256*i,d<0?256:0);g.lineTo(256*i+256,d<0?0:256)
    g.lineWidth=7;g.strokeStyle='#393737';g.stroke();g.lineWidth=2;g.strokeStyle='#b8a797';g.stroke()
   }
 })
 steelMesh.wrapS=steelMesh.wrapT=T.RepeatWrapping
 const chain=flat('white',{map:steelMesh,side:T.DoubleSide,transparent:true,opacity:.8,depthWrite:false,forceSinglePass:true})
 function fence(x,z,yaw,w,h,mode='wire'){
  const p=group(ornament,x,0,z,yaw),n=Math.ceil(w/2.5)
  for(let j=0;j<=n;j++){
   let u=w*(j/n-.5)
   beam(p,[u,0,0],[u,h+.04,0],.033,metal)
   beam(p,[u,.01,0],[u,.145,0],.06,metal)
   beam(p,[u,h,0],[u,h+.065,0],.045,al)
  }
  for(let y of [.103,h])beam(p,[-w*.5,y,0],[w*.5,y,0],.027,metal)
  if(mode==='glass'){
   face(p,0,h*.5,0,w,h,std('#749fc3',{transparent:true,side:T.DoubleSide,opacity:.15,depthWrite:false}))
   box(p,0,h-.05,0,w,.014,.026,al)
  }else if(mode==='wire'){
   const geo=new T.PlaneGeometry(w,h),uv=geo.attributes.uv
   for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)*w*4.9,uv.getY(i)*h*4.9)
   mesh(p,geo,chain,0,h/2,0)
  }else for(let u=-w*.5;u<w*.5;u+=.16)beam(p,[u,.1,0],[u,h,0],.013,metal)
  return p
 }
 function bench(x,z,yaw=0,w=3,level=0){
  const p=group(solid,x,level,z,yaw)
  p.scale.x=w/3.54
  p.add(forge.getObjectByName('Bleacher').clone())
 }
 function bin(x,z){
  beam(solid,[x,0,z],[x,.79,z],.234,metal)
  for(let y of [.04,.18,.72,.81])beam(solid,[x,y,z],[x,y+.03,z],.252,al)
  for(let i=0;i<18;i++){
   const k=i*TAU/18,u=x+.232*Math.sin(k),v=z+.232*Math.cos(k)
   beam(solid,[u,.1,v],[u,.73,v],.012,al)
  }
 }
 function pole(x,z,yaw,high=5.8){
  const p=group(solid,x,0,z,yaw)
  beam(p,[0,0,0],[0,high,0],.073,metal)
  beam(p,[0,0,0],[0,.66,0],.124,metal)
  box(p,0,high,0,1.42,.65,.14,metal).rotation.x=.29
  for(let k=0;k<4;k++)for(let j of [-1,1])box(p,(k-1.5)*.338,high+.147*j,.093+.048*j,.267,.233,.042,lamp).rotation.x=.29
  glow(lights,shine,x+.3*Math.sin(yaw),high-.07,z+.3*Math.cos(yaw),4.4,2.95,night?0xffc7fa:0xffeaca,.96)
 }
 function parkLight(x,z,yaw=0){
  const p=group(ornament,x,0,z,yaw)
  p.add(forge.getObjectByName('ArcLight').clone())
  glow(lights,shine,x+Math.sin(yaw)*1.03,4.32,z+Math.cos(yaw)*1.12,3.8)
 }
 const leaves=night?atlas(t.botany,.477,.465,.52,.52,'#e76aab'):atlas(t.botany,.001,.004,.473,.453,'#a39b85')
 const tree=(x,z,height=5.8)=>{
   const p=group(ornament,x,0,z,r()*6),s=height/6;p.scale.setScalar(s)
   beam(p,[0,0,0],[.12,3,0],.145,wood)
   for(let j=0;j<7;j++){
    let a=j*2.39,d=.8+r()*1.14,u=d*Math.cos(a),v=d*Math.sin(a),y=3.9+r()*1.95
    beam(p,[.1,2.24,0],[u*.43,y*.82,v*.43],.069,wood)
    beam(p,[u*.43,y*.82,v*.43],[u,y,v],.044,wood)
    for(let i=0;i<3;i++)face(p,u,y,v,2.6+r(),2.1+r(),leaves,i*1.04).rotation.z=r()*PI
   }
 }
 const greens=atlas(t.botany,.493,.001,.505,.449),ivy=atlas(t.botany,.022,.466,.385,.523,'#c7ab8e')
 function planter(x,z,w=1.44){
  const trough=group(solid,x,0,z)
  trough.scale.x=w/1.53;trough.add(forge.getObjectByName('Trough').clone())
  for(let i=0;i<5;i++){
    const f=face(solid,x+Math.sin(i*1.52)*w*.15,.91+i*.024,z,w*.94,.92+r()*.33,greens,i*1.2)
    f.rotation.z=r()*.22-.11
  }
  box(solid,x,.42,z+(z>0?-.374:.374),w*.74,.024,.016,lamp)
 }
 function mark(parent,key,x,y,z,w,h,angle=0){
  const m=flat('#ffffff',{map:t[key]})
  face(parent,x,y,z,w,h,m,angle)
 }
 function done(){
  const bag=forge.getObjectByName('KitBag')
  for(const [x,z,a] of [[5.47,5.86,2.7],[-5.65,-5.81,.43],[-8.37,5.89,3.54],[8.46,-5.94,.76]]){
    const p=group(solid,x,0,z,a);p.add(bag.clone())
  }
  if(c.id===0)for(let k of [-1,1]){
    for(let i=0;i<10;i++){
     let x=-11+2.35*i
     face(ornament,x,3.4+r()*.58,k*7.77,.7+r()*1.04,1.34+r()*2,ivy,k<0?0:PI).rotation.z=r()*.32-.16
    }
  }
  batch(solid,true);batch(ornament,false)
 }
 return {r,metal,al,wood,stone,lamp,shine,pink,ice,solid,ornament,lights,tree,bench,bin,parkLight,pole,fence,mark,planter,done}
}

export function brooklyn(E,t,forge){
 const {r,wood,stone,al,metal,shine,lights,ornament:o,solid,parkLight,fence,tree,bench,bin,mark,planter}=E
 const wall=std('#f0d7bc',{map:t.brick,roughness:.88}),red=std('#ac7455',{map:t.brick})
 const plaster=std('#bba38d',{map:t.diff}),grate=std('#49424a')
 const iron=std('#36323a'),sill=std('#936d57')
 function brownstone(x,z,a,y,lod=false){
  const p=group(o,x,y,z,a)
  box(p,0,6.2,-4.58,12.6,12.4,9.12,red)
  const facade=wall.clone(),map=t.brick.clone()
  map.wrapS=T.RepeatWrapping;map.offset.x=(Math.round(x/12.7)+Math.sign(z))/3
  map.needsUpdate=true;facade.map=map
  if(x>4)facade.color.set('#ccafa3')
  if(x< -4)facade.color.set('#edb183')
  face(p,0,6.2,0,12.6,12.4,facade)
  for(let k of [-1,1])face(p,k*6.315,6.2,-4.58,9.18,12.4,wall,k*PI/2)
  p.add(forge.getObjectByName('Escape').clone())
  const cap=forge.getObjectByName('Cornice').clone();cap.position.y=12.4;p.add(cap)
  if(r()<.7){const tank=forge.getObjectByName('Cistern').clone();tank.position.set(2.64,12.5,-2.14);p.add(tank)}
  for(const u of [-5.98,-2.46,5.97]){
   beam(p,[u,-1,.081],[u,12.42,.081],.055,iron)
   for(let i=0;i<5;i++)beam(p,[u,i*2.56,.081],[u,i*2.56+.07,.081],.074,al)
  }
  if(!lod)for(let i=0;i<4;i++)for(let j=0;j<6;j++){
   let u=(j-2.5)*2.1,v=i*3.1+.14
   box(p,u,v,.066,1.185,.104,.155,sill)
   if(r()<.21){
    box(p,u,v+.257,.17,.734,.467,.36,plaster)
    box(p,u,v+.257,.355,.61,.38,.015,grate)
    for(let b=-3;b<=3;b++)box(p,u,v+.26+b*.049,.37,.61,.014,.034,al)
   }
  }
  box(p,0,-2,-4.48,12.64,4,9,red)
  box(p,0,-.08,.12,12.6,.19,.32,sill)
  for(let u of [-5.72,-2.8,2.8,5.72])box(p,u,-1.92,.1,.23,3.8,.24,iron)
 }
 for(let side of [-1,1]){
  for(let i=-1;i<=1;i++)brownstone(i*12.7-1,side*(8.4+(i===0?0:.65)),side>0?PI:0,3.31+r()*.37)
  brownstone(-24.6,side*6.32,PI/2,1.1,true)
 }
 brownstone(26.5,-15.08,-PI/2,.27,true)
 mark(o,'paint',4.28,1.73,-7.77,9.78,3.25)
 mark(o,'wild',-3.8,1.64,7.88,9.55,3.18,PI)
 for(let s of [-1,1]){
  fence(11.86*s,0,-s*PI/2,14.4,2.95)
  fence(-7.74*s,s*7.18,s<0?0:PI,8.16,2.44)
  fence(8.96*s,s*7.18,s<0?0:PI,5.8,2.44)
  for(let x of [-9.6,1.05,9.2])parkLight(x*s,6.9*s,s>0?PI:0)
  for(let x of [-7.36,-2.72,2.3,6.76])bench(x,6.31*s,s>0?PI:0,3.55)
  tree(-10.12*s,7.1*s,6.9);tree(13.7*s,8.71*s,7.64)
  tree(14.86*s,-7.51*s,6.8);tree(-14.97*s,-9.79*s,5.5)
  bin(8.82*s,s*5.96);bin(-.25*s,s*6.33)
  planter(-4.99*s,6.34*s,.83)
 }
 // Second horizon with actual suspension spans and masonry arches in front of the matte.
 const road=t.diff.clone();road.wrapS=road.wrapT=T.RepeatWrapping;road.repeat.set(16,16);road.needsUpdate=true
 const concrete=std('#ad9984',{map:road})
 face(o,0,-.055,0,110,110,concrete).rotation.x=-PI/2
 const secondary=std('#355957',{roughness:.71,map:road}),chalk=std('#c6bc9d')
 for(const s of [-1,1]){
  const park=group(o,s*18.01,0,0)
  box(park,0,-.024,0,10.6,.03,19.5,secondary)
  for(const z of [-8,8]){
   box(park,0,1.67,z*1.21,.14,3.35,.14,metal)
   box(park,0,3.06,z*1.14,.12,.12,.96,metal)
   box(park,0,3.45,z*1.09,1.85,1.03,.095,stone)
   const hoop=mesh(park,new T.TorusGeometry(.23,.015,6,36),wood,0,3.06,z*1.052);hoop.rotation.x=PI/2
   for(let k of [-1,1]){
    box(park,k*4.97,-.003,0,.06,.008,19,chalk)
    box(park,k*1.64,-.003,z*.92,.05,.008,4.2,chalk)
   }
   box(park,0,-.003,z*1.18,10,.008,.06,chalk)
  }
  for(const z of [-6.25,4.6])bench(s*10.91,z,-s*PI/2,2.38)
  for(let k=0;k<8;k++)tree(s*(25.31+r()*5),-15+k*4,3.22+r()*2.8)
  for(let k=0;k<5;k++)box(park,0,.08,-13-k*.94,11,.12,.1,stone)
 }
 const bridge=group(o,41,-1.7,-.5,-PI/2+.25),basalt=std('#6f5154',{map:t.diff})
 box(bridge,0,4.55,0,86,.54,3.7,basalt);box(bridge,0,4.15,0,86,.16,3.91,metal);box(bridge,0,5.08,0,86,.09,3.99,iron)
 for(const x of [-14,13]){
  for(let u of [-2.4,0,2.4]){box(bridge,x+u,7,0,.92,15,2.96,basalt);for(let y of [5.67,10,13.4,14.74])box(bridge,x+u,y,0,1.09,.22,3.32,basalt)}
  for(let u of [-1.22,1.22])for(let s of [-1,1])beam(bridge,[x+u,13,1.2],[x+u+s*1.12,11,1.2],.54,basalt,true)
  box(bridge,x,13.93,0,5.68,1.77,3.17,basalt)
  box(bridge,x,14.94,0,5.92,.36,3.4,basalt)
 }
 for(let i=-41;i<40;i++){
  if(i%2===0)box(bridge,i,5.21,1.8,.12,.13,.12,E.lamp)
  const y=k=>6.13+8.31*Math.pow(Math.sin((k+.5)*PI/27),2)
  beam(bridge,[i,y(i),1.42],[i+1,y(i+1),1.42],.074,basalt)
  beam(bridge,[i,4.91,1.42],[i,y(i),1.42],.029,basalt)
 }
}

