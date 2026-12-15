// Test-only scripted human controllers. No imports from this file into production.
import {COURT,shotPoints} from '../g1r/world.mjs';
import {hoopDistance} from './duel.mjs';
const types=['Passive','Driver','Shooter'];
export class ReferenceBot{
 constructor(style){if(!types.includes(style))throw Error('Unknown reference bot');this.style=style;this.last=null;this.shot=null}
 input(game){
  const a=game.players.find(p=>p.id===game.human),d=game.players[1-a.i],s=game.state,ball=game.ball.p;
  if(game.dead||game.done)return {x:0,z:0};
  const dist=hoopDistance(a),has=a===game.owner&&!game.shot,other=!has&&!game.shot;
  const dx=a.dir*COURT.hoopX-a.x,dz=-a.z,l=Math.hypot(dx,dz)||1,u=dx/l,v=dz/l;
  if(a.act?.kind==='shot'&&!a.act.released){if(a.act.t>=(this.style==='Passive'?.60:this.style==='Shooter'?.52:.55))game.press('release');return {x:0,z:0}}
  if(game.shot){if(game.shot.loose&&Math.hypot(a.x-ball[0],a.z-ball[2])<1.1)game.press('shot');return {x:(ball[0]-a.x)*1.5,z:(ball[2]-a.z)*1.5}}
  if(other){
   const ddx=d.dir*8-d.x,ddz=-d.z,dl=Math.hypot(ddx,ddz)||1,step=this.style==='Passive'?1.5:.85;
   if(d.act?.gather&&Math.hypot(a.x-d.x,a.z-d.z)<1.9&&this.style!=='Passive')game.press('shot');
   if(this.style==='Passive')return {x:(d.x+ddx/dl*step-a.x)*.22,z:(d.z+ddz/dl*step-a.z)*.22};
   return {x:(d.x+ddx/dl*step-a.x)*1.4,z:(d.z+ddz/dl*step-a.z)*1.4}
  }
  if(!has)return {x:0,z:0};
  if(s.clearRequired===a.id)return {x:u,z:v};
  const left=Math.min(s.shotClockMs,s.phase==='regulation'?s.remainingMs:Infinity);
  if(this.style==='Driver'){
   if(!a.act&&dist<2.55)game.press('finish');else if(!a.act&&left<3000&&a.x*a.dir>0)game.press('shot');
   const side=Math.abs(d.z-a.z)<.8?(a.z>0?1:-1):0;
   return {x:u,z:v+side*.65}
  }
  if(this.style==='Shooter'){
   const outside=shotPoints([a.x,0,a.z],game.court.h[a.i])===3;
   if(!a.act&&((outside&&dist<6.9&&a.x*a.dir>0)||left<2500))game.press('shot');
   const tx=a.dir*2.35,tz=2.3*a.dir;return {x:(tx-a.x)*1.2,z:(tz-a.z)*1.2}
  }
  if(!a.act&&(dist<6.95&&a.x*a.dir>0||left<2300))game.press('shot');
  return dist>6.8?{x:u*.55,z:v*.55}:{x:0,z:0}
 }
}
