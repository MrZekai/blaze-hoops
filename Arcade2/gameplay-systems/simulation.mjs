import {CONFIG,LEVELS} from './config.mjs';
import {check,int} from './rules.mjs';
import {MatchManager} from './match.mjs';
import {OpponentBrain,seededRandom} from './opponent.mjs';
// Headless policy calibration, NOT actual physics or a live match. Both actors use
// exactly the same observation distribution and the same shot resolver. Difficulty
// only changes delayed decision policy and shot selection. No score/accuracy bonus.
export function shotProbability(quality){check(Number.isFinite(quality)&&quality>=0&&quality<=1,'Invalid shot quality');return .06+.75*quality}
export function simulateMatch(difficulty,seed,{matchId='simulation:'+seed,players=['Subject','Baseline'],baselineDifficulty='Medium',includeRecord=false}={}){
 int(seed,0,4294967295);const rng=seededRandom(seed);
 const levels=[difficulty,baselineDifficulty],brains=levels.map((l,i)=>new OpponentBrain(l,{seed:(seed^((i+1)*0x9e3779b9))>>>0}));
 const m=new MatchManager({matchId,players,firstPossession:players[seed%2]});
 let iterations=0,qualitySum=0,opportunities=0;
 while(m.state.phase!=='finished'){
  check(++iterations<=2000,'Simulation did not terminate');
  const s=m.state,i=players.indexOf(s.possession),brain=brains[i],q=rng();
  const observation={hasBall:true,opponentHasBall:false,distanceToHoop:4,distanceToOpponent:1.2,openLane:rng(),shotQuality:q,opponentShot:0,looseBallDistance:1,shotClockMs:s.shotClockMs};
  brain.reset();brain.update(s.elapsedMs,observation);
  const a=m.dispatch({type:'tick',dt:CONFIG.opponent[levels[i]].maxReactionMs}).state;
  if(a.phase==='finished'||a.possession!==s.possession)continue;
  const decision=brain.update(a.elapsedMs,observation);check(decision,'Missing simulated decision');
  if(i===0)opportunities++;
  if(decision.action==='Shoot'||decision.action==='Finish'){
   if(i===0)qualitySum+=q;
   const hit=rng()<shotProbability(q),points=rng()<.45?2:1;
   m.dispatch(hit?{type:'shotMade',player:s.possession,points}:{type:'shotMissed',player:s.possession});
   if(!hit&&m.state.phase!=='finished')m.dispatch({type:'turnover',player:s.possession});
  }else m.dispatch({type:'tick',dt:1700});
 }
 const r=m.result();return {attempts:r.attempts[0],hits:r.hits[0],opponentAttempts:r.attempts[1],opponentHits:r.hits[1],won:r.winner===players[0],qualitySum,opportunities,...(includeRecord?{record:r}:{})};
}
export function calibrate(n=1000,seed=92717){
 int(n,1,10000);const out=[];
 for(const difficulty of LEVELS){
  const rng=seededRandom(seed),total={matches:n,attempts:0,hits:0,opponentAttempts:0,opponentHits:0,wins:0,qualitySum:0,opportunities:0,zeroShotMatches:0};
  for(let i=0;i<n;i++){const r=simulateMatch(difficulty,Math.floor(rng()*4294967296));for(const k of ['attempts','hits','opponentAttempts','opponentHits','qualitySum','opportunities'])total[k]+=r[k];total.wins+=Number(r.won);total.zeroShotMatches+=Number(!r.attempts)}
  out.push({difficulty,...total,hitRate:total.hits/total.attempts,baselineHitRate:total.opponentHits/total.opponentAttempts,averageShotQuality:total.qualitySum/total.attempts,target:CONFIG.opponent[difficulty].simulationHitRange});
 }
 return out;
}
