import {Duel,cpuCourt} from './duel.mjs';
import {ReferenceBot} from './v3-bots.mjs';
import {validateResult} from '../gameplay-systems/index.mjs';
import {V3} from '../gameplay-systems/v3-config.mjs';
import {CourtBrain} from './tactics.mjs';
const levels=['Easy','Medium','Hard'],styles=['Passive','Driver','Shooter'];
const count=Number(process.argv[2]??100),selected=process.argv[3]??null;
if(!Number.isInteger(count)||count<1||count>1000||selected&&!levels.includes(selected))throw Error('Usage: node v3-benchmark.mjs [matchesPerDifficulty] [difficulty]');
const zero=()=>({matches:0,wins:0,shots:0,close:0,outside:0,illegalMidcourt:0,violations:0,totalViolations:0,driveIntents:0,directDriveIntents:0,crossoverIntents:0,offenseIntents:0,defenseIntents:0,reactionMs:0,decisions:0,mistakes:0,driveStops:0,drivePossessions:0});
function add(a,b){for(const k of Object.keys(a))a[k]+=b[k]}
function one(level,style,seed){
 const m=zero(),bot=new ReferenceBot(style);
 const spec={matchId:'v3:'+level+':'+style+':'+seed,difficulty:level,players:['test','cpu'],firstPossession:seed%2?'test':'cpu'};
 const g=new Duel(spec,cpuCourt(),{seed,human:'test',emit:e=>{
  if(e.type==='shotClockExpired'){m.totalViolations++;if(e.player==='cpu')m.violations++}
  if(e.type==='Release'&&e.player==='cpu'){m.shots++;if(e.distance<=V3.closeRange||e.kind==='lay'||e.kind==='dunk')m.close++;if(e.basePoints===2)m.outside++;if(e.backcourt&&Math.min(e.shotClockMs,e.remainingMs??Infinity)>V3.lateShotMs)m.illegalMidcourt++}
  if(e.type==='Decision'&&e.player==='cpu'){m.decisions++;m.mistakes+=Number(e.mistaken);if(e.ownership==='offense'){m.offenseIntents++;if(e.action==='Drive'||e.action==='Crossover')m.driveIntents++;if(e.action==='Drive')m.directDriveIntents++;if(e.action==='Crossover')m.crossoverIntents++}if(e.ownership==='defense'){m.defenseIntents++;m.reactionMs+=e.reactionMs}}
  if(e.type==='PossessionComplete'&&e.player==='test'&&e.move==='Drive'){m.drivePossessions++;m.driveStops+=Number(e.stopped)}
 }});
 for(let i=0;i<120*600&&!g.done;i++)g.step(bot.input(g));
 if(!g.done)throw Error('Benchmark match exceeded limit: '+spec.matchId);
 const r=g.match.result();validateResult(r);m.matches=1;m.wins=Number(r.winner==='cpu');return m;
}
function rates(m){return {...m,winRate:m.wins/m.matches,closeRate:m.close/Math.max(1,m.shots),outsideRate:m.outside/Math.max(1,m.shots),violationsPerMatch:m.violations/m.matches,totalViolationsPerMatch:m.totalViolations/m.matches,driveIntentRate:m.driveIntents/Math.max(1,m.offenseIntents),directDriveRate:m.directDriveIntents/Math.max(1,m.offenseIntents),crossoverRate:m.crossoverIntents/Math.max(1,m.offenseIntents),meanDefenseReactionMs:m.reactionMs/Math.max(1,m.defenseIntents),mistakeRate:m.mistakes/Math.max(1,m.decisions)}}
const output=[];
for(const difficulty of levels.filter(l=>!selected||selected===l)){
 const total=zero(),byBot=Object.fromEntries(styles.map(s=>[s,zero()]));
 for(let i=0;i<count;i++){const style=styles[i%3],r=one(difficulty,style,Math.imul(i+1,2654435761)>>>0);add(total,r);add(byBot[style],r)}
 const a=rates(total),winRange={Easy:[.20,.35],Medium:[.45,.55],Hard:[.65,.80]}[difficulty];
 output.push({difficulty,...a,byBot:Object.fromEntries(styles.map(s=>[s,byBot[s].matches?rates(byBot[s]):null])),acceptance:{close:a.closeRate>=.5,outside:a.outsideRate<=.25,midcourt:a.illegalMidcourt===0,clock:a.violationsPerMatch<1,winRate:a.winRate>=winRange[0]&&a.winRate<=winRange[1],winRange}});
}
console.log(JSON.stringify({referenceBots:styles,perDifficulty:count,physical:true,results:output},null,2));
