import {basket,frame,RIM_Y,RIM_TUBE,INNER_RADIUS,BALL_RADIUS,COURT,netAnchors} from './world.mjs';
import {Passage,PhysicalBall,releaseVelocity} from './physics.mjs';
const assert=(ok,label)=>{if(!ok)throw Error(label)};
export function runChecks(old){
 const rows=old.rows,a=rows[113],b=rows[114],rootJump=Math.hypot(...a.root.map((v,i)=>v-b.root[i])),wrist=Math.hypot(...a.wrist.map((v,i)=>v-b.wrist[i])),first=rows.filter(r=>r.mode==='OneHandDunk'&&r.time<1.5).at(-1).netTotalHits,final=rows.at(-1).netTotalHits;
 assert(rootJump>.49&&wrist<.007&&final-first>2200,'Old failure detection');
 const h=basket(5,1,'R'),other=basket(-5,-1,'L'),f=frame(h),fixtures=[];
 function path(label,points,expect,angles){const s=new Passage([h]);for(let i=1;i<points.length;i++)s.segment(points[i-1],points[i],[angles?.[i-1]??0],[angles?.[i]??0],1);assert(s.events.filter(e=>e.type==='Score').length===expect,label);fixtures.push({label,expect,actual:s.events.filter(e=>e.type==='Score').length});}
 for(let i=0;i<12;i++){
  const phi=i*Math.PI/6,x=.08*Math.cos(phi),z=.08*Math.sin(phi),p=y=>f.toWorld([x,y,z]);
  path('clean '+i,[p(.5),p(.03),p(-.16),p(-.6)],1);path('below '+i,[p(-.5),p(-.05),p(.6)],0);
  const q=y=>f.toWorld([.35*Math.cos(phi),y,.35*Math.sin(phi)]);path('outside '+i,[q(.5),q(-.5)],0);path('reversal '+i,[p(.5),p(-.02),p(.3),p(.6)],0);
 }
 const b0=[h.x+.04,RIM_Y,h.z],v=[5,-7.413,0],pt=t=>[b0[0]+v[0]*t,b0[1]+v[1]*t-.5*9.81*t*t,0];path('Astra oblique regression',[pt(-.012),pt(0),pt(.018),pt(.04)],1);
 path('under then fall',[f.toWorld([0,-.5,0]),f.toWorld([0,.5,0]),f.toWorld([0,-.5,0])],0);
 path('duplicate',[f.toWorld([0,.5,0]),f.toWorld([0,-.5,0]),f.toWorld([0,.5,0]),f.toWorld([0,-.5,0])],1);
 const pos=[h.x-.1,RIM_Y-.02,0];path('moving rim alone',[pos,pos,pos],0,[-.3,0,.3]);
 assert(netAnchors(h).length===12&&Math.abs(RIM_Y+RIM_TUBE-3.05)<1e-9&&Math.abs(2*INNER_RADIUS-.45)<1e-9,'geometry');
 const drop=[];for(let i=0;i<20;i++){const b=new PhysicalBall([0,1.8+BALL_RADIUS,0],[0,0,0]);let hit=false,apex=0;for(let j=0;j<250;j++){b.step();if(b.events.some(e=>e.type==='Floor'))hit=true;if(hit)apex=Math.max(apex,b.p[1]-BALL_RADIUS);}assert(apex>=1.035&&apex<=1.085,'drop '+apex);drop.push(apex)}
 const shoot=(p,v,spin=[0,0,0],hoops=[basket(5,1,'R')])=>{const b=new PhysicalBall(p,v,hoops,1,spin);for(let i=0;i<264;i++)b.step();return b};
 const l=shoot([-5,RIM_Y+.3,0],[0,-4,0],[0,0,0],[basket(5,1,'R'),other]);assert(l.events.find(e=>e.type==='Score')?.hoop==='L','left hoop');
 const positive=shoot([4.75,3.8,.4],[4,-.8,0],[0,0,15]),negative=shoot([4.75,3.8,.4],[4,-.8,0],[0,0,-15]);assert(positive.events.some(e=>e.type==='Board')&&negative.events.some(e=>e.type==='Board'),'board spin fixture');assert(Math.hypot(...positive.p.map((v,i)=>v-negative.p[i]))>.01,'spin effect');
 let seed=9012;const rng=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296};
 let scores=0,duplicates=0,solverLimits=0,clearValid=0,clearInvalid=0,wrong=0,contactCases=0;const errors=[];
 for(let i=0;i<10000;i++){const target=basket(5,1,'R'),d=3+5*rng(),p=[5-d,2.2+.3*rng(),(rng()-.5)*.8],vel=releaseVelocity(p,target,52+8*rng(),(rng()-.5)*.45,(rng()-.5)*(i%5===0?2.8:.4)),sim=new PhysicalBall(p,vel,[target],i+1);
  for(let j=0;j<264;j++)sim.step();const n=sim.events.filter(e=>e.type==='Score').length;scores+=n;duplicates+=n>1;solverLimits+=sim.solverLimits;
  const disc=vel[1]**2+2*9.81*(p[1]-RIM_Y);if(disc<0)continue;const t=(vel[1]+Math.sqrt(disc))/9.81,rad=Math.hypot(p[0]+vel[0]*t-5,p[2]+vel[2]*t);
  if(sim.events.some(e=>['Rim','Board'].includes(e.type)&&e.time<t+.08)){contactCases++;continue}
  if(rad<INNER_RADIUS-BALL_RADIUS-.003){clearValid++;if(n!==1){wrong++;errors.push({i,rad,n})}}
  else if(rad>INNER_RADIUS-BALL_RADIUS+.003){clearInvalid++;if(n!==0){wrong++;errors.push({i,rad,n})}}
 }
 assert(duplicates===0,'duplicate scores');
 return {old:{rootJumpM:rootJump,wristDeltaM:wrist,firstPassIterations:first,finalIterations:final,postFirstPass:final-first,oldRejected:true},geometry:{rimTop:RIM_Y+RIM_TUBE,innerDiameter:2*INNER_RADIUS,netHooks:netAnchors(h).length,netLength:COURT.netLength},fixtures,drop:{n:20,min:Math.min(...drop),max:Math.max(...drop)},shots:{n:10000,scores,duplicates,solverLimits,clearValid,clearInvalid,wrong,contactCases,unclassified:10000-clearValid-clearInvalid-contactCases,errors:errors.slice(0,20)},spin:{positive:positive.p,negative:negative.p},limitations:'Static clean-trajectory oracle only; contact cases and boundary band are not independently classified. No net/body solver or rig integration. Wrong count must be zero before integration.'};
}
