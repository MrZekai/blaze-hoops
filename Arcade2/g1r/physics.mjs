import {G,DT,BALL_RADIUS,BALL_MASS,RIM_RADIUS,RIM_TUBE,INNER_RADIUS,add,sub,mul,dot,cross,len,unit,mix,clamp,frame,boardBox} from './world.mjs';
const R=BALL_RADIUS,M=BALL_MASS,I=.4*M*R*R,EPS=.00002;
export class Passage {
 constructor(hoops){this.hoops=hoops;this.entry=new Set();this.scored=false;this.invalid=false;this.events=[]}
 segment(a,b,anglesA,anglesB,shotId){
  if(this.scored||this.invalid)return;
  for(let i=0;i<this.hoops.length;i++){
   const h=this.hoops[i],fa=frame(h,anglesA[i]),fb=frame(h,anglesB[i]),p=fa.toLocal(a),q=fb.toLocal(b);
   const movingDown=dot(sub(b,a),fb.n)<-1e-8;
   if(p[1]<0&&q[1]>=0&&dot(sub(b,a),fb.n)>1e-8){const k=-p[1]/(q[1]-p[1]),f=frame(h,anglesA[i]+(anglesB[i]-anglesA[i])*k),c=f.toLocal(mix(a,b,k));if(Math.hypot(c[0],c[2])<=INNER_RADIUS-R+1e-6){this.invalid=true;this.entry.clear();this.events.push({type:'UnderRim',shotId,hoop:h.id,position:mix(a,b,k)});return;}}
   if(q[1]>R+RIM_TUBE||q[1]>0&&q[1]>p[1]+1e-8)this.entry.delete(h.id);
   if(p[1]>0&&q[1]<=0){
    const t=p[1]/(p[1]-q[1]),f=frame(h,anglesA[i]+(anglesB[i]-anglesA[i])*t),c=f.toLocal(mix(a,b,t));
    if(movingDown&&Math.hypot(c[0],c[2])<=INNER_RADIUS-R+1e-6)this.entry.add(h.id);else this.entry.delete(h.id);
   }
   const exit=-R-RIM_TUBE;
   if(this.entry.has(h.id)&&p[1]>exit&&q[1]<=exit){
    this.entry.delete(h.id);if(!movingDown)continue;
    this.scored=true;this.events.push({type:'Score',shotId,hoop:h.id,position:mix(a,b,(p[1]-exit)/(p[1]-q[1]))});return;
   }
  }
 }
}
function sphereBox(p,{lo,hi}){
 const q=p.map((v,i)=>clamp(v,lo[i],hi[i])),d=sub(p,q),l=len(d);
 if(l>1e-10)return {d:l-R,n:mul(d,1/l)};
 let best=Infinity,n=[0,1,0];for(let i=0;i<3;i++)for(const s of [-1,1]){const v=s<0?p[i]-lo[i]:hi[i]-p[i];if(v<best){best=v;n=[0,0,0];n[i]=s}}
 return {d:-best-R,n};
}
function ring(p,h,angle){
 const f=frame(h,angle),q=f.toLocal(p),r=Math.hypot(q[0],q[2]),nearest=f.toWorld([RIM_RADIUS*(r>1e-9?q[0]/r:1),0,RIM_RADIUS*(r>1e-9?q[2]/r:0)]),d=sub(p,nearest);
 return {d:len(d)-R-RIM_TUBE,n:unit(d),surfaceVelocity:cross([0,0,h.sign*h.omega],sub(nearest,f.pivot))};
}
function sweep(a,b,fn,travel){
 if(travel<1e-10)return null;let t=0;
 for(let i=0;i<40&&t<=1;i++){const c=fn(mix(a,b,t),t);if(c.d<=EPS)return {...c,t};t+=Math.max(.85*c.d/travel,1e-6)}
 return null;
}
export class PhysicalBall{
 constructor(p,v,hoops=[],shotId=1,spin=[0,0,0]){this.p=p.slice();this.v=v.slice();this.spin=spin.slice();this.q=[0,0,0,1];this.hoops=hoops;this.sensor=new Passage(hoops);this.shotId=shotId;this.events=[];this.time=0;this.nextEvent=1;this.solverLimits=0;this.grounded=false;}
 event(type,data={}){this.events.push({type,id:this.nextEvent++,shotId:this.shotId,time:this.time,...data})}
 impulse(j,point){this.v=add(this.v,mul(j,1/M));this.spin=add(this.spin,mul(cross(sub(point,this.p),j),1/I));this.grounded=false}
 get energy(){return .5*M*dot(this.v,this.v)+.5*I*dot(this.spin,this.spin)+M*G*this.p[1]}
 step(dt=DT){
  const starts=this.hoops.map(h=>h.angle),ends=this.hoops.map(h=>h.angle+h.omega*dt),angAt=t=>starts.map((a,i)=>a+(ends[i]-a)*t/dt);
  const oldTime=this.time;let elapsed=0,remain=dt;
  if(this.grounded&&this.p[1]<=R+.001&&Math.abs(this.v[1])<.08){this.p[1]=R;this.v[1]=0;const k=Math.max(0,1-1.6*dt);this.v[0]*=k;this.v[2]*=k;}
  else this.v[1]-=G*dt/2;
  for(let iteration=0;remain>1e-7;iteration++){
   if(iteration>=12){this.solverLimits++;this.event('SolverLimit',{remaining:remain});break;}
   const a=this.p.slice(),b=add(a,mul(this.v,remain)),travel=len(sub(b,a)),aa=angAt(elapsed),ab=angAt(elapsed+remain);
   let hit=null;const consider=(fn,extra=0)=>{const q=sweep(a,b,fn,travel+extra);if(q&&(!hit||q.t<hit.t))hit=q;};
   if(!this.grounded||this.v[1]<-.01)consider(p=>({d:p[1]-R,n:[0,1,0],type:'Floor',e:.767,mu:.35,surfaceVelocity:[0,0,0]}));
   for(let i=0;i<this.hoops.length;i++){
    const h=this.hoops[i];if(Math.min(a[0],b[0])>h.x+1.6||Math.max(a[0],b[0])<h.x-1.6||Math.min(a[1],b[1])>4.5||Math.max(a[1],b[1])<2.45||Math.min(a[2],b[2])>h.z+1.2||Math.max(a[2],b[2])<h.z-1.2)continue;
    consider((p,t)=>({...ring(p,h,aa[i]+(ab[i]-aa[i])*t),type:'Rim',e:.74,mu:.25,hoop:h.id}),Math.abs(ab[i]-aa[i])*.5);
    const box=boardBox(h);consider(p=>({...sphereBox(p,box),type:'Board',e:.65,mu:.28,surfaceVelocity:[0,0,0],hoop:h.id}));
   }
   if(!hit){this.sensor.segment(a,b,aa,ab,this.shotId);this.p=b;elapsed+=remain;remain=0;break;}
   const step=remain*hit.t,impact=mix(a,b,hit.t);this.sensor.segment(a,impact,aa,angAt(elapsed+step),this.shotId);
   this.p=add(impact,mul(hit.n,Math.max(0,-hit.d)+.0001));elapsed+=step;remain-=step;this.time=oldTime+elapsed;
   const arm=mul(hit.n,-R),relative=sub(add(this.v,cross(this.spin,arm)),hit.surfaceVelocity),vn=dot(relative,hit.n);
   if(vn<-.03){const jn=-(1+hit.e)*vn*M,tan=sub(relative,mul(hit.n,vn)),mag=len(tan),jt=Math.min(hit.mu*jn,mag/(1/M+R*R/I));
    const j=add(mul(hit.n,jn),mag>1e-10?mul(tan,-jt/mag):[0,0,0]);this.impulse(j,add(this.p,arm));this.event(hit.type,{hoop:hit.hoop,position:impact,normalImpulse:jn,tangentialImpulse:jt});
    if(hit.type==='Floor'&&Math.abs(this.v[1])<.24){this.grounded=true;this.v[1]=0;this.p[1]=R;}
   }else if(vn<0)this.v=add(this.v,mul(hit.n,-vn));
   if(step<1e-7){const tiny=Math.min(remain,1e-6);elapsed+=tiny;remain-=tiny}
  }
  if(!this.grounded)this.v[1]-=G*dt/2;else this.v[1]=0;
  if(this.p[1]<R){this.p[1]=R;if(this.v[1]<0)this.v[1]=0}
  const [x,y,z,w]=this.q,[a,b,c]=this.spin,k=dt/2;this.q=unit([x+k*(a*w+b*z-c*y),y+k*(b*w+c*x-a*z),z+k*(c*w+a*y-b*x),w-k*(a*x+b*y+c*z)]);
  this.time=oldTime+dt;for(let i=0;i<this.hoops.length;i++)this.hoops[i].angle=ends[i];
  for(const e of this.sensor.events)if(!this.events.some(x=>x.type===e.type)){const {type,...data}=e;this.event(type,data)}
 }
}
export function releaseVelocity(p,h,angle=56,rangeError=0,sideError=0){
 const f=frame(h),d0=sub(f.center,p),d=Math.hypot(d0[0],d0[2]);if(d<.3)throw Error('Use actual close-range contact');
 const ux=d0[0]/d,uz=d0[2]/d,x=d0[0]+rangeError*ux-sideError*uz,z=d0[2]+rangeError*uz+sideError*ux,D=Math.hypot(x,z),dy=d0[1];
 const tan=Math.tan(angle*Math.PI/180)+2*dy/D,c=1/Math.sqrt(1+tan*tan),speed=Math.sqrt(G*D*D/(2*c*c*Math.max(.1,D*tan-dy)));
 return [x/D*speed*c,speed*c*tan,z/D*speed*c];
}
