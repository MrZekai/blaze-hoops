import {CONFIG,dayNumber,id,timestamp} from '../gameplay-systems/index.mjs';
import {V3} from '../gameplay-systems/v3-config.mjs';
// Single provider interface. Future Android SDK bridge implements these five methods.
// No production provider or reward verifier is present in this build.
export class NoAds{
 isAvailable(_placement){return false}
 show(_request){return false}
 onRewarded(_listener){return ()=>{}}
 onDismissed(_listener){return ()=>{}}
 onFailed(_listener){return ()=>{}}
}
function receiptDay(r){
 if(r.kind==='login'||r.kind==='ad')return r.data.day;
 if(r.kind==='match'||r.kind==='tournament')return dayNumber(r.data.completedAt);
 return null;
}
export function dailyAdBudget(profile,now){
 const day=dayNumber(now),receipts=profile.state.receipts.filter(r=>receiptDay(r)===day);
 // Conservative organic budget: count only explicit base match, round, champion and login receipts.
 // Quest coins are excluded, so direct ad coin rewards cannot exceed organic coin earnings.
 let organic=0,adCoins=0;
 for(const r of receipts){if(r.kind==='ad')adCoins+=r.reward?.coins??0;else if(r.kind==='match')organic+=r.reward?.baseCoins??0;else if(r.kind==='tournament'||r.kind==='login')organic+=r.reward?.coins??0}
 return {day,organic,adCoins,remaining:Math.max(0,Math.floor(organic*(V3.ads.maxCoinMultiplier-1))-adCoins),adCount:profile.dailyProgress(now).adRewards,adLimit:CONFIG.ads.maxDailyRewards};
}
export function adEligibility(profile,context,now){
 timestamp(now);const {placement,matchId=null,run=null}=context,budget=dailyAdBudget(profile,now),receipts=profile.state.receipts;
 const no=reason=>({eligible:false,reason,placement,coins:0,budget});
 if(!CONFIG.ads.placements.includes(placement))return no('PlacementNotAllowed');
 if(budget.adCount>=budget.adLimit)return no('DailyLimit');
 let coins=0,tournamentId=null,target=matchId;
 if(placement==='DailyBonus'){
  if(matchId!==null||run!==null)return no('InvalidTarget');
  if(receipts.some(r=>r.kind==='ad'&&r.data.placement===placement&&r.data.day===budget.day))return no('AlreadyClaimed');
  coins=CONFIG.ads.dailyBonusCoins;
 }else if(placement==='PostMatchDouble'){
  if(run!==null||typeof matchId!=='string')return no('InvalidTarget');
  const r=receipts.find(r=>r.kind==='match'&&r.id===matchId);
  if(!r||r.data.completedAt>now||receiptDay(r)!==budget.day||!(r.reward.baseCoins>0))return no('NoEligibleWin');
  if(receipts.some(r=>r.kind==='ad'&&r.data.placement===placement&&r.data.matchId===matchId))return no('AlreadyClaimed');
  coins=r.reward.baseCoins;
 }else{
  const s=run?.state;
  if(!s||s.playerId!==profile.state.playerId||s.difficulty==='Hard'||s.adContinued||!s.offer||CONFIG.ads.maxContinuesPerRun<1)return no('ContinueNotEligible');
  tournamentId=s.tournamentId;target=s.offer.matchId;
  if(matchId!==null&&matchId!==target)return no('InvalidTarget');
  if(receipts.some(r=>r.kind==='ad'&&r.data.placement===placement&&r.data.tournamentId===tournamentId))return no('AlreadyClaimed');
 }
 if(coins>budget.remaining)return no('OrganicCoinBudget');
 return {eligible:true,reason:'Eligible',placement,coins,matchId:target,tournamentId,budget};
}
export class AdController{
 #provider;#profile;#sink;#now;#emit;#pending=null;#closed=new Set();#unsub=[];
 constructor({profile,provider=new NoAds(),rewardSink=null,now=Date.now,emit=()=>{}}){
  for(const name of ['isAvailable','show','onRewarded','onDismissed','onFailed'])if(typeof provider[name]!=='function')throw Error('Invalid ad provider: '+name);
  if(!profile||typeof profile.dailyProgress!=='function'||typeof now!=='function'||typeof emit!=='function'||rewardSink!==null&&typeof rewardSink!=='function')throw Error('Invalid ad controller');
  this.#profile=profile;this.#provider=provider;this.#sink=rewardSink;this.#now=now;this.#emit=emit;
  this.#unsub=[provider.onRewarded(e=>this.#reward(e)),provider.onDismissed(e=>this.#close(e,'adDismissed')),provider.onFailed(e=>this.#close(e,'adFailed'))];
 }
 offer(context){
  const r=adEligibility(this.#profile,context,this.#now());
  if(!r.eligible)return r;
  return {...r,eligible:!this.#pending&&!!this.#sink&&this.#provider.isAvailable(r.placement),reason:this.#pending?'AdInProgress':!this.#sink||!this.#provider.isAvailable(r.placement)?'NoProvider':'Eligible'};
 }
 announce(context){const offer=this.offer(context);if(offer.eligible)this.#emit({type:'adOffer',offer});return offer}
 request({attemptId,...context}){
  id(attemptId);if(this.#closed.has(attemptId)||this.#profile.getAdReceipt(attemptId))return {accepted:false,reason:'DuplicateAttempt'};
  const offer=this.offer(context);if(!offer.eligible)return {accepted:false,reason:offer.reason};
  this.#pending={attemptId,context,offer};
  try{
   const shown=this.#provider.show({attemptId,placement:offer.placement,matchId:offer.matchId,tournamentId:offer.tournamentId});
   if(shown===false)this.#close({attemptId,reason:'Unavailable'},'adFailed');
   else if(shown&&typeof shown.then==='function')shown.catch(e=>this.#close({attemptId,reason:String(e)},'adFailed'));
  }catch(e){this.#close({attemptId,reason:String(e)},'adFailed')}
  return {accepted:true,attemptId};
 }
 #close(e,type){if(!e||this.#pending?.attemptId!==e.attemptId)return false;this.#closed.add(e.attemptId);this.#pending=null;this.#emit({type,attemptId:e.attemptId,reason:e.reason??null});return true}
 #reward(e){
  const p=this.#pending;if(!p||e?.attemptId!==p.attemptId||this.#closed.has(e.attemptId))return false;
  const now=this.#now(),offer=adEligibility(this.#profile,p.context,now);
  if(!offer.eligible||offer.matchId!==p.offer.matchId||offer.tournamentId!==p.offer.tournamentId){this.#close({attemptId:p.attemptId,reason:'EligibilityChanged'},'adFailed');return false}
  // Only an injected trusted bridge reward sink can commit a real reward. NoAds never reaches here.
  // Sink is synchronous and must provide durable idempotency and provider verification.
  this.#closed.add(p.attemptId);this.#pending=null;
  try{const reward=this.#sink({attemptId:p.attemptId,...p.context,offer,completedAt:now,providerEvent:e});this.#emit({type:'adRewarded',attemptId:p.attemptId,reward});return true}
  catch(err){this.#emit({type:'adFailed',attemptId:p.attemptId,reason:String(err)});return false}
 }
 busy(){return this.#pending!==null}
 dispose(){for(const f of this.#unsub)if(typeof f==='function')f();this.#pending=null}
}
// V4 hub: one daily limit (V4.ads.dailyLimit, default 6) across all five placements.
// V2 placements keep their stricter V2 rules (and their own sub-cap) through AdController.
// CosmeticTrial and ExtraQuest grant only a cosmetic trial or an extra goal slot: no Rep,
// no stat, no match advantage, and never during a match. NoAds hides every offer.
import {V4} from '../gameplay-systems/v4-config.mjs';
import {COSMETICS} from '../gameplay-systems/index.mjs';
export class AdHub{
 #provider;#profile;#progress;#now;#emit;#legacy;#pending=null;#closed=new Set();#seen=new Set();#unsub=[];#verified;
 constructor({profile,progress,provider=new NoAds(),rewardSink=null,now=Date.now,emit=()=>{},requireVerified=true}){
  this.#provider=provider;this.#profile=profile;this.#progress=progress;this.#now=now;this.#emit=emit;this.#verified=requireVerified;
  this.#legacy=new AdController({profile,provider,rewardSink,now,emit});
  this.#unsub=[provider.onRewarded(e=>this.#reward(e)),provider.onDismissed(e=>this.#close(e,'adDismissed')),provider.onFailed(e=>this.#close(e,'adFailed'))];
 }
 usedToday(){return this.#profile.dailyProgress(this.#now()).adRewards+this.#progress.adsToday()}
 offer(context){
  const {placement}=context,no=reason=>({eligible:false,reason,placement});
  if(!V4.ads.placements.includes(placement))return no('PlacementNotAllowed');
  if(this.usedToday()>=V4.ads.dailyLimit)return no('DailyLimit');
  if(placement==='CosmeticTrial'||placement==='ExtraQuest'){
   const s=this.#progress.state,p=this.#profile.state,day=dayNumber(this.#now());
   if(placement==='CosmeticTrial'){
    const item=context.item;
    if(!Object.hasOwn(COSMETICS,item))return no('InvalidTarget');
    if(p.inventory.includes(item)||s.trials[item])return no('AlreadyAvailable');
   }else if(s.extraQuest?.day===day)return no('AlreadyClaimed');
   if(this.#pending||this.#legacy.busy())return no('AdInProgress');
   if(!this.#provider.isAvailable(placement))return no('NoProvider');
   return {eligible:true,reason:'Eligible',placement,item:context.item??null,coins:0};
  }
  if(this.#pending)return no('AdInProgress');
  return this.#legacy.offer(context);
 }
 request({attemptId,...context}){
  id(attemptId);
  // V5.3: one ad at a time across all placements (V2 controller and V4 hub), one id per request.
  if(this.#seen.has(attemptId)||this.#closed.has(attemptId))return {accepted:false,reason:'DuplicateAttempt'};
  const offer=this.offer(context);if(!offer.eligible)return {accepted:false,reason:offer.reason};
  if(context.placement!=='CosmeticTrial'&&context.placement!=='ExtraQuest'){const r=this.#legacy.request({attemptId,...context});if(r.accepted)this.#seen.add(attemptId);return r}
  this.#seen.add(attemptId);
  this.#pending={attemptId,context};
  try{
   const shown=this.#provider.show({attemptId,placement:context.placement,matchId:null,tournamentId:null});
   if(shown===false)this.#close({attemptId,reason:'Unavailable'},'adFailed');
   else if(shown&&typeof shown.then==='function')shown.catch(e=>this.#close({attemptId,reason:String(e)},'adFailed'));
  }catch(e){this.#close({attemptId,reason:String(e)},'adFailed')}
  return {accepted:true,attemptId};
 }
 #close(e,type){if(!e||this.#pending?.attemptId!==e.attemptId)return false;this.#closed.add(e.attemptId);this.#pending=null;this.#emit({type,attemptId:e.attemptId,reason:e.reason??null});return true}
 #reward(e){
  const p=this.#pending;if(!p||e?.attemptId!==p.attemptId||this.#closed.has(e.attemptId))return false;
  // A production bridge must mark the callback verified (server-side verification) before any grant.
  if(this.#verified&&e.verified!==true){this.#close({attemptId:p.attemptId,reason:'Unverified'},'adFailed');return false}
  this.#closed.add(p.attemptId);this.#pending=null;
  const r=this.#progress.grantAd({attemptId:p.attemptId,placement:p.context.placement,item:p.context.item??null,at:this.#now()});
  this.#emit({type:'adRewarded',attemptId:p.attemptId,placement:p.context.placement,reward:r});return true;
 }
 dispose(){for(const f of this.#unsub)if(typeof f==='function')f();this.#legacy.dispose();this.#pending=null}
}
