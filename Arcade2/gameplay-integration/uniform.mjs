import {Three as T} from 'runtime/binding.mjs'
import {V,PI,TAU,canvas,mesh,group,std,random,kit,batch} from 'runtime/kit.mjs'
import {V4} from '../gameplay-systems/v4-config.mjs'
const {beam}=kit(),sat=x=>Math.min(1,Math.max(0,x)),pos=b=>b.getWorldPosition(V())
const ink='#141320',ivory='#fff1da',flame='#ff6524'
// Common bone lengths and reach. Silhouette changes stay in local bind space.
// Skin, haircut, beard density, jaw, upper arm girth, jersey, shorts, piping, lettering.
const roster={
 '23':['#925036','coils',.29,1,1.08,'#141520','#171622',flame,ivory],
 '08':['#b9724d','crop',.96,1.07,1.055,'#fff2dc','#941b34','#9b1734','#1d1922'],
 '11':['#623320','fade',.92,1.12,1.15,'#48647f','#192637','#a8f4e3','#fff4cc'],
 '02':['#8c4631','twists',.08,.94,.96,'#ffb224','#241930','#2d1935','#fff9da'],
 '35':['#d58e61','bun',.53,1.01,1.01,'#f5eede','#25386e','#194c8e','#bf3820'],
 '41':['#713923','shaved',1,1.13,1.17,'#296963','#163434','#eeb262','#fff5dc'],
 '17':['#a75b38','rows',.21,.97,1,'#eed0a6','#9b372b','#2d1f24','#9f271c'],
 '06':['#bd7e53','high',.48,1.04,1.04,'#674f90','#301941','#ffa338','#fff6d8']
}
function stripe(g,points,color,w){
 g.strokeStyle=color;g.lineWidth=w;g.beginPath()
 points.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y));g.stroke()
}
function fabric(tex,number,name,base,edge,type,txt){
 const g=tex.image.getContext('2d'),w=tex.image.width,h=tex.image.height,r=random(581)
 const grad=g.createLinearGradient(0,0,0,h);grad.addColorStop(0,base);grad.addColorStop(1,base==='#711226'?'#160a14':'#081222');g.fillStyle=grad;g.fillRect(0,0,w,h)
 const isTop=type==='top',hem=type==='waist'
 // Yarn, edge tape, small running stitches and dark piping on the side panels.
 for(let x=0;x<w;x+=5){
  const c=Math.sin(6*x/w*TAU+.6)*.04+.04
  g.fillStyle='rgba(6,7,17,'+c+')';g.fillRect(x,0,5,h)
  for(let y=0;y<h;y+=6){
   g.fillStyle='rgba(18,9,24,'+(.065+r()*.115)+')'
   g.fillRect(x+(y%12?0:2),y,2,3)
  }
 }
 for(const x of [256,768]){
  g.fillStyle='rgba(0,0,0,.24)';g.fillRect(x-48,0,96,h)
  for(let y=-30;y<h;y+=23)stripe(g,[[x-44,y-12],[x,y+8],[x+44,y-12]],'rgba(255,235,220,.125)',4)
  g.fillStyle=edge;g.fillRect(x-21,0,42,h)
  for(const s of [-1,1]){g.fillStyle=txt;g.fillRect(x+s*30,0,4,h);g.fillStyle='rgba(0,0,0,.31)';g.fillRect(x+s*19,0,2,h)}
 }
 g.fillStyle=edge;g.fillRect(0,h-24,w,16);g.fillStyle=txt;g.fillRect(0,h-34,w,4)
 if(hem){
  g.fillStyle='rgba(6,4,15,.34)';g.fillRect(0,0,w,88)
  for(let x=0;x<w;x+=4)g.fillRect(x,0,1,81)
 }else if(isTop){
  for(const x of [256,768]){
   g.fillStyle=base;g.fillRect(x-53,0,106,237)
   g.fillStyle=edge;g.fillRect(x-19,0,38,243)
   g.fillStyle=txt;g.fillRect(x-22,0,3,242);g.fillRect(x+19,0,3,242)
  }
  for(const x of [0,512,1024]){
   g.fillStyle=edge;g.fillRect(x-151,0,302,16)
   g.fillStyle=txt;g.fillRect(x-147,19,294,3)
  }
  for(const x of [0,512,1024]){
   g.save();g.translate(x,0);g.textAlign='center';g.fillStyle=txt
   const rear=x===512,label=rear?'':'BLAZE HOOPS'
   g.font='italic 1000 '+(rear?37:39)+'px Arial'
   g.fillText(label,0,161,222)
   g.font='italic 1000 '+(rear?209:165)+'px Arial'
   g.lineJoin='round';g.lineWidth=12;g.strokeStyle=txt;g.strokeText(number,0,rear?340:309,200)
   g.fillStyle=edge;g.fillText(number,0,rear?340:309,200)
   g.fillStyle='rgba(255,230,191,.47)';g.fillRect(-21,383,42,3)
   g.restore()
  }
  g.fillStyle=txt;g.fillRect(883,412,60,28);g.fillStyle=ink;g.font='900 16px Arial';g.fillText('BKLYN',886,432)
 }else{
  g.font='italic 1000 68px Arial';g.fillStyle=txt;g.fillText(number,835,h-70)
 }
 for(let x=0;x<w;x+=7){g.fillStyle='rgba(255,250,242,.5)';g.fillRect(x,h-9,3,1)}
 tex.needsUpdate=true
}
// V5.9 perf. The garments are still rebuilt from the bones every frame, but with the same floating point
// operations in the same order as before (so the buffers are bit-identical): scratch vectors instead of
// clones, the pose-independent trigonometry cached per vertex, and an allocation-free copy of
// BufferGeometry.computeVertexNormals() (same triangle order, same float32 accumulation).
const bigAxis=V(1,0,0)
function refreshNormals(g){
 const p=g.attributes.position.array,index=g.index.array
 let na=g.attributes.normal
 if(!na){na=new T.BufferAttribute(new Float32Array(p.length),3);g.setAttribute('normal',na)}
 const n=na.array
 n.fill(0)
 for(let t=0;t<index.length;t+=3){
  const a=index[t]*3,b=index[t+1]*3,c=index[t+2]*3
  const cbx=p[c]-p[b],cby=p[c+1]-p[b+1],cbz=p[c+2]-p[b+2],abx=p[a]-p[b],aby=p[a+1]-p[b+1],abz=p[a+2]-p[b+2]
  const x=cby*abz-cbz*aby,y=cbz*abx-cbx*abz,z=cbx*aby-cby*abx
  const ax=n[a],ay=n[a+1],az=n[a+2],bx=n[b],by=n[b+1],bz=n[b+2],cx=n[c],cy=n[c+1],cz=n[c+2]
  n[a]=ax+x;n[a+1]=ay+y;n[a+2]=az+z
  n[b]=bx+x;n[b+1]=by+y;n[b+2]=bz+z
  n[c]=cx+x;n[c+1]=cy+y;n[c+2]=cz+z
 }
 for(let i=0;i<n.length;i+=3){
  const x=n[i],y=n[i+1],z=n[i+2],k=1/(Math.sqrt(x*x+y*y+z*z)||1)
  n[i]=x*k;n[i+1]=y*k;n[i+2]=z*k
 }
 na.needsUpdate=true
}
// Front and back sewn together from the belt to each armpit and over
// each shoulder. The armholes track independent clavicle rotations.
function jersey(root,mat,b,mobile){
 const cols=mobile?28:40,rows=mobile?16:24,g=new T.BufferGeometry(),idx=[],uv=[]
 const xyz=new T.BufferAttribute(new Float32Array(2*(rows+1)*(cols+1)*3),3)
 mat.map.wrapS=T.RepeatWrapping
 for(const sign of [1,-1])for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){
  const k=uv.length/2
  uv.push((sign>0?1:.5)+(i/cols-.5)*.5*sign,j/rows)
  if(i<cols&&j){
   const a=k-cols-1
   if(sign>0)idx.push(a,a+1,k,a+1,k+1,k)
   else idx.push(a,k,a+1,a+1,k,k+1)
  }
 }
 g.setIndex(idx);g.setAttribute('position',xyz);g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
 const shirt=mesh(root,g,mat);shirt.frustumCulled=false;shirt.castShadow=shirt.receiveShadow=true
 const world=V(0,1,0),ease=x=>sat(x)**2*(3-2*sat(x))
 // Pose-independent part of every vertex, evaluated once with the original expressions.
 const nv=2*(rows+1)*(cols+1)
 const X=new Float64Array(nv),D=new Float64Array(nv),Y0=new Float64Array(nv),U=new Float64Array(nv),STRAP=new Float64Array(nv),C=new Float64Array(nv),C1=new Float64Array(nv),C2=new Float64Array(nv),K1=new Float64Array(nv),SIDE=new Uint8Array(nv)
 {
  let k=0
  for(const s of [1,-1])for(let j=0;j<=rows;j++){
   const t=j/rows,u=ease((t-.53)/.47),w=ease(t/.45)
   for(let i=0;i<=cols;i++){
    const r=2*i/cols-1,v=Math.abs(r),a=r*PI*.5,z=Math.cos(a)
    const fold=(.007*Math.sin(a*9+4*t)+.0035*Math.sin(18*a-6*t)+.003*Math.cos(23*a+8*t))*(.25+.75*(1-w))
    const ribs=(.17+.022*Math.sin(PI*sat(t/.26))+.05*ease((t-.22)/.39)+fold)
    const depth=.136+.017*Math.sin(PI*sat(t/.28))+.023*ease(t/.45)+fold
    let x=Math.sin(a)*ribs,d=z*depth*s+.014*w
    SIDE[k]=+(r>0);U[k]=u
    if(t>.53){
     const f=(t-.53)/.47,strap=ease((v-.12)/.52),arc=1-ease((f-.52)/.48)
     const opening=Math.sqrt(Math.max(0,1-(v/.55)**2))
     const topX=r*(.18-.015*v)
     x+=(topX-x)*u
     K1[k]=.014-.011*v-(s>0?.108:.062)*opening**1.65
     D[k]=d*(1-u)
     C[k]=s*(s>0?.145:.12)*opening
     C1[k]=s*(.061+.029*v)*Math.sin(f*PI)*ease((v-.1)/.9)
     C2[k]=s*(.026*arc+.012)*Math.sin(f*PI)*strap
     STRAP[k]=strap
    }else{D[k]=d;STRAP[k]=-1}
    X[k]=x;k++
   }
  }
 }
 const xyzArr=xyz.array
 const up=V(),spine=V(),front=V(),side=V(),belt=V(),tmp=V(),arm0=V(),arm1=V(),zAxis=V(),xAxis=V(),p=V(),vert=V()
 const RQ=[0,0],FQ=[0,0],armV=[arm0,arm1]
 return (hip,neck,hips)=>{
  up.copy(neck).sub(hip).normalize();b.clavicle_l.getWorldPosition(spine);b.clavicle_r.getWorldPosition(tmp);spine.sub(tmp).normalize()
  front.crossVectors(spine,up).normalize();side.crossVectors(up,front)
  belt.crossVectors(hips,world).normalize()
  b.upperarm_r.getWorldPosition(arm0).sub(neck);b.upperarm_l.getWorldPosition(arm1).sub(neck)
  for(let q=0;q<2;q++){RQ[q]=(armV[q].dot(up)+.108)*.91;FQ[q]=(armV[q].dot(front)-.009)*.79}
  let k=0
  for(let sn=0;sn<2;sn++)for(let j=0;j<=rows;j++){
   const t=j/rows,w=ease(t/.45)
   zAxis.copy(belt).lerp(front,w).normalize();xAxis.copy(hips).lerp(side,w).normalize()
   p.copy(hip).lerp(neck,.043+.972*t)
   for(let i=0;i<=cols;i++){
    let y=0,d=D[k]
    const strap=STRAP[k]
    if(strap>=0){
     const q=SIDE[k],u=U[k]
     const rise=RQ[q]*strap,forward=FQ[q]*strap
     y=(K1[k]+rise)*u
     d=d+(.01+forward+C[k])*u
     d+=C1[k]
     d+=C2[k]
    }
    vert.copy(p).addScaledVector(xAxis,X[k]).addScaledVector(zAxis,d).addScaledVector(up,y)
    xyzArr[3*k]=vert.x;xyzArr[3*k+1]=vert.y;xyzArr[3*k+2]=vert.z;k++
   }
  }
  xyz.needsUpdate=true;refreshNormals(g)
 }
}
// Both halves terminate on one common saddle seam. Across the groin the
// inseam hangs below the pelvis, while the outside panels climb to the belt.
function uniformShorts(root,map){
 const count=48,rows=12,g=new T.BufferGeometry(),idx=[],uv=[]
 const xyz=new T.BufferAttribute(new Float32Array(2*(rows+1)*(count+1)*3),3)
 for(let side=0;side<2;side++)for(let row=0;row<=rows;row++)for(let j=0;j<=count;j++){
  const k=side*(rows+1)*(count+1)+row*(count+1)+j
  const u=j/count
  uv.push(side*.5+u*.5,row/rows)
  if(row&&j<count){
   const a=k-count-1
   if(side)idx.push(a,k,k+1,a,k+1,a+1)
   else idx.push(a,k+1,k,a,a+1,k+1)
  }
 }
 g.setAttribute('position',xyz);g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(idx)
 const shorts=mesh(root,g,std('white',{map,side:T.DoubleSide,roughness:.82}))
 shorts.frustumCulled=false;shorts.castShadow=shorts.receiveShadow=true
 // Pose-independent factors per column / per column and row, evaluated once with the original expressions.
 const cols=count+1,COS=new Float64Array(cols),SPREAD=new Float64Array(cols),TZ=new Float64Array(cols),TY=new Float64Array(cols),ZM=new Float64Array(cols),ZL=new Float64Array(cols),LY=new Float64Array(cols)
 const TT=new Float64Array(rows+1),FU=new Float64Array(cols*(rows+1)),ZF=new Float64Array(cols*(rows+1))
 for(let k=0;k<=rows;k++)TT[k]=k/rows
 for(let j=0;j<=count;j++){
  const a=TAU*(j/count-.5),x=Math.cos(a),z=Math.sin(a)
  const w=Math.min(1,Math.abs(a)/(PI*.5)),outer=x>0
  COS[j]=x;SPREAD[j]=outer?Math.cos(w*PI*.5):0
  TZ[j]=z*.142-.001;TY[j]=.065-.205*Math.max(0,-x)**.78;ZM[j]=z*.133;ZL[j]=z*.12;LY[j]=.013*Math.max(0,x)**10
  for(let k=0;k<=rows;k++){
   const t=k/rows,f=t*t*(3-2*t),pleat=(.004*Math.sin(a*9+t*2)+.0023*Math.cos(a*17-t*2))*(1-f)
   const fullness=(.016*Math.sin(t*PI)+1.15*pleat)*(outer?1:.42)
   FU[j*(rows+1)+k]=fullness;ZF[j*(rows+1)+k]=z*fullness
  }
 }
 const arr=xyz.array
 const axis=V(),front=V(),side=V(),beltFront=V(),p=V(),tmp=V(),opening=V(),top=V(),centre=V(),low=V(),baseC=V(),UP=V(0,1,0)
 return (hip,lateral,i,thigh,knee)=>{
  const s=i?1:-1
  axis.copy(thigh).sub(knee).normalize()
  front.crossVectors(lateral,axis).normalize();side.crossVectors(axis,front)
  beltFront.crossVectors(lateral,UP).normalize()
  opening.copy(thigh).lerp(knee,.655).addScaledVector(front,.017)
  baseC.copy(thigh).lerp(knee,.29).addScaledVector(front,.023)
  const base=i*(rows+1)*cols
  for(let j=0;j<=count;j++){
   const x=COS[j],z=ZM[j]
   top.copy(hip).addScaledVector(lateral,s*SPREAD[j]*.179)
   top.addScaledVector(beltFront,TZ[j])
   top.y+=TY[j]
   centre.copy(baseC)
   centre.addScaledVector(side,s*x*.117).addScaledVector(front,z)
   low.copy(opening).addScaledVector(side,x*s*.113).addScaledVector(front,ZL[j])
   low.y+=LY[j]
   const sx=s*x
   for(let k=0;k<=rows;k++){
    const t=TT[k],fk=j*(rows+1)+k
    p.copy(low).lerp(centre,t).lerp(tmp.copy(centre).lerp(top,t),t)
    p.addScaledVector(side,sx*FU[fk]).addScaledVector(front,ZF[fk])
    const o=3*(base+k*cols+j)
    arr[o]=p.x;arr[o+1]=p.y;arr[o+2]=p.z
   }
  }
  if(i){xyz.needsUpdate=true;refreshNormals(g)}
 }
}
function wrap(root,rows,mat){
 const n=40,g=new T.BufferGeometry(),idx=[],uv=[],xyz=new T.BufferAttribute(new Float32Array((n+1)*rows.length*3),3)
 for(let j=0;j<rows.length;j++)for(let i=0;i<=n;i++){
  const k=j*(n+1)+i
  uv.push(i/n,rows[j][0]);if(j&&i<n)idx.push(k-n-1,k-n,k,k-n,k+1,k)
 }
 g.setIndex(idx);g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setAttribute('position',xyz)
 const o=mesh(root,g,mat)
 o.frustumCulled=false;o.castShadow=o.receiveShadow=true
 // Pose-independent ring offsets: side coefficient (x*rx*f) and front coefficient (z*rz*f).
 const SX=new Float64Array((n+1)*rows.length),SZ=new Float64Array((n+1)*rows.length)
 for(let j=0;j<rows.length;j++){
  const [t,rx,rz]=rows[j]
  for(let i=0;i<=n;i++){
   const r=TAU*(i/n-.5),x=-Math.sin(r),z=-Math.cos(r)
   const f=1+(.019*Math.cos(11*r+j*.42)+.012*Math.sin(16*r-j*.47)+.019*Math.sin(7*r+j*.64))
   SX[j*(n+1)+i]=x*rx*f;SZ[j*(n+1)+i]=z*rz*f
  }
 }
 const arr=xyz.array,up=V(),front=V(),side=V(),c=V(),v=V()
 const fit=(a,b,axis=bigAxis)=>{
  up.copy(b).sub(a).normalize();front.crossVectors(axis,up).normalize();side.crossVectors(up,front)
  for(let j=0;j<rows.length;j++){
   const t=rows[j][0]
   c.copy(a).lerp(b,t)
   for(let i=0;i<=n;i++){
    v.copy(c).addScaledVector(side,SX[j*(n+1)+i]).addScaledVector(front,SZ[j*(n+1)+i])
    const o=3*(j*(n+1)+i)
    arr[o]=v.x;arr[o+1]=v.y;arr[o+2]=v.z
   }
  }
  xyz.needsUpdate=true;refreshNormals(g)
 }
 fit.mesh=o
 return fit
}
function line(parent,pts,radius,mat){
 const curve=new T.CatmullRomCurve3(pts.map(p=>V(...p)))
 return mesh(parent,new T.TubeGeometry(curve,Math.max(6,pts.length*3),radius,6),mat)
}
function shoe(root){
 const groupS=group(root),panel=std('#2d2936',{roughness:.7}),sole=std('#181620'),leather=std(ivory,{roughness:.48}),edge=std(flame),laces=std('#ffeac8'),piping=std('#976955')
 const geo=new T.BufferGeometry(),pts=[],idx=[],uv=[],steps=40
 // Wider forefoot, wrapped toe cap, inset arch, foxing, leather and a high padded collar.
 const levels=[[-.083,.079,.049,.12,0],[-.081,.077,.068,.151,0],[-.073,.077,.074,.154,0],[-.067,.077,.076,.154,1],[-.05,.077,.076,.153,1],[-.046,.077,.074,.151,2],[-.041,.077,.073,.15,1],[-.025,.077,.072,.149,1],[-.014,.067,.07,.131,2],[.005,.047,.067,.111,1],[.036,.016,.063,.078,1],[.066,.002,.061,.063,0],[.077,.002,.062,.062,2],[.078,.002,.051,.056,0]]
 for(const [j,[y,z,rx,rz,id]] of levels.entries()){
  if(j)geo.addGroup(idx.length,6*steps,id)
  for(let i=0;i<=steps;i++){
   const a=TAU*(i/steps-.5),round=x=>Math.sign(x)*Math.abs(x)**.88,f=-round(Math.cos(a))
   pts.push(-round(Math.sin(a))*rx*(1+.11*f-.082*Math.cos(f*4+.65)),y+.018*Math.max(0,f)**4+.008*Math.max(0,-f)**2,z+f*rz)
   uv.push(i/steps,j/levels.length)
   const k=j*(steps+1)+i
   if(j&&i<steps)idx.push(k-steps-1,k-steps,k,k-steps,k+1,k)
  }
 }
 // The bottom is visible while jumping.
 const start=idx.length
 for(let i=1;i<steps;i++)idx.push(0,i+1,i)
 geo.addGroup(start,idx.length-start,0)
 geo.setAttribute('position',new T.Float32BufferAttribute(pts,3));geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
 geo.setIndex(idx);geo.computeVertexNormals()
 // V5.9 perf: three.js issues one draw per geometry group. The 14 level groups cycle over only 3 materials,
 // so regroup the very same triangles by material (3 draws instead of 14 per shoe). Normals above are
 // computed first, so the vertex data is untouched; only the index order changes.
 {
  const bin=[[],[],[]]
  for(const g of geo.groups)for(let i=g.start;i<g.start+g.count;i++)bin[g.materialIndex].push(idx[i])
  const sorted=[];geo.clearGroups()
  bin.forEach((list,id)=>{if(list.length){geo.addGroup(sorted.length,list.length,id);for(const v of list)sorted.push(v)}})
  geo.setIndex(sorted)
 }
 const upper=mesh(groupS,geo,[sole,leather,edge]);upper.castShadow=true
 const tongue=mesh(groupS,new T.SphereGeometry(1,16,10),sole,0,.032,.112)
 tongue.scale.set(.044,.022,.093);tongue.rotation.x=.495
 const patch=mesh(groupS,new T.SphereGeometry(1,16,8),edge,0,.076,.073)
 patch.scale.set(.028,.014,.009);patch.rotation.x=.47
 for(let j=0;j<12;j++){
  const z=-.047+j*.022,h=-.0825+.009*Math.max(0,(z-.123)/.081)**2,w=.051-.016*Math.max(0,(z-.142)/.07)
  line(groupS,[[-w,h,z],[0,h-.001,z+.011],[w,h,z]],.0023,panel)
 }
 line(groupS,[[-.06,-.017,.148],[-.04,.001,.192],[0,.008,.201],[.04,.001,.192],[.06,-.017,.148]],.0021,edge)
 for(const s of [-1,1]){
  line(groupS,[[s*.054,.044,-.006],[s*.063,.016,.03],[s*.065,-.007,.073],[s*.074,-.021,.131],[s*.071,-.02,.151]],.01,panel)
  line(groupS,[[s*.049,.03,-.038],[s*.063,.005,.008],[s*.067,-.017,.068],[s*.075,-.028,.116]],.0054,edge)
  line(groupS,[[s*.063,-.042,-.007],[s*.067,-.034,.058],[s*.083,-.044,.146],[s*.065,-.035,.188]],.0048,sole)
  for(let j=0;j<6;j++){
   const z=.087+j*.018,y=.068-j*.009
   const x=s*(.033+.0012*j)
   line(groupS,[[x,y-.01,z],[0,y+.01,z-.008],[-x,y,z-.018]],.0033,laces)
   beam(groupS,[x,y-.012,z],[x,y-.006,z],.0052,piping)
  }
 }
 batch(groupS,true)
 return {colors(base,trim,signature){leather.color.set(base);edge.color.set(trim);laces.color.set(signature?'#5affca':'#fff8df')},
  fit(p,s,air,yaw){groupS.position.copy(p);groupS.rotation.order='YXZ';groupS.rotation.y=yaw+s*.17;groupS.rotation.x=.52*air}}
}

