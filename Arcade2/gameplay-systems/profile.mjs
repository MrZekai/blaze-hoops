import {CONFIG} from './config.mjs';
import {VERSION,check,id,int,country,clone,same,timestamp,dayNumber,money} from './rules.mjs';
import {validateResult} from './match.mjs';
import {validateSettlement,TournamentRun} from './tournament.mjs';
export const COSMETICS=Object.freeze(Object.fromEntries(Object.entries(CONFIG.economy.cosmetics).map(([k,t])=>[k,CONFIG.economy.cosmeticTiers[t]])));
export function memoryStorage(){const m=new Map();return {getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,String(v)),removeItem:k=>m.delete(k)}}
function name(x){check(typeof x==='string'&&x===x.trim()&&x.length>0&&x.length<=32,'Invalid player name');return x}
function validate(p,playerId){
 check(p&&p.schema===CONFIG.version&&p.version===VERSION&&p.playerId===playerId,'Unsupported profile schema; migration required');name(p.displayName);country(p.country);int(p.blazeCoins);
 const s=p.stats;for(const k of ['wins','losses','bestWinStreak','tournaments','championships','bestMatchScore','blazeBaskets'])int(s?.[k]);
 check(Number.isSafeInteger(s.streak)&&Math.abs(s.streak)<=s.wins+s.losses&&s.bestWinStreak<=s.wins&&s.championships<=s.tournaments,'Invalid stats');
 check(Array.isArray(p.inventory)&&new Set(p.inventory).size===p.inventory.length&&p.inventory.every(x=>Object.hasOwn(COSMETICS,x)),'Invalid inventory');
 check(Array.isArray(p.receipts)&&new Set(p.receipts.map(r=>JSON.stringify([r.kind,r.id]))).size===p.receipts.length,'Invalid receipts');
 check(Array.isArray(p.tournamentHistory)&&p.daily&&typeof p.daily==='object'&&p.login,'Invalid progression data');
 int(p.login.streak);int(p.login.best);check(p.login.best>=p.login.streak,'Invalid login streak');if(p.login.lastDay!==null)int(p.login.lastDay);
 for(const d of Object.values(p.daily)){int(d.wins);int(d.blazeBaskets);int(d.adRewards,0,CONFIG.ads.maxDailyRewards);check(Array.isArray(d.claimed)&&new Set(d.claimed).size===d.claimed.length,'Invalid quest claims')}
 return p;
}
function daily(p,day){return p.daily[day]??(p.daily[day]={wins:0,blazeBaskets:0,claimed:[],adRewards:0})}
function quests(p,d){for(const q of CONFIG.daily.quests)if(d[q.metric]>=q.target&&!d.claimed.includes(q.id)){d.claimed.push(q.id);p.blazeCoins=money(p.blazeCoins,q.coins)}}
export class ProfileStore{
 #storage;#key;#player;
 constructor({storage,playerId,displayName='Player',countryCode=null}){
  check(storage&&typeof storage.getItem==='function'&&typeof storage.setItem==='function','Storage adapter required');this.#storage=storage;this.#player=id(playerId);this.#key='blaze.profile.v2:'+playerId;
  if(storage.getItem(this.#key)===null){check(storage.getItem('blaze.profile.v1:'+playerId)===null,'Legacy profile exists; explicit migration required');storage.setItem(this.#key,JSON.stringify({schema:CONFIG.version,version:VERSION,playerId,displayName:name(displayName),country:country(countryCode),stats:{wins:0,losses:0,streak:0,bestWinStreak:0,tournaments:0,championships:0,bestMatchScore:0,blazeBaskets:0},blazeCoins:0,inventory:[],receipts:[],tournamentHistory:[],daily:{},login:{lastDay:null,streak:0,best:0}}))}
  else this.#read();
 }
 #read(){return validate(JSON.parse(this.#storage.getItem(this.#key)),this.#player)}
 get state(){return clone(this.#read())}
 #apply(kind,key,data,fn){
  id(key);const p=this.#read(),r=p.receipts.find(r=>r.kind===kind&&r.id===key);
  if(r){check(same(r.data,data),'Conflicting receipt');return {applied:false,profile:clone(p),receipt:clone(r)}}
  const reward=fn(p)??null,receipt={kind,id:key,data:clone(data),reward:clone(reward)};p.receipts.push(receipt);validate(p,this.#player);this.#storage.setItem(this.#key,JSON.stringify(p));return {applied:true,profile:clone(p),receipt:clone(receipt)};
 }
 recordMatch(result,completedAt){
  const r=validateResult(result);timestamp(completedAt);const i=r.players.indexOf(this.#player);check(i>=0,'Wrong match player');
  return this.#apply('match',r.matchId,{result:r,completedAt},p=>{
   const s=p.stats,d=daily(p,dayNumber(completedAt)),win=r.winner===p.playerId;
   if(win){s.wins++;s.streak=Math.max(0,s.streak)+1;s.bestWinStreak=Math.max(s.bestWinStreak,s.streak);d.wins++;p.blazeCoins=money(p.blazeCoins,CONFIG.economy.matchWin)}else{s.losses++;s.streak=Math.min(0,s.streak)-1}
   s.bestMatchScore=Math.max(s.bestMatchScore,r.scores[i]);s.blazeBaskets=money(s.blazeBaskets,r.blazeBaskets[i]);d.blazeBaskets=money(d.blazeBaskets,r.blazeBaskets[i]);quests(p,d);return {baseCoins:win?CONFIG.economy.matchWin:0};
  });
 }
 recordTournament(settlement){
  const s=validateSettlement(settlement);check(s.playerId===this.#player,'Wrong tournament player');
  return this.#apply('tournament',s.tournamentId,s,p=>{
   const matches=TournamentRun.restore(s.run).state.played.filter(x=>x.result.players.includes(p.playerId));
   check(matches.every(m=>p.receipts.some(r=>r.kind==='match'&&r.id===m.result.matchId&&same(r.data,{result:m.result,completedAt:m.completedAt}))),'Record exact player matches first');
   p.stats.tournaments++;if(s.placement==='Champion')p.stats.championships++;p.blazeCoins=money(p.blazeCoins,s.coins);
   p.tournamentHistory.push({tournamentId:s.tournamentId,difficulty:s.difficulty,placement:s.placement,adContinued:s.adContinued,completedAt:s.completedAt});p.tournamentHistory.sort((a,b)=>a.completedAt-b.completedAt||a.tournamentId.localeCompare(b.tournamentId));return {coins:s.coins};
  });
 }
 recordLogin(at){
  const day=dayNumber(at);return this.#apply('login','day:'+day,{day},p=>{
   const l=p.login;check(l.lastDay===null||day>l.lastDay,'Login date moved backwards');
   l.streak=l.lastDay!==null&&day===l.lastDay+1?l.streak+1:1;l.lastDay=day;l.best=Math.max(l.best,l.streak);
   const coins=CONFIG.daily.loginCoins[Math.min(l.streak,CONFIG.daily.loginCoins.length)-1];p.blazeCoins=money(p.blazeCoins,coins);return {coins,streak:l.streak};
  });
 }
 dailyProgress(at){const p=this.#read(),day=dayNumber(at),d=daily(p,day);return {day,login:clone(p.login),quests:CONFIG.daily.quests.map(q=>({...q,progress:Math.min(d[q.metric],q.target),claimed:d.claimed.includes(q.id)})),adRewards:d.adRewards,adLimit:CONFIG.ads.maxDailyRewards}}
 purchaseCosmetic(item){check(Object.hasOwn(COSMETICS,item),'Unknown cosmetic');return this.#apply('purchase',item,{item},p=>{check(!p.inventory.includes(item)&&p.blazeCoins>=COSMETICS[item],'Insufficient coins or owned');p.blazeCoins-=COSMETICS[item];p.inventory.push(item);return {coins:-COSMETICS[item]}})}
 // V4: coins for a completed extra daily goal. Its own receipt kind, so it never counts
 // as organic income for the ad budget and never counts as an ad reward.
 recordBonus({bonusId,coins,completedAt,source}){
  id(bonusId);int(coins,1,1000);timestamp(completedAt);check(typeof source==='string'&&source.length<=40,'Invalid bonus source');
  return this.#apply('bonus',bonusId,{coins,completedAt,source},p=>{p.blazeCoins=money(p.blazeCoins,coins);return {coins}});
 }
 getAdReceipt(attemptId){id(attemptId);const r=this.#read().receipts.find(r=>r.kind==='ad'&&r.id===attemptId);return r?clone(r):null}
 // Internal local-test callback port, never wire directly to production UI.
 grantAd({attemptId,placement,mode,completedAt,matchId=null,tournamentId=null,runSnapshot=null}){
  check(mode==='local-test'&&CONFIG.ads.placements.includes(placement),'No live ad provider');id(attemptId);timestamp(completedAt);
  const old=this.getAdReceipt(attemptId);
  if(old){check(old.data.placement===placement&&old.data.matchId===matchId&&old.data.tournamentId===tournamentId,'Conflicting ad receipt');return {applied:false,profile:this.state,receipt:old}}
  const day=dayNumber(completedAt),data={placement,mode,completedAt,matchId,tournamentId,day};
  return this.#apply('ad',attemptId,data,p=>{
   const d=daily(p,day);check(d.adRewards<CONFIG.ads.maxDailyRewards,'Daily ad reward limit reached');let coins=0,token=null;
   if(placement==='PostMatchDouble'){
    id(matchId);check(tournamentId===null,'Unexpected tournament ID');const m=p.receipts.find(r=>r.kind==='match'&&r.id===matchId);
    check(m&&m.reward.baseCoins>0&&m.data.completedAt<=completedAt&&dayNumber(m.data.completedAt)===day,'No eligible same-day match win');
    check(!p.receipts.some(r=>r.kind==='ad'&&r.data.placement===placement&&r.data.matchId===matchId),'Match reward already doubled');coins=m.reward.baseCoins;
   }else if(placement==='DailyBonus'){
    check(matchId===null&&tournamentId===null,'Unexpected target');check(!p.receipts.some(r=>r.kind==='ad'&&r.data.placement===placement&&r.data.day===day),'Daily bonus already claimed');coins=CONFIG.ads.dailyBonusCoins;
   }else{
    id(tournamentId);id(matchId);
    const run=TournamentRun.restore(runSnapshot).state;check(CONFIG.ads.maxContinuesPerRun>0&&run.tournamentId===tournamentId&&run.playerId===p.playerId&&run.difficulty!=='Hard'&&!run.adContinued&&run.offer?.matchId===matchId&&run.played.at(-1).completedAt<=completedAt,'Continue not eligible');
    check(!p.receipts.some(r=>r.kind==='ad'&&r.data.placement===placement&&r.data.tournamentId===tournamentId),'Continue already granted');
    token={kind:'local-test-continue',attemptId,tournamentId,matchId,playerId:p.playerId,completedAt};
   }
   d.adRewards++;p.blazeCoins=money(p.blazeCoins,coins);return {coins,token,use:'cosmetic-only-or-unranked-continue'};
  });
 }
}
