// V5.9 perf guard: ClothNet.step was rewritten from allocating array helpers to scalar in-place math.
// ReferenceNet below is the frozen pre-V5.9 implementation (verbatim from 9ce3942). Every node position and
// velocity, the ball, the peak displacement and the return values must match bit for bit.
import test from 'node:test'
import assert from 'node:assert/strict'
import {ClothNet} from '../g1r/net.mjs'
import {basket,RIM_Y} from '../g1r/world.mjs'
import {G,DT,BALL_RADIUS,BALL_MASS,COURT,RIM_RADIUS,netAnchors,frame,add,sub,mul,dot,len,mix,clamp} from '../g1r/world.mjs';
const N=12,L=6,ROPE=.0025,INV_BALL=1/BALL_MASS,INV_NODE=1/.0045;
class ReferenceNet {
 constructor(h){
  this.h=h;this.nodes=[];this.links=[];this.contact=false;this.episode=0;this.events=[];this.peakDisplacement=0;const f=frame(h);
  for(let j=0;j<L;j++)for(let i=0;i<N;i++){const a=2*Math.PI*(i+(j%2)*.5)/N,r=RIM_RADIUS+( .100-RIM_RADIUS)*j/(L-1),local=[r*Math.cos(a),-.009-COURT.netLength*j/(L-1),r*Math.sin(a)],pos=f.toWorld(local);this.nodes.push({local,p:pos,v:[0,0,0],inv:j===0?0:INV_NODE});}
  const index=(j,i)=>j*N+(i+N)%N;
  for(let j=0;j<L-1;j++)for(let i=0;i<N;i++)for(const k of [i,i+(j%2?1:-1)]){const a=index(j,i),b=index(j+1,k);this.links.push({a,b,len:len(sub(this.nodes[a].p,this.nodes[b].p))*(j>=L-3?1.18:1),lambda:0})}
 }
 step(ball,dt=DT){
  const anchors=netAnchors(this.h),f=frame(this.h),before=ball.p.slice(),vBefore=ball.v.slice(),energyBefore=.5*BALL_MASS*dot(ball.v,ball.v);
  const old=this.nodes.map(n=>n.p.slice());
  for(let i=0;i<this.nodes.length;i++){const n=this.nodes[i];if(!n.inv){n.p=anchors[i];continue;}n.v=mul(n.v,Math.exp(-2.2*dt));n.v[1]-=G*dt;
   // Soft restoring force, not a rigid lower ring. Gravity and slack rope determine pose.
   n.v=add(n.v,mul(sub(f.toWorld(n.local),n.p),8*dt));n.p=add(n.p,mul(n.v,dt));}
  for(const l of this.links)l.lambda=0;
  let actual=false,maxPen=0,lambdaSum=0;
  const near=len(sub(ball.p,f.center))<.8;
  const lambdas=new Float64Array(this.links.length);
  for(let it=0;it<7;it++){
   for(const l of this.links){const a=this.nodes[l.a],b=this.nodes[l.b],d=sub(b.p,a.p),s=len(d);if(s<1e-9)continue;
    // Unilateral rope length: compression is free, expansion is compliant.
    const C=s-l.len,alpha=1e-6/(dt*dt),dl=Math.max(0,l.lambda+(C-alpha*l.lambda)/(a.inv+b.inv+alpha))-l.lambda;l.lambda+=dl;
    const n=mul(d,1/s);a.p=add(a.p,mul(n,a.inv*dl));b.p=sub(b.p,mul(n,b.inv*dl));
   }
   if(!near)continue;
   for(let j=0;j<this.links.length;j++){
    const l=this.links[j],a=this.nodes[l.a],b=this.nodes[l.b],ab=sub(b.p,a.p),t=clamp(dot(sub(ball.p,a.p),ab)/(dot(ab,ab)||1),0,1),q=mix(a.p,b.p,t),d=sub(ball.p,q),s=len(d);
    if(s<1e-8||s>=BALL_RADIUS+ROPE)continue;
    actual=true;const C=BALL_RADIUS+ROPE-s;maxPen=Math.max(maxPen,C);const n=mul(d,1/s),wa=1-t,wb=t,alpha=2e-8/(dt*dt);
    const dl=Math.max(0,lambdas[j]+(C-alpha*lambdas[j])/(INV_BALL+a.inv*wa*wa+b.inv*wb*wb+alpha))-lambdas[j];lambdas[j]+=dl;lambdaSum+=dl;
    ball.p=add(ball.p,mul(n,INV_BALL*dl));a.p=sub(a.p,mul(n,a.inv*wa*dl));b.p=sub(b.p,mul(n,b.inv*wb*dl));
   }
  }
  for(let i=0;i<this.nodes.length;i++){const n=this.nodes[i];n.v=mul(sub(n.p,old[i]),1/dt);this.peakDisplacement=Math.max(this.peakDisplacement,len(sub(n.p,f.toWorld(n.local))))}
  // Position correction also changes momentum on both ball and yarn. No constant ball slowdown.
  if(actual){ball.v=add(ball.v,mul(sub(ball.p,before),1/dt));
   const energyAfter=.5*BALL_MASS*dot(ball.v,ball.v);
   if(!this.contact){this.episode++;const data={type:'NetContact',episode:this.episode,shotId:ball.shotId,time:ball.time,downward:vBefore[1]<0,position:ball.p.slice(),energyBefore,energyAfter};this.events.push(data);ball.event('NetContact',data)}
  }
  this.contact=actual;
  return {actual,maxPen,lambdaSum};
 }
}

