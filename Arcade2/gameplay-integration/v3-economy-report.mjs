// Deterministic paired progression fixtures, not a physical match or human retention forecast.
import {CONFIG,ProfileStore,memoryStorage,MatchManager,RewardedAds,BrooklynCrown,COSMETICS} from '../gameplay-systems/index.mjs';
import {AdController,dailyAdBudget} from './ads-adapter.mjs';
const DAY=86400000,START=Date.UTC(2026,11,1,12),id='you';
const entrants=[{id,kind:'local-player'},...Array.from({length:7},(_,i)=>({id:'cpu'+(i+1),kind:'ai'}))];
class TestProvider{
 listeners={r:new Set(),d:new Set(),f:new Set()};
 isAvailable(){return true}show(r){for(const f of this.listeners.r)f({attemptId:r.attemptId,localTest:true});return true}
 onRewarded(f){this.listeners.r.add(f);return ()=>this.listeners.r.delete(f)}
 onDismissed(f){this.listeners.d.add(f);return ()=>this.listeners.d.delete(f)}
 onFailed(f){this.listeners.f.add(f);return ()=>this.listeners.f.delete(f)}
}
function record(fixture,winner){
 const m=new MatchManager({matchId:fixture.id,players:fixture.players,streetRules:true});
 while(m.state.phase!=='finished'){const p=m.state.possession;m.dispatch(p===winner?{type:'shotMade',player:p,points:2}:{type:'turnover',player:p})}
 return m.result();
}
function cup(profile,day,placement,at){
 const t=new BrooklynCrown({tournamentId:'economy:'+day,entrants,difficulty:'Hard',playerId:id});
 while(!t.state.champion)for(const m of t.readyMatches){
  const local=m.players.includes(id),lose=local&&(placement==='Quarterfinal'&&m.stage==='Quarterfinal'||placement==='Semifinal'&&m.stage==='Semifinal'||placement==='Runner-up'&&m.stage==='Final');
  const w=local?(lose?m.players.find(x=>x!==id):id):m.players[0],r=record(m,w);t.record(r,at);if(local)profile.recordMatch(r,at);
 }
 const s=t.settlement();profile.recordTournament(s);return s;
}
function simulate(days,adViewer,placements=['Quarterfinal','Semifinal','Runner-up','Champion']){
 const profile=new ProfileStore({storage:memoryStorage(),playerId:id});let now=START,firstAffordable=null,adRewards=0,checkpoints=[];
 const cheapest=Math.min(...Object.values(COSMETICS)),provider=new TestProvider();
 const c=new AdController({profile,provider,now:()=>now,rewardSink:r=>{if(!r.providerEvent.localTest)throw Error('Not a fixture');const a=new RewardedAds(profile);a.begin({attemptId:r.attemptId,placement:r.placement,matchId:r.matchId??null});return a.completeTest(r.attemptId,r.completedAt).reward}});
 for(let d=0;d<days;d++){
  now=START+d*DAY;profile.recordLogin(now);const s=cup(profile,d,placements[d%placements.length],now);
  if(adViewer){
   c.request({attemptId:'bonus:'+d,placement:'DailyBonus'});
   for(const matchId of s.matchIds)c.request({attemptId:'double:'+matchId,placement:'PostMatchDouble',matchId});
  }
  const b=dailyAdBudget(profile,now);if(b.adCoins>b.organic*(2-1)||b.adCount>CONFIG.ads.maxDailyRewards)throw Error('Ad budget violation');adRewards+=b.adCount;
  if(firstAffordable===null&&profile.state.blazeCoins>=cheapest)firstAffordable=d+1;
  checkpoints.push({day:d+1,coins:profile.state.blazeCoins,adRewards:b.adCount});
 }
 return {days,adViewer,coins:profile.state.blazeCoins,wins:profile.state.stats.wins,losses:profile.state.stats.losses,tournaments:profile.state.stats.tournaments,championships:profile.state.stats.championships,firstAffordableTournament:firstAffordable,adRewards,checkpoints};
}
const results=[];
for(const days of [7,30]){const noAds=simulate(days,false),withAds=simulate(days,true),ratio=withAds.coins/noAds.coins;const worstNoAds=simulate(days,false,['Quarterfinal']),worstAds=simulate(days,true,['Quarterfinal']);
 const worstRatio=worstAds.coins/worstNoAds.coins,acceptance=noAds.firstAffordableTournament<=3&&worstNoAds.firstAffordableTournament<=3&&ratio<=2&&worstRatio<=2;
 results.push({days,noAds,withAds,ratio,allQuarterfinalLosses:{noAds:worstNoAds,withAds:worstAds,ratio:worstRatio},acceptance});
}
console.log(JSON.stringify({model:'Matched tournament results, daily login, no spending, direct ad rewards only; ad continues excluded from paired outcome comparison',results},null,2));
if(results.some(r=>!r.acceptance))process.exitCode=1;
