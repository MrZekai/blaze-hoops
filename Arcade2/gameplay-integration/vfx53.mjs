// V5.3.1 rim flame burst for made dunks. The simulation is pure (typed arrays, no WebGL); createRimBurst wraps it in ONE
// THREE.Points draw call (additive, no depth write) whose shader reads a per-particle world-size attribute (aSize, metres),
// so sprites keep a true perspective size instead of one shared point size. Everything is allocated once at boot.
// Cosmetic only: nothing here reads or writes physics or scoring state.
// count = flames + embers (sprites), ring = extra fast bright ring flash sprites (On Fire only).
export const BURST=Object.freeze({
 normal:Object.freeze({count:48,embers:16,ring:0,life:.8,size:[.30,.55],vy:[2.5,4.5]}),
 fire:Object.freeze({count:96,embers:32,ring:20,life:1.3,size:[.45,.9],vy:[2.5,4.0]})
})
// V5.9: Graphics -> Performance uses about half the sprites (same look, fewer particles).
export const BURST_LITE=Object.freeze({
 normal:Object.freeze({count:24,embers:8,ring:0,life:.8,size:[.30,.55],vy:[2.5,4.5]}),
 fire:Object.freeze({count:48,embers:16,ring:10,life:1.3,size:[.45,.9],vy:[2.5,4.0]})
})
const CAP=128,RING_LIFE=.3,RING_REACH=2.0,RIM_R=.23,TAU=6.2832
const h=(i,k,seed)=>{const x=Math.sin(i*12.9898+k*78.233+seed*37.719)*43758.5453;return x-Math.floor(x)}
const lerp=(a,b,t)=>a+(b-a)*t
// Colour ramp over normalised age: near-white core -> orange -> deep red, then fade to 0. Brightness only ever falls.
export function ramp(age,out){
 const a=age<0?0:age>1?1:age
 let r,g,b
 if(a<.35){const t=a/.35;r=lerp(1,1,t);g=lerp(.95,.45,t);b=lerp(.6,.08,t)}
 else if(a<.75){const t=(a-.35)/.4;r=lerp(1,.6,t);g=lerp(.45,.08,t);b=lerp(.08,.02,t)}
 else{r=.6;g=.08;b=.02}
 const f=a<.75?1:Math.max(0,(1-a)/.25)
 out[0]=r*f;out[1]=g*f;out[2]=b*f
 return out
}
const tmp=[0,0,0]
export function createBurstSim(){
 const positions=new Float32Array(CAP*3),colors=new Float32Array(CAP*3),sizes=new Float32Array(CAP)
 const vel=new Float32Array(CAP*3),base=new Float32Array(CAP*3),life=new Float32Array(CAP),size0=new Float32Array(CAP),grav=new Float32Array(CAP)
 let seed=0
 const sim={positions,colors,sizes,capacity:CAP,active:false,n:0,flameCount:0,emberCount:0,ringCount:0,time:0,duration:0,hold:null,ox:0,oy:0,oz:0,
  trigger(mode,x,y,z,hold=null,lite=false){
   const p=(lite?BURST_LITE:BURST)[mode]
   if(!p||!Number.isFinite(x)||!Number.isFinite(y)||!Number.isFinite(z))return false
   seed=(seed+1)%977
   sim.ox=x;sim.oy=y;sim.oz=z;sim.time=0;sim.duration=p.life
   sim.hold=Number.isFinite(hold)&&hold>0&&hold<1?hold:null
   sim.emberCount=p.embers;sim.flameCount=p.count-p.embers;sim.ringCount=p.ring;sim.n=p.count+p.ring;sim.active=true
   const [s0,s1]=p.size,[v0,v1]=p.vy
   for(let i=0;i<sim.flameCount;i++){
    // Flames spawn on the rim ring, rise buoyantly (decelerating to rest at end of life), spread slightly outward and swirl.
    const a=h(i,1,seed)*TAU,k=i*3,r=RIM_R*(.65+.35*h(i,2,seed)),vy=lerp(v0,v1,h(i,3,seed))
    const out=.35+.5*h(i,4,seed),swirl=.5*(h(i,5,seed)-.3)
    base[k]=x+Math.cos(a)*r;base[k+1]=y;base[k+2]=z+Math.sin(a)*r
    vel[k]=Math.cos(a)*out-Math.sin(a)*swirl;vel[k+1]=vy;vel[k+2]=Math.sin(a)*out+Math.cos(a)*swirl
    life[i]=p.life*(.6+.4*h(i,6,seed));size0[i]=lerp(s0,s1,h(i,7,seed));grav[i]=0
   }
   for(let j=0;j<sim.emberCount;j++){
    // Embers: smaller, fast, thrown outward and up, then fall.
    const i=sim.flameCount+j,k=i*3,a=h(i,1,seed)*TAU,sp=2+2*h(i,2,seed)
    vel[k]=Math.cos(a)*sp;vel[k+1]=1.5+2.5*h(i,3,seed);vel[k+2]=Math.sin(a)*sp
    life[i]=p.life*(.6+.4*h(i,4,seed));size0[i]=lerp(.12,.22,h(i,5,seed))*(s1/.55);grav[i]=-9
    base[k]=x+Math.cos(a)*RIM_R;base[k+1]=y;base[k+2]=z+Math.sin(a)*RIM_R
   }
   for(let j=0;j<p.ring;j++){const i=p.count+j;life[i]=RING_LIFE;size0[i]=lerp(s0,s1,.5)}
   sim.evaluate()
   return true
  },
  evaluate(){
   const t=sim.time,{ox,oy,oz,flameCount,emberCount,ringCount}=sim
   for(let i=0;i<flameCount+emberCount;i++){
    const k=i*3,L=life[i],age=t/L
    if(age>=1){colors[k]=colors[k+1]=colors[k+2]=0;sizes[i]=0;continue}
    if(i<flameCount){
     const d=t-t*t/(2*L)   // displacement factor: velocity falls linearly to zero at end of life
     positions[k]=base[k]+vel[k]*d;positions[k+1]=base[k+1]+vel[k+1]*d;positions[k+2]=base[k+2]+vel[k+2]*d
    }else{
     positions[k]=base[k]+vel[k]*t;positions[k+1]=base[k+1]+vel[k+1]*t+.5*grav[i]*t*t;positions[k+2]=base[k+2]+vel[k+2]*t
    }
    ramp(age,tmp);colors[k]=tmp[0];colors[k+1]=tmp[1];colors[k+2]=tmp[2]
    sizes[i]=size0[i]*(1-.75*age)
   }
   for(let j=0;j<ringCount;j++){
    const i=flameCount+emberCount+j,k=i*3,age=t/RING_LIFE
    if(age>=1){colors[k]=colors[k+1]=colors[k+2]=0;sizes[i]=0;continue}
    const a=j/ringCount*TAU,r=RIM_R+RING_REACH*(1-(1-age)*(1-age)),f=1-age
    positions[k]=ox+Math.cos(a)*r;positions[k+1]=oy;positions[k+2]=oz+Math.sin(a)*r
    colors[k]=f;colors[k+1]=f*.9;colors[k+2]=f*.6;sizes[i]=size0[i]*(1-.5*age)
   }
  },
  stop(){colors.fill(0);sizes.fill(0);sim.active=false;sim.n=0;sim.flameCount=0;sim.emberCount=0;sim.ringCount=0;sim.hold=null},
  release(){sim.hold=null},
  update(dt){
   if(!sim.active)return
   const step=typeof dt==='number'&&dt>0?Math.min(dt,.1):0
   if(sim.hold!==null){
    // QA freeze: the clock never passes hold*duration until released.
    sim.time=Math.min(sim.time+step,sim.hold*sim.duration);sim.evaluate();return
   }
   sim.time+=step
   if(sim.time>=sim.duration){sim.stop();return}
   sim.evaluate()
  }}
 return sim
}
// T is the Three namespace (injected so the simulation stays testable without WebGL). parent is the group to add to.
export function createRimBurst(T,parent){
 const sim=createBurstSim()
 const c=document.createElement('canvas');c.width=c.height=64
 const g=c.getContext('2d'),grad=g.createRadialGradient(32,32,0,32,32,32)
 grad.addColorStop(0,'rgba(255,255,255,1)');grad.addColorStop(.18,'rgba(255,255,255,.9)');grad.addColorStop(.5,'rgba(255,255,255,.35)');grad.addColorStop(1,'rgba(255,255,255,0)')
 g.fillStyle=grad;g.fillRect(0,0,64,64)
 const map=new T.CanvasTexture(c)
 const geo=new T.BufferGeometry(),pos=new T.BufferAttribute(sim.positions,3),col=new T.BufferAttribute(sim.colors,3),siz=new T.BufferAttribute(sim.sizes,1)
 for(const a of [pos,col,siz])a.setUsage(T.DynamicDrawUsage)
 geo.setAttribute('position',pos);geo.setAttribute('color',col);geo.setAttribute('aSize',siz);geo.setDrawRange(0,0)
 const mat=new T.PointsMaterial({map,size:1,sizeAttenuation:true,vertexColors:true,transparent:true,blending:T.AdditiveBlending,depthWrite:false})
 // Per-particle world size: size uniform becomes 1 and aSize (metres) is multiplied by the usual perspective attenuation.
 mat.onBeforeCompile=sh=>{
  if(!sh.vertexShader.includes('gl_PointSize = size;'))return
  sh.vertexShader='attribute float aSize;\n'+sh.vertexShader.replace('gl_PointSize = size;','gl_PointSize = size * aSize;')
 }
 const points=new T.Points(geo,mat)
 points.frustumCulled=false;points.renderOrder=6;points.visible=false;parent.add(points)
 const sync=()=>{points.visible=sim.active;geo.setDrawRange(0,sim.n);pos.needsUpdate=true;col.needsUpdate=true;siz.needsUpdate=true}
 return {sim,points,
  trigger(mode,x,y,z,hold,lite){if(sim.trigger(mode,x,y,z,hold,lite))sync()},
  release(){sim.release()},
  update(dt){if(!sim.active)return;sim.update(dt);sync()},
  stop(){sim.stop();sync()}}
}
