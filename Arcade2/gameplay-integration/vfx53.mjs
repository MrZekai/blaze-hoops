// V5.3.1 rim flame burst for made dunks. The simulation is pure (typed arrays, no WebGL); createRimBurst wraps it in ONE
// THREE.Points draw call (additive, no depth write). Geometry, material and the 32 px gradient texture are built once.
// Cosmetic only: nothing here reads or writes physics or scoring state.
export const BURST=Object.freeze({
 normal:Object.freeze({count:24,ring:0,life:.6,speed:3.4}),
 fire:Object.freeze({count:48,ring:16,life:1,speed:4.6})
})
const CAP=64,RING_LIFE=.35,RING_REACH=2.1,RIM_R=.234
const h=(i,k,seed)=>{const x=Math.sin(i*12.9898+k*78.233+seed*37.719)*43758.5453;return x-Math.floor(x)}
export function createBurstSim(){
 const positions=new Float32Array(CAP*3),colors=new Float32Array(CAP*3),vel=new Float32Array(CAP*3),life=new Float32Array(CAP),lift=new Float32Array(CAP)
 let seed=0
 const sim={positions,colors,capacity:CAP,active:false,n:0,flameCount:0,ringCount:0,time:0,duration:0,ox:0,oy:0,oz:0,
  trigger(mode,x,y,z){
   const p=BURST[mode]
   if(!p||!Number.isFinite(x)||!Number.isFinite(y)||!Number.isFinite(z))return false
   seed=(seed+1)%977
   sim.ox=x;sim.oy=y;sim.oz=z;sim.time=0;sim.duration=p.life
   sim.flameCount=p.count;sim.ringCount=p.ring;sim.n=p.count+p.ring;sim.active=true
   for(let i=0;i<p.count;i++){
    const a=h(i,1,seed)*6.2832,up=.55+.45*h(i,2,seed),sp=p.speed*(.35+.65*h(i,3,seed)),side=Math.sqrt(1-up*up)
    vel[i*3]=Math.cos(a)*side*sp;vel[i*3+1]=up*sp;vel[i*3+2]=Math.sin(a)*side*sp
    life[i]=p.life*(.55+.45*h(i,4,seed))
    lift[i]=i%3===0?-5.5:2.2   // every third sprite is a heavy ember that falls, the rest are flames that keep rising
   }
   for(let j=0;j<p.ring;j++)life[p.count+j]=RING_LIFE
   sim.evaluate()
   return true
  },
  evaluate(){
   const t=sim.time,{ox,oy,oz,flameCount,ringCount}=sim
   for(let i=0;i<flameCount;i++){
    const k=i*3,age=t/life[i]
    if(age>=1){colors[k]=colors[k+1]=colors[k+2]=0;continue}
    positions[k]=ox+vel[k]*t;positions[k+1]=oy+vel[k+1]*t+.5*lift[i]*t*t;positions[k+2]=oz+vel[k+2]*t
    const f=Math.pow(1-age,1.4)
    colors[k]=f;colors[k+1]=f*Math.max(0,1-.65*age);colors[k+2]=f*Math.max(0,.5-1.1*age)
   }
   for(let j=0;j<ringCount;j++){
    const k=(flameCount+j)*3,age=t/RING_LIFE
    if(age>=1){colors[k]=colors[k+1]=colors[k+2]=0;continue}
    const a=j/ringCount*6.2832,r=RIM_R+RING_REACH*(1-(1-age)*(1-age)),f=1-age
    positions[k]=ox+Math.cos(a)*r;positions[k+1]=oy;positions[k+2]=oz+Math.sin(a)*r
    colors[k]=f;colors[k+1]=f*.85;colors[k+2]=f*.55
   }
  },
  stop(){colors.fill(0);sim.active=false;sim.n=0;sim.flameCount=0;sim.ringCount=0},
  update(dt){
   if(!sim.active)return
   sim.time+=typeof dt==='number'&&dt>0?Math.min(dt,.1):0
   if(sim.time>=sim.duration){sim.stop();return}
   sim.evaluate()
  }}
 return sim
}
// T is the Three namespace (injected so the simulation stays testable without WebGL). parent is the group to add to.
export function createRimBurst(T,parent){
 const sim=createBurstSim()
 const c=document.createElement('canvas');c.width=c.height=32
 const g=c.getContext('2d'),grad=g.createRadialGradient(16,16,0,16,16,16)
 grad.addColorStop(0,'rgba(255,255,255,1)');grad.addColorStop(.35,'rgba(255,255,255,.55)');grad.addColorStop(1,'rgba(255,255,255,0)')
 g.fillStyle=grad;g.fillRect(0,0,32,32)
 const map=new T.CanvasTexture(c)
 const geo=new T.BufferGeometry(),pos=new T.BufferAttribute(sim.positions,3),col=new T.BufferAttribute(sim.colors,3)
 pos.setUsage(T.DynamicDrawUsage);col.setUsage(T.DynamicDrawUsage)
 geo.setAttribute('position',pos);geo.setAttribute('color',col);geo.setDrawRange(0,0)
 const mat=new T.PointsMaterial({map,size:.34,sizeAttenuation:true,vertexColors:true,transparent:true,blending:T.AdditiveBlending,depthWrite:false})
 const points=new T.Points(geo,mat)
 points.frustumCulled=false;points.renderOrder=6;points.visible=false;parent.add(points)
 const sync=()=>{points.visible=sim.active;geo.setDrawRange(0,sim.n);pos.needsUpdate=true;col.needsUpdate=true}
 return {sim,points,
  trigger(mode,x,y,z){if(sim.trigger(mode,x,y,z))sync()},
  update(dt){if(!sim.active)return;sim.update(dt);sync()},
  stop(){sim.stop();sync()}}
}
