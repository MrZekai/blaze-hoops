import {CONFIG} from './config.mjs';
import {VERSION,check,id,int,level,clone,same,timestamp,money} from './rules.mjs';
import {validateResult} from './match.mjs';
const stage=n=>n===2?'Final':n===4?'Semifinal':n===8?'Quarterfinal':'Round of '+n;
export function TournamentDefinition(data){
 check(data&&typeof data.name==='string'&&data.name.trim()&&typeof data.court==='string'&&data.court.trim(),'Invalid tournament definition');
 const n=int(data.participantCount,2,32);check((n&(n-1))===0,'Participant count must be a power of two');
 const unlock={minWins:int(data.unlock?.minWins??0),minChampionships:int(data.unlock?.minChampionships??0)};
 const rewards={roundCoins:{},championCoins:int(data.rewards?.championCoins??CONFIG.economy.champion),placementPoints:{}};
 for(let k=n;k>=2;k/=2){const s=stage(k);rewards.roundCoins[s]=int(data.rewards?.roundCoins?.[s]??CONFIG.economy.roundCoins[s]);const p=k===2?'Runner-up':s;rewards.placementPoints[p]=int(data.rewards?.placementPoints?.[p]??CONFIG.leaderboard.placementPoints[p])}
 rewards.placementPoints.Champion=int(data.rewards?.placementPoints?.Champion??CONFIG.leaderboard.placementPoints.Champion);
 return {id:id(data.id),name:data.name,court:data.court,participantCount:n,rewards,unlock};
}
export const TOURNAMENT_DEFINITIONS=Object.freeze(CONFIG.tournaments.map(x=>deepFreeze(TournamentDefinition(x))));
function deepFreeze(x){if(x&&typeof x==='object'){Object.values(x).forEach(deepFreeze);Object.freeze(x)}return x}
export const BROOKLYN_CROWN=TOURNAMENT_DEFINITIONS[0];
export function isOfficialDefinition(def){return TOURNAMENT_DEFINITIONS.some(x=>same(x,def))}
export function isUnlocked(def,profile){const d=TournamentDefinition(def),s=profile?.stats??{};return (s.wins??0)>=d.unlock.minWins&&(s.championships??0)>=d.unlock.minChampionships}
function initial({tournamentId,definition,entrants,difficulty,playerId}){
 id(tournamentId);id(playerId);level(difficulty);const d=TournamentDefinition(definition);
 check(Array.isArray(entrants)&&entrants.length===d.participantCount,'Incorrect entrant count');
 const es=entrants.map(e=>{check(e&&['local-player','ai'].includes(e.kind),'Invalid entrant kind');return {id:id(e.id),kind:e.kind,isCPU:e.kind==='ai',label:e.kind==='ai'?'CPU':'Player'}});
 check(new Set(es.map(e=>e.id)).size===es.length&&es.filter(e=>!e.isCPU).length===1&&es.some(e=>e.id===playerId&&!e.isCPU),'One local player and distinct CPU entrants required');
 const rounds=[];for(let n=d.participantCount,r=0;n>=2;n/=2,r++)rounds.push(Array.from({length:n/2},(_,i)=>({id:id(tournamentId+':'+r+':'+i),stage:stage(n),players:r===0?[es[i*2].id,es[i*2+1].id]:[null,null],result:null})));
 return {version:VERSION,tournamentId,definition:d,difficulty,playerId,entrants:es,rounds,played:[],offer:null,adContinued:false,continueReceipt:null,champion:null,completedAt:null};
}
function ready(s){if(s.offer||s.champion)return [];const r=s.rounds.find(x=>x.some(m=>!m.result));return r?r.filter(m=>!m.result&&m.players.every(Boolean)):[]}
function locate(s,matchId){const r=s.rounds.findIndex(row=>row.some(m=>m.id===matchId));check(r>=0,'Unknown bracket match');const i=s.rounds[r].findIndex(m=>m.id===matchId);return [r,i,s.rounds[r][i]]}
function advanceWinner(s,r,i,m,at){if(r<s.rounds.length-1)s.rounds[r+1][Math.floor(i/2)].players[i%2]=m.result.winner;else{s.champion=m.result.winner;s.completedAt=at}}
function apply(s,a){
 if(a.type==='record'){
  const result=validateResult(a.result);timestamp(a.completedAt);check(same(result.streakConfig,CONFIG.match.streak),'Tournament match must use current streak rules');const old=s.played.find(x=>x.result.matchId===result.matchId);
  if(old){check(same(old.result,result)&&old.completedAt===a.completedAt,'Conflicting result');return false}
  const [r,i,m]=locate(s,result.matchId);check(ready(s).some(x=>x.id===m.id)&&result.players.every(p=>m.players.includes(p)),'Wrong or unready match');
  check(s.played.every(x=>x.completedAt<=a.completedAt)&&(!s.continueReceipt||s.continueReceipt.completedAt<=a.completedAt),'Completion time moved backwards');
  m.result=result;s.played.push({stage:m.stage,result,completedAt:a.completedAt});
  if(m.players.includes(s.playerId)&&result.winner!==s.playerId&&s.difficulty!=='Hard'&&CONFIG.ads.maxContinuesPerRun>0&&!s.adContinued){
   s.offer={matchId:m.id,stage:m.stage};return true;
  }
  advanceWinner(s,r,i,m,a.completedAt);return true;
 }
 if(a.type==='decline'){
  check(s.offer,'No pending continue offer');const [r,i,m]=locate(s,s.offer.matchId);const at=s.played.find(x=>x.result.matchId===m.id).completedAt;
  s.offer=null;advanceWinner(s,r,i,m,at);return true;
 }
 if(a.type==='continue'){
  const t=a.token;check(t&&t.kind==='local-test-continue'&&t.playerId===s.playerId&&t.tournamentId===s.tournamentId,'Invalid continue token');id(t.attemptId);timestamp(t.completedAt);
  if(s.continueReceipt){check(same(s.continueReceipt,t),'Only one continue allowed');return false}
  check(s.difficulty!=='Hard'&&CONFIG.ads.maxContinuesPerRun>0&&!s.adContinued&&s.offer&&s.offer.matchId===t.matchId&&t.completedAt>=s.played.at(-1).completedAt,'Continue not eligible');
  const [, ,m]=locate(s,t.matchId);m.id=id(m.id+':retry1');m.result=null;s.offer=null;s.adContinued=true;s.continueReceipt=clone(t);return true;
 }
 throw Error('Unknown tournament event');
}
const key=id=>'blaze.tournament.v2:'+id;
export class TournamentRun{
 #s;#start;#history=[];#storage=null;
 constructor({tournamentId,definition=BROOKLYN_CROWN,entrants,difficulty,playerId,profile=null,storage=null}){
  const d=TournamentDefinition(definition);check(isUnlocked(d,profile),'Tournament locked');
  this.#start={tournamentId,definition:d,entrants:clone(entrants),difficulty,playerId};this.#s=initial(this.#start);
  if(storage){check(storage.getItem(key(tournamentId))===null,'Saved run exists; load it');storage.setItem(key(tournamentId),JSON.stringify(this.snapshot()));this.#storage=storage}
 }
 get state(){return clone(this.#s)} get readyMatches(){return clone(ready(this.#s))}
 snapshot(){return {schema:CONFIG.version,start:clone(this.#start),history:clone(this.#history)}}
 #commit(action){const next=clone(this.#s);if(!apply(next,action))return this.state;const history=[...this.#history,clone(action)];
  if(this.#storage)this.#storage.setItem(key(this.#s.tournamentId),JSON.stringify({schema:CONFIG.version,start:this.#start,history}));
  this.#s=next;this.#history=history;return this.state}
 record(result,completedAt){return this.#commit({type:'record',result,completedAt})}
 declineContinue(){return this.#commit({type:'decline'})}
 continueWithAd(token){return this.#commit({type:'continue',token})}
 settlement(){return settle(this.#s,this.snapshot())}
 static restore(snapshot,{storage=null}={}){
  check(snapshot&&snapshot.schema===CONFIG.version&&snapshot.start&&Array.isArray(snapshot.history),'Unsupported tournament save');
  const start=snapshot.start,d=TournamentDefinition(start.definition);
  // Unlock was checked at creation. Replaying a saved run does not re-lock it.
  const run=new TournamentRun({...start,profile:{stats:{wins:d.unlock.minWins,championships:d.unlock.minChampionships}}});
  for(const a of snapshot.history)run.#commit(a);check(same(run.snapshot(),snapshot),'Invalid tournament replay');run.#storage=storage;return run;
 }
 static load(storage,tournamentId){id(tournamentId);const raw=storage.getItem(key(tournamentId));check(raw!==null,'Saved tournament not found');const run=TournamentRun.restore(JSON.parse(raw),{storage});check(run.state.tournamentId===tournamentId,'Wrong saved tournament');return run}
}
export class BrooklynCrown extends TournamentRun{constructor(options){super({...options,definition:BROOKLYN_CROWN})}}
function settle(s,run){
 check(s.champion!==null&&!s.offer,'Tournament incomplete');
 const matches=s.played.filter(m=>m.result.players.includes(s.playerId)),last=matches.at(-1);
 const placement=s.champion===s.playerId?'Champion':last.stage==='Final'?'Runner-up':last.stage;
 const stages=[...new Set(matches.map(m=>m.stage))],roundCoins=stages.reduce((a,k)=>money(a,s.definition.rewards.roundCoins[k]),0);
 const championCoins=placement==='Champion'?s.definition.rewards.championCoins:0,matchWinCoins=matches.filter(m=>m.result.winner===s.playerId).length*CONFIG.economy.matchWin;
 const competitionPoints=s.difficulty==='Hard'&&!s.adContinued&&isOfficialDefinition(s.definition)?s.definition.rewards.placementPoints[placement]:0;
 return {version:VERSION,tournamentId:s.tournamentId,definitionId:s.definition.id,playerId:s.playerId,difficulty:s.difficulty,champion:s.champion,placement,adContinued:s.adContinued,completedAt:s.completedAt,roundCoins,championCoins,matchWinCoins,coins:money(roundCoins,championCoins),totalCoins:money(money(roundCoins,championCoins),matchWinCoins),competitionPoints,matchIds:matches.map(m=>m.result.matchId),run};
}
export function competitionPoints(runSnapshot){return TournamentRun.restore(runSnapshot).settlement().competitionPoints}
export function validateSettlement(s){check(s&&s.version===VERSION&&s.run,'Invalid settlement');const actual=TournamentRun.restore(s.run).settlement();check(same(s,actual),'Settlement does not replay');return actual}
