import {G,BALL_RADIUS} from './ball.mjs';
// Contact-driven dribble prototype. Socket coordinates describe the ball centre at palm contact.
export const FLOOR_E=.767;
const gapTo=(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i]));
export class Dribble {
 constructor(){this.phase='idle';this.events=[];this.time=0}
 push(socket,receive,velocity=[0,0,0]){
  this.p=socket.slice();this.time=0;this.events=[{type:'Push',time:0,gap:0}];this.phase='down';
  const up=Math.sqrt(2*G*Math.max(.1,receive[1]-BALL_RADIUS)+.8);
  const impact=up/FLOOR_E,drop=Math.max(.01,socket[1]-BALL_RADIUS);
  const down=Math.sqrt(Math.max(.01,impact*impact-2*G*drop));
  const T=(Math.sqrt(down*down+2*G*drop)-down)/G;
  const landing=[(socket[0]+receive[0])*.5+velocity[0]*T,(socket[2]+receive[2])*.5+velocity[2]*T];
  this.v=[(landing[0]-socket[0])/T,-down,(landing[1]-socket[2])/T];
 }
 step(dt,socket,velocity=[0,0,0]){
  if(this.phase==='caught'||this.phase==='loose'||this.phase==='idle')return;
  this.time+=dt;
  const prev=this.p.slice(),oldV=this.v.slice();
  this.p=this.p.map((p,i)=>p+this.v[i]*dt-(i===1?.5*G*dt*dt:0));this.v[1]-=G*dt;
  if(this.phase==='down'&&this.p[1]<=BALL_RADIUS){
   const t=(oldV[1]+Math.sqrt(oldV[1]*oldV[1]+2*G*(prev[1]-BALL_RADIUS)))/G;
   this.p=[prev[0]+oldV[0]*t,BALL_RADIUS,prev[2]+oldV[2]*t];
   const incoming=oldV[1]-G*t;this.v[1]=-incoming*FLOOR_E;
   const disc=this.v[1]*this.v[1]-2*G*Math.max(0,socket[1]-BALL_RADIUS);
   const upT=disc>0?(this.v[1]-Math.sqrt(disc))/G:this.v[1]/G;
   const remain=Math.max(.04,upT);
   this.v[0]=(socket[0]+velocity[0]*remain-this.p[0])/remain;
   this.v[2]=(socket[2]+velocity[2]*remain-this.p[2])/remain;
   this.events.push({type:'Bounce',time:this.time-dt+t,position:this.p.slice(),incoming,up:this.v[1]});
   this.phase='up';return;
  }
  if(this.phase==='up'){
   const gap=gapTo(this.p,socket);
   if(gap<=.035){this.phase='caught';this.events.push({type:'Catch',time:this.time,gap});return}
   if(this.v[1]<0&&this.p[1]<socket[1]-.12){this.phase='loose';this.events.push({type:'MissedCatch',time:this.time,gap});}
  }
 }
}
