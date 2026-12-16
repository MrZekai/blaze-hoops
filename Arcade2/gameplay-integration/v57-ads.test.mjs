import test from 'node:test'
import assert from 'node:assert/strict'
import {ProfileStore,memoryStorage,MatchManager,RewardedAds,COSMETICS} from '../gameplay-systems/index.mjs'
import {AdHub,NoAds} from './ads-adapter.mjs'
import {createProgress} from './progress-v4.mjs'
import {createCareer} from './career.mjs'
import {shouldShowInterstitial,bannerAllowed,nativeBridge,createNativeAds,NativeAds,TRANSITION_RESULT_HOME,BANNER_SCREENS} from './ads-native57.mjs'

const at=Date.UTC(2026,11,15,12)
const OK={matchesThisSession:3,matchesSinceLastInterstitial:3,sessionIndex:2,rewardedWatchedThisMatch:false,mode:TRANSITION_RESULT_HOME}

test('interstitial: allowed only when every rule holds',()=>{
 assert.equal(shouldShowInterstitial(OK),true)
 assert.equal(shouldShowInterstitial({...OK,matchesSinceLastInterstitial:10,matchesThisSession:12,sessionIndex:9}),true)
})
test('interstitial: never in the first-ever session',()=>{
 assert.equal(shouldShowInterstitial({...OK,sessionIndex:1}),false)
 assert.equal(shouldShowInterstitial({...OK,sessionIndex:0}),false)
})
test('interstitial: needs three completed matches since the last one',()=>{
 for(const n of [0,1,2])assert.equal(shouldShowInterstitial({...OK,matchesSinceLastInterstitial:n}),false)
 assert.equal(shouldShowInterstitial({...OK,matchesThisSession:0}),false)
})
test('interstitial: never after a rewarded ad for this match',()=>{
 assert.equal(shouldShowInterstitial({...OK,rewardedWatchedThisMatch:true}),false)
})
test('interstitial: only the result -> home transition',()=>{
 for(const mode of [undefined,null,'app-load','exit','pause','play','mid-match','tournament-round','result->bracket','home','result','home->result'])assert.equal(shouldShowInterstitial({...OK,mode}),false,String(mode))
 assert.equal(shouldShowInterstitial(),false)
 assert.equal(shouldShowInterstitial({}),false)
 assert.equal(shouldShowInterstitial({...OK,sessionIndex:NaN}),false)
})
test('banner: calm menu screens only',()=>{
 for(const s of ['home','locker','records','career','settings'])assert.equal(bannerAllowed(s),true,s)
 for(const s of ['play','pause','result','intro','loading','preparing','bracket','instructions','report','dialog','error','',undefined,null,'rewardOffer'])assert.equal(bannerAllowed(s),false,String(s))
 assert.deepEqual([...BANNER_SCREENS],['home','locker','records','career','settings'])
})

// ---- provider ----
class FakeBridge{
 calls=[];showRewarded(id){this.calls.push(['rewarded',id])}showInterstitial(){this.calls.push(['interstitial'])}setBanner(on){this.calls.push(['banner',on])}requestState(){this.calls.push(['state'])}
}
function win(bridge){const w={};if(bridge)w.BlazeAdsNative=bridge;return w}
const win2=(m,p)=>({matchId:m,players:['you','cpu'],...p})
function won(fixture,winner=fixture.players[0]){const m=new MatchManager({...fixture,streetRules:true});while(m.state.phase!=='finished'){const p=m.state.possession;m.dispatch(p===winner?{type:'shotMade',player:p,points:2}:{type:'turnover',player:p})}return m.result()}
function setup({ready=true}={}){
 const storage=memoryStorage(),profile=new ProfileStore({storage,playerId:'you'}),progress=createProgress(storage,profile,()=>at)
 profile.recordMatch(won(win2('m1')),at)
 const bridge=new FakeBridge(),w=win(bridge),states=[],native=createNativeAds(w,(e,s)=>states.push(e.type))
 const sink=r=>{const a=new RewardedAds(profile);a.begin({attemptId:r.attemptId,placement:r.placement,matchId:r.matchId??null,run:r.run??null});return a.completeTest(r.attemptId,r.completedAt).reward}
 const events=[],hub=new AdHub({profile,progress,provider:native,rewardSink:sink,now:()=>at,emit:e=>events.push(e)})
 if(ready)w.__blazeAdEvent({type:'ready',rewarded:true,interstitial:true})
 return {storage,profile,progress,bridge,w,native,hub,events,states}
}
const PM={placement:'PostMatchDouble',matchId:'m1'}
const coins=s=>s.profile.state.blazeCoins
const emit=(s,e)=>s.w.__blazeAdEvent(e)

