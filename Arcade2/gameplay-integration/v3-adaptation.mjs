// Controlled paired physical trials. Reset court geometry/RNG each trial, preserve
// only completed-possession memory. Test-only; never packaged in game.
import {Duel,cpuCourt} from './duel.mjs';
import {ReferenceBot} from './v3-bots.mjs';
import {DefenseMemory} from './tactics.mjs';
function play(level,seed,memory){
 const bot=new ReferenceBot('Driver');let completed=null;
 const g=new Duel({matchId:'adapt'+seed,players:['test','cpu'],firstPossession:'test',difficulty:level},cpuCourt(),{human:'test',seed,emit:e=>{if(e.type==='PossessionComplete'&&e.player==='test')completed=e}});
 g.players[1].brain.memory=memory;
 for(let i=0;i<120*60&&!completed;i++)g.step(bot.input(g));
 if(!completed)throw Error('Possession did not complete '+seed);return completed;
}
export function measureAdaptation(){
 const output=[];
 for(const level of ['Easy','Hard']){
  const learned=new DefenseMemory(level),training=[];
  for(let i=0;i<5;i++)training.push(play(level,10+i,learned));
  if(!training.every(e=>e.move==='Drive'))throw Error('Training was not repeated drives');
  const hint=learned.hint;let before=0,after=0,improved=0,worsened=0;
  // Freeze each trained memory at five real completed possessions; held-out trials do not teach one another.
  for(let i=0;i<50;i++){
   const memory=new DefenseMemory(level);
   for(const e of training)memory.completed({move:e.move,stopped:e.stopped});
   const a=play(level,100+i,new DefenseMemory(level)),b=play(level,100+i,memory);
   before+=Number(a.stopped);after+=Number(b.stopped);improved+=Number(!a.stopped&&b.stopped);worsened+=Number(a.stopped&&!b.stopped);
  }
  output.push({difficulty:level,training:training.length,hint,trials:50,before,after,improved,worsened,acceptance:level==='Hard'?after>before:after===before});
 }
 return output;
}
console.log(JSON.stringify({physical:true,results:measureAdaptation()},null,2));
