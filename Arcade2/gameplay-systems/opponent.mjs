import {check,int,level,clone} from './rules.mjs';
export const BOT_SETTINGS=Object.freeze({Easy:Object.freeze({min:420,max:600,error:.28}),Medium:Object.freeze({min:260,max:400,error:.14}),Hard:Object.freeze({min:150,max:250,error:.05})});
export function seededRandom(seed){int(seed,0,4294967295);return ()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}}
export class OpponentBrain{
 #rng;#cfg;#pending=null;#last=-1;
 constructor(difficulty,{rng=Math.random}={}){level(difficulty);check(typeof rng==='function','Invalid RNG');this.#rng=rng;this.#cfg=BOT_SETTINGS[difficulty]}
 #random(){const n=this.#rng();check(Number.isFinite(n)&&n>=0&&n<1,'Invalid RNG output');return n}
 reset(){this.#pending=null;this.#last=-1}
 update(now,o){
  int(now);check(now>=this.#last,'Nonmonotonic clock');
  check(o&&typeof o.hasBall==='boolean'&&typeof o.opponentHasBall==='boolean'&&!(o.hasBall&&o.opponentHasBall),'Invalid possession');
  for(const k of ['distanceToHoop','distanceToOpponent','openLane','shotQuality','opponentShot','looseBallDistance'])check(Number.isFinite(o[k])&&o[k]>=0,'Invalid '+k);
  for(const k of ['openLane','shotQuality','opponentShot'])check(o[k]<=1,'Invalid normalized value');int(o.shotClockMs,0,12000);this.#last=now;
  const ownership=o.hasBall?'offense':o.opponentHasBall?'defense':'loose';
  // Cancel stale intent on possession transitions, never execute a former offensive command in defense.
  if(this.#pending&&this.#pending.ownership!==ownership)this.#pending=null;
  if(this.#pending){if(now<this.#pending.executeAtMs)return null;const p=this.#pending;this.#pending=null;return clone(p)}
  const reactionMs=this.#cfg.min+Math.floor(this.#random()*(this.#cfg.max-this.#cfg.min+1));
  let action,alternatives;
  if(o.hasBall){
   if(o.shotClockMs<=1400||o.shotQuality>.70){action='Shoot';alternatives=['Hold','Drive']}
   else if(o.distanceToHoop<2.1&&o.openLane>.50){action='Finish';alternatives=['Hold','Crossover']}
   else if(o.openLane>.60){action='Drive';alternatives=['Hold','Crossover']}
   else{action='Crossover';alternatives=['Hold','Drive']}
  }else if(o.opponentHasBall){
   if(o.opponentShot>.70&&o.distanceToOpponent<1.6){action='Contest';alternatives=['Guard','Recover']}
   else if(o.distanceToOpponent<.8&&o.opponentShot<.2){action='Steal';alternatives=['Guard','Recover']}
   else{action='Guard';alternatives=['Recover','Guard']}
  }else{action='ChaseLooseBall';alternatives=['Recover','Hold']}
  const mistaken=this.#random()<this.#cfg.error;if(mistaken)action=alternatives[Math.floor(this.#random()*alternatives.length)];
  this.#pending={action,ownership,mistaken,reactionMs,observedAtMs:now,executeAtMs:int(now+reactionMs)};return null;
 }
}
