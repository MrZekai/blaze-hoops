// Test-only scripted human controllers for V4 (pump fake, buffered cross, half court).
// Never imported by production code.
import {COURT,shotPoints,DT} from '../g1r/world.mjs';
import {V4} from '../gameplay-systems/v4-config.mjs';
import {hoopDistance} from './duel.mjs';

export const styles=['Passive','Driver','Shooter','PumpFaker','Crosser'];
const zero={x:0,z:0};
const GREEN=.52,CROSS_REACTION_S=.150;
function mulberry(a){return ()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return ((t^t>>>14)>>>0)/4294967296}}
// A stand-in brain that never decides anything: the opponent stands still and ignores
// the scripted human's input (a Duel feeds the human's input to every brain-less player).
export const idleBrain=()=>({policy:null,update:()=>null,reset(){},learn(){},defenseHint:null});

export class ReferenceBotV4{
 // timingSigmaS: human-like release error (seconds, Gaussian). 0 = robot-perfect green centre.
 constructor(style,{seed=null,timingSigmaS=0}={}){
  if(!styles.includes(style))throw Error('Unknown V4 reference bot');
  this.style=style;this.sigma=timingSigmaS;this.rng=seed===null?null:mulberry(seed>>>0);this.target=null
  this.faked=false      // PumpFaker: already pumped this possession
  this.phase=0          // PumpFaker: 0 idle, 1 shot pressed, 2 pumped (recovering), 3 real shot
  this.wait=0
  this.crossAt=null     // Crosser: game.time at which the delayed cross is pressed
  this.pumps=0;this.crosses=0
 }
 onEvent(e,game){
  const me=game?.human
  if(['possessionChanged','offensiveRebound','Rebound','Steal'].includes(e.type)){this.faked=false;this.phase=0;this.wait=0}
  if(e.type==='StealWindup'&&e.target===me&&this.style==='Crosser'&&this.crossAt===null)this.crossAt=game.time+CROSS_REACTION_S
  if(e.type==='PumpFake'&&e.player===me)this.pumps++
 }
 input(game){
  const a=game.players.find(p=>p.id===game.human),d=game.players[1-a.i],s=game.state,ball=game.ball.p
  if(game.dead||game.done)return zero
  // Crosser reaction fires whatever the rest of the logic is doing.
  if(this.crossAt!==null&&game.time>=this.crossAt-1e-9){this.crossAt=null;this.crosses++;game.press('cross')}
  const dist=hoopDistance(a),has=a===game.owner&&!game.shot,other=!has&&!game.shot
  const dx=a.dir*COURT.hoopX-a.x,dz=-a.z,l=Math.hypot(dx,dz)||1,u=dx/l,v=dz/l
  const st=this.style
  if(a.act?.kind==='shot'&&!a.act.released){
   if(this.phase===1){
    // PumpFaker: let two steps pass, then release inside the 0.20 s pump window.
    if(++this.wait>=2){game.press('release');this.faked=true;this.phase=2}
   }else{
    if(this.target===null){const g=this.rng?Math.sqrt(-2*Math.log(this.rng()||1e-9))*Math.cos(2*Math.PI*this.rng()):0;this.target=Math.max(V4.input.pumpFakeWindowS+.01,(st==='Passive'?.60:GREEN)+g*this.sigma)}
    if(a.act.t>=this.target){game.press('release');this.target=null}
   }
   return zero
  }
  if(game.shot){
   if(game.shot.loose&&Math.hypot(a.x-ball[0],a.z-ball[2])<1.1)game.press('shot')
   return {x:(ball[0]-a.x)*1.5,z:(ball[2]-a.z)*1.5}
  }
  if(other){
   // Human-like mode: defend where the attacker was ~0.2 s ago (perception + touch latency).
   const hist=this.hist??=[];hist.push({x:d.x,z:d.z});if(hist.length>25)hist.shift()
   const seen=this.sigma>0?hist[0]:d
   const ddx=d.dir*COURT.hoopX-seen.x,ddz=-seen.z,dl=Math.hypot(ddx,ddz)||1,step=st==='Passive'?1.5:.85
   // Human-like: contest only after a visible reaction time (default 0.22 s when timing noise is on).
   if(d.act?.gather&&d.act.t>=(this.sigma>0?.22:0)&&Math.hypot(a.x-d.x,a.z-d.z)<1.9&&st!=='Passive')game.press('shot')
   if(st==='Passive')return {x:(seen.x+ddx/dl*step-a.x)*.22,z:(seen.z+ddz/dl*step-a.z)*.22}
   return {x:(seen.x+ddx/dl*step-a.x)*1.4,z:(seen.z+ddz/dl*step-a.z)*1.4}
  }
  if(!has)return zero
  if(a.act?.kind==='pump')return zero
  if(s.clearRequired===a.id){
   // Half court: walk back beyond the 5.25 m arc. Full court: same as the V3 bot.
   if(game.half)return {x:(V4.half.clearX-a.x)*1.5,z:(a.z*.6-a.z)*1.5}
   return {x:u,z:v}
  }
  const left=Math.min(s.shotClockMs,s.phase==='regulation'?s.remainingMs:Infinity)
  const outside=shotPoints([a.x,0,a.z],game.court.h[a.i])===3
  if(st==='PumpFaker'){
   if(this.phase===1&&!a.act){ // shot press was buffered: wait for it, give up after 0.25 s
    if(++this.wait>30){this.phase=0;this.wait=0}
    return zero
   }
   if(this.phase===2){ // pump recovering; then wait for the defender to bite and land
    if(a.act)return zero
    this.wait++
    const bit=d.act?.kind==='block',landed=!d.act&&d.cool>0
    if(landed||(!bit&&this.wait>60)){this.phase=3;game.press('shot')}
    return zero
   }
   if(this.phase===3){if(!a.act&&!game.shot)game.press('shot');return zero}
   if(!a.act&&left<2300){game.press('shot');return zero}
   if(!a.act&&!this.faked&&outside&&dist>5.45&&Math.hypot(a.x-d.x,a.z-d.z)<=1.6){
    game.press('shot');this.phase=1;this.wait=0;return zero
   }
   // Hold ground just outside the arc (step out if pushed inside).
   return dist<5.6?{x:-u*.8,z:-v*.8}:zero
  }
  if(st==='Driver'||st==='Crosser'){
   if(!a.act&&dist<2.55)game.press('finish');else if(!a.act&&left<3000&&a.x*a.dir>0)game.press('shot')
   // Driver sidesteps a close defender; Crosser drives straight so steal attempts happen.
   const side=st==='Driver'&&Math.abs(d.z-a.z)<.8?(a.z>0?1:-1):0
   return {x:u,z:v+side*.65}
  }
  if(st==='Shooter'){
   if(!a.act&&((outside&&dist<6.9&&a.x*a.dir>0)||left<2500))game.press('shot')
   const tx=a.dir*2.35,tz=2.3*a.dir;return {x:(tx-a.x)*1.2,z:(tz-a.z)*1.2}
  }
  // Passive
  if(!a.act&&(dist<6.95&&a.x*a.dir>0||left<2300))game.press('shot')
  return dist>6.8?{x:u*.55,z:v*.55}:zero
 }
}
export const STEP=DT
