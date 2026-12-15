import {CONFIG,seededRandom} from '../gameplay-systems/index.mjs';
import {V3} from '../gameplay-systems/v3-config.mjs';
import {V4} from '../gameplay-systems/v4-config.mjs';
// V4 rival profiles change decision parameters only: no speed, accuracy, reach or physics edge.
export function profilePolicy(level,profile='All-Rounder'){
 const base={...V3.tactics[level],...V4.cpu[level]},m=V4.profiles[profile];if(!base)throw Error('Invalid difficulty');if(!m)throw Error('Unknown rival profile');
 return Object.freeze({...base,profile,drive:Math.min(.98,base.drive*(m.drive??1)),mid:Math.min(.6,base.mid*(m.mid??1)),outside:Math.min(.9,base.outside*(m.outside??1)),finishRange:Math.min(3.1,base.finishRange+(m.finishRange??0)),guardGap:base.guardGap*(m.guardGap??1),stealBias:m.stealBias??1,contestBias:m.contestBias??1});
}
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
export function canCpuShoot({distance,outside,backcourt,shotClockMs,remainingMs}){
 const last=Math.min(shotClockMs,remainingMs??Infinity)<=V3.lateShotMs;
 return !backcourt||last;
}
export class DefenseMemory{
 #level;#history=[];
 constructor(level){if(!V3.tactics[level])throw Error('Invalid difficulty');this.#level=level}
 completed({move,stopped}){if(!['Drive','Shooter','Other'].includes(move)||typeof stopped!=='boolean')throw Error('Invalid completed possession');if(this.#level!=='Hard')return;this.#history.push({move,stopped});if(this.#history.length>V3.adaptation.lookback)this.#history.shift()}
 get hint(){if(this.#history.length<V3.adaptation.minimum)return null;for(const move of ['Drive','Shooter'])if(this.#history.filter(x=>x.move===move).length/this.#history.length>=V3.adaptation.dominance)return move;return null}
 get completedCount(){return this.#history.length}
}
export class CourtBrain{
 #rng;#cfg;#policy;#pending=null;#last=-1;
 constructor(level,{seed=1,profile='All-Rounder'}={}){if(!CONFIG.opponent[level])throw Error('Invalid difficulty');this.level=level;this.profile=profile;this.#rng=seededRandom(seed);this.#cfg=CONFIG.opponent[level];this.#policy=profilePolicy(level,profile);this.memory=new DefenseMemory(level)}
 get policy(){return this.#policy}
 reset(){this.#pending=null;this.#last=-1}
 learn(p){this.memory.completed(p)}
 get defenseHint(){return this.memory.hint}
 update(now,o){
  if(!Number.isSafeInteger(now)||now<this.#last)throw Error('Invalid clock');this.#last=now;
  const ownership=o.hasBall?'offense':o.opponentHasBall?'defense':'loose';
  if(this.#pending&&this.#pending.ownership!==ownership)this.#pending=null;
  if(this.#pending){if(now<this.#pending.executeAtMs)return null;const p=this.#pending;this.#pending=null;return {...p,actualReactionMs:now-p.observedAtMs}}
  const p=this.#policy,r=this.#rng;
  const reactionMs=this.#cfg.minReactionMs+Math.floor(r()*(this.#cfg.maxReactionMs-this.#cfg.minReactionMs+1));
  const mistaken=r()<this.#cfg.errorRate;
  let action;
  if(o.hasBall){
   const distance=o.distanceToHoop,remaining=Math.min(o.shotClockMs,o.remainingMs??Infinity),late=remaining<=(p.attackMs??3400);
   const legal=canCpuShoot({distance,outside:o.outside,backcourt:o.backcourt,shotClockMs:o.shotClockMs,remainingMs:o.remainingMs});
   if(o.clearRequired)action='Clear';
   else if(distance<=p.finishRange)action='Finish';
   else if(legal&&late)action=distance<=V3.closeRange?'Finish':'Shoot';
   else if(legal&&distance<=V3.closeRange&&o.openLane>.32)action='Finish';
   else if(legal&&!o.outside&&r()<p.mid*(mistaken?1.8:1)&&o.shotQuality>.36)action='Shoot';
   else if(legal&&o.outside&&distance<7.1&&r()<p.outside*(mistaken?1.5:1)&&(o.shotOpen??o.openLane>(this.level==='Hard'?.35:.23)))action='Shoot';
   else if(o.openLane<.58||mistaken||r()>p.drive)action='Crossover';
   else action='Drive';
  }else if(o.opponentHasBall){
   if((o.opponentShot>(o.opponentOnFire?.45:.60)||o.opponentDistanceToHoop<Math.max(p.anticipate??0,this.defenseHint==='Drive'?2.8:0)&&o.opponentSpeed>1.3)&&o.distanceToOpponent<(this.defenseHint==='Shooter'?2.15:1.75)*p.contestBias)action=mistaken?'Recover':'Contest';
   else if(o.distanceToOpponent<(p.stealRange??.75)*p.stealBias&&o.opponentShot<.2)action=mistaken?'Guard':'Steal';
   else action=mistaken?'Recover':'Guard';
  }else action='ChaseLooseBall';
  this.#pending={action,ownership,mistaken,reactionMs,observedAtMs:now,executeAtMs:now+reactionMs};return null;
 }
}
// Based on visible current location/velocity and only previously completed possessions.
export function guardTarget({level,attacker,defender,plan,onFire,learned,policy=null}){
 const p=policy??V3.tactics[level],dx=attacker.dir*8-attacker.x,dz=-attacker.z,l=Math.hypot(dx,dz)||1,u=dx/l,v=dz/l;
 const cutting=attacker.vx*u+attacker.vz*v>1.3;
 let gap=plan.action==='Recover'?p.recoverGap:plan.action==='Steal'?.45:p.guardGap;
 let lead=plan.mistaken?0:p.lead;
 if(learned==='Drive'&&!plan.mistaken&&!onFire&&plan.action!=='Contest'&&plan.action!=='Steal'&&l>3.0)return {x:attacker.dir*5.8,z:clamp(attacker.z*.28,-.85,.85)};
 if(learned==='Drive'&&!plan.mistaken){gap=Math.min(gap,.55);lead=Math.max(lead,.20)}
 if(learned==='Shooter'&&!plan.mistaken){gap=Math.min(gap,.48);lead=Math.max(lead,.12)}
 if(cutting&&learned!=='Drive'&&!onFire)gap=Math.max(gap,.95);
 if(onFire)gap=Math.min(gap,.50);
 // Fire takes priority over ordinary spacing, while learned drive is still cut off.
 return {x:attacker.x+u*gap+attacker.vx*lead,z:attacker.z+v*gap+attacker.vz*lead+(plan.mistaken?.75*plan.side:0)};
}
