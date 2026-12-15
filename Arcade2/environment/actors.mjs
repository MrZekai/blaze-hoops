// Optional scale and framing subjects. These are P01 skin variants,
// separate from the environment, with no logical player authority.
import * as T from 'three'
import {clone} from 'skin'
import {mergeGeometries} from 'geometry'
import {V,PI,TAU,group,glb,mesh,canvas,random,std,flat,kit} from 'kit'
const {face}=kit()
const up=V(0,1,0),pos=b=>b.getWorldPosition(V())
function aim(b,child,goal){
 const q=b.getWorldQuaternion(new T.Quaternion()),base=pos(b)
 q.premultiply(new T.Quaternion().setFromUnitVectors(pos(child).sub(base).normalize(),goal.clone().sub(base).normalize()))
 b.quaternion.copy(b.parent.getWorldQuaternion(new T.Quaternion()).invert().multiply(q))
 b.updateWorldMatrix(true,true)
}
function chain(a,b,c,end,pole){
 let root=pos(a),A=pos(b).distanceTo(root),B=pos(c).distanceTo(pos(b))
 let u=end.clone().sub(root),d=Math.min(u.length(),(A+B)*.998);u.normalize()
 let t=(A*A-B*B+d*d)/(2*d),h=Math.sqrt(Math.max(0,A*A-t*t))
 let v=pole.clone().sub(root);v.addScaledVector(u,-v.dot(u)).normalize()
 aim(a,b,root.addScaledVector(u,t).addScaledVector(v,h));aim(b,c,end)
}
function uniform(rig,b,colors,num,r){
 // Sew elliptical cross sections around the posed waist, shoulders and thighs.
 // Used only by the two static stand-ins for scale. Live actors own their kit.
 const make=(path,paint,warp)=>{
  const n=48,p=[],idx=[],uv=[]
  for(let j=0;j<path.length;j++)for(let i=0;i<=n;i++){
   let a=(i/n-.5)*TAU,[x,y,z,rx,rz]=path[j]
   const f=1+.016*Math.sin(10*a+j*.59)+.013*Math.sin(15*a-j*.79)
   let q=V(x-Math.sin(a)*rx*f,y,z-Math.cos(a)*rz*f)
   if(warp)warp(q,a,j)
   p.push(...q.toArray());uv.push(i/n,j/(path.length-1))
   let k=j*(n+1)+i
   if(i<n&&j>0)idx.push(k-n-1,k-n,k,k-n,k+1,k)
  }
  let g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(idx);g.computeVertexNormals()
  const o=mesh(rig,g,std('#fff',{map:paint,side:T.DoubleSide,roughness:.735}));o.castShadow=true;o.receiveShadow=true
 }
 const fabric=(g,w,h,c)=>{
  g.fillStyle=c;g.fillRect(0,0,w,h)
  for(let j=0;j<5200;j++){g.fillStyle='rgba(134,126,126,'+r()*.19+')';g.fillRect(r()*w,r()*h,2,2)}
  g.fillStyle=colors[3];g.fillRect(0,h-18,w,11);g.fillRect(0,h-27,w,3)
  for(let x of [w*.25,w*.75])g.fillRect(x-9,0,18,h)
 }
 const vest=canvas(1024,512,(g,w,h)=>{
  fabric(g,w,h,colors[1]);g.textAlign='center';g.fillStyle=colors[3];g.strokeStyle=num==='23'?'#ffebc5':colors[3]
  for(let x of [0,512,1024]){
    g.font='900 29px Arial';g.fillText('B L A Z E',x,162)
    g.lineWidth=7;g.font='italic 1000 203px Arial';g.strokeText(num,x,341,201);g.fillText(num,x,341,201)
  }
  g.fillRect(0,0,1024,14)
 })
 make([[0,.825,-.031,.197,.159],[0,.881,-.05,.195,.156],[0,.942,-.031,.19,.15],[0,1.005,-.004,.194,.157],[0,1.09,.051,.217,.193],[0,1.172,.094,.235,.196],[0,1.234,.116,.226,.173],[0,1.298,.132,.206,.114],[0,1.346,.146,.11,.086]],vest,
 (q,a,j)=>{if(j>4)q.y-=Math.sin(a)**8*.033*(j-4);if(j===8)q.y-=.036*Math.cos(a)**6})
 const leg=canvas(512,256,(g,w,h)=>fabric(g,w,h,colors[2]))
 for(let s of [-1,1]){
  const knee=pos(b['calf'+(s===1?'_l':'_r')])
  make([[knee.x*.79,.574,knee.z*.71,.121,.133],[s*.278,.623,.05,.14,.15],[s*.228,.673,.013,.148,.166],[s*.16,.748,-.018,.163,.185],[s*.096,.831,-.045,.139,.168],[s*.084,.892,-.047,.118,.145]],leg,
    (q,a,j)=>{q.y+=(q.x*s-.28)*.235*(1-j/5)})
  const foot=pos(b['foot'+(s===1?'_l':'_r')])
  const shoe=canvas(256,128,(g,w,h)=>{g.fillStyle='#efe5d2';g.fillRect(0,0,w,h);g.fillStyle=colors[3];g.fillRect(0,75,w,22);g.fillStyle='#28242e';g.fillRect(0,113,w,15);g.fillRect(0,15,w,9);g.fillRect(110,40,36,64)})
  make([[foot.x,.009,foot.z+.062,.088,.166],[foot.x,.041,foot.z+.066,.09,.171],[foot.x,.079,foot.z+.06,.084,.162],[foot.x,.122,foot.z+.014,.079,.102],[foot.x,.153,foot.z,.071,.074]],shoe,(q,a,j)=>{q.x+=s*.31*(q.z-foot.z)})
 }
}
function prepare(model,num,colors,style){
 const rig=clone(model.scene),bones={},materials=[],r=random(47)
 const jersey=canvas(512,512,g=>{
  g.fillStyle=colors[1];g.fillRect(0,0,512,512)
  for(let i=0;i<12000;i++){g.fillStyle='rgba(190,185,170,'+r()*.12+')';g.fillRect(r()*512,r()*512,1,3)}
  for(let x of [36,462]){g.fillStyle=colors[3];g.fillRect(x,0,14,512)}
  g.textAlign='center';g.fillStyle=colors[3];g.strokeStyle='#fff4db'
  g.font='900 41px Arial';g.fillText('B L A Z E',256,148)
  g.font='italic 1000 223px Arial';g.lineWidth=9;g.strokeText(num,249,360,330);g.fillText(num,249,360,330)
 })
 rig.traverse(o=>{
  if(o.isBone)bones[o.name]=o
  if(!o.isSkinnedMesh)return
  o.frustumCulled=false;o.castShadow=true;o.receiveShadow=true
  const i=['Skin','Jersey teal','Shorts ink','Cream trim','Sneakers','Hair'].indexOf(o.material.name)
  const g=o.geometry=o.geometry.clone(),p=g.attributes.position
  const uv=new Float32Array(p.count*2),rgb=new Float32Array(p.count*3)
  for(let j=0;j<p.count;j++){
   let x=p.getX(j),y=p.getY(j),z=p.getZ(j),color=colors[i],an=Math.abs(x)
   if(i===1){
    uv[j*2]=z<.016?.5-x/.54:.003
    uv[j*2+1]=(y-1.10)/.46
    color='#ffffff'
   }
   if(i===0&&y>=1.46&&y<1.585&&z<.152&&an<.218&&an>.055)color=colors[1]
   if(i===1&&z<-.005&&an<.23&&y<1.472){uv[j*2]=.5-x/.54;uv[j*2+1]=(y-1.10)/.46}
   if(i===3&&y>1.09)color=colors[1]
   if(i===3&&y<.93&&y>.49)color=colors[2]
   if(i===3&&y<.2)color='#e7e4dc'
   if(i===0&&y>1.1&&y<1.43&&an<.218)color=colors[1]
   if(i===0&&y>.73&&y<1.1&&an<.23)color=colors[2]
   if(i===0&&y>.15&&y<.38&&an<.29)color='#f4ecdf'
   if(i===0&&y>.45&&y<.76&&an<.27&&style<2)color=style?'#22232d':'#e5e3d6'
   if(i===0&&y>.72&&y<.85&&an<.265)color=colors[2]
   if(i===0&&y>.22&&y<.398&&an<.29)color=colors[0]
   if(i===1&&style<2)color=colors[1]
   if(i===2&&an>.22)color=colors[2]
   if(i===4&&y<.02)color=colors[3]
   if(i===5&&style===0&&y>1.797){
     let f=1+(y-1.797)*2.1
     p.setXYZ(j,x*f,y+.024*r(),(z-.038)*f+.038)
   }
   const col=new T.Color(color);col.toArray(rgb,j*3)
  }
  // Cull covered cloth polygons of the old painted jersey inside the new garment.
  if(style<2&&g.index&&(i===1||i===0)){
   const old=g.index.array,idx=[]
   for(let j=0;j<old.length;j+=3){
     const u=old[j],v=old[j+1],w=old[j+2]
     const ax=Math.abs((p.getX(u)+p.getX(v)+p.getX(w))/3),height=(p.getY(u)+p.getY(v)+p.getY(w))/3
     if(height>1.135&&height<1.49&&ax<.185)continue
     idx.push(u,v,w)
   }
   g.setIndex(idx)
  }
  g.setAttribute('color',new T.BufferAttribute(rgb,3))
  if(i===1)g.setAttribute('uv',new T.BufferAttribute(uv,2))
  o.material=std('#ffffff',{vertexColors:true,map:i===1&&style>=2?jersey:null,roughness:i===0?.49:.76})
  materials.push(o.material)
 })
 const b=bones
 rig.updateMatrixWorld(true)
 const rest=Object.values(b).map(k=>[k,k.position.clone(),k.quaternion.clone()])
 const pose=(mode,dr=1)=>{
  for(let [k,x,q] of rest){k.position.copy(x);k.quaternion.copy(q)}
  rig.updateMatrixWorld(true)
  let sit=mode===2,stand=mode===3
  const pivot=b.pelvis
  pivot.position.copy(pivot.parent.worldToLocal(V(0,sit?.535:stand?1:.815,sit?-.048:-.035)))
  pivot.updateWorldMatrix(true,true)
  const lean=sit?.31:stand?.035:.58
  aim(b.spine_01,b.spine_02,pos(b.spine_01).add(V(0,1,lean)))
  aim(b.neck_01,b.head,pos(b.neck_01).add(V(0,1,.1)))
  for(const s of [-1,1]){
   const k=s===1?'_l':'_r'
   const x=s*(sit?.26:stand?.19:mode?.44:.413),z=sit?.43:stand?.02:s*(mode?.074:-.078)
   const f=b['foot'+k]
   chain(b['thigh'+k],b['calf'+k],f,V(x,.079,z),V(s*.84,.55,.81))
   aim(f,b['ball'+k],pos(f).add(V(.048*s,-.067,.142)))
   const wrist=sit?V(s*.16,.69,.59):stand?V(s*.31,.965,.13):mode?V(s*.604,.924,.383):s===1?V(.565,.825+dr*.157,.48):V(-.49,.946,.44)
   const hand=b['hand'+k]
   chain(b['upperarm'+k],b['lowerarm'+k],hand,wrist,V(s*.83,.69,-.32))
   if(s===-1)aim(hand,b.middle_01_r,pos(hand).add(V(-.033,-.074,.12)))
   else{
    const q=hand.getWorldQuaternion(new T.Quaternion())
    const dir=up.clone().applyQuaternion(q)
    q.premultiply(new T.Quaternion().setFromUnitVectors(dir,V(.038,-.086,.1).normalize()))
    hand.quaternion.copy(hand.parent.getWorldQuaternion(new T.Quaternion()).invert().multiply(q))
   }
  }
  rig.updateMatrixWorld(true)
 }
 pose(style)
 if(style<2)uniform(rig,b,colors,num,r)
 if(style===0){
  const grp=group(rig);grp.position.copy(pos(b.head));grp.position.y+=.045;grp.position.z-=.026
  const band=mesh(grp,new T.CylinderGeometry(.096,.096,.033,24),std('#fff0d9'))
  band.scale.z=1.09
  const cap=mesh(grp,new T.IcosahedronGeometry(.103,2),std('#201719'));cap.position.y=.044;cap.scale.set(1.05,.84,1.04)
  const attr=cap.geometry.attributes.position
  for(let j=0;j<attr.count;j++){let v=V().fromBufferAttribute(attr,j);v.multiplyScalar(1+Math.sin(v.x*90)*Math.cos(v.z*130)*.092);attr.setXYZ(j,v.x,v.y,v.z)}
 }
 return {rig,b,pose}
}
function simplify(g){
 // Quantise by anatomical region to retain face, fingers, and shoe silhouettes.
 const xyz=[],col=[],idx=[],cells=new Map(),index=[],p=g.attributes.position,c=g.attributes.color
 for(let i=0;i<p.count;i++){
   let x=p.getX(i),y=p.getY(i),z=p.getZ(i),k=y>1.54?28:15
   const key=[Math.round(x*k),Math.round(y*k),Math.round(z*k)].join('/')
   if(!cells.has(key)){cells.set(key,xyz.length/3);xyz.push(x,y,z);col.push(c.getX(i),c.getY(i),c.getZ(i))}
   idx.push(cells.get(key))
 }
 const a=g.index.array
 for(let i=0;i<a.length;i+=3){
  let j=idx[a[i]],k=idx[a[i+1]],l=idx[a[i+2]]
  if(j!==k&&k!==l&&j!==l)index.push(j,k,l)
 }
 const out=new T.BufferGeometry()
 out.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
 out.setAttribute('color',new T.Float32BufferAttribute(col,3))
 out.setIndex(index);out.computeVertexNormals();return out
}
function bake(rig){
 const parts=[]
 rig.updateMatrixWorld(true)
 rig.traverse(m=>{
  if(!m.isSkinnedMesh)return
  m.skeleton.update()
  let g=m.geometry.clone()
  for(let j of Object.keys(g.attributes))if(!['position','normal','color'].includes(j))g.deleteAttribute(j)
  const p=g.attributes.position
  for(let i=0;i<p.count;i++){
   const v=m.getVertexPosition(i,V()).applyMatrix4(m.matrixWorld)
   p.setXYZ(i,v.x,v.y,v.z)
   if(m.material.map)g.attributes.color.setXYZ(i,.39,.37,.31)
  }
  g.computeVertexNormals();parts.push(g)
 })
 const geo=mergeGeometries(parts)
 for(let p of parts)p.dispose()
 return simplify(geo)
}
export async function characters(env,{spectatorsOnly=false}={}){
 const model=await glb('model'),actors=group(env.scene);actors.name='Framing samples'
 const white=['#935336','#ffedd3','#e6ded2','#18263c','#ffead6','#22161a']
 const dark=['#80412b','#20212d','#24212a','#ff6925','#f5eee4','#201417']
 const def=['#bb7754','#f2e9db','#902534','#171522','#eee6dc','#221b1d']
 const a=spectatorsOnly?null:prepare(model,'23',env.id===1||env.id===2?white:dark,0)
 const b=spectatorsOnly?null:prepare(model,'08',env.id===1||env.id===2?dark:def,1)
 const hero=group(actors),defender=group(actors);if(!spectatorsOnly){hero.add(a.rig);defender.add(b.rig)}
 // Spectator skinning is baked once, then grouped into two static instanced draws.
 const crowd=group(env.root),rnd=random(53),poses=[]
 env.street.updateCrowd=time=>{
  for(const [inst,i,o,phase,seat] of poses){
    const lean=.025*Math.sin(time*1.32+phase)+.013*Math.sin(time*.68+phase*3)
    o.rotation.x=lean;o.position.y=seat+.45*(1-Math.cos(lean))
    o.updateMatrix();inst.setMatrixAt(i,o.matrix);inst.instanceMatrix.needsUpdate=true
  }
 }
 for(let mode of [2,3]){
  let extra=prepare(model,'',dark,mode),geo=bake(extra.rig),where=[]
  const material=std('white',{vertexColors:true,roughness:.82})
  let spots=mode===2?[-7.91,-6.8,-3.15,-2.14,1.76,2.88,6.42,7.35]:[-1.02,4.51]
  for(let side of [-1,1])for(let x of spots){
   if(env.id===0&&side*x<0&&Math.abs(x)>4&&mode===3)continue
   if(env.id===1&&side<0&&Math.abs(x)<4)continue
   if(env.id===1&&mode===3)continue
   if(env.id===3&&mode===3&&side<0)continue
   if(env.id===3&&side<0&&Math.abs(x)>5)continue
   let y=0,z=6.27
   if(env.id===1&&side>0&&Math.abs(x)<4){y=.62;z=6.69}
   if(env.id===3&&side<0)z=6.47
   where.push([x,y,z*side,side===1?PI:0])
  }
  if(!where.length)continue
  let inst=new T.InstancedMesh(geo,material,where.length),o=new T.Object3D()
  where.forEach(([x,y,z,ang],i)=>{
    o.position.set(x,y,z);o.rotation.order='YXZ';o.rotation.y=ang+(rnd()-.5)*.58
    o.scale.set(.89+rnd()*.15,.9+rnd()*.13,.96);o.updateMatrix()
    inst.setMatrixAt(i,o.matrix);inst.setColorAt(i,new T.Color(['#fddaca','#c7d7e8','#ffe8d2','#ebae93','#cccfb1','#ffffff'][i%6]))
    if(mode===2&&i%3!==0)poses.push([inst,i,o.clone(),i*2.39,y])
  })
  inst.castShadow=true;crowd.add(inst)
 }
 if(spectatorsOnly){actors.removeFromParent();return {crowd}}
 const shade=canvas(128,128,g=>{let k=g.createRadialGradient(64,64,0,64,64,64);k.addColorStop(0,'rgba(9,5,12,.87)');k.addColorStop(1,'rgba(9,5,12,0)');g.fillStyle=k;g.fillRect(0,0,128,128)})
 for(const player of [hero,defender]){
  let m=flat('white',{map:shade,transparent:true,depthWrite:false})
  for(const x of [-.421,.421])face(player,x,.012,.06,.47,.68,m).rotation.x=-PI/2
  face(player,0,.009,0,1.99,.89,m).rotation.x=-PI/2
 }
 const ball=mesh(actors,new T.SphereGeometry(.12,36,22),std('#de5c1e',{roughness:.65}))
 const rubber=std('#231516')
 for(let i=0;i<4;i++){const seam=mesh(ball,new T.TorusGeometry(.1195,.0029,5,48),rubber);seam.rotation.y=i*PI/4}
 mesh(ball,new T.TorusGeometry(.1194,.0028,5,48),rubber).rotation.x=PI/2
 const below=face(actors,0,.009,0,.43,.43,flat('white',{map:shade,transparent:true,depthWrite:false}));below.rotation.x=-PI/2
 return {hero,defender,ball,actors,below,hand:()=>a.b.hand_l.getWorldPosition(V()),place(p,d,sgn){
  hero.position.fromArray(p);defender.position.fromArray(d)
  hero.rotation.y=sgn*PI/2;defender.rotation.y=-sgn*PI/2
  hero.updateMatrixWorld(true)
 }}
}

