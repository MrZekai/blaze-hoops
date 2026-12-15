import {CONFIG} from './config.mjs';
import {check,id,clone,timestamp} from './rules.mjs';
// Test-only hooks. No provider, SDK, network, real ad playback or production verification.
export class RewardedAds{
 #profile;#pending=new Map();
 constructor(profile){check(profile&&typeof profile.grantAd==='function','Profile port required');this.#profile=profile}
 begin({attemptId,placement,matchId=null,run=null}){
  id(attemptId);check(CONFIG.ads.placements.includes(placement)&&!this.#pending.has(attemptId),'Invalid or duplicate ad attempt');
  let tournamentId=null;
  if(placement==='TournamentContinue'){
   const s=run?.state;check(s&&s.playerId===this.#profile.state.playerId&&s.difficulty!=='Hard'&&CONFIG.ads.maxContinuesPerRun>0&&!s.adContinued&&s.offer,'Continue not eligible');
   tournamentId=s.tournamentId;matchId=s.offer.matchId;
  }else if(placement==='PostMatchDouble')id(matchId);
  else check(matchId===null,'Unexpected match target');
  const a={attemptId,placement,matchId,tournamentId,mode:'local-test',state:'pending'};this.#pending.set(attemptId,{a,run});return clone(a);
 }
 cancel(attemptId){const p=this.#pending.get(id(attemptId));check(p&&p.a.state==='pending','No pending attempt');p.a.state='cancelled';return clone(p.a)}
 completeTest(attemptId,completedAt){
  timestamp(completedAt);const p=this.#pending.get(id(attemptId));check(p&&['pending','completed'].includes(p.a.state),'No eligible attempt');
  const {a,run}=p;const old=this.#profile.getAdReceipt(attemptId);
  if(a.placement==='TournamentContinue'&&!old){const s=run.state;check(s.difficulty!=='Hard'&&!s.adContinued&&s.offer?.matchId===a.matchId,'Continue no longer eligible')}
  const result=this.#profile.grantAd({attemptId,placement:a.placement,mode:a.mode,completedAt,matchId:a.matchId,tournamentId:a.tournamentId,runSnapshot:run?.snapshot()??null});
  if(result.receipt.reward.token)run.continueWithAd(result.receipt.reward.token);
  a.state='completed';return {applied:result.applied,reward:clone(result.receipt.reward),profile:result.profile};
 }
 // Recover a paid test receipt if profile storage succeeded but bracket write failed or process died.
 recoverContinue(attemptId,run){const r=this.#profile.getAdReceipt(id(attemptId));check(r?.reward?.token,'No saved continue receipt');return run.continueWithAd(r.reward.token)}
}
