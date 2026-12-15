import * as T from 'three'
import {PI,TAU,V,mesh,group,kit,std,flat,canvas,glow,decal} from 'kit'
const {face,beam,box}=kit()
function paving(o,t,color){
 const map=t.diff.clone();map.wrapS=map.wrapT=T.RepeatWrapping;map.repeat.set(18,18);map.needsUpdate=true
 face(o,0,-.076,0,120,120,std(color,{map})).rotation.x=-PI/2
}
function palms(E){
 const {r,ornament:o}=E
 const stem=std('#73544c',{roughness:.99}),scars=std('#513b3a')
 const geo=new T.PlaneGeometry(1,1,16,2),p=geo.attributes.position
 for(let i=0;i<p.count;i++){
  const t=p.getX(i)+.5,d=p.getY(i)
  p.setXYZ(i,t,1.3*t-1.54*t*t-.39*Math.abs(d)*Math.sin(t*PI),d*.32*Math.sin((.02+.97*t)*PI)**.56)
 }
 geo.computeVertexNormals()
 const fronds=canvas(512,128,g=>{
  let grad=g.createLinearGradient(0,0,450,0);grad.addColorStop(0,'#1f3a29');grad.addColorStop(.7,'#50622e');grad.addColorStop(1,'#b59d49')
  g.strokeStyle=grad;g.lineWidth=7;g.beginPath();g.moveTo(0,64);g.lineTo(512,64);g.stroke()
  for(let i=0;i<136;i++)for(let k of [-1,1]){
    let x=i*3.47,dx=24+r()*34
    g.fillStyle=['#354b28','#617131','#899039','#485c2c','#a19e4f'][i%5]
    g.beginPath();g.moveTo(x,64);g.quadraticCurveTo(x+dx*.6,64+34*k,x+dx,64+k*(51+16*r()));g.lineTo(x+6,64);g.fill()
  }
 })
 const m=std('#fef2de',{map:fronds,alphaTest:.39,side:T.DoubleSide})
 return (x,z,h)=>{
  const a=group(o,x,-.1,z,r()*6.28),dx=.12+h*.09*r()
  const at=t=>[dx*t*t,t*h,Math.sin(t*PI)*dx*.4]
  for(let i=0;i<14;i++){
   const k=i/14
   beam(a,at(k),at(k+1/14),.19-.097*k,stem)
   beam(a,at(k),at(k+.007),.197-.097*k,scars)
  }
  for(let i=0;i<21;i++){
   const n=group(a,dx,h-.05,0,i*2.39),o=mesh(n,geo,m)
   o.scale.setScalar((.35+r()*.19)*h)
   o.rotation.z=.62-i*.061+r()*.17;o.rotation.x=r()*.65-.32
  }
 }
}
function pavilion(E,x,z,len,base,dir){
 const {solid:p,wood,metal,lamp,stone,shine,lights,planter}=E
 const g=group(p,x,base,z,dir)
 for(let u of [-1,1])for(let v of [-1,1])box(g,u*(len*.5-.24),1.69,v*.99,.126,3.38,.126,metal)
 for(let k=0;k<15;k++)box(g,0,3.34,(k-7)*.188,len,.129,.163,wood)
 for(let s of [-1,1]){
  box(g,0,3.26,1.36*s,len+.15,.23,.162,metal)
  box(g,0,3.12,s*.92,len*.79,.04,.055,lamp)
  box(g,s*len/2,3.27,0,.14,.21,2.77,metal)
 }
 glow(lights,shine,x,base+3.09,z+(dir===0?1:-1),len,1.12,0xffddb1,.38)
}
function coast(E,t){
 const {solid:p,ornament:o,stone,metal,wood,lamp,al,bench,fence,pole,planter,bin}=E
 const palm=palms(E),sand=std('#d8b287',{map:t.diff})
 box(o,0,-.325,0,37,.55,32,sand)
 const sea=flat('#774f7a',{map:t.shore})
 for(let s of [-1,1]){
  fence(11.9*s,0,-s*PI/2,14.4,1.02,'bar')
  for(let z of [-4.7,4.7]){bench(s*10.91,z,-s*PI/2,2.14);bin(10.98*s,z-1.34)}
  for(let x of [-7.36,6.76])bench(x,6.31*s,s>0?PI:0,3.55)
  for(let x of [-9.6,9.6]){
    pole(x,6.57*s,s>0?PI:0,5.15)
    const flag=flat('#fff',{map:decal('BLAZE','#fff1d2','#e95827',512,192),side:T.DoubleSide})
    face(p,x-.39,3.31,6.55*s,1.5,.638,flag,s>0?PI:0).rotation.z=PI/2
    box(p,x-.37,4.11,6.55*s,.78,.045,.045,al)
  }
  planter(-4.64*s,6.26*s,1.02)
  palm(14*s,3.33*s,6.12);palm(15.7*s,5.54*s,7.23)
  palm(11*s,-9.41,7.26);palm(5*s,-10,5.81)
 }
 fence(0,-7.42,0,23.8,1.01,'bar')
 for(let z of [-6.4,6.4])palm(-14,z,5.5)
 palm(-1,-9.53,7.26);palm(7.46,8.48,6.6);palm(-7,8.5,6.75)
 for(let k=0;k<4;k++){
   box(p,0,.083+k*.281,6.106+.676*k,8.22,.31,.681,stone)
   box(p,0,.244+k*.281,5.78+.676*k,8.21,.045,.105,wood)
 }
 for(let x of [-2.4,2.52])bench(x,6.72,PI,3.55,.522)
 pavilion(E,0,7.98,9.61,.91,PI)
 for(let s of [-1,1]){
  const u=s*4.56
  beam(p,[u,.62,5.44],[u,1.71,8.02],.041,metal)
  for(let v=0;v<=2;v++)beam(p,[u,0,5.44+v*1.29],[u,.62+.545*v,5.44+v*1.29],.042,metal)
 }
 // Raised lifeguard hut with cantilever, balcony, stair and pennant.
 const g=group(o,15.2,0,7.1,-PI/2+.24),ivory=std('#e7cda7'),teal=std('#428387')
 for(let k of [-1,1])for(let s of [-1,1])box(g,k*1.26,.84,s*.92,.122,1.68,.125,wood)
 box(g,0,1.66,0,3.7,.133,2.7,wood);box(g,0,2.18,-.36,2.5,1.06,1.98,teal)
 const glazing=t.shore.clone();glazing.repeat.set(.31,.28);glazing.offset.set(.12,.14);glazing.needsUpdate=true
 box(g,0,3.02,-.36,2.39,.69,1.88,flat('#a699bf',{map:glazing}))
 for(let side of [-1,1]){
  for(let z of [-1.32,-.69,-.04,.58])box(g,side*1.19,3.02,z,.069,.72,.066,ivory)
  for(let j=0;j<10;j++)box(g,1.251*side,1.74+j*.098,-.36,.024,.016,1.98,ivory)
  beam(g,[1.46+side*.37,2.26,1.23],[1.46+side*.37,.72,3.94],.031,ivory)
  beam(g,[1.46+side*.37,.72,3.94],[1.46+side*.37,0,3.94],.029,wood)
  beam(g,[1.26*side,.06,.92],[-1.26*side,1.61,.92],.058,wood)
 }
 const ring=mesh(g,new T.TorusGeometry(.23,.047,8,36),std('#fa5023'),-1.11,2.2,1.31)
 for(let i=0;i<4;i++)mesh(ring,new T.TorusGeometry(.23,.049,8,6,.35),ivory).rotation.z=i*PI/2
 for(let x of [-1.17,-.37,.37,1.17])box(g,x,3.02,.614,.066,.72,.07,ivory)
 box(g,0,3.44,-.36,3.15,.12,2.91,ivory).rotation.x=.095
 box(g,0,3.58,1.07,3.17,.094,.084,teal)
 for(let j=0;j<10;j++)box(g,0,1.74+j*.098,.641,2.5,.018,.024,ivory)
 face(g,0,2.2,.666,1.38,.45,flat('#fff',{map:decal('COAST  04','#e68744','#fff6cb')}))
 for(let x of [-1.6,1.6])box(g,x,2.12,1.22,.066,.991,.066,ivory)
 box(g,0,2.59,1.22,3.28,.071,.071,ivory)
 for(let x=-1.52;x<1.59;x+=.21)box(g,x,2.11,1.22,.028,.96,.028,ivory)
 for(let i=0;i<10;i++)box(g,1.46,1.6-i*.17,1.33+i*.283,.75,.098,.3,wood)
 beam(g,[1,3.41,0],[1,4.97,0],.024,metal);box(g,1.39,4.69,0,.8,.47,.03,std('#ed5842'))
 const deck=std('#9b663d',{map:t.diff});box(o,0,-.183,0,26.8,.311,16.3,deck)
}
function towers(E,t,city){
 const {r,ornament:o,pink,ice,metal,al,mark}=E
 const panes=['#9697e8','#5257a1','#96d1ed','#dd97b5'].map((col,i)=>{
  const map=t.towers.clone();map.wrapS=map.wrapT=T.RepeatWrapping
  map.offset.set(i*.25,i*.2);map.needsUpdate=true
  return flat(city?col:['#d6b4c3','#9e7286','#98a8c8','#f6bb95'][i],{map})
 })
 function tower(x,z,w,h,ang,index){
  const g=group(o,x,city?0:-26,z,ang)
  for(let i=0;i<4;i++){
    let side=group(g,0,0,0,PI*i*.5)
    let j=0
    const n=Math.max(2,Math.round(h/(w*.78)))
    for(;j<n;j++)face(side,0,(j+.5)*h/n,w*.5,w,h/n,panes[(i+j*2+index)%4])
    for(let k=0;k<=4;k++)box(side,(k/4-.5)*w,h/2,w/2+.06,.117,h,.118,metal)
    for(let k=0;k<=n;k++)box(side,0,k*h/n,w/2+.02,w+.15,.18,.19,metal)
    if(city&&index%3!==0){
     box(side,w*.46,h*.64,w*.504,.103,h*.69,.103,index%2?pink:ice)
     for(let k=0;k<3;k++)box(side,0,h-.51-k*.38,w*.5+.115,w,.098,.082,index%2?ice:pink)
    }
  }
  box(g,0,h+.25,0,w*.76,.56,w*.76,metal)
  if(index%3===0)beam(g,[0,h,0],[0,h+3.73,0],.061,al)
 }
 if(city){
  for(let s of [-1,1]){
   for(let i=-1;i<=1;i++)tower(i*15+2,s*(18+r()*3.2),11.41,11+r()*14,.04*r(),i+2)
   for(let i of [-1,1])tower(s*32,i*17+2,10.6,12+r()*16,.05,i+3)
  }
 }else{
  for(let i=0;i<16;i++){
   let a=i*TAU/16+.13,d=25+r()*23
   if(Math.cos(a)>.8)continue
   tower(Math.cos(a)*d,Math.sin(a)*d,9.24+r()*2,22+r()*21,.42*r(),i)
  }
  tower(-5,-16.2,12.11,43,.07,0);tower(-18.3,1.7,10.93,40,.11,2)
 }
}
function neon(E,t){
 const {r,solid:p,ornament:o,metal,al,mark,lamp,ice,pink,tree,bench,fence,pole,planter,bin,shine,lights}=E
 paving(o,t,'#645f78');towers(E,t,true)
 for(let s of [-1,1]){
   const g=group(o,0,0,8.51*s,s<0?0:PI),lit=s<0?pink:ice
   for(let x of [-12,0,12]){
    mark(g,'shop',x,1.99,0,12,4)
    for(let q of [-5.94,-2,2]){
     box(g,x+q,2.23,.113,.2,4.46,.36,metal)
     box(g,x+q+.116,3.19,.281,.036,1.53,.042,lit)
    }
    box(g,x,4.11,.43,12,.33,1.19,metal)
    box(g,x,3.91,.956,11.86,.053,.069,lit)
    box(g,x,4.86,.928,12,.078,.073,al)
    for(let k=0;k<21;k++)box(g,x-5.9+k*.57,4.5,.92,.032,.76,.032,metal)
    glow(lights,shine,x,3.87,7.34*s,11.89,1.24,s>0?0x57b9ff:0xff338c,.65)
   }
   for(let x of [-7.36,-2.72,2.3,6.76])bench(x,6.31*s,s>0?PI:0,3.55)
   tree(-9.46*s,6.94*s,5.6);tree(4.65*s,7.06*s,4.32)
   tree(13.45*s,-4.62*s,6.03)
   fence(11.86*s,0,-s*PI/2,14.44,2.98)
   fence(1.05*s,s*7.26,s<0?0:PI,16.58,2.82)
   planter(-4.98,6.79*s,1.08);bin(8.82*s,s*6.15)
   pole(8.9*s,6.97*s,s>0?PI:0,5.7)
   for(let i=0;i<5;i++){
    const x=(i-2)*4.2
    beam(o,[x,0,8.02*s],[x,3.12,8.02*s],.037,metal)
    glow(lights,shine,x,2.97,7.91*s,2.49)
    mesh(o,new T.SphereGeometry(.138,10,7),lamp,x,2.97,7.91*s)
   }
 }
 mark(o,'wild',4.38,1.92,7.51,9.83,3.36,PI)
 for(let u of [-1,1]){
   const alley=group(o,21*u,0,0,-u*PI/2)
   for(let j of [-1,0,1]){
    mark(alley,'shop',j*11.9,1.66,0,11.9,3.35)
    box(alley,j*11.9,3.39,0,11.96,.21,.92,metal)
    box(alley,j*11.9,3.29,.48,11.78,.07,.07,j?pink:ice)
   }
   for(let z of [-5.53,5.51])tree(u*16.5,z,4.78)
  }
 const walk=group(o,17.4,-1.02,.28,-PI/2+.18)
 for(let x of [-11,9.74]){
  box(walk,x,2.42,0,.62,4.84,1.2,metal)
  for(let k of [-1,1])beam(walk,[x,3.11,0],[x+2.35*k,4.88,0],.19,al,true)
 }
 box(walk,0,5,0,41,.47,3.64,metal)
 for(let z of [-1.68,1.68]){
  box(walk,0,4.98,z+.19,41,.108,.088,ice)
  box(walk,0,6.18,z,41,.074,.061,al)
  for(let i=-32;i<32;i++)box(walk,i*.62,5.64,z,.04,1.09,.046,metal)
 }
 for(let x of [-5.8,5.84]){
  const light=flat('#ffffff',{map:decal('BLAZE','#ff9add','#301446')})
  face(walk,x,5.61,1.74,2.9,.7,light)
  glow(lights,shine,15.3,5.1,x,5.5,2.3,0x8546ff,.58)
 }
}
function rooftop(E,t){
 const {solid:p,ornament:o,metal,al,stone,lamp,wood,planter,pole,fence,bench}=E
 towers(E,t,false)
 box(o,0,-.43,0,25.64,.829,16.1,stone)
 for(let s of [-1,1]){
  fence(s*12.29,0,-s*PI/2,15.14,1.56,'glass');fence(0,s*7.53,s>0?PI:0,24.55,1.56,'glass')
  box(p,0,.013,s*5.42,21.82,.019,.02,lamp)
  for(let u of [-1,1]){
   pole(u*9.41,s*6.89,s>0?PI:0,5.51)
   planter(u*10.53,5.98*s,1.76)
   if(s>0)bench(u*7.21,6.29,PI,3.4)
   planter(u*5.11,s*6.28,1.12)
  }
  bench(s*2.5,6.29,PI,3.29)
  bench(s*10.84,-3.77,-s*PI/2,2.84)
 }
 pavilion(E,0,-6.69,9.51,0,0)
 const cream=std('#dbc4ab')
 for(let x of [-2.29,2.29]){
  box(p,x,.222,-6.65,3.61,.38,.97,metal)
  for(let k of [-1,0,1]){
   box(p,x+k*1.171,.461,-6.62,1.14,.161,.83,cream)
   box(p,x+k*1.171,.769,-7.04,1.14,.683,.186,cream).rotation.x=-.14
  }
  for(let s of [-1,1])box(p,x+1.79*s,.565,-6.65,.135,.428,.97,wood)
 }
 planter(0,-6.71,.66)
 for(let i=0;i<3;i++)planter(7.6-i*1.05,-6.66,.97)
}
export function destination(E,t,c){[null,coast,neon,rooftop][c.id](E,t)}
