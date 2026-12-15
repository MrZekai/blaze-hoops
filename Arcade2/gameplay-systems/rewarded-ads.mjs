import {AD_COINS,check,id,clone} from './rules.mjs';
// Test-only hooks. No provider, SDK, network, real ad playback or production verification.
export class RewardedAds{
 #profile;#pending=new Map();
 constructor(profile){check(profile&&typeof profile.creditAdReceipt==='function','Profile port required');this.#profile=profile}
 begin(attemptId){id(attemptId);check(!this.#pending.has(attemptId),'Duplicate attempt');const a={attemptId,placement:'PostMatchCosmetic',mode:'local-test',state:'pending',reward:{currency:'Blaze Coins',amount:AD_COINS,use:'cosmetic-only'}};this.#pending.set(attemptId,a);return clone(a)}
 cancel(attemptId){const a=this.#pending.get(id(attemptId));check(a&&a.state==='pending','No pending attempt');a.state='cancelled';return clone(a)}
 completeTest(attemptId){const a=this.#pending.get(id(attemptId));check(a&&['pending','completed'].includes(a.state),'No eligible attempt');const r=this.#profile.creditAdReceipt({attemptId,placement:a.placement,mode:a.mode});a.state='completed';return {applied:r.applied,reward:clone(a.reward),profile:r.profile}}
}
