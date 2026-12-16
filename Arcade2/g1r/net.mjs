import {G,DT,BALL_RADIUS,BALL_MASS,COURT,RIM_RADIUS,netAnchors,frame,add,sub,mul,dot,len,mix,clamp} from './world.mjs';
const N=12,L=6,ROPE=.0025,INV_BALL=1/BALL_MASS,INV_NODE=1/.0045;
export class ClothNet {
 constructor(h){
  this.h=h;this.nodes=[];this.links=[];this.contact=false;this.episode=0;this.events=[];this.peakDisplacement=0;const f=frame(h);
  for(let j=0;j<L;j++)for(let i=0;i<N;i++){const a=2*Math.PI*(i+(j%2)*.5)/N,r=RIM_RADIUS+( .100-RIM_RADIUS)*j/(L-1),local=[r*Math.cos(a),-.009-COURT.netLength*j/(L-1),r*Math.sin(a)],pos=f.toWorld(local);this.nodes.push({local,p:pos,v:[0,0,0],inv:j===0?0:INV_NODE});}
  const index=(j,i)=>j*N+(i+N)%N;
  for(let j=0;j<L-1;j++)for(let i=0;i<N;i++)for(const k of [i,i+(j%2?1:-1)]){const a=index(j,i),b=index(j+1,k);this.links.push({a,b,len:len(sub(this.nodes[a].p,this.nodes[b].p))*(j>=L-3?1.18:1),lambda:0})}
 }
 // V5.9 perf: same arithmetic, same order, same results bit for bit as the array helpers (add/sub/mul/dot/len/mix)
 // this replaced, but on scalars and in place. The array version allocated ~1 MB per rendered frame while a net was live.
 step(ball,dt=DT){
  const anchors=netAnchors(this.h),f=frame(this.h),before=ball.p.slice(),vBefore=ball.v.slice(),energyBefore=.5*BALL_MASS*dot(ball.v,ball.v);
  const nodes=this.nodes,links=this.links,count=nodes.length
  const old=this.scratch||(this.scratch=new Float64Array(3*count));
  for(let i=0;i<count;i++){const p=nodes[i].p;old[3*i]=p[0];old[3*i+1]=p[1];old[3*i+2]=p[2]}
  const damp=Math.exp(-2.2*dt),grav=G*dt,spring=8*dt,cx=f.center[0],cy=f.center[1],cz=f.center[2],u=f.u,nn=f.n,w=f.w
  // f.toWorld(local) = center + (u*x + (n*y + w*z)), componentwise in exactly that order
  const wx=(l)=>cx+(u[0]*l[0]+(nn[0]*l[1]+w[0]*l[2])),wy=(l)=>cy+(u[1]*l[0]+(nn[1]*l[1]+w[1]*l[2])),wz=(l)=>cz+(u[2]*l[0]+(nn[2]*l[1]+w[2]*l[2]))
  for(let i=0;i<count;i++){const n=nodes[i];if(!n.inv){n.p=anchors[i];continue;}
   const v=n.v,p=n.p,l=n.local
   v[0]=v[0]*damp;v[1]=v[1]*damp;v[2]=v[2]*damp;v[1]-=grav
   // Soft restoring force, not a rigid lower ring. Gravity and slack rope determine pose.
   v[0]=v[0]+(wx(l)-p[0])*spring;v[1]=v[1]+(wy(l)-p[1])*spring;v[2]=v[2]+(wz(l)-p[2])*spring
   p[0]=p[0]+v[0]*dt;p[1]=p[1]+v[1]*dt;p[2]=p[2]+v[2]*dt}
  for(const l of links)l.lambda=0;
  let actual=false,maxPen=0,lambdaSum=0;
  const near=Math.hypot(ball.p[0]-cx,ball.p[1]-cy,ball.p[2]-cz)<.8;
  const lambdas=new Float64Array(links.length);
  const alpha=1e-6/(dt*dt),alphaBall=2e-8/(dt*dt),reach=BALL_RADIUS+ROPE;
  for(let it=0;it<7;it++){
   for(const l of links){const a=nodes[l.a],b=nodes[l.b],ap=a.p,bp=b.p,dx=bp[0]-ap[0],dy=bp[1]-ap[1],dz=bp[2]-ap[2],s=Math.hypot(dx,dy,dz);if(s<1e-9)continue;
    // Unilateral rope length: compression is free, expansion is compliant.
    const C=s-l.len,dl=Math.max(0,l.lambda+(C-alpha*l.lambda)/(a.inv+b.inv+alpha))-l.lambda;l.lambda+=dl;
    const k=1/s,nx=dx*k,ny=dy*k,nz=dz*k,sa=a.inv*dl,sb=b.inv*dl;
    ap[0]=ap[0]+nx*sa;ap[1]=ap[1]+ny*sa;ap[2]=ap[2]+nz*sa;bp[0]=bp[0]-nx*sb;bp[1]=bp[1]-ny*sb;bp[2]=bp[2]-nz*sb;
   }
   if(!near)continue;
   for(let j=0;j<links.length;j++){
    const l=links[j],a=nodes[l.a],b=nodes[l.b],ap=a.p,bp=b.p,q=ball.p
    const abx=bp[0]-ap[0],aby=bp[1]-ap[1],abz=bp[2]-ap[2]
    const t=clamp((0+(q[0]-ap[0])*abx+(q[1]-ap[1])*aby+(q[2]-ap[2])*abz)/((0+abx*abx+aby*aby+abz*abz)||1),0,1)
    const mx=ap[0]+(bp[0]-ap[0])*t,my=ap[1]+(bp[1]-ap[1])*t,mz=ap[2]+(bp[2]-ap[2])*t
    const dx=q[0]-mx,dy=q[1]-my,dz=q[2]-mz,s=Math.hypot(dx,dy,dz);
    if(s<1e-8||s>=reach)continue;
    actual=true;const C=reach-s;maxPen=Math.max(maxPen,C);const k=1/s,nx=dx*k,ny=dy*k,nz=dz*k,wa=1-t,wb=t;
    const dl=Math.max(0,lambdas[j]+(C-alphaBall*lambdas[j])/(INV_BALL+a.inv*wa*wa+b.inv*wb*wb+alphaBall))-lambdas[j];lambdas[j]+=dl;lambdaSum+=dl;
    const sq=INV_BALL*dl,sa=a.inv*wa*dl,sb=b.inv*wb*dl
    ball.p=[q[0]+nx*sq,q[1]+ny*sq,q[2]+nz*sq];ap[0]=ap[0]-nx*sa;ap[1]=ap[1]-ny*sa;ap[2]=ap[2]-nz*sa;bp[0]=bp[0]-nx*sb;bp[1]=bp[1]-ny*sb;bp[2]=bp[2]-nz*sb;
   }
  }
  const rate=1/dt
  for(let i=0;i<count;i++){const n=nodes[i],p=n.p,v=n.v;v[0]=(p[0]-old[3*i])*rate;v[1]=(p[1]-old[3*i+1])*rate;v[2]=(p[2]-old[3*i+2])*rate
   this.peakDisplacement=Math.max(this.peakDisplacement,Math.hypot(p[0]-wx(n.local),p[1]-wy(n.local),p[2]-wz(n.local)))}
  // Position correction also changes momentum on both ball and yarn. No constant ball slowdown.
  if(actual){ball.v=add(ball.v,mul(sub(ball.p,before),1/dt));
   const energyAfter=.5*BALL_MASS*dot(ball.v,ball.v);
   if(!this.contact){this.episode++;const data={type:'NetContact',episode:this.episode,shotId:ball.shotId,time:ball.time,downward:vBefore[1]<0,position:ball.p.slice(),energyBefore,energyAfter};this.events.push(data);ball.event('NetContact',data)}
  }
  this.contact=actual;
  return {actual,maxPen,lambdaSum};
 }
}