// Preserve the continuous MPFB hands, forearms, face, neck and legs. Do the
// anatomical variations before skinning, including a wider jaw for the bigs.
function sculpt(body,look){
 const [skin,style,beard,jaw,girth]=look,g=body.geometry,p=g.attributes.position
 const base=new T.Color(skin),shadow=new T.Color('#291717'),hair=new T.Color('#201617')
 const colors=[],v=V(),arm=[V(.197,1.508,.019),V(.382,1.297,.021),V(.524,1.16,.223)]
 const idx=[]
 for(let i=0;i<g.index.count;i+=3){
  const tri=[g.index.getX(i),g.index.getX(i+1),g.index.getX(i+2)]
  const x=tri.reduce((a,j)=>a+Math.abs(p.getX(j)),0)/3,y=tri.reduce((a,j)=>a+p.getY(j),0)/3
  if(y<.18)continue
  idx.push(...tri)
 }
 g.setIndex(idx)
 for(let j=0;j<p.count;j++){
  const x=p.getX(j),y=p.getY(j),z=p.getZ(j),m=Math.abs(x),s=Math.sign(x)
  v.set(m,y,z)
  // Keep a continuous chest beneath the armholes, even at full extension.
  if(y>1.19&&y<1.585&&m<.231){
   const under=sat((1.585-y)/.135)*sat((.228-m)/.05)
   v.z=.025+(z-.025)*(1-.26*under)
   v.x*=1-.07*under
  }
  const c=base.clone()
  if(y>1.55&&m<.123){
   const f=sat((y-1.57)/.066)
   v.x*=1+.141*f+(jaw-1)*sat((1.779-y)*13)
   v.z+=(z-.052)*.098*f;v.y+=(y-1.73)*.073*f
   v.x*=1+.15*sat((1.68-y)/.066)
   const brow=Math.exp(-(((m-.032)/.027)**2+((y-1.761)/.012)**2))
   const chin=sat((1.672-y+sat((m-.019)*26)*.053)/.009)*sat((y-1.613)/.022)
   const mask=sat((z-.074+m*.51)/.013)*sat((z-.042)/.014)
   const sideburn=sat((m-.054)/.012)*sat((z-.058)/.018)*sat((.114-z)/.02)
   const fuzz=.96+.032*Math.cos(347*x+297*y)
   const fade=sat((y-(style==='shaved'?1.814:1.785)+.54*(.1-z))/.021)*sat((.152-z)/.04)
   c.multiplyScalar(.98-.54*brow*sat((z-.095)/.022))
   c.lerp(shadow,beard*.42*sat(chin*mask+sideburn)*fuzz)
   c.lerp(hair,fade*(style==='shaved'?.21:.96))
   if(y<1.667&&y>1.625&&z>.1)v.y-=beard*.009
   if(y>1.665&&y<1.685&&m<.026&&z>.149)c.lerp(new T.Color('#722c25'),.49)
  }else if(m>.15&&y>1.1&&y<1.61&&m<.543){
   const upper=v.distanceTo(arm[0])<.285,b=upper?arm[0]:arm[1],u=upper?arm[1]:arm[2]
   const axis=u.clone().sub(b),t=sat(v.clone().sub(b).dot(axis)/axis.lengthSq())
   const axisPoint=b.clone().lerp(u,t)
   const muscle=upper?1.06+.33*Math.sin(t*PI*1.47):.28+Math.sin(PI*Math.sqrt(t))*1.18
   v.sub(axisPoint).multiplyScalar(1+muscle*(girth-1+.213)*sat((m-.135)*16)).add(axisPoint)
   c.multiplyScalar(1-.12*Math.max(0,.3-t*2)-.08*Math.sin(PI*t))
  }else if(y<.953){
   const f=sat((.92-y)/.024)

   // Leave skin inside the hems. Taper around the leg axis so that a
   // tilted shin never exposes a triangle cut or punches through the sock.
   const cuff=sat((.349-y)/.072),hem=sat((y-.598)/.19)
   const thigh=sat((y-.536)/.477),shin=sat((.536-y)/.458)
   const xc=.157-.043*thigh+.051*shin,zc=.032-.037*thigh-.021*shin
   const scale=1.093+.154*Math.sin(PI*thigh)-.435*cuff-.522*hem
   v.x=xc+(m-xc)*scale;v.z=zc+(z-zc)*scale
   c.multiplyScalar(1-.54*sat((y-.644)/.107)-.18*cuff)
  }
  p.setXYZ(j,s*v.x,v.y,v.z);colors.push(c.r,c.g,c.b)
 }
 g.setAttribute('color',new T.Float32BufferAttribute(colors,3));p.needsUpdate=true
 g.computeVertexNormals()
}
function portrait(number,look,mobile){
 const [,style,beard]=look,r=random(133+Number(number)),head=new T.Group()
 const black=std('#171114',{roughness:.8}),white=std('#cdbbb0'),brown=std('#3e2017'),lip=std('#56261d'),hair=std(style==='bun'?'#341e16':'#21171a',{roughness:.86})
 const ball=new T.SphereGeometry(1,12,8),curl=new T.IcosahedronGeometry(1,mobile?0:1)
 function oval(m,x,y,z,w,h,d,geo=ball){
  const o=mesh(head,geo,m,x,y,z);o.scale.set(w,h,d);return o
 }
 for(const s of [-1,1]){
  const x=s*.039
  const eye=oval(white,x,1.761,.1434,.021,.0098,.0157);eye.rotation.y=s*.292
  oval(brown,x,1.761,.159,.0056,.0057,.0024)
  oval(black,x,1.761,.161,.0037,.0039,.0012)
  oval(white,x-.0018,1.763,.162,.00105,.00105,.0008)
  line(head,[[s*.022,1.761,.16],[s*.036,1.766,.161],[s*.055,1.763,.152]],.00125,black)
  line(head,[[s*.017,1.777,.169],[s*.036,1.78,.169],[s*.049,1.78,.162],[s*.06,1.777,.15]],.0024,hair)
  if(style==='rows'||style==='twists')oval(white,.102*s,1.708,.082,.004,.004,.004)
 }
 if(beard>.72){
  for(let i=0;i<203;i++){
   const x=(r()-.5)*.117,w=Math.abs(x)/.059,f=r()
   oval(hair,x,1.615+w*.029+f*.02,.149+.014*f-.045*w*w,.006,.008,.008,curl)
  }
 }
 if(style!=='shaved'){
  const high=style==='coils'||style==='high'||style==='twists',braid=style==='rows'||style==='bun'
  oval(black,0,1.833,.047,.098,high?.079:.064,.116)
  if(braid){
   for(let j=-5;j<=5;j++){
    const x=j*.017,rad=Math.sqrt(1-(x/.101)**2),points=[]
    for(let i=0;i<12;i++){
     const a=i/11*2.85+.22
     points.push([x*(1-i*.03)+.0025*Math.sin(i*3),1.814+Math.sin(a)*.095*rad,.054+Math.cos(a)*.133*rad])
    }
    line(head,points,.009,hair)
   }
   if(style==='rows')for(let j=-3;j<=3;j++)line(head,[[j*.018,1.82,-.066],[j*.018,1.78,-.079],[j*.018,1.74,-.064]],.008,hair)
   if(style==='bun')oval(hair,0,1.878,-.041,.062,.059,.067,curl)
  }else{
   for(let i=0;i<(high?762:516);i++){
    const a=TAU*r(),e=r(),f=Math.sqrt(1-e*e),k=high?.009+r()*.01:.006+r()*.007
    const x=Math.sin(a)*f*(high?.096:.09),y=1.82+e*(high?.091:.065),z=.052+Math.cos(a)*f*(high?.118:.11)
    const o=oval(i%5?black:hair,x,y,z,k,style==='high'?.032:k*1.25,k,curl)
    o.rotation.set(r(),r(),r())
   }
   if(style==='twists')for(let j=0;j<26;j++){
    const a=TAU*j/26,x=Math.sin(a),z=Math.cos(a),end=1.72+r()*.064
    line(head,[[x*.063,1.889,.06+z*.073],[x*.114,1.854,.06+z*.136],[x*.132,1.8,.06+z*.146],[x*.117,end,.06+z*.15]],.0125,j%3?black:hair)
   }
  }
 }
 batch(head,true)
 return head
}
function band(root,y,rx,rz,h,mat){
 const o=mesh(root,new T.CylinderGeometry(1,1,h,48,1,true),mat,0,y,.054)
 o.scale.set(rx,1,rz);return o
}
export function tailor(root,b,body,home,maps,mobile){
 const shaderBeard={value:0},inked={value:0}
 // These two materials have different bind-space garment masks and colors.
 body.material.customProgramCacheKey=()=>home?'blaze-motion-red':'blaze-motion-blue'
 // Bind-space masks stay fixed to the skin under deformation. The CC0
 // texture follows the actual face UVs, including nose, lips and ear folds.
 body.material.onBeforeCompile=shader=>{
  shader.uniforms.uBeard=shaderBeard;shader.uniforms.uInk=inked
  shader.vertexShader='varying vec3 restP;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nrestP=position;')
  shader.fragmentShader='varying vec3 restP;uniform float uBeard;uniform float uInk;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
   #include <color_fragment>
   vec3 P=restP;
   float x=abs(P.x);
   float grain=fract(sin(dot(floor(P*1300.),vec3(19.385,53.79,73.75)))*1356.96);
   if(P.y>1.605 && x<.14){
     float mustache=(1.-smoothstep(.004,.008,abs(P.y-(1.695-.17*x))))*(1.-smoothstep(.025,.039,x))*smoothstep(.151,.162,P.z);
     float line=1.653+.067*smoothstep(.011,.089,x)+.007*(grain-.5);
     float fuzz=(1.-smoothstep(line-.005,line+.006,P.y))*smoothstep(1.605,1.638,P.y)*smoothstep(.042,.073,P.z);
     float chin=smoothstep(.004,.019,x)*(1.-smoothstep(.034,.04,x))*smoothstep(.152,.163,P.z)*(1.-smoothstep(.001,.008,abs(P.y-1.677)))*smoothstep(.024,.031,x);
     float side=smoothstep(.071,.087,x)*smoothstep(.067,.093,P.z)*(1.-smoothstep(.111,.129,P.z))*(1.-smoothstep(1.704,1.75,P.y));
     float cover=clamp(max(max(fuzz,side),max(mustache,chin))*(.82+grain*.19)*uBeard,0.,1.);
     diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.014,.007,.006)*(.5+grain),cover);
   }
   if(P.y>1.26 && P.y<1.53 && P.x<-.19 && uInk>.0){
     vec2 d=vec2(P.z-.027,(P.y-1.419)*.90+(x-.274)*.33);
     float rho=length(d),a=atan(d.x,d.y);
     float lines=sin(rho*315.+2.45*sin(a*5.)+1.6*sin(a*3.));
     float tattoo=step(.16,lines)*(1.-smoothstep(.057,.071,rho))*smoothstep(.043,.072,x-.206);
     diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.014,.015,.017),tattoo*.69);
   }
   diffuseColor.rgb*=.963+.074*grain;
   // Bind-space color follows the skin through every joint, sealing garment gaps.
   bool leggings=P.y>.31 && P.y<.94 && abs(P.x)<.31;
   bool sleeve=P.y>1.18 && P.y<1.57 && (${home?'P.x>.19':'P.x<-.19'});
   if(leggings || sleeve) diffuseColor.rgb=${home?'vec3(.012,.012,.016)':'vec3(.9,.93,.95)'};

  `)
 }

 const blank=()=>canvas(1024,512,()=>{}),vestMap=blank(),legMap=blank(),waistMap=blank()
 const cloth=map=>std('white',{map,side:T.DoubleSide,roughness:.8})
 const top=jersey(root,cloth(vestMap),b,mobile),legs=uniformShorts(root,legMap)
 const waist=wrap(root,[[0,.196,.164],[.27,.196,.157],[.78,.188,.156],[1,.185,.153]],cloth(waistMap))
 const socks=canvas(128,128,(g,w,h)=>{
  g.fillStyle=home?'#121117':'#f4f7fa';g.fillRect(0,0,w,h)
  for(let j=0;j<w;j+=3){g.fillStyle='rgba(8,4,23,.115)';g.fillRect(j,0,1,h)}
  g.fillStyle=home?'#121117':'#f4f7fa';g.fillRect(0,11,w,6);g.fillRect(0,22,w,3)
 })
 const sockMat=cloth(socks),sock=[0,1].map(()=>wrap(root,[[0,.042,.044],[.21,.044,.042],[.45,.044,.046],[.72,.049,.051],[.81,.052,.054],[.84,.053,.055],[.89,.054,.056],[.94,.054,.057],[.98,.055,.057],[1,.04,.04]],sockMat))
 const shoes=[shoe(root),shoe(root)]
 const head=group(root),headband=band(head,1.81,.104,.128,.03,std(ivory))
 const rim=band(head,1.823,.105,.129,.004,std(ink))
 const visor=mesh(head,new T.SphereGeometry(1,24,8),std('#ff9523'),0,1.802,.171)
 visor.scale.set(.108,.007,.084);visor.rotation.x=.1
 b.head.attach(head)
 const trim=std(flame,{side:T.DoubleSide}),wrist=wrap(root,[[0,.032,.031],[.07,.043,.041],[.93,.049,.048],[1,.039,.037]],trim)
 const armband=wrap(root,[[0,.074,.071],[.1,.078,.073],[.92,.08,.08],[1,.077,.077]],trim)
 const sleeveMat=std(home?'#111116':'#f3f6f7'),sleeve=wrap(root,[[0,.046,.048],[.18,.05,.054],[.54,.063,.063],[.93,.062,.065],[1,.058,.06]],sleeveMat),upperSleeve=wrap(root,[[0,.061,.061],[.5,.075,.075],[1,.08,.08]],sleeveMat)
 const tights=[0,1].map(()=>wrap(root,[[0,.052,.054],[.5,.075,.076],[1,.095,.095]],std(home?'#111116':'#f3f6f7'))) 
 const chain=group(root),gold=std('#ffa938',{metalness:.48,roughness:.28})
 line(chain,[[-.1,.01,.025],[-.086,-.073,.124],[0,-.17,.169],[.086,-.073,.124],[.1,.01,.025]],.0055,gold)
 const medal=mesh(chain,new T.CylinderGeometry(.026,.026,.008,10),gold,0,-.174,.17);medal.rotation.x=Math.PI/2
 const towel=wrap(root,[[0,.074,.022],[.5,.072,.022],[1,.048,.03]],std('#fff6de',{side:T.DoubleSide}))
 let cut,n,lastKey
 const original=body.geometry
 function equip(items=[],number=home?'23':'08'){
  const key=number+items.join('|')
  if(lastKey===key)return
  lastKey=key
  const look=home?['#57301f','crop',1,1.07,1.10,'#711226','#711226','#d7a231','#fff6e6']:['#a26343','rows',0,1,1,'#153052','#153052','#66d8f4','#f2faff'],rival=V4.rivals[['08','11','02','35','41','17','06'].indexOf(number)]
  if(n!==number){
   if(cut){
    head.remove(cut)
    cut.traverse(o=>{o.geometry?.dispose();o.material?.dispose();if(o.isInstancedMesh)o.dispose()})
    body.geometry.dispose()
   }
   n=number;body.geometry=original.clone()
   const dark=home
   body.material.map=dark?maps.african:maps.caucasian
   const ref=new T.Color(dark?'#553422':'#e0a07e')
   body.material.color.setRGB(1/ref.r,1/ref.g,1/ref.b)
   body.material.roughness=.475;body.material.needsUpdate=true
   shaderBeard.value=look[2];inked.value=['23','41','02','35'].includes(number)?1:0
   sculpt(body,look);cut=portrait(number,look,mobile);head.add(cut)
  }
  const sig=home?items.find(x=>x.startsWith('Sig-')):rival?.signature
  const has=x=>sig?.endsWith(x)===true
  const accent=look[7],text=look[8],base=look[5]
  fabric(vestMap,home?'7':'3','BLAZE HOOPS',base,accent,'top',text)
  fabric(legMap,home?'7':'3','',look[6],home?accent:look[5],'leg',home?text:ivory)
  fabric(waistMap,home?'7':'3','',look[6],accent,'waist',text)
  for(const boot of shoes)boot.colors(home?'#a91f30':'#eef7fa',home?'#d7a231':'#79c9e8',false)
  rim.visible=headband.visible=home
  headband.material.color.set('#111116')
  visor.visible=false;trim.color.set(has('Wristband')?'#b5172c':'#f3c428')
  wrist.mesh.visible=false;armband.mesh.visible=false;sleeve.mesh.visible=upperSleeve.mesh.visible=true
  chain.visible=has('Chain');towel.mesh.visible=has('Towel')
 }
 // Scratch vectors: dress() runs for both players on every drawn frame and used to allocate ~500 Vector3 each.
 const scAxis=V(),scA=V(),scHips=V(),scW1=V(),scW2=V(),scThigh=V(),scKnee=V(),scFoot=V(),scSock=V(),OFF_A=V(0,-.012,0),OFF_B=V(0,.055,0)
 const legBones=[[b.thigh_r,b.calf_r,b.foot_r],[b.thigh_l,b.calf_l,b.foot_l]]
 function dress(hip,neck,up,turn){
  b.clavicle_l.getWorldPosition(scAxis);b.clavicle_r.getWorldPosition(scA);const axis=scAxis.sub(scA).normalize()
  b.thigh_l.getWorldPosition(scHips);b.thigh_r.getWorldPosition(scA);const hips=scHips.sub(scA).normalize()
  top(hip,neck,hips)
  waist(scW1.copy(hip).add(OFF_A),scW2.copy(hip).add(OFF_B),hips)
  if(chain.visible){chain.position.copy(neck);chain.rotation.set(.15,Math.atan2(-axis.z,axis.x),-.1*axis.y)}
  if(towel.mesh.visible)towel(hip.clone().add(V(.27,-.245,-.058-.084*up)),hip.clone().add(V(.203,.051,0)))
  if(wrist.mesh.visible)wrist(pos(b.hand_r).lerp(pos(b.lowerarm_r),.07),pos(b.hand_r).lerp(pos(b.lowerarm_r),.29))
  if(armband.mesh.visible)armband(pos(b.lowerarm_l).lerp(pos(b.upperarm_l),.35),pos(b.lowerarm_l).lerp(pos(b.upperarm_l),.55))
  sleeve.mesh.visible=upperSleeve.mesh.visible=false
  for(let i=0;i<2;i++){
   const s=i?1:-1,[bt,bk,bf]=legBones[i]
   bt.getWorldPosition(scThigh);bk.getWorldPosition(scKnee);bf.getWorldPosition(scFoot)
   legs(hip,hips,i,scThigh,scKnee)
   tights[i].mesh.visible=false
   sock[i](scFoot,scSock.copy(scFoot).lerp(scKnee,.502),hips)
   shoes[i].fit(scFoot,s,Math.min(up,Math.max(0,scFoot.y-.09)*5),turn[i])
  }
 }
 equip()
 return {equip,dress}
}
