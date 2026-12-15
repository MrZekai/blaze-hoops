import {CONFIG} from './config.mjs';
import {V3} from './v3-config.mjs';
import {VERSION,MATCH_MS,SHOT_MS,TARGET,check,id,int,clone,same} from './rules.mjs';
// Pure event-in/event-out rules. Only a trusted integration may classify a real shot.
export class MatchManager{
 #s;#history=[];#seen=new Map();#out=[];
 constructor({matchId,players,firstPossession=players?.[0],streak=CONFIG.match.streak,streetRules=false}){
  id(matchId);check(Array.isArray(players)&&players.length===2,'Two participants required');players.forEach(id);
  check(players[0]!==players[1]&&players.includes(firstPossession),'Invalid participants');int(streak.threshold,1,20);int(streak.multiplier,1,4);
  check(typeof streetRules==='boolean','Invalid street rules');
  this.#s={version:VERSION,matchId,players:[...players],firstPossession,streakConfig:{threshold:streak.threshold,multiplier:streak.multiplier},scores:[0,0],attempts:[0,0],hits:[0,0],blazeBaskets:[0,0],streaks:[0,0],onFire:[false,false],possession:firstPossession,remainingMs:MATCH_MS,shotClockMs:SHOT_MS,elapsedMs:0,phase:'regulation',winner:null,finishReason:null,sequence:0,...(streetRules?{streetRules:true,clearRequired:null,reboundPending:null}:{})};
 }
 get state(){return clone(this.#s)}
 #emit(type,data={}){this.#out.push({type,sequence:++this.#s.sequence,elapsedMs:this.#s.elapsedMs,...data})}
 #endStreak(i,reason){const s=this.#s,was=s.onFire[i];s.streaks[i]=0;s.onFire[i]=false;if(was)this.#emit('streakEnded',{player:s.players[i],reason})}
 #switch(reason){const s=this.#s,from=s.possession;s.possession=s.players[1-s.players.indexOf(from)];s.shotClockMs=SHOT_MS;if(s.streetRules){s.clearRequired=null;s.reboundPending=null}this.#emit('possessionChanged',{from,to:s.possession,reason})}
 #finish(winner,reason){const s=this.#s;s.phase='finished';s.winner=winner;s.finishReason=reason;this.#emit('matchEnded',{winner,reason,scores:[...s.scores]})}
 #tick(dt){let left=dt,s=this.#s;while(left>0&&s.phase!=='finished'){
  const step=Math.min(left,s.shotClockMs,s.phase==='regulation'?s.remainingMs:Infinity);s.elapsedMs=int(s.elapsedMs+step);s.shotClockMs-=step;if(s.phase==='regulation')s.remainingMs-=step;left-=step;
  if(s.phase==='regulation'&&s.remainingMs===0){
   if(s.scores[0]!==s.scores[1]){this.#finish(s.players[s.scores[0]>s.scores[1]?0:1],'TimeExpired');break}
   s.phase='sudden-death';if(s.streetRules)s.reboundPending=null;
   if(s.shotClockMs===0){const p=s.possession;this.#emit('shotClockExpired',{player:p});this.#endStreak(s.players.indexOf(p),'ShotClockExpired');this.#switch('ShotClockExpired')}
   else s.shotClockMs=SHOT_MS;
   this.#emit('suddenDeathStarted',{possession:s.possession});continue;
  }
  if(s.shotClockMs===0){const p=s.possession;this.#emit('shotClockExpired',{player:p});this.#endStreak(s.players.indexOf(p),'ShotClockExpired');this.#switch('ShotClockExpired')}
 }}
 dispatch(e){
  check(e&&(['shotMade','shotMissed','turnover','tick'].includes(e.type)||this.#s.streetRules&&['offensiveRebound','defensiveRebound','ballCleared'].includes(e.type)),'Unknown input event');
  const s=this.#s;this.#out=[];let input;
  if(e.type==='tick'){input={type:'tick',dt:int(e.dt,0,MATCH_MS)};if(s.phase==='finished'||input.dt===0)return {state:this.state,events:[]}}
  else{
   check(s.players.includes(e.player),'Unknown player');input={type:e.type,player:e.player};if(e.type==='turnover'&&e.clear!==undefined){check(s.streetRules&&e.clear===true,'Invalid clear flag');input.clear=true}if(e.type==='shotMade'){check([1,2].includes(e.points),'Base points must be 1 or 2');input.points=e.points}
   if(e.eventId!==undefined){input.eventId=id(e.eventId);if(this.#seen.has(input.eventId)){check(same(this.#seen.get(input.eventId),input),'Conflicting event ID');return {state:this.state,events:[]}}}
   check(s.phase!=='finished','Invalid active possession');
   if(input.type==='defensiveRebound')check(s.streetRules&&s.possession!==e.player&&s.reboundPending===s.possession,'Invalid defensive rebound');
   else{
    check(s.possession===e.player,'Invalid active possession');
    if(s.streetRules){
     if(input.type==='offensiveRebound')check(s.reboundPending===e.player&&!s.clearRequired,'Invalid offensive rebound');
     else if(input.type==='ballCleared')check(s.clearRequired===e.player,'No clear required');
     else if(input.type==='shotMade'||input.type==='shotMissed')check(!s.clearRequired&&!s.reboundPending,'Ball must be cleared or rebound resolved');
    }
   }
  }
  if(input.type==='tick'){const last=this.#history.at(-1);if(last?.type==='tick'&&last.dt+input.dt<=MATCH_MS)last.dt+=input.dt;else this.#history.push(input);this.#tick(input.dt)}
  else{
   this.#history.push(input);if(input.eventId)this.#seen.set(input.eventId,input);
   const i=s.players.indexOf(input.player),j=1-i;
   if(input.type==='shotMade'){
    const boosted=s.onFire[i],points=input.points*(boosted?s.streakConfig.multiplier:1);s.attempts[i]++;s.hits[i]++;s.streaks[i]++;if(boosted&&s.streakConfig.multiplier>1)s.blazeBaskets[i]++;s.scores[i]+=points;
    this.#emit('scoreChanged',{player:input.player,basePoints:input.points,points,blaze:boosted&&s.streakConfig.multiplier>1,scores:[...s.scores]});
    this.#endStreak(j,'OpponentBasket');
    if(!s.onFire[i]&&s.streaks[i]>=s.streakConfig.threshold){s.onFire[i]=true;this.#emit('streakStarted',{player:input.player,count:s.streaks[i],multiplier:s.streakConfig.multiplier})}
    if(s.phase==='sudden-death')this.#finish(input.player,'SuddenDeath');
    else if(s.scores[i]>=TARGET)this.#finish(input.player,'TargetScore');else this.#switch('MadeBasket');
   }else if(input.type==='shotMissed'){s.attempts[i]++;this.#endStreak(i,'MissedShot');if(s.streetRules)s.reboundPending=input.player}
   else if(input.type==='offensiveRebound'){s.reboundPending=null;s.shotClockMs=V3.offensiveReboundMs;this.#emit('offensiveRebound',{player:input.player,shotClockMs:V3.offensiveReboundMs})}
   else if(input.type==='defensiveRebound'){this.#endStreak(j,'Turnover');this.#switch('Turnover');s.clearRequired=input.player;this.#emit('clearRequired',{player:input.player})}
   else if(input.type==='ballCleared'){s.clearRequired=null;this.#emit('ballCleared',{player:input.player})}
   else{this.#endStreak(i,'Turnover');this.#switch('Turnover');if(input.clear){s.clearRequired=s.possession;this.#emit('clearRequired',{player:s.possession})}}
  }
  return {state:this.state,events:clone(this.#out)};
 }
 result(){check(this.#s.phase==='finished','Match not finished');return {...this.state,history:clone(this.#history)}}
}
// Reconstruct rather than trusting supplied scores, streak counts or winner. Local integrity, not anti-cheat.
export function validateResult(record){
 check(record&&record.version===VERSION&&record.phase==='finished'&&Array.isArray(record.history),'Invalid match record');
 const m=new MatchManager({matchId:record.matchId,players:record.players,firstPossession:record.firstPossession,streak:record.streakConfig,streetRules:record.streetRules===true});
 for(const e of record.history)m.dispatch(e);
 const actual=m.result();check(same(actual,record),'Match record does not replay');return actual;
}