test('ClothNet.step is bit-identical to the pre-V5.9 array implementation',()=>{
 let seed=12345;const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
 let contacts=0
 for(let sc=0;sc<14;sc++){
  const sign=sc%2?-1:1,h=basket(8*sign,sign,'R',0);h.angle=sc%5===0?.04*rnd():0
  const a=new ReferenceNet({...h}),b=new ClothNet({...h})
  const centre=sc>=2
  const start={p:centre?[8*sign-sign*.234+(rnd()-.5)*.06,RIM_Y+.3+rnd()*.3,(rnd()-.5)*.06]:[8*sign-sign*(rnd()*.5-.1)+(rnd()-.5)*.5,RIM_Y+.6+rnd()*.5,(rnd()-.5)*.5],
   v:centre?[(rnd()-.5)*.8,-(.3+rnd()*1.5),(rnd()-.5)*.8]:[sign*(rnd()-.7)*1.5,-(rnd()*5),(rnd()-.5)*1.5]}
  const mk=()=>({p:start.p.slice(),v:start.v.slice(),time:0,shotId:sc,event(){}}),bo=mk(),bn=mk()
  const same=(x,y)=>x.length===y.length&&x.every((v,k)=>Object.is(v,y[k]))
  for(let i=0;i<450;i++){
   for(const ball of [bo,bn]){ball.v[1]-=9.81*DT;for(let k=0;k<3;k++)ball.p[k]+=ball.v[k]*DT;ball.time+=DT}
   const ra=a.step(bo,DT),rb=b.step(bn,DT)
   assert.ok(ra.actual===rb.actual&&Object.is(ra.maxPen,rb.maxPen)&&Object.is(ra.lambdaSum,rb.lambdaSum),'result '+sc+':'+i)
   assert.ok(same(bo.p,bn.p)&&same(bo.v,bn.v),'ball '+sc+':'+i)
   assert.ok(Object.is(a.peakDisplacement,b.peakDisplacement)&&a.contact===b.contact&&a.events.length===b.events.length,'state '+sc+':'+i)
   for(let n=0;n<a.nodes.length;n++)assert.ok(same(a.nodes[n].p,b.nodes[n].p)&&same(a.nodes[n].v,b.nodes[n].v),'node '+n+' '+sc+':'+i)
   if(ra.actual)contacts++
  }
 }
 assert.ok(contacts>60,'the ball-net contact branch must be exercised ('+contacts+')')
})
