import {basket,DT,RIM_Y,BALL_MASS,dot} from './world.mjs';
import {PhysicalBall} from './physics.mjs';
import {ClothNet} from './net.mjs';
export function netChecks(){
 const runs=[];
 for(const kind of ['down','up','side'])for(let i=0;i<20;i++){
  const h=basket(5,1,'R'),a=(i-9.5)*.002,init=kind==='down'?[5+a,RIM_Y+.32,0]:kind==='up'?[5+a,RIM_Y-.65,0]:[4.45,RIM_Y-.28,a],v=kind==='down'?[0,-4,0]:kind==='up'?[0,5,0]:[5,0,0];
  const b=new PhysicalBall(init,v,[h],i+1),bare=new PhysicalBall(init,v,[basket(5,1,'R')],i+1),n=new ClothNet(h);
  let paired=null,exit=null,bareExit=null;
  for(let j=0;j<90;j++){b.step(DT);bare.step(DT);n.step(b,DT);
   if(kind==='down'&&exit===null&&b.p[1]<RIM_Y-.54){exit={time:b.time,kinetic:.5*BALL_MASS*dot(b.v,b.v),y:b.p[1]}}
   if(kind==='down'&&bareExit===null&&bare.p[1]<RIM_Y-.54){bareExit={time:bare.time,kinetic:.5*BALL_MASS*dot(bare.v,bare.v),y:bare.p[1]}}
   if(exit&&bareExit&&paired===null){const y=RIM_Y-.54;paired={netEnergy:exit.kinetic+BALL_MASS*9.81*(exit.y-y),bareEnergy:bareExit.kinetic+BALL_MASS*9.81*(bareExit.y-y)};}
  }
  const score=b.events.filter(e=>e.type==='Score').length;
  runs.push({kind,i,score,contacts:n.events.length,peak:n.peakDisplacement,exit,bareExit,paired,solverLimits:b.solverLimits,final:b.p});
 }
 return {runs,summary:['down','up','side'].map(kind=>{const a=runs.filter(r=>r.kind===kind);return {kind,n:a.length,scores:a.reduce((s,r)=>s+r.score,0),withContact:a.filter(r=>r.contacts>0).length,through:a.filter(r=>r.exit).length,energyLoss:a.filter(r=>r.paired&&r.paired.netEnergy<r.paired.bareEnergy).length,maxDisplacement:Math.max(...a.map(r=>r.peak)),limits:a.reduce((s,r)=>s+r.solverLimits,0)}}),limitations:'Post-rigid-step iterative rope/ball coupling, not fully simultaneous CCD. Controlled trajectories only; upward paths can physically fall back in after genuine top entry.'};
}
