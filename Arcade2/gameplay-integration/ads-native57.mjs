// V5.7 native ads layer (Google TEST ads only in this build).
// - Pure policy helpers (interstitial timing, banner screens).
// - NativeAds: an ads-adapter provider (isAvailable/show/onRewarded/onDismissed/onFailed) backed by
//   window.BlazeAdsNative (Java, addJavascriptInterface) and window.__blazeAdEvent (native -> JS).
// Used ONLY when the native bridge exists. Browser builds and tests keep NoAds.
// Rewards: a reward event is forwarded only for the attempt id that JS itself passed to showRewarded.
// There is no server-side verification in this test build; the event is the SDK's client callback.

export const TRANSITION_RESULT_HOME='result->home'
export const MIN_MATCHES_BETWEEN_INTERSTITIALS=3
export const BANNER_SCREENS=Object.freeze(['home','locker','records','career','settings'])

// Interstitial: only on the result -> home transition, never in the first-ever session, at least
// three completed matches since the previous interstitial, never right after a rewarded ad for the same match.
export function shouldShowInterstitial({matchesThisSession=0,matchesSinceLastInterstitial=0,sessionIndex=0,rewardedWatchedThisMatch=false,mode=null}={}){
 const n=v=>Number.isFinite(v)?v:0
 return mode===TRANSITION_RESULT_HOME&&
  n(sessionIndex)>=2&&
  n(matchesThisSession)>=1&&
  n(matchesSinceLastInterstitial)>=MIN_MATCHES_BETWEEN_INTERSTITIALS&&
  rewardedWatchedThisMatch!==true
}

// Banner: calm menu screens only. Never play, pause, result, intro, a tournament bracket or any dialog holding a reward offer.
export function bannerAllowed(screen){return BANNER_SCREENS.includes(screen)}

export function nativeBridge(win=globalThis){
 const b=win?.BlazeAdsNative
 return b&&typeof b.showRewarded==='function'&&typeof b.showInterstitial==='function'&&typeof b.setBanner==='function'?b:null
}

const FORMATS=new Set(['rewarded','interstitial'])
export class NativeAds{
 #bridge;#win;#onState;#active=null;#earned=null;#bannerWanted=null
 #lis={rewarded:new Set(),dismissed:new Set(),failed:new Set()}
 state={rewarded:false,interstitial:false,privacyOptions:false,banner:false,bannerHeightPx:0,fullscreen:false,format:null}
 constructor({bridge,win=globalThis,onState=()=>{}}){
  if(!bridge)throw Error('Native bridge required')
  this.#bridge=bridge;this.#win=win;this.#onState=onState
  win.__blazeAdEvent=e=>this.handle(e)
 }
 // --- provider interface used by AdHub / AdController ---
 // Offers appear only while a rewarded ad is loaded.
 isAvailable(_placement){return this.state.rewarded===true&&this.#active===null}
 show({attemptId}){
  if(typeof attemptId!=='string'||!this.state.rewarded||this.#active!==null)return false
  this.#active=attemptId;this.#earned=null
  try{this.#bridge.showRewarded(attemptId)}catch{this.#active=null;return false}
  return true
 }
 onRewarded(f){this.#lis.rewarded.add(f);return ()=>this.#lis.rewarded.delete(f)}
 onDismissed(f){this.#lis.dismissed.add(f);return ()=>this.#lis.dismissed.delete(f)}
 onFailed(f){this.#lis.failed.add(f);return ()=>this.#lis.failed.delete(f)}
 // --- interstitial / banner ---
 showInterstitial(){
  if(!this.state.interstitial||this.state.fullscreen)return false
  try{this.#bridge.showInterstitial()}catch{return false}
  return true
 }
 setBanner(on){
  const want=!!on
  if(this.#bannerWanted===want)return
  this.#bannerWanted=want
  try{this.#bridge.setBanner(want)}catch{}
 }
 // EU/UK consent re-entry (UMP privacy options form); offered in Settings only when native says it is required.
 showPrivacyOptions(){if(!this.state.privacyOptions)return false;try{this.#bridge.showPrivacyOptions?.();return true}catch{return false}}
 requestState(){try{this.#bridge.requestState?.()}catch{}}
 // --- native -> JS ---
 #emit(kind,e){for(const f of [...this.#lis[kind]])try{f(e)}catch{}}
 handle(e){
  if(!e||typeof e!=='object'||typeof e.type!=='string')return false
  switch(e.type){
   case 'ready':
    this.state.rewarded=e.rewarded===true;this.state.interstitial=e.interstitial===true;this.state.privacyOptions=e.privacyOptions===true;break
   case 'adOpened':
    this.state.fullscreen=true;this.state.format=FORMATS.has(e.format)?e.format:null;break
   case 'adClosed':
    this.state.fullscreen=false;this.state.format=null
    // Safety net: a rewarded show that closed without any outcome event must not stay pending.
    if(e.format==='rewarded'&&this.#active!==null){const id=this.#active;this.#active=null;if(this.#earned!==id)this.#emit('dismissed',{attemptId:id,reason:'Closed'})}
    break
   case 'bannerState':
    this.state.banner=e.visible===true;this.state.bannerHeightPx=Number.isFinite(e.heightPx)?Math.max(0,e.heightPx):0;break
   case 'rewardEarned':{
    const id=this.#active
    if(id===null||e.attemptId!==id||this.#earned===id)return false
    this.#earned=id
    this.#emit('rewarded',{attemptId:id,verified:true,source:'admob-test',type:typeof e.rewardType==='string'?e.rewardType:null})
    break}
   case 'rewardedDismissed':{
    const id=this.#active
    if(id===null||e.attemptId!==id)return false
    this.#active=null
    if(this.#earned!==id)this.#emit('dismissed',{attemptId:id,reason:'Dismissed'})
    break}
   case 'rewardedFailed':{
    const id=this.#active
    if(id===null||e.attemptId!==id)return false
    this.#active=null
    this.#emit('failed',{attemptId:id,reason:typeof e.reason==='string'?e.reason:'Failed'})
    break}
   default:return false
  }
  this.#onState(e,this.state)
  return true
 }
 dispose(){if(this.#win.__blazeAdEvent)this.#win.__blazeAdEvent=undefined;this.#lis.rewarded.clear();this.#lis.dismissed.clear();this.#lis.failed.clear()}
}
export function createNativeAds(win=globalThis,onState){
 const bridge=nativeBridge(win)
 return bridge?new NativeAds({bridge,win,onState}):null
}
