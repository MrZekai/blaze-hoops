import {Ball,hoop,shotVelocity,seeded} from './ball.mjs';

const cap=(x,a,b)=>Math.max(a,Math.min(b,x));
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const direction=(x,z)=>{const d=Math.hypot(x,z)||1;return [x/d,z/d]};
const idle=()=>({x:0,z:0,shoot:false,skill:false});
const HAND_R=.22,BALL_R=.12;
function segmentDistance(p,a,b){
 const d=b.map((v,i)=>v-a[i]);
 const t=cap(d.reduce((s,v,i)=>s+v*(p[i]-a[i]),0)/(d.reduce((s,v)=>s+v*v,0)||1),0,1);
 return Math.hypot(...p.map((v,i)=>v-a[i]-d[i]*t));
}

export class Match {
 constructor({mode='clash',duration=90,seed=1,first=0}={}){
  this.mode=mode;this.rng=seeded(seed);this.hoops=mode==='duel'?[hoop(5,0,1,'R')]:[hoop(8,0,1,'R'),hoop(-8,0,-1,'L')];
  this.limit=mode==='duel'?6.5:9.5;this.clock=duration;this.time=0;this.score=[0,0];this.players=[this.actor(0),this.actor(1)];
  this.ball=null;this.shot=0;this.meta=null;this.events=[];this.stats={shots:[0,0],makes:[0,0],steals:[0,0],blocks:[0,0],rebounds:[0,0],dunks:[0,0],turnovers:[0,0],stalls:0};
  this.over=false;this.overtime=false;this.pendingInbound=null;this.inboundTimer=0;this.aiRng=[seeded(seed*17+31),seeded(seed*17+71)];this.reset(first,true);
 }
 actor(id){return {id,x:0,z:0,vx:0,vz:0,face:id?-1:1,energy:100,action:'idle',age:0,lock:0,charge:0,prevShoot:false,prevSkill:false,dribble:0}}
 target(id){return this.hoops[this.mode==='duel'?0:id]}
 emit(type,data={}){this.events.push({time:this.time,type,...data});if(this.events.length>300)this.events.shift()}
 reset(id,center=false){
  const h=this.target(id),s=h.sign,a=this.players[id],b=this.players[1-id],x=this.mode==='duel'?-2.8:center?-s*.8:-s*7;
  Object.assign(a,{x,z:0,vx:0,vz:0,face:s,action:'idle',charge:0,lock:0,age:0,dribble:0});
  Object.assign(b,{x:x+s*1.1,z:.45,vx:0,vz:0,face:-s,action:'idle',charge:0,lock:0,age:0});
  this.owner=id;this.ball=null;this.meta=null;this.attack=this.mode==='duel'?10:8;this.protect=1;this.loose=0;
 }
 hand(a){
  const s=this.owner===a.id?this.target(a.id).sign:Math.sign(this.players[1-a.id].x-a.x)||a.face;
  if(a.action==='block'){const o=this.players[1-a.id],d=direction(o.x-a.x,o.z-a.z);return [a.x+d[0]*.37,2.25+.88*Math.sin(Math.PI*cap(a.age/.58,0,1)),a.z+d[1]*.37]}
  if(a.action==='steal')return [a.x+s*(.26+.36*Math.sin(Math.PI*cap(a.age/.26,0,1))),.95,a.z];
  if(a.action==='charge')return [a.x+s*.24,1.35+.98*cap(a.charge/.65,0,1),a.z];
  return [a.x+s*.23,1.05,a.z+.26];
 }
 ballPosition(){
  if(this.ball)return this.ball.p.slice();
  const a=this.players[this.owner],h=this.target(a.id);
  if(a.action==='dunk')return [a.x+h.sign*.24,1.2+2.03*Math.sin(cap(a.age/.50,0,1)*Math.PI/2),a.z];
  if(a.action==='charge')return this.hand(a);
  return [a.x+h.sign*.24,.12+.95*Math.abs(Math.cos(a.dribble*Math.PI*2)),a.z+.24*Math.cos(a.dribble*Math.PI)];
 }
 take(id,type){
  const old=this.owner;this.owner=id;this.ball=null;this.meta=null;this.loose=0;this.attack=this.mode==='duel'?10:8;this.protect=.25;
  if(type==='Rebound')this.stats.rebounds[id]++;
  if(type==='Steal')this.stats.steals[id]++;
  this.emit(type,{id,old});
 }
 turnover(reason,id){this.stats.turnovers[id]++;this.emit('Turnover',{id,reason});this.reset(1-id)}
 launch(a,p,v,points,dunk=false){
  this.owner=null;this.ball=new Ball(p,v,this.hoops,++this.shot);this.meta={id:a.id,points,dunk,started:this.time,seen:0,blocked:false};
  this.stats.shots[a.id]++;this.loose=0;this.emit('Release',{id:a.id,dunk,shot:this.shot});
 }
 release(a){
  const h=this.target(a.id),d=Math.hypot(h.x-a.x,h.z-a.z),p=this.hand(a);
  const error=cap((a.charge-.65)/.48,-1,1),guard=this.players[1-a.id],pressure=cap(1-distance(a,guard)/1.8,0,1);
  if(Math.hypot(h.x-p[0],h.z-p[2])<.3){p[0]=h.x-h.sign*.4}
  this.launch(a,p,shotVelocity(p,h,{error,pressure,motion:Math.min(1,Math.hypot(a.vx,a.vz)/5),rng:this.rng}),d>=6.75?3:2);
  a.action='recover';a.lastAction='shot';a.lock=.32;a.age=0;a.aiRelease=null;
 }
 move(a,input,dt){
  a.age+=dt;a.lock=Math.max(0,a.lock-dt);
  const h=this.target(a.id),own=this.owner===a.id,down=!!input.shoot,skill=!!input.skill;
  if(a.action==='dunk'){
   const u=cap(a.age/.50,0,1),e=u*u*(3-2*u);
   a.x=a.from[0]+(h.x-h.sign*.24-a.from[0])*e;a.z=a.from[1]*(1-e);
   if(own&&a.age>=.50){this.launch(a,[h.x,3.23,h.z],[0,-5.7,0],2,true);a.action='recover';a.lastAction='dunk';a.age=0;a.lock=.55}
   else if(!own){a.action='recover';a.lock=.32}
  }else{
   if(a.lock<=0&&a.action!=='charge')a.action='idle';
   if(own&&down&&!a.prevShoot&&a.lock<=0){
    const d=Math.hypot(h.x-a.x,h.z-a.z);
    if(d>=.8&&d<2.8&&Math.hypot(a.vx,a.vz)>2.6&&a.vx*h.sign>1.8&&a.energy>=20){
     a.energy-=20;a.action='dunk';a.age=0;a.lock=.78;a.from=[a.x,a.z];a.charge=0;this.emit('Gather',{id:a.id});
    }else{a.action='charge';a.charge=0;a.age=0;a.aiRelease=null}
   }
   if(a.action==='charge'){
    if(!own){a.action='recover';a.lock=.25;a.charge=0}
    else if(down){a.charge=Math.min(1.35,a.charge+dt);if(a.charge>=1.35)this.release(a)}
    else if(a.prevShoot){if(a.charge<.12){a.action='fake';a.age=0;a.lock=.20;this.emit('Fake',{id:a.id})}else this.release(a)}
   }
   if(!own&&a.lock<=0&&down&&!a.prevShoot){a.action='block';a.age=0;a.lock=.75;this.emit('BlockAttempt',{id:a.id})}
   if(skill&&!a.prevSkill&&a.lock<=0){
    if(own){a.action='cross';a.age=0;a.lock=.32;a.energy=Math.max(0,a.energy-9);this.emit('Cross',{id:a.id})}
    else{a.action='steal';a.age=0;a.lock=.48;this.emit('StealAttempt',{id:a.id})}
   }
   const ix=cap(input.x||0,-1,1),iz=cap(input.z||0,-1,1),l=Math.hypot(ix,iz),d=direction(ix,iz),sprint=l>.85&&a.energy>4;
   let speed=sprint?5.3:3.5;
   if(a.action==='charge')speed*=.22;else if(['block','steal','recover'].includes(a.action))speed*=.28;else if(a.action==='cross')speed*=1.24;
   a.energy=cap(a.energy+(sprint&&l>0?-14:9)*dt,0,100);
   const q=Math.min(1,dt*11);a.vx+=(d[0]*Math.min(1,l)*speed-a.vx)*q;a.vz+=(d[1]*Math.min(1,l)*speed-a.vz)*q;
   a.x=cap(a.x+a.vx*dt,-this.limit,this.limit);a.z=cap(a.z+a.vz*dt,-3.6,3.6);
   if(Math.abs(a.vx)>.12)a.face=Math.sign(a.vx);a.dribble+=dt*(2.2+Math.hypot(a.vx,a.vz)*.35);
  }
  a.prevShoot=down;a.prevSkill=skill;
 }
 separate(){
  const [a,b]=this.players,d=distance(a,b);if(d>=.59)return;const [x,z]=d>.001?direction(b.x-a.x,b.z-a.z):[1,0],s=(.59-d)*.5;
  a.x=cap(a.x-x*s,-this.limit,this.limit);b.x=cap(b.x+x*s,-this.limit,this.limit);
  a.z=cap(a.z-z*s,-3.6,3.6);b.z=cap(b.z+z*s,-3.6,3.6);
 }
 defense(){
  if(this.owner===null||this.protect>0)return;
  const o=this.players[this.owner],d=this.players[1-o.id],p=this.ballPosition(),h=this.hand(d);
  const contact=Math.hypot(...p.map((v,i)=>v-h[i]))<HAND_R+BALL_R;
  if(d.action==='steal'&&d.age>.06&&d.age<.22&&o.action!=='cross'&&o.action!=='dunk'&&p[1]<1.13&&contact){
   this.take(d.id,'Steal');o.action='recover';o.lock=.32;return;
  }
  if(d.action==='block'&&d.age>.12&&d.age<.49&&['dunk','charge'].includes(o.action)&&contact){
   this.stats.blocks[d.id]++;this.launch(o,p,[-this.target(o.id).sign*2,1.1,.8],2);this.meta.blocked=true;this.emit('Block',{id:d.id});o.action='recover';o.lock=.35;
  }
 }
 tickBall(dt){
  const b=this.ball;if(!b)return;
  for(let i=0;i<2;i++){
   const prev=b.p.slice();b.step(dt/2);const m=this.meta;
   for(const a of this.players){
    if(a.id!==m.id&&a.action==='block'&&a.age>.11&&a.age<.5&&segmentDistance(this.hand(a),prev,b.p)<HAND_R+BALL_R&&this.time-m.started<1.8&&!m.blocked&&!b.sensor.scored){
     b.v=[a.face*2.7,1.2,.7];m.blocked=true;this.stats.blocks[a.id]++;this.emit('Block',{id:a.id});
    }
   }
   for(;m.seen<b.events.length;m.seen++){
    const e=b.events[m.seen];
    if(e.type==='Score'){
     const id=this.mode==='duel'?m.id:e.hoop==='R'?0:1;this.score[id]+=m.points;this.stats.makes[id]++;if(m.dunk)this.stats.dunks[id]++;
     this.emit('Score',{id,points:m.points,shot:e.shotId,dunk:m.dunk});this.pendingInbound=1-id;this.inboundTimer=.65;return;
    }else if(e.type==='Rim'){this.attack=8;this.emit('Rim')}else if(e.type==='Board')this.emit('Board');
   }
  }
  this.loose+=dt;const m=this.meta,p=b.p;
  for(const a of [...this.players].sort((a,b)=>Math.hypot(a.x-p[0],a.z-p[2])-Math.hypot(b.x-p[0],b.z-p[2]))){
   if(this.time-m.started<.24&&a.id===m.id)continue;
   const near=Math.hypot(a.x-p[0],a.z-p[2]),h=this.hand(a);
   if((near<.61&&p[1]<1.35&&Math.hypot(...b.v)<8)||(a.action==='block'&&Math.hypot(...p.map((v,i)=>v-h[i]))<.42)){
    if(this.mode==='duel'&&a.id!==m.id)this.reset(a.id);else this.take(a.id,'Rebound');return;
   }
  }
  if(Math.abs(p[0])>this.limit+.35||Math.abs(p[2])>4.1){this.turnover('out',m.id);return}
  if(this.loose>4){this.stats.stalls++;this.take(distance(this.players[0],{x:p[0],z:p[2]})<=distance(this.players[1],{x:p[0],z:p[2]})?0:1,'LooseRecovery')}
 }
 step(inputs=[idle(),idle()],dt=1/60){
  if(this.over)return;
  if(this.pendingInbound!==null){this.time+=dt;this.inboundTimer-=dt;for(const a of this.players){a.age+=dt;a.vx=0;a.vz=0;}if(this.ball){this.ball.step(dt/2);this.ball.step(dt/2)}if(this.inboundTimer<=0){const id=this.pendingInbound;this.pendingInbound=null;this.reset(id);if(this.overtime)this.over=true;}return;}
  this.time+=dt;this.clock=Math.max(0,this.clock-dt);this.protect=Math.max(0,this.protect-dt);this.attack=Math.max(0,this.attack-dt);
  for(const a of this.players)this.move(a,inputs[a.id]||idle(),dt);
  this.separate();this.defense();this.tickBall(dt);
  if(this.owner!==null&&this.attack<=0)this.turnover('clock',this.owner);
  if(this.clock===0&&!this.ball){if(this.score[0]!==this.score[1]||this.overtime)this.over=true;else{this.overtime=true;this.clock=15}}
 }
}
export function brain(m,id,style='adaptive'){
 const a=m.players[id],o=m.players[1-id],h=m.target(id),p=m.ballPosition(),out=idle(),rng=m.aiRng[id];
 if(m.owner===null){[out.x,out.z]=direction(p[0]-a.x,p[2]-a.z);if(p[1]>1.35&&p[1]<2.7&&Math.hypot(p[0]-a.x,p[2]-a.z)<.65&&!a.prevShoot)out.shoot=true;return out}
 if(m.owner===id){
  if(a.action==='charge'){if(a.aiRelease==null)a.aiRelease=style==='stationary'?.65:.65+(rng()-.5)*.11;out.shoot=a.charge<a.aiRelease;return out}
  if(a.action==='dunk')return out;
  const d=Math.hypot(h.x-a.x,h.z-a.z),guard=distance(a,o);
  if(style==='stationary'){out.shoot=!a.prevShoot;return out}
  let tx=h.x-h.sign*.75,tz=0;
  if(d>3.1&&guard<1.6&&h.sign*(o.x-a.x)>-.2)tz=cap(o.z+(a.z<=o.z?-1.65:1.65),-2.8,2.8);
  [out.x,out.z]=direction(tx-a.x,tz-a.z);
  if(guard<.9&&!a.prevSkill&&a.lock<=0&&d>3.0)out.skill=true;
  const speed=Math.hypot(a.vx,a.vz),clearShot=style!=='drive'&&d>3.1&&d<6.2&&guard>2.1&&a.energy<62;
  if(a.lock<=0&&!a.prevShoot&&((d<2.65&&speed>2.6&&a.vx*h.sign>1.8)||(d<1.2&&speed<2.6)||clearShot||m.attack<1.1))out.shoot=true;
 }else{
  const oh=m.target(o.id),s=oh.sign,d=Math.hypot(oh.x-o.x,oh.z-o.z);
  let tx=o.x+s*(d>6?2.3:d>3.6?2.0:1.2),tz=o.z*.65;
  if(d<4.2){tx=oh.x-s*.48;tz=oh.z*.25}
  if(o.action==='charge'){tx=o.x+s*.78;tz=o.z;}
  [out.x,out.z]=direction(tx-a.x,tz-a.z);
  if(Math.hypot(tx-a.x,tz-a.z)<.24){out.x=0;out.z=0}
  if(style==='sticky'){[out.x,out.z]=direction(o.x-a.x,o.z-a.z);out.skill=!a.prevSkill;return out}
  if((o.action==='charge'&&o.charge>.36&&distance(a,o)<1.08||o.action==='dunk'&&o.age>.17&&o.age<.35&&Math.hypot(oh.x-a.x,oh.z-a.z)<1.5)&&!a.prevShoot&&a.lock<=0)out.shoot=true;
  else if(o.action!=='dunk'&&distance(a,o)<.78&&p[1]<.65&&!a.prevSkill&&a.lock<=0)out.skill=true;
 }
 return out;
}
