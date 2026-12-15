import {CONFIG,LEVELS} from './config.mjs';
import {check,int,level,clone} from './rules.mjs';
export const BOT_SETTINGS=CONFIG.opponent;
export function seededRandom(seed){int(seed,0,4294967295);return ()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}}
export class OpponentBrain{
 #rng;#cfg;#pending=null;#last=-1;
 constructor(difficulty,{rng,seed}={}){level(difficulty);check(!(rng&&seed!==undefined),'Choose rng or seed');this.#rng=rng??(seed===undefined?Math.random:seededRandom(seed));check(typeof this.#rng==='function','Invalid RNG');this.#cfg=BOT_SETTINGS[difficulty]}
 #random(){const n=this.#rng();check(Number.isFinite(n)&&n>=0&&n<1,'Invalid RNG output');return n}
 reset(){this.#pending=null;this.#last=-1}
 update(now,o){
  int(now);check(now>=this.#last,'Nonmonotonic clock');
  check(o&&typeof o.hasBall==='boolean'&&typeof o.opponentHasBall==='boolean'&&!(o.hasBall&&o.opponentHasBall),'Invalid possession');
  for(const k of ['distanceToHoop','distanceToOpponent','openLane','shotQuality','opponentShot','looseBallDistance'])check(Number.isFinite(o[k])&&o[k]>=0,'Invalid '+k);
  for(const k of ['openLane','shotQuality','opponentShot'])check(o[k]<=1,'Invalid normalized value');int(o.shotClockMs,0,CONFIG.match.shotClockMs);this.#last=now;
  const ownership=o.hasBall?'offense':o.opponentHasBall?'defense':'loose';
  if(this.#pending&&this.#pending.ownership!==ownership)this.#pending=null;
  if(this.#pending){if(now<this.#pending.executeAtMs)return null;const p=this.#pending;this.#pending=null;return clone(p)}
  const reactionMs=this.#cfg.minReactionMs+Math.floor(this.#random()*(this.#cfg.maxReactionMs-this.#cfg.minReactionMs+1));
  let action,alternatives;
  if(o.hasBall){
   if(o.shotClockMs<=1400||o.shotQuality>=this.#cfg.shotThreshold){action='Shoot';alternatives=['Hold','Drive']}
   else if(o.distanceToHoop<2.1&&o.openLane>.50){action='Finish';alternatives=['Shoot','Hold']}
   else if(o.openLane>.60){action='Drive';alternatives=['Shoot','Hold']}
   else{action='Crossover';alternatives=['Shoot','Hold']}
  }else if(o.opponentHasBall){
   if(o.opponentShot>.70&&o.distanceToOpponent<1.6){action='Contest';alternatives=['Guard','Recover']}
   else if(o.distanceToOpponent<.8&&o.opponentShot<.2){action='Steal';alternatives=['Guard','Recover']}
   else{action='Guard';alternatives=['Recover','Guard']}
  }else{action='ChaseLooseBall';alternatives=['Recover','Hold']}
  const mistaken=this.#random()<this.#cfg.errorRate;if(mistaken)action=alternatives[Math.floor(this.#random()*alternatives.length)];
  this.#pending={action,ownership,mistaken,reactionMs,observedAtMs:now,executeAtMs:int(now+reactionMs)};return null;
 }
}
// Pure visible recommendation. Never mutates active difficulty or skips a level.
export function difficultyRecommendation(difficulty,history){
 level(difficulty);check(Array.isArray(history),'History required');const index=LEVELS.indexOf(difficulty);if(index===LEVELS.length-1)return null;
 const n=CONFIG.progression.consecutiveChampionships,tail=history.slice(-n);
 if(tail.length!==n||!tail.every(x=>x.difficulty===difficulty&&x.placement==='Champion'&&!x.adContinued))return null;
 return {current:difficulty,recommended:LEVELS[index+1],consecutiveChampionships:n,optional:true,reason:'You won two consecutive tournaments at this difficulty.'};
}
