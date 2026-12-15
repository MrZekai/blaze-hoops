import {VERSION,MATCH_MS,SHOT_MS,TARGET,check,id,int,clone,same} from './rules.mjs';
// No renderer/physics import. Caller supplies a legal score event from the existing physics engine.
export class MatchManager{
 #s;#events=[];#seen=new Map();
 constructor({matchId,players,firstPossession=players?.[0]}){
  id(matchId);check(Array.isArray(players)&&players.length===2,'Two participants required');players.forEach(id);
  check(players[0]!==players[1]&&players.includes(firstPossession),'Invalid participants');
  this.#s={version:VERSION,matchId,players:[...players],scores:[0,0],possession:firstPossession,remainingMs:MATCH_MS,shotClockMs:SHOT_MS,elapsedMs:0,phase:'regulation',winner:null,finishReason:null,sequence:0};
 }
 get state(){return clone(this.#s)} get events(){return clone(this.#events)}
 #emit(type,data={}){this.#events.push({type,sequence:++this.#s.sequence,elapsedMs:this.#s.elapsedMs,...data})}
 #switch(reason){const s=this.#s,from=s.possession;s.possession=s.players[1-s.players.indexOf(from)];s.shotClockMs=SHOT_MS;this.#emit('PossessionChanged',{from,to:s.possession,reason})}
 #finish(winner,reason){const s=this.#s;s.phase='finished';s.winner=winner;s.finishReason=reason;this.#emit('MatchFinished',{winner,reason,scores:[...s.scores]})}
 #duplicate(key,data){id(key);if(!this.#seen.has(key))return false;check(same(this.#seen.get(key),data),'Conflicting event ID');return true}
 advance(ms){
  int(ms,0,MATCH_MS);const s=this.#s;let left=ms;
  while(left>0&&s.phase!=='finished'){
   const step=Math.min(left,s.shotClockMs,s.phase==='regulation'?s.remainingMs:Infinity);
   s.elapsedMs=int(s.elapsedMs+step);s.shotClockMs-=step;if(s.phase==='regulation')s.remainingMs-=step;left-=step;
   // At simultaneous expiry regulation takes precedence. No late-flight grace.
   if(s.phase==='regulation'&&s.remainingMs===0){
    if(s.scores[0]!==s.scores[1]){this.#finish(s.players[s.scores[0]>s.scores[1]?0:1],'TimeExpired');break}
    s.phase='sudden-death';s.shotClockMs=SHOT_MS;this.#emit('SuddenDeathStarted',{possession:s.possession});continue;
   }
   if(s.shotClockMs===0)this.#switch('ShotClockExpired');
  }return this.state;
 }
 basket({eventId,player,points}){
  const s=this.#s,data=['basket',player,points];check(s.players.includes(player)&&[1,2].includes(points),'Invalid basket');
  if(this.#duplicate(eventId,data))return this.state;
  check(s.phase!=='finished'&&player===s.possession,'Invalid scoring possession');
  this.#seen.set(eventId,data);const i=s.players.indexOf(player);s.scores[i]+=points;this.#emit('Basket',{eventId,player,points,scores:[...s.scores]});
  if(s.phase==='sudden-death')this.#finish(player,'SuddenDeath');else if(s.scores[i]>=TARGET)this.#finish(player,'TargetScore');else this.#switch('MadeBasket');return this.state;
 }
 turnover({eventId,player,reason='Turnover'}){
  const s=this.#s,data=['turnover',player,reason];check(s.players.includes(player)&&['Turnover','Steal','OutOfBounds','DefensiveRebound'].includes(reason),'Invalid turnover');
  if(this.#duplicate(eventId,data))return this.state;check(s.phase!=='finished'&&player===s.possession,'Invalid turnover possession');
  this.#seen.set(eventId,data);this.#switch(reason);return this.state;
 }
 result(){check(this.#s.phase==='finished','Match not finished');return this.state}
}
export function validateResult(s){
 check(s&&s.version===VERSION&&s.phase==='finished','Invalid completed match');id(s.matchId);
 check(Array.isArray(s.players)&&s.players.length===2&&s.players[0]!==s.players[1],'Invalid players');s.players.forEach(id);
 check(Array.isArray(s.scores)&&s.scores.length===2,'Invalid scores');s.scores.forEach(n=>int(n,0,12));
 const w=s.players.indexOf(s.winner);check(w>=0&&s.scores[w]>s.scores[1-w],'Invalid winner');int(s.remainingMs,0,MATCH_MS);int(s.elapsedMs);
 if(s.finishReason==='TargetScore')check(s.remainingMs>0&&s.elapsedMs===MATCH_MS-s.remainingMs&&s.scores[w]>=TARGET&&s.scores[1-w]<TARGET,'Invalid target result');
 else if(s.finishReason==='TimeExpired')check(s.remainingMs===0&&s.elapsedMs===MATCH_MS&&s.scores.every(n=>n<TARGET),'Invalid timeout');
 else if(s.finishReason==='SuddenDeath')check(s.remainingMs===0&&s.elapsedMs>=MATCH_MS&&s.scores[1-w]<TARGET&&[1,2].includes(s.scores[w]-s.scores[1-w]),'Invalid sudden death');
 else throw Error('Invalid finish reason');return clone(s);
}