test('no bridge: createNativeAds is null and NoAds stays in charge',()=>{
 assert.equal(nativeBridge(win(null)),null)
 assert.equal(createNativeAds(win(null)),null)
 assert.equal(nativeBridge({BlazeAdsNative:{}}),null)
 const storage=memoryStorage(),profile=new ProfileStore({storage,playerId:'you'}),progress=createProgress(storage,profile,()=>at)
 profile.recordMatch(won(win2('m1')),at)
 const hub=new AdHub({profile,progress,provider:new NoAds(),now:()=>at})
 assert.equal(hub.request({attemptId:'x',...PM}).accepted,false)
})
test('native provider installs window.__blazeAdEvent and implements the provider interface',()=>{
 const s=setup({ready:false})
 assert.equal(typeof s.w.__blazeAdEvent,'function')
 for(const n of ['isAvailable','show','onRewarded','onDismissed','onFailed'])assert.equal(typeof s.native[n],'function')
 assert.equal(s.native.isAvailable('PostMatchDouble'),false)
 emit(s,{type:'ready',rewarded:true,interstitial:false})
 assert.equal(s.native.isAvailable('PostMatchDouble'),true)
})
test('not ready: offer hidden, direct show reports false, no bridge call',()=>{
 const s=setup({ready:false})
 assert.equal(s.hub.offer(PM).eligible,false)
 assert.equal(s.hub.request({attemptId:'a',...PM}).accepted,false)
 assert.equal(s.native.show({attemptId:'b'}),false)
 assert.deepEqual(s.bridge.calls,[])
})
test('ready flips to not-ready while a request is open: the existing adFailed path fires',()=>{
 const s=setup();assert.ok(s.hub.request({attemptId:'a',...PM}).accepted)
 emit(s,{type:'rewardedFailed',attemptId:'a',reason:'NotReady'})
 assert.equal(s.events.at(-1).type,'adFailed');assert.equal(s.events.at(-1).reason,'NotReady')
 assert.equal(coins(s),s.profile.state.blazeCoins)
})
test('reward is paid only on rewardEarned with the matching attemptId, once',()=>{
 const s=setup(),before=coins(s)
 assert.ok(s.hub.request({attemptId:'a1',...PM}).accepted)
 assert.deepEqual(s.bridge.calls,[['rewarded','a1']])
 emit(s,{type:'rewardEarned',attemptId:'other'});assert.equal(coins(s),before)
 emit(s,{type:'adOpened',format:'rewarded'});emit(s,{type:'adClosed',format:'rewarded'})
 assert.equal(coins(s),before,'closing without a reward event pays nothing')
})
test('reward earned pays once, duplicate events do not pay again',()=>{
 const s=setup(),before=coins(s)
 assert.ok(s.hub.request({attemptId:'a1',...PM}).accepted)
 emit(s,{type:'adOpened',format:'rewarded'})
 emit(s,{type:'rewardEarned',attemptId:'a1',rewardType:'coins',amount:1})
 const after=coins(s);assert.ok(after>before)
 emit(s,{type:'rewardEarned',attemptId:'a1'});emit(s,{type:'rewardedDismissed',attemptId:'a1'});emit(s,{type:'adClosed',format:'rewarded'})
 assert.equal(coins(s),after)
 assert.equal(s.events.filter(e=>e.type==='adRewarded').length,1)
})
test('dismissed without reward pays nothing and releases the one-at-a-time lock',()=>{
 const s=setup(),before=coins(s)
 assert.ok(s.hub.request({attemptId:'a1',...PM}).accepted)
 assert.equal(s.hub.request({attemptId:'a2',placement:'ExtraQuest'}).reason,'AdInProgress')
 emit(s,{type:'rewardedDismissed',attemptId:'a1'})
 assert.equal(coins(s),before);assert.equal(s.events.at(-1).type,'adDismissed')
 assert.ok(s.hub.request({attemptId:'a3',placement:'ExtraQuest'}).accepted)
})
test('closed rewarded ad with no outcome event does not leave the request pending',()=>{
 const s=setup();s.hub.request({attemptId:'a1',...PM})
 emit(s,{type:'adClosed',format:'rewarded'})
 assert.equal(s.events.at(-1).type,'adDismissed')
 assert.ok(s.hub.request({attemptId:'a2',placement:'ExtraQuest'}).accepted)
})
test('failed-to-show releases the lock and pays nothing',()=>{
 const s=setup(),before=coins(s);s.hub.request({attemptId:'a1',...PM})
 emit(s,{type:'rewardedFailed',attemptId:'a1',reason:'ShowFailed'})
 assert.equal(coins(s),before);assert.equal(s.events.at(-1).type,'adFailed')
})
test('events for an attempt the page never started are ignored',()=>{
 const s=setup(),before=coins(s)
 assert.equal(emit(s,{type:'rewardEarned',attemptId:'ghost'}),false)
 s.hub.request({attemptId:'a1',...PM})
 assert.equal(emit(s,{type:'rewardEarned',attemptId:'ghost'}),false)
 assert.equal(coins(s),before)
})
test('malformed or unknown native events are rejected without throwing',()=>{
 const s=setup()
 for(const e of [null,undefined,42,'x',{},{type:5},{type:'nope'},[]])assert.equal(s.w.__blazeAdEvent(e),false)
})
test('daily cap still governs: the shared limit blocks further offers whatever the provider says',()=>{
 const s=setup(),items=Object.keys(COSMETICS)
 const play=(id,ctx)=>{assert.ok(s.hub.request({attemptId:id,...ctx}).accepted,id);emit(s,{type:'rewardEarned',attemptId:id});emit(s,{type:'rewardedDismissed',attemptId:id})}
 for(const [i,item] of items.entries())play('t'+i,{placement:'CosmeticTrial',item})
 play('q',{placement:'ExtraQuest'});play('pm',PM)
 assert.equal(s.hub.usedToday(),6)
 assert.equal(s.hub.offer({placement:'DailyBonus'}).reason,'DailyLimit')
 assert.equal(s.hub.request({attemptId:'late',placement:'DailyBonus'}).accepted,false)
 assert.equal(s.native.isAvailable('DailyBonus'),true,'provider alone would still say yes; the cap is what blocks')
})
test('Hard tournament never offers continue-by-ad through the native provider (Medium does, as before)',()=>{
 const s=setup()
 for(const [level,expected] of [['Hard',false],['Medium',true]]){
  const career=createCareer(memoryStorage(),won,()=>at,{continueAvailable:()=>true})
  career.start(level);const first=career.next();career.finish(won(first,first.players[1]))
  const hub=new AdHub({profile:career.profile,progress:createProgress(memoryStorage(),career.profile,()=>at),provider:s.native,rewardSink:()=>({}),now:()=>at,emit:()=>{}})
  assert.equal(hub.offer({placement:'TournamentContinue',run:career.run}).eligible,expected,level)
 }
})
test('interstitial and banner go through the bridge only when allowed by readiness/state',()=>{
 const s=setup({ready:false})
 assert.equal(s.native.showInterstitial(),false);assert.deepEqual(s.bridge.calls,[])
 emit(s,{type:'ready',rewarded:false,interstitial:true})
 assert.equal(s.native.showInterstitial(),true);assert.deepEqual(s.bridge.calls,[['interstitial']])
 emit(s,{type:'adOpened',format:'interstitial'});assert.equal(s.native.state.fullscreen,true)
 assert.equal(s.native.showInterstitial(),false,'no second full-screen ad while one is open')
 emit(s,{type:'adClosed',format:'interstitial'});assert.equal(s.native.state.fullscreen,false)
 s.native.setBanner(true);s.native.setBanner(true);s.native.setBanner(false)
 assert.deepEqual(s.bridge.calls.filter(c=>c[0]==='banner'),[['banner',true],['banner',false]])
 emit(s,{type:'bannerState',visible:true,heightPx:150});assert.equal(s.native.state.banner,true);assert.equal(s.native.state.bannerHeightPx,150)
})
test('a throwing bridge never breaks the game: show reports false',()=>{
 const s=setup();s.bridge.showRewarded=()=>{throw Error('x')}
 assert.equal(s.native.show({attemptId:'a'}),false)
 s.bridge.showInterstitial=()=>{throw Error('x')};assert.equal(s.native.showInterstitial(),false)
 assert.equal(s.native.isAvailable('PostMatchDouble'),true)
})
test('privacy options are offered only when native reports them as required',()=>{
 const s=setup({ready:false});let shown=0;s.bridge.showPrivacyOptions=()=>{shown++}
 assert.equal(s.native.showPrivacyOptions(),false);assert.equal(shown,0)
 emit(s,{type:'ready',rewarded:false,interstitial:false,privacyOptions:true})
 assert.equal(s.native.state.privacyOptions,true);assert.equal(s.native.showPrivacyOptions(),true);assert.equal(shown,1)
})
