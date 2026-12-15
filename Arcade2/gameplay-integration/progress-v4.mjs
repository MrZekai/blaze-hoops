// V4 progression: Rep (never spent, never bought), rival signature items, rematches,
// weekly crown defense, trials and the extra daily goal. Stored beside the V2 profile;
// V2 saves are read for migration and never rewritten by this module.
import {COSMETICS,dayNumber,timestamp} from '../gameplay-systems/index.mjs'
import {V4,repTitle,rivalOf} from '../gameplay-systems/v4-config.mjs'

export const PROGRESS_KEY='blaze.career.v4:you'
export const PROGRESS_SCHEMA=4
const LEVELS=['Easy','Medium','Hard']
const ok=(c,m)=>{if(!c)throw Error(m)}
export const weekNumber=at=>Math.floor((dayNumber(at)+3)/7)
const clone=x=>JSON.parse(JSON.stringify(x))
// Red-team fix: losing on purpose then winning the rematch must never beat two plain wins.
// loss + win + bonus < 2 × win  ⇒  bonus ≤ win − loss − 1.
export const rematchBonus=level=>Math.max(0,Math.min(V4.rep.rematchBonus,V4.rep.win[level]-V4.rep.loss-1))

function blank(){
 return {schema:PROGRESS_SCHEMA,migratedFrom:null,rep:0,receipts:[],signatures:[],equippedSignature:null,
  rematch:null,crown:null,trials:{},extraQuest:null,adLedger:[]}
}
export function validateProgress(s){
 ok(s&&s.schema===PROGRESS_SCHEMA,'Unsupported progress schema')
 ok(Number.isSafeInteger(s.rep)&&s.rep>=0,'Invalid Rep')
 ok(Array.isArray(s.receipts)&&new Set(s.receipts.map(r=>r.id)).size===s.receipts.length,'Invalid Rep receipts')
 ok(s.receipts.every(r=>typeof r.id==='string'&&Number.isSafeInteger(r.rep)&&r.rep>=0),'Invalid Rep receipt')
 ok(s.rep===s.receipts.reduce((a,r)=>a+r.rep,0),'Rep does not match receipts')
 const sigs=V4.rivals.map(r=>r.signature)
 ok(Array.isArray(s.signatures)&&s.signatures.every(x=>sigs.includes(x))&&new Set(s.signatures).size===s.signatures.length,'Invalid signatures')
 ok(s.equippedSignature===null||s.signatures.includes(s.equippedSignature),'Invalid equipped signature')
 ok(s.rematch===null||rivalOf(s.rematch.rival),'Invalid rematch')
 ok(s.crown===null||LEVELS.includes(s.crown.level)&&Number.isSafeInteger(s.crown.week),'Invalid crown')
 ok(s.trials&&typeof s.trials==='object'&&Object.entries(s.trials).every(([k,v])=>Object.hasOwn(COSMETICS,k)&&Number.isSafeInteger(v)&&v>=0&&v<=V4.ads.trialMatches),'Invalid trials')
 ok(Array.isArray(s.adLedger),'Invalid ad ledger')
 return s
}
// V2 → V4 migration. Derives Rep, beaten rivals and the crown from existing V2 receipts.
// Match receipts carry no difficulty; tournament settlements give it, quick play counts as Medium.
export function migrateFromV2(profileState){
 const s=blank(),p=profileState
 s.migratedFrom=2
 const level=new Map()
 for(const r of p.receipts)if(r.kind==='tournament')for(const m of r.data.matchIds)level.set(m,r.data.difficulty)
 const adRuns=new Set(p.receipts.filter(r=>r.kind==='tournament'&&r.data.adContinued).flatMap(r=>r.data.matchIds))
 for(const r of p.receipts){
  if(r.kind==='match'){
   const res=r.data.result,i=res.players.indexOf(p.playerId),win=res.winner===p.playerId,rival=res.players[1-i]
   const rep=adRuns.has(res.matchId)?0:win?V4.rep.win[level.get(res.matchId)??'Medium']:V4.rep.loss
   s.receipts.push({id:'match:'+res.matchId,rep,kind:'migrated-match'});s.rep+=rep
   const sig=rivalOf(rival)?.signature
   if(win&&sig&&!s.signatures.includes(sig))s.signatures.push(sig)
  }
 }
 for(const t of p.tournamentHistory)if(t.placement==='Champion'){
  const rep=t.adContinued?0:V4.rep.champion[t.difficulty]
  s.receipts.push({id:'crown:'+t.tournamentId,rep,kind:'migrated-crown'});s.rep+=rep
  s.crown={level:t.difficulty,wonAt:t.completedAt,week:weekNumber(t.completedAt),lastDefenseWeek:weekNumber(t.completedAt),defenses:0}
 }
 return validateProgress(s)
}
export function createProgress(storage,profile,now=Date.now){
 let s
 const raw=storage.getItem(PROGRESS_KEY)
 if(raw===null){s=migrateFromV2(profile.state);storage.setItem(PROGRESS_KEY,JSON.stringify(s))}
 else{
  try{s=validateProgress(JSON.parse(raw))}
  catch{
   // Corrupt V4 data: keep a copy, rebuild everything derivable from the intact V2 profile.
   storage.setItem(PROGRESS_KEY+':corrupt',raw);s=migrateFromV2(profile.state);storage.setItem(PROGRESS_KEY,JSON.stringify(s))
  }
 }
 const save=next=>{validateProgress(next);storage.setItem(PROGRESS_KEY,JSON.stringify(next));s=next}
 const edit=fn=>{const next=clone(s);const out=fn(next);save(next);return out}
 const today=()=>dayNumber(timestamp(now()))
 const api={
  get state(){return clone(s)},
  get title(){return repTitle(s.rep)},
  // Quick play opponent: the rival waiting for a rematch, else the next unbeaten rival.
  quickRival(){
   if(s.rematch)return s.rematch.rival
   return (V4.rivals.find(r=>!s.signatures.includes(r.signature))??V4.rivals[s.receipts.length%V4.rivals.length]).id
  },
  recordMatch({result,difficulty,mode='quick',adContinued=false}){
   ok(LEVELS.includes(difficulty),'Invalid difficulty')
   const id='match:'+result.matchId,old=s.receipts.find(r=>r.id===id)
   if(old)return {applied:false,rep:old.rep,unlocked:null,rematch:s.rematch}
   const i=result.players.indexOf('you');ok(i>=0,'Local match required')
   const rival=result.players[1-i],win=result.winner==='you',R=V4.rep
   return edit(n=>{
    let rep=0,bonus=null,unlocked=null
    if(!adContinued){
     rep=win?R.win[difficulty]:R.loss
     if(win&&n.rematch?.rival===rival){rep+=rematchBonus(difficulty);bonus='rematch'}
     if(win&&mode==='defense'){rep+=R.crownDefense;bonus='defense'}
    }
    n.receipts.push({id,rep,kind:mode});n.rep+=rep
    const sig=rivalOf(rival)?.signature
    if(win&&sig&&!n.signatures.includes(sig)){n.signatures.push(sig);unlocked=sig}
    if(win&&n.rematch?.rival===rival)n.rematch=null
    else if(!win&&rivalOf(rival)&&mode!=='defense')n.rematch={rival,since:timestamp(now())}
    if(mode==='defense'&&n.crown){n.crown.lastDefenseWeek=weekNumber(now());if(win)n.crown.defenses++}
    for(const k of Object.keys(n.trials)){n.trials[k]--;if(n.trials[k]<=0)delete n.trials[k]}
    return {applied:true,rep,bonus,unlocked,win,rematch:n.rematch}
   })
  },
  recordChampion({tournamentId,difficulty,adContinued,completedAt}){
   const id='crown:'+tournamentId,old=s.receipts.find(r=>r.id===id)
   if(old)return {applied:false,rep:old.rep}
   return edit(n=>{
    const rep=adContinued?0:V4.rep.champion[difficulty]
    n.receipts.push({id,rep,kind:'crown'});n.rep+=rep
    n.crown={level:difficulty,wonAt:completedAt,week:weekNumber(completedAt),lastDefenseWeek:weekNumber(completedAt),defenses:n.crown?.defenses??0}
    return {applied:true,rep}
   })
  },
  defenseDue(){const c=s.crown;return !!c&&weekNumber(now())>c.lastDefenseWeek},
  defenseSpec(){
   ok(api.defenseDue(),'No crown defense due')
   const w=weekNumber(now()),rival=V4.rivals[w%V4.rivals.length].id
   return {matchId:'defense:'+w,players:['you',rival],firstPossession:rival,difficulty:s.crown.level,format:'half',stage:'Crown defense'}
  },
  equipSignature(sig){ok(sig===null||s.signatures.includes(sig),'Signature locked');return edit(n=>{n.equippedSignature=sig})},
  trialItems(){return Object.keys(s.trials)},
  // Ad-granted conveniences. Called only by AdHub after a verified provider reward.
  grantAd({attemptId,placement,item=null,at}){
   ok(['CosmeticTrial','ExtraQuest'].includes(placement),'Not a V4 ledger placement')
   if(s.adLedger.some(x=>x.attemptId===attemptId))return {applied:false}
   return edit(n=>{
    const day=dayNumber(at)
    if(placement==='CosmeticTrial'){ok(Object.hasOwn(COSMETICS,item),'Unknown cosmetic');n.trials[item]=V4.ads.trialMatches}
    else{ok(!(n.extraQuest?.day===day),'Extra goal already active');n.extraQuest={day,target:1,progress:0,paid:false}}
    n.adLedger.push({attemptId,placement,item,day,at});return {applied:true}
   })
  },
  adsToday(){const d=today();return s.adLedger.filter(x=>x.day===d).length},
  // Extra goal: win one match today. Pays coins through a V2 bonus receipt.
  progressExtraQuest(result,profile){
   const q=s.extraQuest,d=today()
   if(!q||q.day!==d||q.paid||result.winner!=='you')return null
   const coins=V4.ads.extraQuestCoins
   profile.recordBonus({bonusId:'extra-goal:'+d,coins,completedAt:timestamp(now()),source:'ExtraQuest'})
   edit(n=>{n.extraQuest.progress=1;n.extraQuest.paid=true})
   return coins
  },
  // Always exactly one concrete next target for the result screen.
  nextGoal(profileState){
   const t=repTitle(s.rep)
   if(s.rematch){const r=rivalOf(s.rematch.rival);return `Beat ${r.tag} in the rematch for bonus Rep`}
   if(api.defenseDue())return `Defend your ${s.crown.level} crown this week: +${V4.rep.crownDefense} Rep`
   const locked=V4.rivals.find(r=>!s.signatures.includes(r.signature))
   if(locked)return `Beat ${locked.tag} (${locked.profile}) to unlock ${locked.item}`
   if(!profileState?.stats?.championships)return 'Win the Brooklyn Crown'
   if(t.next)return `${t.next.at-s.rep} Rep to become ${t.next.title}`
   return 'World Legend. Defend the crown every week'
  }
 }
 return api
}
