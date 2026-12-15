import {VERSION,REWARDS,check,id,level,clone,same,timestamp} from './rules.mjs';
import {validateResult} from './match.mjs';
export class BrooklynCrown{
 #s;#receipts=new Map();
 constructor({tournamentId,entrants,difficulty,playerId}){
  id(tournamentId);id(playerId);level(difficulty);check(Array.isArray(entrants)&&entrants.length===8,'Eight entrants required');
  const es=entrants.map(e=>{check(e&&['local-player','ai'].includes(e.kind),'Invalid entrant');return {id:id(e.id),kind:e.kind}});
  check(new Set(es.map(e=>e.id)).size===8&&es.filter(e=>e.kind==='local-player').length===1&&es.some(e=>e.id===playerId&&e.kind==='local-player'),'One local player and seven AI entrants required');
  const rounds=['Quarterfinal','Semifinal','Final'].map((stage,r)=>Array.from({length:4>>r},(_,i)=>({id:id(tournamentId+':'+r+':'+i),stage,players:r===0?[es[2*i].id,es[2*i+1].id]:[null,null],result:null})));
  this.#s={version:VERSION,tournamentId,difficulty,playerId,entrants:es,rounds,champion:null,completedAt:null};
 }
 get state(){return clone(this.#s)}
 get readyMatches(){const round=this.#s.rounds.find(r=>r.some(m=>!m.result));return clone(round?round.filter(m=>!m.result&&m.players.every(Boolean)):[])}
 record(result,completedAt){
  const r=validateResult(result);timestamp(completedAt);const old=this.#receipts.get(r.matchId);
  if(old){check(same(old,{result:r,completedAt}),'Conflicting result');return this.state}
  const s=this.#s,ri=s.rounds.findIndex(round=>round.some(m=>m.id===r.matchId));check(ri>=0,'Unknown bracket match');const i=s.rounds[ri].findIndex(m=>m.id===r.matchId),m=s.rounds[ri][i];
  check(this.readyMatches.some(x=>x.id===m.id)&&r.players.every(p=>m.players.includes(p)),'Wrong or unready match');
  check(s.rounds.flat().every(m=>!m.result||m.result.completedAt<=completedAt),'Completion time moved backwards');
  m.result={...r,completedAt};this.#receipts.set(r.matchId,{result:r,completedAt});
  if(ri<2)s.rounds[ri+1][Math.floor(i/2)].players[i%2]=r.winner;else{s.champion=r.winner;s.completedAt=completedAt}return this.state;
 }
 settlement(){
  const s=this.#s;check(s.champion!==null,'Tournament incomplete');const matches=s.rounds.flat().filter(m=>m.players.includes(s.playerId));
  const last=matches.at(-1),placement=s.champion===s.playerId?'Champion':last.stage==='Final'?'Runner-up':last.stage;
  return {version:VERSION,tournamentId:s.tournamentId,playerId:s.playerId,difficulty:s.difficulty,champion:s.champion,placement,completedAt:s.completedAt,coins:REWARDS[placement][0],competitionPoints:s.difficulty==='Hard'?REWARDS[placement][1]:0,matchIds:matches.map(m=>m.id)};
 }
}
export function validateSettlement(s){
 check(s&&s.version===VERSION,'Invalid settlement');id(s.tournamentId);id(s.playerId);id(s.champion);level(s.difficulty);timestamp(s.completedAt);
 check(Object.hasOwn(REWARDS,s.placement)&&s.coins===REWARDS[s.placement][0]&&s.competitionPoints===(s.difficulty==='Hard'?REWARDS[s.placement][1]:0),'Invalid rewards');
 check((s.champion===s.playerId)===(s.placement==='Champion'),'Invalid champion');
 const count=s.placement==='Quarterfinal'?1:s.placement==='Semifinal'?2:3;
 check(Array.isArray(s.matchIds)&&s.matchIds.length===count&&new Set(s.matchIds).size===count,'Invalid match count');
 s.matchIds.forEach((m,i)=>{id(m);check(m.startsWith(s.tournamentId+':'+i+':'),'Wrong bracket match ID')});return clone(s);
}
