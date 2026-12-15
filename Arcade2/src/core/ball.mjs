// Headless ball kernel. No render, DOM, or predetermined score result.
export const G=9.81, BALL_RADIUS=.12, RIM_Y=3.05, RIM_RADIUS=.234, RIM_TUBE=.009, DT=1/120;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const len=a=>Math.hypot(...a);
const sub=(a,b)=>a.map((v,i)=>v-b[i]);
const norm=a=>{const n=len(a);return n>1e-10?a.map(v=>v/n):[0,1,0]};
const lerp=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
export function hoop(x=5,z=0,sign=1,id='right'){return {x,z,sign,id,y:RIM_Y,boardX:x+sign*.375}}
function radial(p,h){return Math.hypot(p[0]-h.x,p[2]-h.z)}
export class ScoreSensor {
 constructor(hoops){this.hoops=hoops;this.stages=new Set();this.scored=false;this.events=[]}
 segment(a,b,shotId){
  if(this.scored)return;
  for(const h of this.hoops){
   if(b[1]>h.y+.01||b[1]<h.y-.21&&a[1]<h.y-.21)this.stages.delete(h.id);
   if(b[1]>=a[1]){if(b[1]>h.y-.20)this.stages.delete(h.id);continue}
   for(const [dy,r] of [[0,RIM_RADIUS-RIM_TUBE-BALL_RADIUS],[-.20,.165]]){
    const y=h.y+dy;
    if(a[1]>y&&b[1]<=y){const p=lerp(a,b,(a[1]-y)/(a[1]-b[1]));
     if(dy===0){if(radial(p,h)<=r)this.stages.add(h.id);else this.stages.delete(h.id)}
     else{if(this.stages.has(h.id)&&radial(p,h)<=r){this.scored=true;this.events.push({type:'Score',shotId,hoop:h.id,position:p});return}this.stages.delete(h.id)}
    }
   }
   if(b[1]<h.y&&b[1]>h.y-.20&&radial(b,h)>.165)this.stages.delete(h.id);
  }
 }
}
function rimContact(p,h){
 const dx=p[0]-h.x,dz=p[2]-h.z,r=Math.hypot(dx,dz),q=[h.x+RIM_RADIUS*(r>1e-9?dx/r:1),h.y,h.z+RIM_RADIUS*(r>1e-9?dz/r:0)],v=sub(p,q);
 return {d:len(v)-RIM_TUBE-BALL_RADIUS,n:norm(v),e:.74,type:'Rim'};
}
function boardContact(p,h){
 const lo=[h.boardX-.035,h.y-.055,h.z-.9],hi=[h.boardX+.035,h.y+.995,h.z+.9];
 const q=p.map((v,i)=>clamp(v,lo[i],hi[i])),v=sub(p,q);
 if(len(v)>1e-10)return {d:len(v)-BALL_RADIUS,n:norm(v),e:.65,type:'Board'};
 let nearest=Infinity,n=[0,0,0];for(let i=0;i<3;i++){for(const s of [-1,1]){const d=s<0?p[i]-lo[i]:hi[i]-p[i];if(d<nearest){nearest=d;n=[0,0,0];n[i]=s}}}
 return {d:-nearest-BALL_RADIUS,n,e:.65,type:'Board'};
}
function contacts(a,b,hoops){
 const list=[p=>({d:p[1]-BALL_RADIUS,n:[0,1,0],e:.767,type:'Floor'})];
 for(const h of hoops){
  if(Math.min(a[0],b[0])>h.x+1.6||Math.max(a[0],b[0])<h.x-1.6||Math.min(a[1],b[1])>4.5||Math.max(a[1],b[1])<2.6||Math.min(a[2],b[2])>h.z+1.2||Math.max(a[2],b[2])<h.z-1.2)continue;
  list.push(p=>rimContact(p,h),p=>boardContact(p,h));
 }return list;
}
function sweep(a,b,fn){
 const travel=len(sub(b,a)); if(travel<1e-9)return null;
 let t=0;
 for(let i=0;i<30&&t<=1;i++){const c=fn(lerp(a,b,t));if(c.d<=.00005)return {...c,t};
  t+=Math.max(c.d/travel*.90,1e-5);
 }return null;
}
export class Ball {
 constructor(pos,vel,hoops=[hoop()],shotId=1){
  this.p=pos.slice();this.v=vel.slice();this.hoops=hoops;this.shotId=shotId;this.sensor=new ScoreSensor(hoops);this.events=[];this.time=0;this.collisions=0;
 }
 step(dt=DT){
  this.time+=dt;this.v[1]-=G*dt/2;
  let remain=dt;
  for(let iter=0;iter<5&&remain>1e-7;iter++){
   const a=this.p.slice(),b=a.map((v,i)=>v+this.v[i]*remain);
   let hit=null;for(const c of contacts(a,b,this.hoops)){const q=sweep(a,b,c);if(q&&(!hit||q.t<hit.t))hit=q}
   if(!hit){this.sensor.segment(a,b,this.shotId);this.p=b;break}
   const impact=lerp(a,b,hit.t);this.sensor.segment(a,impact,this.shotId);
   this.p=impact.map((v,i)=>v+hit.n[i]*(Math.max(0,-hit.d)+.0003));
   const vn=dot(this.v,hit.n);
   if(vn<-.05){this.v=this.v.map((v,i)=>v-(1+hit.e)*vn*hit.n[i]);if(hit.type==='Floor'){this.v[0]*=.83;this.v[2]*=.83;if(Math.abs(this.v[1])<.20)this.v[1]=0}this.collisions++;this.events.push({type:hit.type,time:this.time,position:impact});}
   else if(vn<0)this.v=this.v.map((v,i)=>v-vn*hit.n[i]);
   remain*=1-hit.t;if(hit.t<.0001)remain*=.85;
  }
  this.v[1]-=G*dt/2;if(this.p[1]<BALL_RADIUS)this.p[1]=BALL_RADIUS;
  if(this.sensor.events.length>0&&!this.events.some(e=>e.type==='Score'))this.events.push({...this.sensor.events[0],time:this.time});
 }
}
export function shotVelocity(p,h,{error=0,pressure=0,motion=0,rng=Math.random}={}){
 const dx=h.x-p[0],dz=h.z-p[2],d=Math.hypot(dx,dz),dy=h.y-p[1];if(d<.3)throw Error('Use layup or dunk at close range');
 // Solve a 56-degree descending entry angle, not a shallow launch that strikes the rim.
 const angle=Math.atan(Math.tan(56*Math.PI/180)+2*dy/d),cos=Math.cos(angle);
 const speed=Math.sqrt(G*d*d/(2*cos*cos*Math.max(.2,d*Math.tan(angle)-dy)))*(1+(error<0?.019:.035)*(1-.40*clamp((d-4)/3,0,1))*clamp(error,-1,1)+(rng()*2-1)*(.0018+.006*pressure));
 const phi=Math.atan2(dz,dx)+(rng()*2-1)*(.009+.0015*clamp((d-4)/3,0,1)+.011*pressure+.010*motion+.008*error*error);
 return [Math.cos(phi)*speed*cos,speed*Math.sin(angle),Math.sin(phi)*speed*cos];
}
export function seeded(seed=1234){return ()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}}
