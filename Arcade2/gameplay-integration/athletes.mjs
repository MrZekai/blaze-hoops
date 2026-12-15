import {Three as T} from 'runtime/binding.mjs'
import {glb,mesh,V,canvas,random,std,flat,group,kit,PI,TAU} from 'runtime/kit.mjs'
import {clone} from 'runtime/skin.mjs'
import {frame,clamp} from '../g1r/world.mjs'
const {face}=kit()
const pos=b=>b.getWorldPosition(V()),sat=x=>clamp(x,0,1)
function align(b,dir,target){
 const q=b.getWorldQuaternion(new T.Quaternion())
 q.premultiply(new T.Quaternion().setFromUnitVectors(dir.normalize(),target.normalize()))
 b.quaternion.copy(b.parent.getWorldQuaternion(new T.Quaternion()).invert().multiply(q))
 b.updateWorldMatrix(true,true)
}
function aim(b,child,v){align(b,pos(child).sub(pos(b)),v)}
function ik(a,b,c,end,pole){
 const start=pos(a),l=pos(b).distanceTo(start),r=pos(c).distanceTo(pos(b))
 const u=end.clone().sub(start),d=clamp(u.length(),Math.abs(l-r)+.001,(l+r)*.999)
 u.normalize()
 const k=(l*l-r*r+d*d)/(2*d),v=pole.sub(start)
 v.addScaledVector(u,-u.dot(v)).normalize()
 aim(a,b,u.multiplyScalar(k).addScaledVector(v,Math.sqrt(Math.max(0,l*l-k*k))))
 aim(b,c,end.clone().sub(pos(b)))
}
// Curved rails on both sides of the jersey move with the shoulders and hips.
// Cloth is constructed once, then fitted to the live skeleton at each pose.
function garment(root,sections,texture){
 const g=new T.BufferGeometry(),idx=[],uv=[],n=36
 const xyz=new T.BufferAttribute(new Float32Array((n+1)*sections.length*3),3)
 for(let j=0;j<sections.length;j++)for(let i=0;i<=n;i++){
  uv.push(i/n,sections[j][0])
  const k=j*(n+1)+i
  if(j&&i<n)idx.push(k-n-1,k-n,k,k-n,k+1,k)
 }
 g.setIndex(idx);g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setAttribute('position',xyz)
 const m=mesh(root,g,std('white',{map:texture,roughness:.79,side:T.DoubleSide}))
 m.frustumCulled=false;m.castShadow=m.receiveShadow=true
 return (low,high)=>{
  const up=high.clone().sub(low).normalize(),side=V().crossVectors(up,V(0,0,1)).normalize(),front=V().crossVectors(side,up)
  for(const [j,[t,rx,rz]] of sections.entries()){
   const c=low.clone().lerp(high,t)
   for(let i=0;i<=n;i++){
    const a=TAU*(i/n-.5),f=1+.016*Math.cos(11*a+j*.61)+.011*Math.sin(16*a-j*.48)
    const p=c.clone().addScaledVector(side,-Math.sin(a)*rx*f).addScaledVector(front,-Math.cos(a)*rz*f)
    if(t===1&&sections.length>6)p.y-=.036*Math.sin(a)**6+.016*Math.cos(a)**6
    xyz.setXYZ(j*(n+1)+i,p.x,p.y,p.z)
   }
  }
  xyz.needsUpdate=true;g.computeVertexNormals()
 }
}
function fabric(base,trim,num){
 return canvas(1024,512,(g,w,h)=>{
  const r=random(327);g.fillStyle=base;g.fillRect(0,0,w,h)
  for(let i=0;i<19000;i++){g.fillStyle='rgba(190,182,156,'+r()*.14+')';g.fillRect(r()*w,r()*h,2,2)}
  g.fillStyle=trim;g.fillRect(0,h-19,w,10);g.fillRect(0,h-28,w,3)
  for(const x of [256,768]){
   g.fillRect(x-14,0,24,h);g.fillRect(x+16,0,5,h)
  }
  if(!num)return
  g.fillRect(0,0,w,13)
  g.textAlign='center'
  for(const x of [0,512,1024]){
   g.font='900 30px Arial';g.fillText('B L A Z E',x,148)
   g.font='italic 1000 209px Arial';g.lineWidth=7;g.strokeStyle='#ffebca';g.strokeText(num,x,337,208);g.fillText(num,x,337,208)
  }
 })
}
const jersey=[[0,.205,.168],[.09,.209,.169],[.27,.19,.156],[.44,.201,.166],[.61,.215,.177],[.79,.235,.17],[.91,.236,.145],[.97,.201,.113],[1,.065,.060]]
const shorts=[[0,.125,.137],[.13,.13,.146],[.46,.146,.159],[.78,.147,.162],[1,.118,.145]]
function shoes(root,home){
 const base='#fff3df',sole='#25232a',trim=home?'#ff7335':'#922039'
 const paint=canvas(512,256,(g,w,h)=>{
  g.fillStyle=base;g.fillRect(0,0,w,h)
  g.fillStyle=sole;g.fillRect(0,202,w,54);g.fillRect(0,22,w,25)
  g.fillStyle=trim;g.fillRect(0,132,w,39);g.fillRect(0,186,w,12)
  g.fillStyle=sole;g.fillRect(225,53,62,107)
  g.fillStyle=base
  for(let i=0;i<5;i++)g.fillRect(227,64+i*19,58,8)
 })
 const sockPaint=canvas(128,128,(g,w,h)=>{
  g.fillStyle=home?'#f5ecde':'#252333';g.fillRect(0,0,w,h)
  g.fillStyle=trim;g.fillRect(0,12,w,6);g.fillRect(0,22,w,3)
 })
 const socks=garment(root,[[0,.047,.048],[.28,.051,.056],[.94,.057,.063],[1,.058,.061]],sockPaint)
 const shoe=group(root),soleGeo=new T.BufferGeometry(),pts=[],idx=[],uv=[]
 const profile=[[-.081,.059,.014,.025],[-.077,.063,.078,.026],[-.07,.06,.12,.011],[-.043,.027,.077,.064],[-.019,.044,.081,.052],[.012,.03,.075,.042],[.054,.003,.065,.011],[.082,-.006,.052,.006]]
 const sides=32
 for(const [j,[y,z,rx,extension]] of profile.entries())for(let i=0;i<=sides;i++){
  const a=TAU*(i/sides-.5),f=-Math.cos(a),round=t=>Math.sign(t)*Math.pow(Math.abs(t),.79)
  pts.push(round(Math.sin(a))*rx,y,z+round(f)*(.092+extension))
  uv.push(i/sides,j/(profile.length-1))
  const k=j*(sides+1)+i
  if(j&&i<sides)idx.push(k-sides-1,k-sides,k,k-sides,k+1,k)
 }
 soleGeo.setAttribute('position',new T.Float32BufferAttribute(pts,3));soleGeo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
 soleGeo.setIndex(idx);soleGeo.computeVertexNormals()
 const upper=mesh(shoe,soleGeo,std('white',{map:paint,side:T.DoubleSide,roughness:.65}))
 upper.castShadow=true
 return {mat:upper.material,fit(ankle,knee,s,air){
  socks(ankle.clone().lerp(knee,.02),ankle.clone().lerp(knee,.45))
  shoe.position.copy(ankle);shoe.rotation.order='YXZ';shoe.rotation.y=s*.25;shoe.rotation.x=air*.5
 }}
}
function athlete(model,scene,home,shade){
 const root=group(scene),rig=clone(model.scene),bones={},materials=[],r=random(13)
 root.add(rig);rig.updateMatrixWorld(true)
 const boots=[shoes(root,home),shoes(root,home)]
 materials.push(...boots.map(x=>x.mat))
 const skin=home?'#8a472f':'#b07551',dark='#151621',cream='#faebd8'
 rig.traverse(o=>{
  if(o.isBone)bones[o.name]=o
  if(!o.isSkinnedMesh)return
  o.frustumCulled=false;o.castShadow=o.receiveShadow=true
  const i=['Skin','Jersey teal','Shorts ink','Cream trim','Sneakers','Hair'].indexOf(o.material.name)
  const g=o.geometry=o.geometry.clone(),p=g.attributes.position
  if(i===1||i===2||i===3||i===4){o.visible=false;return}
  const colors=[]
  for(let j=0;j<p.count;j++){
   let x=p.getX(j),y=p.getY(j),z=p.getZ(j)
   let col=skin
   if(i===0){
    if(y<.37)col=home?'#f0e2d5':'#26202a'
    if(y>=.37&&y<.72)col=home?'#dfdbce':'#211f27'
    if(y>1.17&&y<1.53&&Math.abs(x)>.21)x*=1.025
    if(y>1.54&&y<1.64&&z>.078&&!home)col='#3c261f'
   }
   if(i===5){
    col=home?'#21171a':'#2b1c16'
    if(home&&y>1.765){
     const f=1.13+(y-1.765)*1.57
     x*=f;z=(z-.048)*f+.048;y+=r()*.032
    }
   }
   p.setXYZ(j,x,y,z);colors.push(...new T.Color(col).toArray())
  }
  if(i===0){
   const indices=[],old=g.index.array
   for(let j=0;j<old.length;j+=3){
    const tri=old.slice(j,j+3),x=tri.reduce((s,n)=>s+Math.abs(p.getX(n)),0)/3,y=tri.reduce((s,n)=>s+p.getY(n),0)/3
    if(y>.805&&y<1.472&&x<.179)continue
    indices.push(...tri)
   }
   g.setIndex(indices)
  }
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  o.material=std('white',{vertexColors:true,roughness:i===0?.52:.81})
 })
 const b=bones,headband=mesh(root,new T.CylinderGeometry(.092,.096,.033,32),std(cream),0,1.768,.049)
 headband.scale.set(1.11,1,1.26);headband.visible=home
 b.head.attach(headband)
 if(home){
  const hair=mesh(root,new T.IcosahedronGeometry(.106,2),std('#201719'),0,1.827,.045)
  hair.scale.set(1.05,.8,1.16)
  const p=hair.geometry.attributes.position
  for(let j=0;j<p.count;j++){
   const v=V().fromBufferAttribute(p,j)
   v.multiplyScalar(1+Math.sin(v.x*115)*Math.cos(v.z*125)*.099)
   p.setXYZ(j,v.x,v.y,v.z)
  }
  b.head.attach(hair)
 }
 const cloth=group(root),vest=canvas(1024,512,()=>{}),short=canvas(1024,512,()=>{})
 function equip(items=[],number=home?'23':'08'){
  const base=home?(items.includes('Jersey-Ocean')?'#124669':items.includes('Jersey-Ember')?'#ad321c':dark):cream
  const trim=home?'#ff712e':'#26232d'
  headband.material.color.set(items.includes('Headband-Blaze')?'#fa5921':cream)
  for(const m of materials)m.color.set(items.includes('Shoes-Classic')?'#ff8a45':'white')
  for(const [to,from] of [[vest,fabric(base,trim,number)],[short,fabric(home?base:'#90283c',trim)]]){
   to.image.getContext('2d').drawImage(from.image,0,0);to.needsUpdate=true;from.dispose()
  }
 }
 equip()
 const top=garment(cloth,jersey,vest),legs=[garment(cloth,shorts,short),garment(cloth,shorts,short)]
 const rests=Object.values(b).map(k=>[k,k.position.clone(),k.quaternion.clone()])
 const mixer=new T.AnimationMixer(rig)
 const clips=model.animations.map(c=>mixer.clipAction(c).play())
 const mat=flat('white',{map:shade,transparent:true,depthWrite:false})
 const shadow=face(root,0,.012,0,1.79,.87,mat);shadow.rotation.x=-PI/2
 const feet=[-1,1].map(()=>{let o=face(root,0,.014,0,.46,.58,mat);o.rotation.x=-PI/2;return o})
 const waist=garment(cloth,[[0,.115,.118],[.23,.192,.15],[.66,.214,.164],[1,.181,.143]],short)
 function animate(a,game){
  const own=a===game.owner&&!game.shot&&!game.dead
  const act=a.act,t=act?.t||0,kind=act?.kind,shoot=kind==='shot',finish=kind==='lay'||kind==='dunk'
  const speed=sat(Math.hypot(a.vx,a.vz)/4.7),gather=act?.gather,air=a.jump
  const fwd=a.fx*a.vx+a.fz*a.vz,across=a.fz*a.vx-a.fx*a.vz
  const local=p=>V((p[0]-a.x)*a.fz-(p[2]-a.z)*a.fx,p[1],(p[0]-a.x)*a.fx+(p[2]-a.z)*a.fz)
  root.position.set(0,0,0);root.rotation.y=0
  for(const [bone,x,q] of rests){bone.position.copy(x);bone.quaternion.copy(q)}
  // Sample the original P01 shoulder girdle, trunk, hand and jump poses.
  // IK then resolves live floor and ball locations in the actor frame.
  for(const [i,c] of clips.entries())c.enabled=i===0?shoot:finish
  if(gather){
   const phase=shoot?(act.released?.46+(t-act.apex)*1.23:Math.min(.44,t*.94)):t*1.14
   mixer.setTime(Math.min(phase,shoot?1.088:1.28))
  }
  const stride=TAU*a.walk,up=sat(air*3.4),dip=gather?.115*Math.sin(PI*sat(t/.20)):0
  const landing=gather?.10*Math.sin(PI*sat((t-(shoot?.84:.936))/.17)):0
  const y=.806+.073*speed+.104*up+(finish?.084*up:0)+.019*Math.sin(game.time*4)+.036*Math.sin(stride*2)*speed+air-dip-landing
  const tilt=.49-.36*up+(a.cross>0?.19:0)+.105*speed
  rig.updateMatrixWorld(true)
  b.pelvis.position.copy(b.pelvis.parent.worldToLocal(V(.035*Math.cos(stride)*speed,y,-.044)))
  b.pelvis.updateWorldMatrix(true,true)
  aim(b.spine_01,b.spine_02,V(across*.036,1,tilt))
  aim(b.neck_01,b.head,V(0,1,.045))
  const hip=pos(b.pelvis),neck=pos(b.neck_01)
  top(hip.clone().add(V(0,.034,-.006)),neck.clone().add(V(0,.02,.009)))
  waist(hip.clone().add(V(0,-.116,0)),hip.clone().add(V(0,.118,0)))
  const ball=local(game.ball.p)
  for(const [i,s] of [-1,1].entries()){
   const k=s===1?'_l':'_r'
   const thigh=b['thigh'+k],calf=b['calf'+k],foot=b['foot'+k]
   const phase=stride+i*PI,travel=Math.sin(phase),lift=Math.max(0,-Math.cos(phase))
   const step=V(s*(.384-speed*.182)+travel*across*.086,.088+speed*lift*.195,s*.084+travel*fwd*.094)
   if(air>0){
    const source=pos(foot)
    step.x=step.x*(1-up)+s*.19*up;step.y+=air;step.z*=1-up
    if(gather){step.y+=sat((source.y-air)*1.25)*up*.28;step.z+=clamp(source.z,-.37,.32)*up}
    else step.z-=up*.15
   }
   ik(thigh,calf,foot,step,V(s*.61,.53+air,.9))
   aim(foot,b['ball'+k],V(.046*s,-.067-.11*up,.144))
   const ankle=pos(foot);feet[i].position.set(ankle.x,.014,ankle.z+.055)
   boots[i].fit(ankle,pos(calf),s,up)
   const thighRoot=pos(thigh)
   legs[i](thighRoot.clone().lerp(pos(calf),.68),thighRoot.clone().lerp(hip,.41).add(V(0,.062,.015)))
   let goal=V(s*(.624-.22*speed),.956+air+.2*speed,.35+Math.sin(phase)*.31*speed)
   const palm=V(.07*s,-.11,.1),hand=b['hand'+k]
   if(gather){
    if(!act.released){
     const reach=Math.min(1,t/.17)
     goal.lerp(ball.clone().add(V(s*.135,-.034,-.09)),reach)
     palm.set(-s*.104,.027,.077)
     if(finish&&t>.25&&s===1&&!act.twoHands)goal.set(.52,1.1+air,.23)
     if(finish&&(s===-1||act.twoHands)){
      goal.copy(ball).add(V(s*(act.twoHands?.12:.04),-.116,-.113))
      palm.set(-s*.055,.095,.102)
     }
    }else{
     const linger=sat(1-(t-act.apex-.14)/.27)
     let end=V(s*.28,2.035+air,.431)
     if(kind==='dunk'&&(s===-1||act.twoHands)){
      end=local(frame(game.court.h[a.i]).center).add(V(s*(act.twoHands?.129:.047),.048,act.twoHands?-.195:-.233))
      palm.set(.03,-.061,.12)
     }else if(finish&&s===1)end.set(.58,1.05+air,-.09)
     else palm.set(0,-.115,.071)
     goal.lerp(end,linger)
    }
   }else if(kind==='block'||kind==='board'){
    goal.lerp(local(game.reach(a)).add(V(s*.095,-.074,-.028)),sat(t/.12)*sat((.75-t)/.18))
    palm.set(0,.135,.064)
   }else if(kind==='steal'){
    if(s===Math.sign(ball.x||1))goal.lerp(local(game.reach(a)),Math.sin(PI*sat(t/.39)))
   }else if(own&&s===Math.sign(ball.x||a.side)){
    goal=V(ball.x+s*.069,.683+ball.y*.38,ball.z-.080)
    palm.set(-s*.04,-.075,.111)
   }
   const elbow=V(s*.77,.78+air,-.31)
   if(gather&&t>.22)elbow.set(s*.48,1.28+air,.78)
   ik(b['upperarm'+k],b['lowerarm'+k],hand,goal,elbow)
   if(s===-1)aim(hand,b.middle_01_r,palm)
   else align(hand,V(0,1,0).applyQuaternion(hand.getWorldQuaternion(new T.Quaternion())),palm)
   if(s===-1&&act?.grip&&t<.732){
    for(const finger of ['index','middle','ring','pinky'])for(const j of [1,2,3]){
     const bone=b[finger+'_0'+j+'_r']
     bone?.rotateX(-.72)
    }
   }
  }
  mat.opacity=1-up*.6
  root.position.set(a.x,0,a.z);root.rotation.y=Math.atan2(a.fx,a.fz)
  root.updateMatrixWorld(true)
 }
 return {root,equip,animate}
}
export async function athletes(scene){
 const model=await glb('model')
 const shade=canvas(96,96,g=>{const f=g.createRadialGradient(48,48,0,48,48,48);f.addColorStop(0,'rgba(8,5,14,.91)');f.addColorStop(1,'rgba(8,5,14,0)');g.fillStyle=f;g.fillRect(0,0,96,96)})
 const players=[athlete(model,scene,true,shade),athlete(model,scene,false,shade)]
 const leather=canvas(768,384,(g,w,h)=>{
  const r=random(55);g.fillStyle='#df5d18';g.fillRect(0,0,w,h)
  for(let j=0;j<16000;j++){g.fillStyle=r()<.5?'#b54614':'#f87128';g.fillRect(r()*w,r()*h,2,2)}
  g.fillStyle='#401f13';g.font='italic 900 29px Arial';g.fillText('BLAZE',294,189)
 })
 const ball=mesh(scene,new T.SphereGeometry(.12,40,28),std('white',{map:leather,roughness:.62}))
 ball.castShadow=true
 for(let i=0;i<4;i++){
  const pts=Array.from({length:80},(_,j)=>{
   const a=j*TAU/80
   const v=i<2?V(Math.cos(a),Math.sin(a),0):V(Math.cos(a),Math.sin(a),(i===2?-1:1)*(.57+.36*Math.cos(2*a)))
   if(i===0)v.applyAxisAngle(V(1,0,0),PI/2)
   return v.normalize().multiplyScalar(.1194)
  })
  mesh(ball,new T.TubeGeometry(new T.CatmullRomCurve3(pts,true),80,.0026,5,true),std('#201718'))
 }
 const under=face(scene,0,.018,0,.43,.43,flat('white',{map:shade,transparent:true,depthWrite:false}))
 under.rotation.x=-PI/2
 return {players,update(game){
  game.players.forEach((a,i)=>players[i].animate(a,game))
  ball.position.fromArray(game.ball.p);ball.quaternion.fromArray(game.ball.q)
  under.position.set(ball.position.x,.018,ball.position.z)
  under.material.opacity=clamp(1-ball.position.y*.24,.12,.85)
 }}
}

