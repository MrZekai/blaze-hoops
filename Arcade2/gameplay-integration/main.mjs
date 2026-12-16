import {Three as T,createVenue,DT} from 'runtime/binding.mjs'
import {Duel,cpuFixture,timing,hoopDistance,dunkStyle} from './duel.mjs'
import {createCareer} from './career.mjs'
import {athletes} from './athletes.mjs'
import {broadcast} from './camera.mjs'
import {matchLog,lastReport} from './match-log.mjs'
import {COURT,RIM_Y,frame as rimFrame} from '../g1r/world.mjs'
import {createRimBurst} from './vfx53.mjs'
import {createHitStop,createRimSpring,extraAngle,glowAllowed,ringScale} from './feel59.mjs'
import {swipe,gestureMode,holdDue,holdAction,HOLD_MS} from './gestures.mjs'
import {createTutorial,tutorialSeen,markTutorialSeen,idleBrain,TUTORIAL_TEXT} from './tutorial59.mjs'
import {makeSound} from './audio.mjs'
import {loadControls,saveControls,stickVector,defaultControls,CONTROL_LIMITS,GRAPHICS,loadGraphics,saveGraphics,pixelPlan} from './settings.mjs'
import {glb} from 'runtime/kit.mjs'
import ASSETS from 'runtime/assets.mjs'
import {AdHub,NoAds} from './ads-adapter.mjs'
import {createNativeAds,bannerAllowed,shouldShowInterstitial,TRANSITION_RESULT_HOME} from './ads-native57.mjs'
import {createProgress,rematchBonus} from './progress-v4.mjs'
import {V4,rivalOf} from '../gameplay-systems/v4-config.mjs'
import {STORY,storyState,afterMatch,beatenFromSignatures,chapterView} from './story55.mjs'
import {CONFIG,COSMETICS,RewardedAds,memoryStorage,difficultyRecommendation} from '../gameplay-systems/index.mjs'

const $=id=>document.getElementById(id)
const audio=makeSound(),keys=new Set(),contacts=new Map(),swipes=new Map()
const tags=['YOU','ROOK','KNOX','JET','DRE','MACK','VIC','SOL']
const tag=id=>id==='you'?'YOU':(rivalOf(id)?.tag??'CPU '+tags[Number(id.slice(3))])
const jersey=id=>['08','08','11','02','35','41','17','06'][Number(id.slice(3))]??'08'
const profileOf=id=>rivalOf(id)?.profile??'All-Rounder'
const label=id=>id.replace('-',' ')
const clock=n=>Math.floor(n/60)+':'+String(n%60).padStart(2,'0')
const coin='<span class="coin">B</span> '
const button=(id,label,primary=false)=>'<button class="main-btn '+(primary?'primary':'')+'" id="'+id+'">'+label+'<span>›</span></button>'
const tile=(n,t)=>'<div class="tile"><b>'+n+'</b><span class="muted small">'+t+'</span></div>'
const line=(name,value)=>'<div class="item row spread"><span>'+name+'</span><strong class="reward">'+value+'</strong></div>'
const pairs=rows=>{let o='';for(let i=0;i<rows.length;i+=2)o+='<div class="pair">'+rows[i]+(rows[i+1]||'')+'</div>';return o}
// Key art (illustrations only, never a playable court): data URLs are only touched when a dialog that shows them opens.
const KEY_ART={1:'keyBrooklyn',2:'keyBrooklyn',3:'keyBeach',4:'keyRooftop',5:'keyNeon'}
const INTRO_KEY='blaze.story.intro.v1',CARD_MS=1800
// Story layer: "beaten" is derived from the signature items progress-v4 already persists.
const storyInput=()=>{const c=progress.state.crown;return {beaten:beatenFromSignatures(progress.state.signatures),crownWon:!!c,crownDefended:!!c&&c.defenses>0}}
const story=()=>storyState(storyInput())
let store,career,mode='loading',level='Medium',game,spec,cup=false,coinsAtStart=0,mute=false,gear=[],temporary=false
let scene,actors,camera,renderer,previous=0,carry=0,stick=null,joy={x:0,z:0},elapsed=0,until=0
const mobile=/Android/i.test(navigator.userAgent)||matchMedia('(pointer:coarse)').matches
let lastDraw=0,nextDraw=0,slowFrames=0,pixelBudget=640000
let qa=null
let firstFrame=true,graphics='auto',controlSettings,adHub,progress,kind='quick',marker,repAtStart=0
// V5.7 native test ads: all of this stays inert (nativeAds===null) unless the Android bridge exists.
let nativeAds=null,screen='loading',nextScreen=null,adHold=false,adStats={sessions:0,since:0},matchesThisSession=0,rewardedThisMatch=false
const ADS_KEY='bh.ads57'
const debug=new URLSearchParams(location.search).get('debug')==='1'||location.hash==='#debug'
function settingsEvent(e){document.body.classList.toggle('lefty',!!e.settings.leftHanded);window.dispatchEvent(new CustomEvent('blaze:settingsChanged',{detail:e.settings}))}
function debugControls(){
 if(!debug)return
 const panel=document.createElement('details');panel.style.cssText='position:fixed;z-index:9999;top:8px;left:8px;background:#17212c;color:white;padding:8px;border:1px solid #789;border-radius:6px;max-width:230px;font:13px sans-serif';panel.innerHTML='<summary>V3 Debug controls</summary><label><input id="debugLeft" type="checkbox"> Left-handed (layout hook)</label><br><label>Sensitivity <input id="debugSense" type="range" min="0.5" max="1.75" step="0.05"></label><output id="debugValue"></output>';document.body.append(panel)
 const left=panel.querySelector('#debugLeft'),sense=panel.querySelector('#debugSense'),out=panel.querySelector('#debugValue');left.checked=controlSettings.leftHanded;sense.value=controlSettings.sensitivity;out.value=sense.value
 const apply=()=>{controlSettings=saveControls(store,{leftHanded:left.checked,sensitivity:Number(sense.value)},settingsEvent);out.value=sense.value};left.onchange=apply;sense.oninput=apply
}
function initCareer(){
 try{
  store=window.localStorage;career=createCareer(store,cpuFixture,Date.now,{continueAvailable})
  career.profile.recordLogin(Date.now())
  progress=createProgress(store,career.profile)
 }catch(e){
  console.warn('Using session storage fallback',e.message)
  store=memoryStorage();temporary=true;career=createCareer(store,cpuFixture,Date.now,{continueAvailable})
  career.profile.recordLogin(Date.now())
  progress=createProgress(store,career.profile)
 }
 try{controlSettings=loadControls(store)}catch{controlSettings={leftHanded:false,sensitivity:1}}
 graphics=loadGraphics(store);pixelBudget=pixelPlan(graphics).start
 settingsEvent({settings:controlSettings})
 // Android bridge: when window.BlazeAdsNative exists the native test-ad provider replaces NoAds. Otherwise nothing changes.
 adHub?.dispose();nativeAds?.dispose();nativeAds=createNativeAds(window,nativeState)
 adHub=nativeAds?new AdHub({profile:career.profile,progress,provider:nativeAds,rewardSink:nativeSink,emit:adEvent}):new AdHub({profile:career.profile,progress,provider:new NoAds(),emit:adEvent})
 if(nativeAds){loadAdStats();nativeAds.requestState()}
 level=store.getItem('bh.level')||'Medium'
 if(!Object.hasOwn(CONFIG.opponent,level))level='Medium'
 mute=store.getItem('bh.mute')==='1'
 const inventory=career.profile.state.inventory
 gear=(store.getItem('bh.outfit')||'').split(',').filter(id=>inventory.includes(id)||progress.trialItems().includes(id))
}
function continueAvailable(run){return adHub?.offer({placement:'TournamentContinue',run}).eligible===true}
function adEvent(e){
 window.dispatchEvent(new CustomEvent('blaze:ad',{detail:e}))
 if(e.type==='adRewarded'){rewardedThisMatch=true;message2('Reward unlocked');if(mode==='result')resultScreen()}
 else if(e.type==='adFailed')message2('Ad unavailable')
}
// Reward sink for the native provider: same receipts path the tests use; invoked only after the matching native reward event.
function nativeSink(r){
 const a=new RewardedAds(career.profile)
 a.begin({attemptId:r.attemptId,placement:r.placement,matchId:r.matchId??null,run:r.run??null})
 return a.completeTest(r.attemptId,r.completedAt).reward
}
function loadAdStats(){
 try{const o=JSON.parse(store.getItem(ADS_KEY)||'{}');adStats={sessions:(o.sessions|0)+1,since:o.since|0}}catch{adStats={sessions:1,since:0}}
 saveAdStats()
}
function saveAdStats(){try{store.setItem(ADS_KEY,JSON.stringify(adStats))}catch{}}
function setScreen(name){screen=name;syncBanner()}
// The banner is a native view under the WebView; it appears only on calm menu screens (bannerAllowed) and never while a full-screen ad is open.
function syncBanner(){if(nativeAds&&!adHold)nativeAds.setBanner(bannerAllowed(screen))}
function nativeState(e,st){
 if(e.type==='adOpened'){
  adHold=true;audio.mute(true);if(mode==='play')pause()
  if(e.format==='interstitial'){adStats.since=0;saveAdStats()}
 }else if(e.type==='adClosed'){
  adHold=false;audio.mute(mute);previous=performance.now();syncBanner()
 }else if(e.type==='bannerState')document.body.classList.toggle('banner-on',st.banner)
}
// Result screen -> main menu is the only place an interstitial can start (policy in ads-native57.mjs).
function leaveResult(){
 const from=mode,midCup=cup&&!last?.result
 home()
 if(!nativeAds||from!=='result')return
 const ok=shouldShowInterstitial({matchesThisSession,matchesSinceLastInterstitial:adStats.since,sessionIndex:adStats.sessions,rewardedWatchedThisMatch:rewardedThisMatch,mode:midCup?'tournament-round':TRANSITION_RESULT_HOME})
 if(ok)nativeAds.showInterstitial()
}
function message2(text){$('toast').textContent=text;$('toast').hidden=false;setTimeout(()=>{$('toast').hidden=true},1400)}
function setGreen(c){
 const l=timing(c.greenStart)*100,w=(timing(c.greenEnd)-timing(c.greenStart))*100
 $('meter').style.setProperty('--gl',l+'%');$('meter').style.setProperty('--gw',w+'%')
 $('meter').classList.toggle('contested',c.state==='contested')
 $('ctx').textContent=c.state==='open'?'OPEN':'CONTESTED';$('ctx').className=c.state
}
function sound(){
 audio.mute(mute);$('mute').textContent=mute?'Sound off':'Sound on'
}
function selectDifficulty(next){
 level=next
 for(const btn of $('difficulty').children)btn.classList.toggle('selected',btn.textContent===level)
}
function outfit(){
 const inv=career.profile.state.inventory,trials=progress.trialItems()
 gear=gear.filter(id=>inv.includes(id)||trials.includes(id))
 actors.players[0].equip([...gear,progress.state.equippedSignature].filter(Boolean))
 $('bank').textContent=career.profile.state.blazeCoins
}
function message(text,seconds=.89){
 $('toast').textContent=text;$('toast').hidden=false;until=game.time+seconds
}
let log,vfx
// V5.9 dunk impact: hit-stop (time scale on the step loop), visual rim spring, edge glow. All cosmetic; physics never sees them.
const hit=createHitStop(),spring=createRimSpring()
let rig=null
const reducedMotion=()=>typeof matchMedia==='function'&&matchMedia('(prefers-reduced-motion: reduce)').matches
// The attacked rim, its net and the flame burst share one group whose matrix rotates them about the rim hinge (visual only).
function makeRimRig(goal){
 const group=new T.Group();group.matrixAutoUpdate=false
 goal.ring.parent.add(group);group.add(goal.ring,goal.clips,goal.strings)
 const pivot=rimFrame(goal.h).pivot,m=new T.Matrix4(),r=new T.Matrix4(),n=new T.Matrix4();let on=false
 return {group,goal,center:()=>rimFrame(goal.h).center,
  // extra: radians of additional dip about the hinge (0 restores the physical rim).
  set(extra){
   if(extra<=0&&!on)return
   on=extra>0
   m.makeTranslation(pivot[0],pivot[1],pivot[2]).multiply(r.makeRotationZ(extra*goal.h.sign)).multiply(n.makeTranslation(-pivot[0],-pivot[1],-pivot[2]))
   group.matrix.copy(m);group.matrixWorldNeedsUpdate=true
  }}
}
function glow(){
 if(!glowAllowed(graphics,reducedMotion()))return
 const g=$('glow');g.classList.remove('on');void g.offsetWidth;g.classList.add('on')
}
function dunkImpact(){hit.trigger();spring.trigger();audio.play({type:'DunkImpact'});glow()}
const vfxTest=location.hash.includes('vfxtest'),dunkAt={}
let ringAt=null
// Burst at the rim the given player attacks; cosmetic only.
function resetVfx(){vfx?.stop();hit.clear();spring.stop();rig?.set(0);for(const k in dunkAt)delete dunkAt[k]}
// V5.9: the burst is anchored at the live rim centre (not a fixed point above it) and lives in the rim group, so it follows the spring.
function rimBurst(i,fire,hold){const a=game.players[i];if(!vfx||!a)return;const c=a.dir>0&&rig?rig.center():[a.dir*COURT.hoopX,RIM_Y,0];vfx.trigger(fire?'fire':'normal',c[0],c[1],c[2],hold,graphics==='performance')}
function press(id,dir){const ok=game.press(id,dir);log?.press(id,ok,dir)}
addEventListener('error',e=>log?.error(e.message+' @'+e.lineno+':'+e.colno))
addEventListener('unhandledrejection',e=>log?.error(e.reason?.message??e.reason))
// Classic is the only animation (full-skeleton clips parked 2026-12-16).
function animHeader(){return 'anim=classic'}
function testReport(back){
 dialog('Test report','<p>Saved only on this device. Copy the last match to share it.</p>'+
  '<textarea readonly id="reportText" aria-label="Match log" style="width:100%;font:12px monospace;background:#100f18;color:#fff;padding:8px;user-select:text;-webkit-user-select:text"></textarea>',
  back,'Blaze Hoops 5.3',button('copyReport','Copy report',true)+button('reportBack','Back'))
 const field=$('reportText')
 field.value=animHeader()+'\n'+(log?.report()||lastReport(store)||'No match recorded yet.')
 $('copyReport').onclick=()=>{
  field.focus();field.select();field.setSelectionRange(0,field.value.length)
  let ok=false
  try{ok=document.execCommand('copy')}catch{}
  $('copyReport').textContent=ok?'Copied':'Long press the report to copy'
 }
 $('reportBack').onclick=back
}
const MOVE_TEXT={cross:'CROSSOVER',inout:'IN & OUT',stepback:'STEP BACK',spin:'SPIN'}
function event(e){
 log?.record(e)
 if(tut&&mode==='play')tut.event(e,game)
 actors?.note(e,game?.time??0)
 audio.play(e)
 const mine=e.player==='you'
 switch(e.type){
  case 'ShotContext':if(mine)setGreen(e);break
  case 'PumpFake':if(mine)message('PUMP FAKE',.5);break
  case 'StealWindup':if(e.target==='you')message('Reach!  Cross or shield the ball',.45);break
  case 'BlockImpact':message(mine?'REJECTED!':'BLOCKED!',.95);break
  case 'Contest':if(mine)message('CONTESTED',.6);break
  case 'BoxOut':if(mine)message('Boxed out',.5);break
  case 'Release':if(mine)message(e.feedback+(e.contested?'  /  CONTESTED':''),.66);break
  case 'scoreChanged':if(game.time-(dunkAt[e.player]??-9)<3){const i=game.state.players.indexOf(e.player);rimBurst(i,!!e.blaze||!!game.state.onFire[i])}delete dunkAt[e.player];message((mine?'YOU':'CPU')+'  +'+e.points+(e.blaze?'   ON FIRE':''),1.22);break
  case 'shotClockExpired':message('Shot clock violation',1.2);break
  case 'clearRequired':if(mine)message('Clear beyond the arc',1.2);break
  case 'ballCleared':if(mine)message('Ball cleared',.65);break
  case 'offensiveRebound':if(mine)message('Offensive board  /  8s',.8);break
  case 'streakStarted':message((mine?'YOU':'CPU')+'  /  ON FIRE   ×2',1.6);break
  case 'streakEnded':if(e.reason==='Turnover')message('Streak over');break
  case 'suddenDeathStarted':message('Sudden death  /  Next basket wins',2.4);break
  case 'Block':case 'Rebound':case 'Steal':message((mine?'YOU':'CPU')+'  /  '+e.type,.71);break
  case 'DribbleMove':if(mine&&MOVE_TEXT[e.move]){message(MOVE_TEXT[e.move],.6);audio.play({type:'Steal'})}break
  case 'AnkleBreaker':if(e.by==='you'){message('ANKLE BREAKER!',1.1);audio.play({type:'BlockImpact'})}else if(e.on==='you'){message('ANKLES BROKEN',1.1);audio.play({type:'BlockImpact'})}break
  case 'Dunk':dunkAt[e.player]=game.time;if(!e.missed)dunkImpact();break
  case 'Miss':delete dunkAt[e.player];break
  case 'ReboundTarget':ringAt={t:game.time,total:e.timeMs/1000};break
  case 'possessionChanged':clearButtons();break
 }
}
function toggleHUD(on){
 $('hud').hidden=!on;$('overlay').hidden=true;$('home').hidden=on
}
function clearButtons(){
 keys.clear();contacts.clear();swipes.clear()
 for(const n of document.querySelectorAll('.act'))n.classList.remove('pressed')
 stick=null;joy={x:0,z:0};$('knob').style.transform=''
}
function continueLabel(st){
 if(st.crownWon)return progress.defenseDue()?['Defend the Crown','Weekly defense · +'+V4.rep.crownDefense+' Rep']:['Career complete · replay rivals',st.rank+' · '+st.beatenCount+'/'+st.total+' rivals']
 if(st.crownUnlocked)return ['Take the Crown','All '+st.total+' rivals beaten · Brooklyn Crown']
 // The former "Next rival" card lives here now: the signature item the next career rival unlocks.
 const rv=rivalOf(st.nextRivalId??progress.quickRival()),prize=progress.state.signatures.includes(rv.signature)?'Rep':rv.item
 return ['Continue career',('Chapter '+st.chapterIndex+' — '+st.chapterTitle+' · '+st.beatenCount+'/'+st.total+' rivals')+' · Win: '+prize]
}
function continueCareer(){
 const st=story()
 if(st.crownWon){start(false,progress.defenseDue()?'defense':'quick');return}
 if(st.crownUnlocked){bracket();return}
 start(false,'career')
}
function careerScreen(){
 nextScreen='career'
 const inp=storyInput(),st=storyState(inp),view=chapterView(inp)
 const word={beaten:'Beaten',next:'Next',locked:'Locked'}
 const keys=V4.rivals.map((x,i)=>'<div class="key'+(st.keys[i]?' on':'')+'"><b>'+x.tag+'</b><span class="small">'+(st.keys[i]?x.item:'Locked')+'</span></div>').join('')
 // One chapter per page (nb = new page).
 const chapters=view.map(c=>'<div class="item chap chcard nb '+c.state+'" data-chapter="'+c.n+'"><div class="chthumb" aria-hidden="true" data-art="'+KEY_ART[c.n]+'"></div><div class="chtxt"><div class="row spread"><span class="small hot">Chapter '+c.n+'</span><span class="small">'+word[c.state]+'</span></div><div><b>'+c.title+'</b></div>'+
  (c.crown?'<div class="muted small">Brooklyn Crown · '+(st.crownWon?'Champion':st.crownUnlocked?'Open now':'Beat all '+st.total+' rivals')+'</div>'
  :c.rivals.map(v=>{const r=rivalOf(v.id);return '<div class="row spread rv '+v.state+'"><span><b>'+r.tag+'</b> · '+STORY.cards[v.id].nickname+' <span class="muted small">'+r.profile+'</span></span><span class="small">'+word[v.state]+'</span></div>'}).join(''))+'</div></div>').join('')
 dialog(STORY.title,'<div class="grid"><div class="tile"><b>'+st.rank+'</b><span class="muted small">Rank</span></div><div class="tile"><b>'+st.beatenCount+'/'+st.total+'</b><span class="muted small">Rivals beaten</span></div><div class="tile"><b>'+st.percent+'%</b><span class="muted small">Career</span></div></div>'+
  '<div class="small gl">Crown Keys  /  Signature gear</div><div class="keys">'+keys+'</div>'+chapters,home,'Career',button('careerBack','Back',true))
 $('careerBack').onclick=home
}
function introDialog(){
 nextScreen='intro'
 dialog(STORY.title,'<p>'+STORY.intro[0]+'</p><p>'+STORY.intro[1]+'</p>',null,'Brooklyn Underground',button('storyStart','Start career',true),{art:'keyBrooklyn'})
 $('storyStart').onclick=()=>{try{store.setItem(INTRO_KEY,'1')}catch{};start(false,'career')}
}
function maybeIntro(){
 nextScreen='intro'
 let seen=true
 try{seen=store.getItem(INTRO_KEY)==='1'}catch{}
 if(seen||story().beatenCount>0||location.hash.includes('qa')){nextScreen=null;return}
 introDialog()
}
function homeCards(){
 const s=progress.state
 const st=story()
 $('repPts').textContent=s.rep;$('repTitle').textContent=st.rank
 const cc=continueLabel(st);$('continueText').textContent=cc[0];$('continueSub').textContent=cc[1]
 // Quick play is the rematch button when a rival beat you last time (the old rematch card text, kept short).
 $('quick').textContent=s.rematch?'Rematch '+rivalOf(s.rematch.rival).tag+'  +'+rematchBonus(level)+' Rep':'Quick play'
 $('defense').hidden=!progress.defenseDue()
}
function home(){
 resetVfx()
 if(tut){tut=null;tutDone=null;tutRespawnAt=0;tutReadyAt=0;tutRender()}
 mode='home';setScreen('home');clearButtons();toggleHUD(false);cup=false;outfit();homeCards()
 const run=career.run?.state
 $('crownText').textContent=run&&!run.champion?'Resume Crown':'Brooklyn Crown'
 if(temporary)$('location').textContent='Brooklyn  /  Session only'
 game=new Duel({players:['you',progress.quickRival()],firstPossession:'you',matchId:'menu',difficulty:level},scene);actors?.resetTags()
 actors.players[1].equip([],jersey(progress.quickRival()))
 game.players[1].x=3.48
 firstFrame=true
}
// Shared dialog: fixed header (title + close), a body of "units" that is PAGED when it does not fit, and a pinned action bar.
// Nothing inside the panel ever scrolls; every action stays on screen (Prev / Next replace scrolling).
// opt.head: extra header controls (html). opt.bar: extra css class for the bar. opt.art: asset key for a full-bleed backdrop.
let pg=null
const NOMOVE='<button class="pgprev" id="pgPrev" aria-label="Previous page">‹ Prev</button><output id="pgNum" aria-live="polite"></output><button class="pgnext" id="pgNext" aria-label="Next page">Next ›</button>'
function dialog(title,content,close=home,subtitle='Brooklyn Underground',actions='',opt={}){
 clearButtons();$('overlay').hidden=false;setScreen(nextScreen??'dialog');nextScreen=null
 const panel=$('panel')
 panel.className=opt.art?'art':'';panel.style.backgroundImage=opt.art?'linear-gradient(180deg,#0d0b16e6,#0d0b16b0 38%,#0d0b16f0),url('+ASSETS[opt.art]+')':''
 panel.innerHTML='<div class="phead"><div class="ttl"><span class="small hot">'+subtitle+'</span><h2>'+title+'</h2></div><div class="hx">'+(opt.head||'')+
 (close?'<button class="closer" aria-label="Close" id="close">×</button>':'')+'</div></div><div class="pbody">'+content+'</div>'+
 '<div class="pbar'+(opt.bar?' '+opt.bar:'')+'">'+'<div class="pager" hidden>'+NOMOVE+'</div>'+actions+'</div>'
 if(!actions){const b=panel.querySelector('.pbar');b.hidden=true;b.dataset.empty='1'}
 pg=null
 if(close)$('close').onclick=close
 layoutPages()
}
// Splits .pbody units into pages. Unit classes: nb = starts a new page, gl = stays with the next unit.
function layoutPages(keep=0){
 const panel=$('panel'),body=panel.querySelector('.pbody'),bar=panel.querySelector('.pbar'),pager=bar?.querySelector('.pager')
 if(!body||!pager||$('overlay').hidden)return
 const units=[...body.children]
 for(const u of units)u.hidden=false
 const empty=bar.dataset.empty==='1'
 pager.hidden=true;bar.hidden=empty
 const forced=units.some(u=>u.classList.contains('nb')&&u!==units[0])
 const fits=()=>body.scrollHeight<=body.clientHeight+1
 if(!forced&&fits()){pg={pages:1,avail:null};return}
 pager.hidden=false;bar.hidden=false
 const cs=getComputedStyle(panel),maxH=parseFloat(cs.maxHeight)||innerHeight
 const avail=Math.floor(maxH-(panel.offsetHeight-body.offsetHeight)),gap=parseFloat(getComputedStyle(body).rowGap)||0
 const h=units.map(u=>u.offsetHeight),pages=[[]];let used=0
 units.forEach((u,i)=>{
  const cur=pages.at(-1),need=h[i]+(cur.length?gap:0)
  if(cur.length&&(u.classList.contains('nb')||used+need>avail)){
   const glue=cur.at(-1)
   if(glue&&glue.classList.contains('gl')&&cur.length>1){cur.pop();pages.push([glue,u]);used=h[units.indexOf(glue)]+gap+h[i]}
   else{pages.push([u]);used=h[i]}
  }else{cur.push(u);used+=need}
 })
 pg={pages:pages.length,avail,sets:pages,index:Math.min(keep,pages.length-1)}
 showPage(pg.index)
}
function showPage(i){
 if(!pg?.sets)return
 pg.index=Math.max(0,Math.min(pg.sets.length-1,i))
 const on=new Set(pg.sets[pg.index])
 for(const u of $('panel').querySelector('.pbody').children)u.hidden=!on.has(u)
 $('pgNum').textContent=(pg.index+1)+'/'+pg.sets.length
 $('pgPrev').disabled=pg.index===0;$('pgNext').disabled=pg.index===pg.sets.length-1
 $('pgPrev').onclick=()=>showPage(pg.index-1);$('pgNext').onclick=()=>showPage(pg.index+1)
 lazyArt()
 $('panel').dispatchEvent(new CustomEvent('blaze:page',{detail:{index:pg.index,pages:pg.sets.length}}))
}
// Thumbnails decode only when their page is on screen.
function lazyArt(){
 for(const t of $('panel').querySelectorAll('.chthumb:not([data-ready])')){
  if(t.closest('[hidden]'))continue
  const img=new Image();img.alt='';img.decoding='async';img.src=ASSETS[t.dataset.art];t.append(img);t.dataset.ready='1'
 }
}
// The banner (or rotation) changes the room a dialog has: re-split the pages, keeping the current one.
{
 let sig=''
 const again=()=>{
  const p=$('panel');if(!p||$('overlay').hidden||!p.querySelector('.pbody'))return
  const next=Math.round(parseFloat(getComputedStyle(p).maxHeight)||0)+'x'+Math.round(p.clientWidth)
  if(next===sig)return
  sig=next;layoutPages(pg?.index||0)
 }
 addEventListener('resize',()=>{sig='';again()})
 if(typeof ResizeObserver==='function')new ResizeObserver(again).observe($('panel'))
 new MutationObserver(()=>{sig='';again()}).observe(document.body,{attributes:true,attributeFilter:['class']})
}
function instructions(back){
 dialog('Run the court',
 '<p><strong>Move</strong> with the left pad or WASD / arrows. Dribbling is automatic. Dribble (C) swaps hands and gives a short burst.</p>'+
 '<p><strong>Dribble moves.</strong> Swipe Dribble sideways to cross over, back to step back, forward to spin.<br>Catch the defender leaning the wrong way to break his ankles.<br>Swipe Dunk to pick the finish: forward power, sideways one-hand, back reverse.</p>'+
 '<p><strong>Hold Shoot</strong> or Space and let go in the green zone. The green is wide when you are open and narrows when a defender is within reach. A quick tap is a <strong>pump fake</strong>. Outside the arc is 2, inside is 1.</p>'+
 '<p><strong>Half court.</strong> After a basket the ball is checked at the top of the arc. After a defensive rebound or a steal, take it back beyond the arc before you shoot.</p>'+
 '<p><strong>Finish (X)</strong> inside the lane for a layup. Drive for a dunk, finish strong standing close or go under the rim for a reverse. On defense, block with Space or reach with C. Chase a loose ball and tap Space for the rebound. The orange ring shows where a miss comes down and shrinks as the ball does; stand between it and your rival to box out. When a defender winds up a steal, Cross or keep the ball on your far hand.</p>'+
 '<p>First to 11 or ahead after 3 minutes wins. Beat the 12-second clock at the rim. Ties go to sudden death.</p>'+
 '<p>Hit three in a row to catch fire. The next makes count double until you miss, lose the ball or concede a basket.</p>',
 back,'Controls  /  1v1',button('ok','Got it',true))
 $('ok').onclick=back
}
function locker(page=0){
 nextScreen='locker'
 const s=career.profile.state
 const list=Object.entries(COSMETICS).map(([id,cost])=>{
  const trial=progress.state.trials[id],owned=s.inventory.includes(id)||!!trial,equipped=gear.includes(id)
  return '<div class="item row spread"><span>'+label(id)+(trial&&!s.inventory.includes(id)?' <span class="muted small">trial · '+trial+' matches</span>':'')+'</span><button data-gear="'+id+'" '+(!owned&&s.blazeCoins<cost?'disabled':'')+'>'+(owned?equipped?'Remove':'Equip':'Buy  ·  '+cost+' B')+'</button></div>'
 })
 const v=progress.state,sigs=V4.rivals.map(x=>{const on=v.signatures.includes(x.signature),eq=v.equippedSignature===x.signature
  return '<div class="item row spread sig'+(on?' on':'')+'"><span>'+x.item+' <span class="muted small">'+x.tag+' · '+x.profile+'</span></span>'+(on?'<button data-sig="'+x.signature+'">'+(eq?'Remove':'Equip')+'</button>':'<span class="muted small">Beat '+x.tag+'</span>')+'</div>'})
 dialog('Locker room','<div class="row spread"><div>'+coin+s.blazeCoins+' Blaze Coins</div><span class="muted small">Cosmetic only</span></div>'+pairs(list)+'<div class="small gl">Signature gear  /  Earned, never sold</div>'+pairs(sigs)+'<p>Win a match for '+CONFIG.economy.matchWin+' coins. Cup rounds and daily goals also pay out. Signature gear unlocks only by beating its owner.</p>',home,temporary?'Session only':'Player 23  /  On this device',button('lockerBack','Back',true))
 $('lockerBack').onclick=home
 const here=()=>pg?.index||0
 for(const btn of $('panel').querySelectorAll('[data-gear]'))btn.onclick=()=>{
  const id=btn.dataset.gear,at=here()
  if(!s.inventory.includes(id)&&!progress.state.trials[id])career.purchase(id)
  const was=gear.includes(id)
  gear=gear.filter(x=>x.split('-')[0]!==id.split('-')[0])
  if(!was)gear.push(id)
  store.setItem('bh.outfit',gear.join(','));outfit();locker(at)
 }
 for(const btn of $('panel').querySelectorAll('[data-sig]'))btn.onclick=()=>{
  const sig=btn.dataset.sig,at=here();progress.equipSignature(progress.state.equippedSignature===sig?null:sig)
  outfit()
  window.dispatchEvent(new CustomEvent('blaze:signature',{detail:{equipped:progress.state.equippedSignature}}));locker(at)
 }
 if(page)showPage(page)
}
function records(){
 nextScreen='records'
 const p=career.profile,s=p.state.stats,day=p.dailyProgress(Date.now()),local=career.personal()
 const lines=[line('Points',local.weekly.points+' / '+local.weekly.target),line('Best run',local.bestTournamentPoints+' pts'),line('Best week',local.bestWeeklyPoints+' pts'),line('Best match',s.bestMatchScore+' pts')]
 const daily=[line('Login streak',day.login.streak+' days'),...day.quests.map(q=>line(q.name,q.claimed?'Complete':q.progress+' / '+q.target+'   ·   +'+q.coins+' B'))]
 dialog('Your records',
 '<div class="grid">'+tile(s.wins+'–'+s.losses,'Win / loss')+tile(s.bestWinStreak,'Best streak')+tile(s.championships,'Crowns')+'</div>'+
 '<div class="small gl">Hard Crown  /  This week</div>'+pairs(lines)+'<div class="small gl">Daily goals  /  UTC</div>'+pairs(daily)+
 '<p>Personal results on this device. No online rankings are connected.</p>',home,temporary?'Session only':'Local profile',button('testLog','Test report')+button('recordsBack','Back',true))
 $('testLog').onclick=()=>testReport(records)
 $('recordsBack').onclick=home
}
function bracket(){
 const run=career.run?.state,active=run&&!run.champion
 const picked=active?run.difficulty:level
 const rounds=active?run.rounds.map(r=>'<div class="small gl">'+r[0].stage+'</div>'+r.map(m=>line(m.players.map(p=>p?tag(p):'TBD').join('   vs   '),m.result?m.result.scores.join(' – '):m.players.includes('you')?'Play next':'—')).join('')).join(''):'<p>Eight entrants. Three wins for the title. All seven rivals are CPU players. Each round is saved on this device.</p>'+line('Quarterfinal','+40 B')+line('Semifinal','+30 B')+line('Final','+40 B')+line('Champion bonus','+100 B')
 dialog('Brooklyn Crown','<p>Round rewards settle when the cup ends. Only Hard earns weekly points.</p>'+rounds,home,temporary?'Session only':'Single elimination  /  '+picked,button('enter',active?'Resume '+picked+' cup':'Enter on '+picked,true)+button('bracketBack','Back'))
 $('enter').onclick=()=>start(true)
 $('bracketBack').onclick=home
}
function onSaveError(err){
 log?.error(err.message);console.error(err.message);mode='error'
 dialog('Save unavailable','<p>The device could not save this result. Existing records were kept. Check available storage before starting another game.</p>',null,'Local storage',button('back','Back to court',true))
 $('back').onclick=home
}
function rivalCard(id){
 const r=rivalOf(id),c=STORY.cards[id]
 return '<div class="item rcard"><div class="row spread"><b>'+r.tag+'</b><span class="small hot">'+c.nickname+'</span></div><div class="muted small">'+r.profile+'</div><p>'+c.pre+'</p></div>'
}
function start(isCup,how=isCup?'cup':'quick',rivalId=null){
 mode='preparing';cup=isCup;kind=how;resetVfx()
 const careerRival=!isCup&&how==='career'?(rivalId??story().nextRivalId??progress.quickRival()):null
 dialog('Brooklyn',(careerRival?rivalCard(careerRival):'')+'<p>Setting up the court…</p>',null,isCup?'Brooklyn Crown':careerRival?'Career  /  '+STORY.title:'Quick play')
 const go=f=>careerRival?setTimeout(f,CARD_MS):f()
 go(()=>requestAnimationFrame(()=>requestAnimationFrame(()=>{
  try{
   if(cup){
    career.start(level);spec=career.next()
    if(!spec){home();records();return}
   }else if(kind==='defense')spec=progress.defenseSpec()
   else if(careerRival)spec={matchId:'career-'+Date.now(),players:['you',careerRival],firstPossession:'you',difficulty:level,stage:'Career',format:'half'}
   else spec={matchId:'quick-'+Date.now(),players:['you',progress.quickRival()],firstPossession:'you',difficulty:level,stage:'Quick play',format:'half'}
   coinsAtStart=career.profile.state.blazeCoins;repAtStart=progress.state.rep
   // V5.9: the very first career match is preceded by the interactive tutorial (flag blaze.tutorial.v1). #qa skips it unless #qa,tutorial.
   if(careerRival&&needTutorial()){beginTutorial(careerRival,beginMatch);return}
   beginMatch()
  }catch(e){onSaveError(e)}
 })))
}
function beginMatch(){
 try{
  log=null
  game=new Duel(spec,scene,{emit:event});actors.resetTags()
  log=matchLog(store,game,spec)
  actors.players[1].equip([],jersey(spec.players[1]))
  $('cpuName').textContent=tag(spec.players[1])
  $('pace').innerHTML=spec.stage.toUpperCase()+'  ·  '+profileOf(spec.players[1]).toUpperCase()+'<br>'+spec.difficulty.toUpperCase()+'  ·  '+(game.half?'HALF COURT':'FULL COURT')+'  ·  TO 11'
  $('toast').hidden=true;until=0
  carry=0;previous=performance.now();firstFrame=true;clearButtons();toggleHUD(true);mode='play';setScreen('play');hud()
 }catch(e){onSaveError(e)}
}
// ---- V5.9 interactive tutorial. The sandbox is a throw-away Duel (clock frozen, score hidden); the real match is built afterwards by beginMatch().
let tut=null,tutRival=null,tutDone=null,tutRespawnAt=0,tutReadyAt=0
const needTutorial=()=>!tutorialSeen(store)&&(!location.hash.includes('qa')||location.hash.includes('tutorial'))
function tutGame(){
 game=new Duel({matchId:'tutorial-'+tut.phase+'-'+Date.now(),players:['you',tutRival],firstPossession:tut.humanAttacks?'you':tutRival,difficulty:'Easy',format:'half'},scene,{emit:event,tutorial:true})
 game.players[1].brain=idleBrain()
 actors.resetTags();actors.players[1].equip([],jersey(tutRival))
 $('cpuName').textContent=tag(tutRival)
 clearButtons();$('toast').hidden=true;until=0;tutRespawnAt=0
 carry=0;previous=performance.now();firstFrame=true
}
function tutRender(){
 const on=!!tut
 document.body.classList.toggle('tut',on)
 $('tut').hidden=!on;$('tutSkip').hidden=!on;$('score').hidden=on;$('pace').hidden=on
 const f=$('tutFinger')
 if(!on){f.hidden=true;return}
 $('tutStep').textContent=tut.done?'DONE':'STEP '+tut.step+' / '+tut.steps
 $('tutText').textContent=tut.text
 if(!tut.target){f.hidden=true;return}
 const r=$(tut.target).getBoundingClientRect()
 f.style.left=(r.left+r.width/2)+'px';f.style.top=(r.top+r.height/2)+'px'
 f.style.setProperty('--d',Math.round(r.width*.42)+'px')
 f.className='f-'+tut.finger;f.hidden=false
}
function tutEnd(){
 if(!tut)return
 markTutorialSeen(store)
 const cb=tutDone;tut=null;tutDone=null;tutRespawnAt=0;tutReadyAt=0;tutRender()
 if(cb)cb()
}
function beginTutorial(rival,done,{replay=false}={}){
 tutRival=rival;tutDone=done;tutRespawnAt=0;tutReadyAt=0
 if(replay)spec={matchId:'tutorial',players:['you',rival],difficulty:'Easy',stage:'Tutorial',format:'half'}
 tut=createTutorial({onChange:(prev,next)=>{
  audio.play({type:'UI'})
  if(next==='block')tutRespawnAt=performance.now()+1300
  if(next==='ready')tutReadyAt=performance.now()+1700
  tutRender()
 }})
 log=null;mode='play'
 tutGame();toggleHUD(true);setScreen('play');tutRender();hud()
}
// Called every frame while the tutorial runs, outside the fixed-step loop (a step must never rebuild the game it is inside).
function tutFrame(now){
 if(tutReadyAt&&now>=tutReadyAt){tutEnd();return}
 if(tutRespawnAt){if(now>=tutRespawnAt)tutGame();return}
 if(tut.needsRespawn(game))tutGame()
 else tut.tick(game)
}
let last=null
function finish(){
 log?.save()
 rewardedThisMatch=false
 if(nativeAds){matchesThisSession++;adStats.since++;saveAdStats()}
 mode='result';clearButtons();$('hud').hidden=true;marker.visible=false
 const r=game.match.result(),win=r.winner==='you'
 try{
  const result=cup?career.finish(r):null
  if(!cup)career.profile.recordMatch(r,Date.now())
  const run=career.run?.state,continued=cup&&!!run?.adContinued
  const rival=r.players[1-r.players.indexOf('you')],before=!cup&&kind==='career'?storyInput():null
  const gained=progress.recordMatch({result:r,difficulty:spec.difficulty,mode:cup?'cup':kind,adContinued:continued})
  let crownRep=null
  if(result?.placement==='Champion')crownRep=progress.recordChampion({tournamentId:result.tournamentId,difficulty:result.difficulty,adContinued:result.adContinued,completedAt:result.completedAt})
  const extra=progress.progressExtraQuest(r,career.profile)
  const storyRes=before?afterMatch(before,{winner:r.winner,rival}):null
  last={r,win,result,gained,crownRep,extra,story:storyRes,rival}
  resultScreen()
 }catch(e){onSaveError(e)}
}
function adButtons(){
 const {r,win}=last,offers=[]
 const add=(context,text)=>{const o=adHub.offer(context);if(o.eligible)offers.push({context,text})}
 if(win)add({placement:'PostMatchDouble',matchId:r.matchId},'Double win reward')
 if(career.continueOffer)add({placement:'TournamentContinue',run:career.run},'Continue cup (unranked)')
 add({placement:'DailyBonus'},'Daily bonus  +'+CONFIG.ads.dailyBonusCoins+' B')
 const p=career.profile.state,trial=Object.keys(COSMETICS).find(id=>!p.inventory.includes(id)&&!progress.state.trials[id])
 if(trial)add({placement:'CosmeticTrial',item:trial},'Try '+label(trial)+' · '+V4.ads.trialMatches+' matches')
 add({placement:'ExtraQuest'},'Extra goal  +'+V4.ads.extraQuestCoins+' B')
 return offers
}
function nextLabel(){
 const st=story()
 return !last.win?'Run it back →':st.crownUnlocked?'Take the Crown →':st.nextRivalId?'Challenge '+tag(st.nextRivalId)+' →':'Continue career →'
}
// Result screen: compact summary tiles above a PINNED action bar (primary first, then Main menu, then reward offers).
// "Details" swaps the tiles for the full text in place (paged, never scrolled).
function resultScreen(view='tiles',offerPage=0){
 nextScreen='result'
 const {r,win,result,gained,crownRep,extra}=last
 const p=career.profile.state,earned=p.blazeCoins-coinsAtStart,t={title:story().rank}
 const rec=cup&&result&&difficultyRecommendation(spec.difficulty,p.tournamentHistory)
 const text=kind==='defense'?(win?'Crown defended':'Crown lost this week'):result?result.placement==='Champion'?'Brooklyn champion':result.placement:win?'Victory':'Defeat'
 const unlocked=gained.unlocked?V4.rivals.find(x=>x.signature===gained.unlocked):null
 const offers=adButtons(),rv=rivalOf(last.rival),st=last.story?.state,fresh=!!last.story?.newlyBeaten
 const why=(r.finishReason==='SuddenDeath'?'Sudden death':r.finishReason==='TimeExpired'?'Final buzzer':'First to 11')+(result?'  ·  '+result.competitionPoints+' weekly points  ·  Winner: '+tag(result.champion):'')+
  (gained.bonus==='rematch'?'  ·  Rematch won':'')+(crownRep?.rep?'  ·  Crown +'+crownRep.rep+' Rep':'')+(extra?'  ·  Extra goal +'+extra+' B':'')
 const primary=last.story?'<button class="main-btn primary" id="storyNext">'+nextLabel()+'</button>':button('again',cup&&!result?'Next round':cup?'New tournament':kind==='defense'?'Main menu':'Play again',true)
 const menu=button('return','Main menu')
 let body,actions
 const toggle='<button id="rdet">'+(view==='tiles'?'Details':'Summary')+'</button>'
 if(view==='tiles'){
  body='<div class="rgrid">'+tile(r.scores.join(' – '),'You / '+tag(r.players[1]))+tile(r.hits[0]+' / '+r.attempts[0],'Shots made')+tile('+'+earned,'Blaze coins')+tile('+'+(progress.state.rep-repAtStart),'Rep  ·  '+t.title)+
   (st?tile(st.beatenCount+'/'+st.total,'Rivals beaten')+tile(st.percent+'%','Career'):'')+'</div>'+
   '<p class="rhl">'+why+'</p>'+
   (fresh?'<div class="goal small hot rhl">KEY EARNED · '+rv.item+'</div>':unlocked?'<div class="goal small hot rhl">Unlocked: '+unlocked.item+' (signature of '+unlocked.tag+')</div>':'')
  const per=3,shown=offers.slice(offerPage*per,offerPage*per+per),paged=offers.length>per
  actions='<div class="row1">'+primary+menu+'</div>'+(offers.length?'<div class="offers">'+(paged?'<button id="adPrev" aria-label="Previous offers"'+(offerPage?'':' disabled')+'>‹</button>':'')+
   shown.map(o=>{const i=offers.indexOf(o);return '<button class="main-btn adbtn" id="ad'+i+'">'+o.text+'<span>▶ ad</span></button>'}).join('')+
   (paged?'<button id="adNext" aria-label="More offers"'+((offerPage+1)*per>=offers.length?' disabled':'')+'>›</button>':'')+'</div>':'')
 }else{
  body='<p>'+why+'</p>'+(unlocked?'<p class="hot">Unlocked: '+unlocked.item+' (signature of '+unlocked.tag+')</p>':'')+
   (st?'<div class="pair">'+line('Rank',st.rank)+line('Rivals beaten',st.beatenCount+'/'+st.total)+'</div>'+line('Career',st.percent+'%')+
   (fresh?'<p class="hot">'+rv.tag+': '+STORY.cards[last.rival].post+'</p><div class="goal small hot">KEY EARNED · '+rv.item+'</div>':''):'')+
   (rec?'<p>Two titles in a row. Try '+rec.recommended+' next.</p>':'')+
   '<div class="goal small">Next goal  ·  '+progress.nextGoal(p)+'</div>'+button('testLog','Test report')
  actions=primary+menu
 }
 dialog(text,body,null,spec.stage+'  /  '+spec.difficulty,actions,{head:toggle})
 $('rdet').onclick=()=>resultScreen(view==='tiles'?'details':'tiles')
 if($('testLog'))$('testLog').onclick=()=>testReport(()=>resultScreen('details'))
 if(last.story)$('storyNext').onclick=()=>{if(!win)start(false,'career',last.rival);else if(story().crownUnlocked)bracket();else start(false,'career')}
 else $('again').onclick=()=>cup?bracket():kind==='defense'?leaveResult():start(false)
 $('return').onclick=leaveResult
 if(view==='tiles'){
  offers.forEach((o,i)=>{const b=$('ad'+i);if(b)b.onclick=()=>{const q=adHub.request({attemptId:'ad:'+o.context.placement+':'+Date.now(),...o.context});if(!q.accepted)message2('Ad unavailable')}})
  if($('adPrev'))$('adPrev').onclick=()=>resultScreen('tiles',offerPage-1)
  if($('adNext'))$('adNext').onclick=()=>resultScreen('tiles',offerPage+1)
 }
}
function resume(){
 log?.resume()
 mode='play';setScreen('play');$('overlay').hidden=true;previous=performance.now();carry=0
}
function pause(){
 if(mode!=='play'&&mode!=='pause')return
 nextScreen='pause'
 if(mode==='play'){log?.save();game.cancelInput()}
 mode='pause'
 dialog('Time out','<p>'+spec.stage+'  ·  '+spec.difficulty+'  ·  '+(cup?'Leaving restarts the current round.':'Leaving discards this match.')+'</p>',
  resume,'Paused',button('resume','Resume',true).replace('main-btn primary','main-btn primary span2')+button('leave','Leave match')+button('guide','How to play')+button('pauseSettings','Settings')+button('audio',mute?'Turn sound on':'Mute sound')+button('testLog','Test report').replace('main-btn','main-btn span3'),{bar:'cols3'})
 $('testLog').onclick=()=>testReport(pause)
 $('resume').onclick=resume;$('guide').onclick=()=>instructions(pause);$('leave').onclick=home
 $('audio').onclick=()=>{toggleMute();pause()}
 $('pauseSettings').onclick=()=>settingsMenu(pause)
}
function applyGraphics(){pixelBudget=pixelPlan(graphics).start;slowFrames=0;if(renderer)size()}
const GFX_TEXT={auto:'Auto',performance:'Performance',quality:'Quality'}
function settingsMenu(back){
 if(mode==='play')return
 nextScreen=back===home?'settings':'dialog'
 const c=controlSettings
 dialog('Settings',
  '<div class="item row spread setrow"><label for="setLeft">Left-handed layout</label><input type="checkbox" id="setLeft"'+(c.leftHanded?' checked':'')+'></div>'+
  '<div class="item setrow row"><label for="setSense">Stick sensitivity</label><input type="range" id="setSense" style="flex:1;min-width:0" min="'+CONTROL_LIMITS.min+'" max="'+CONTROL_LIMITS.max+'" step="0.05" value="'+c.sensitivity+'"><output id="setSenseOut">'+c.sensitivity.toFixed(2)+'</output></div>'+
  '<div class="item row spread setrow"><span>Sound</span><button id="setSound">'+(mute?'Off':'On')+'</button></div>'+
  '<div class="item row spread setrow"><label for="setGraphics">Graphics</label><select id="setGraphics">'+GRAPHICS.map(g=>'<option value="'+g+'"'+(g===graphics?' selected':'')+'>'+GFX_TEXT[g]+'</option>').join('')+'</select></div>'+
  '<p class="small muted">Graphics applies to phones and tablets. Auto adapts to your device.</p>',
  back,nativeAds?'Options  /  TEST ADS':'Options',button('setReset','Reset controls')+(back===home?button('setTutorial','Replay tutorial'):'')+(nativeAds?.state.privacyOptions?button('setPrivacy','Privacy choices'):'')+button('setBack','Back',true))
 const save=next=>{controlSettings=saveControls(store,next,settingsEvent)}
 $('setLeft').onchange=()=>save({...controlSettings,leftHanded:$('setLeft').checked})
 $('setSense').oninput=()=>{save({...controlSettings,sensitivity:Number($('setSense').value)});$('setSenseOut').textContent=controlSettings.sensitivity.toFixed(2)}
 $('setSound').onclick=()=>{const at=pg?.index||0;toggleMute();settingsMenu(back);showPage(at)}
 $('setGraphics').onchange=()=>{graphics=saveGraphics(store,$('setGraphics').value);applyGraphics()}
 $('setReset').onclick=()=>{save(defaultControls());settingsMenu(back)}
 if($('setPrivacy'))$('setPrivacy').onclick=()=>nativeAds.showPrivacyOptions()
 if($('setTutorial'))$('setTutorial').onclick=()=>beginTutorial(progress.quickRival(),home,{replay:true})
 $('setBack').onclick=back
}
function toggleMute(){mute=!mute;store.setItem('bh.mute',mute?'1':'0');sound()}
function setHudText(node,value){if(node.textContent!==String(value))node.textContent=value}
function hud(){
 const s=game.state,a=game.players[0],att=s.possession==='you',loose=game.shot?.loose
 setHudText($('homePts'),s.scores[0]);setHudText($('cpuPts'),s.scores[1])
 setHudText($('time'),s.phase==='sudden-death'?'OT':clock(Math.ceil(s.remainingMs/1000)))
 setHudText($('clock'),(s.shotClockMs/1000).toFixed(1));$('clock').classList.toggle('warn',s.shotClockMs<=3000)
 for(const [i,t] of [$('local'),$('away')].entries()){
  t.classList.toggle('active',s.possession===s.players[i]);t.classList.toggle('fire',s.onFire[i])
  t.querySelectorAll('i').forEach((el,k)=>el.classList.toggle('lit',k<s.streaks[i]))
 }
 const dist=hoopDistance(a)
 setHudText($('shot').lastChild,loose?'Board':att?'Shoot':'Block')
 const dunk=dunkStyle(a)
 setHudText($('finish').lastChild,loose?'Board':!att?'Jump':dunk==='reverse'?'Reverse':dunk?'Dunk':dist<=3.1?'Layup':'Pull up')
 setHudText($('cross').lastChild,att?'Dribble':'Steal')
 const live=att&&!game.shot&&!game.dead&&!a.act&&dist>3.1?game.shotContext(a):null
 const charging=a.act?.kind==='shot'&&!a.act.released
 $('meter').hidden=!charging
 if(charging){const p=timing(a.act.t)*100+'%';$('power').style.width=p;$('pin').style.left=p}
 $('toast').hidden=game.time>until
 const hint=s.clearRequired==='you'?'Clear beyond the defended arc':game.dead||game.shot&&!loose||a.act?.gather&&!charging?'':loose?'Chase the rebound':s.phase==='sudden-death'?'Next basket wins':s.onFire[0]?'ON FIRE   /   ×2':s.onFire[1]?'CPU ON FIRE   /   ×2':charging?'Release in the green':!att?'Defend  ·  Block or steal':dist<=3.1?'Attack the rim  ·  Finish':live?(live.state==='open'?'Open look  ·  Wide green':'Contested  ·  Pump fake or step back'):s.elapsedMs<6200?'Hold Shoot  ·  Tap = pump fake':''
 setHudText($('hint'),hint);$('hint').hidden=!hint
 const target=game.shot?.loose?game.shot.target:null
 marker.visible=!!target
 // V5.9: the ring shrinks to its resting size as the ball comes down (one mesh, one draw call, hidden unless the ball is loose).
 if(target){marker.position.set(target.x,.025,target.z);const k=ringAt?ringScale(ringAt.total-(game.time-ringAt.t),ringAt.total):1;marker.scale.set(k,k,k)}
}
function controls(){
 $('quick').onclick=()=>start(false);$('crown').onclick=bracket;$('continueCareer').onclick=continueCareer;$('career').onclick=careerScreen
 $('help').onclick=()=>instructions(home);$('defense').onclick=()=>start(false,'defense');$('records').onclick=records;$('profile').onclick=locker
 $('pause').onclick=pause;$('mute').onclick=toggleMute;$('settings').onclick=()=>settingsMenu(home)
 for(const b of $('difficulty').children)b.onclick=()=>{selectDifficulty(b.textContent);store.setItem('bh.level',level);if(mode==='home')homeCards()}
 addEventListener('pointerdown',e=>{audio.unlock();if(e.target.closest('button:not(.act)'))audio.play({type:'UI'})},true)
 const buttonMap={Space:'shot',KeyC:'cross',KeyX:'finish'}
 addEventListener('keydown',e=>{
  if(e.repeat)return
  if(e.code==='Escape'){if(mode==='play')pause();else if(mode==='pause')resume();else $('close')?.click();return}
  if(mode!=='play')return
  audio.unlock();keys.add(e.code)
  if(buttonMap[e.code]){
   e.preventDefault()
   // C / X with a held WASD or arrow direction is the swipe variant; otherwise the plain tap.
   const id=buttonMap[e.code],held=id!=='shot'?heldDir():null
   press(id,held||undefined)
  }
 })
 // QA only (#vfxtest): F = On Fire burst, G = normal burst at the rim. No UI.
 // H / J: the same bursts, frozen at 35% of life until pressed again (for screenshots).
 if(vfxTest)addEventListener('keydown',e=>{if(mode!=='play'||e.repeat)return;if(e.code==='KeyF'||e.code==='KeyG')rimBurst(0,e.code==='KeyF');else if(e.code==='KeyH'||e.code==='KeyJ'){if(vfx?.sim.hold!=null)vfx.release();else rimBurst(0,e.code==='KeyH',.35)}})
 addEventListener('keyup',e=>{
  if(keys.delete(e.code)&&mode==='play'&&e.code==='Space')press('release')
 })
 for(const id of ['shot','finish','cross']){
  const b=$(id)
  // Dribble and Dunk are gesture buttons: a tap fires on release, a swipe fires once its travel passes the threshold.
  // Shoot keeps its press/hold/release timing exactly.
  const gesture=id!=='shot'
  b.onpointerdown=e=>{
   if(mode!=='play')return
   e.preventDefault();b.setPointerCapture(e.pointerId);contacts.set(e.pointerId,id);b.classList.add('pressed')
   // Without the ball (defence, own shot or loose ball live) the button is Steal/Jump/Board: fire now, ignore swipes.
   if(gesture&&gestureMode({hasBall:game.state.possession==='you',live:!!game.shot})==='instant'){press(id);return}
   if(gesture)swipes.set(e.pointerId,{x:e.clientX,y:e.clientY,done:false});else press(id)
   // V5.9: a finger already dragging (>= 6 px) is not a tap yet; the hold timer re-checks until the swipe threshold, release, or 450 ms.
   if(gesture){const s=swipes.get(e.pointerId),pid=e.pointerId;s.t0=performance.now();s.travel=0;log?.gesture('down');const arm=()=>{s.timer=setTimeout(()=>{if(swipes.get(pid)!==s||mode!=='play'||s.done)return;const a=holdAction(s,performance.now()+1);if(a==='tap'){s.done=true;log?.gesture('tapHold',s.travel);press(id)}else arm()},HOLD_MS)};arm()}
  }
  if(gesture)b.onpointermove=e=>{
   const s=swipes.get(e.pointerId)
   if(!s||s.done||mode!=='play')return
   const dx=e.clientX-s.x,dy=e.clientY-s.y;s.travel=Math.hypot(dx,dy)
   const v=swipe(dx,dy)
   if(!v)return
   s.done=true;log?.gesture('swipe',s.travel);press(id,camera.axes(v.x,v.y))
  }
  b.onpointerup=b.onpointercancel=b.onlostpointercapture=e=>{
   if(!contacts.delete(e.pointerId))return
   b.classList.remove('pressed')
   const s=swipes.get(e.pointerId);swipes.delete(e.pointerId)
   if(s)clearTimeout(s.timer)
   if(mode==='play'&&gesture){if(s&&!s.done)log?.gesture(e.type==='pointerup'?'tapUp':'cancel',s.travel);if(s&&!s.done&&e.type==='pointerup')press(id)}
   else if(mode==='play'){
    if(e.type==='pointerup')press('release')
    else game.cancelInput()
   }
  }
 }
 const pad=$('pad')
 pad.onpointerdown=e=>{
  if(stick||mode!=='play')return
  pad.setPointerCapture(e.pointerId)
  const r=$('stick').getBoundingClientRect()
  stick={id:e.pointerId,x:e.clientX,y:e.clientY,r:r.width*.35}
  if(Math.hypot(e.clientX-r.left-r.width/2,e.clientY-r.top-r.height/2)<r.width*.62){
   stick.x=r.left+r.width/2;stick.y=r.top+r.height/2
  }
  pad.onpointermove(e)
 }
 pad.onpointermove=e=>{
  if(stick?.id!==e.pointerId)return
  let x=(e.clientX-stick.x)/stick.r,z=(stick.y-e.clientY)/stick.r,l=Math.max(1,Math.hypot(x,z))
  joy=stickVector(x,z,controlSettings)
  $('knob').style.transform='translate('+joy.x*stick.r+'px,'+(-joy.z*stick.r)+'px)'
 }
 pad.onpointerup=pad.onpointercancel=pad.onlostpointercapture=e=>{
  if(e.pointerId!==stick?.id)return
  stick=null;joy={x:0,z:0};$('knob').style.transform=''
 }
 addEventListener('blur',()=>{if(mode==='play')pause()})
 document.addEventListener('visibilitychange',()=>{if(document.hidden&&mode==='play')pause()})
 addEventListener('contextmenu',e=>e.preventDefault())
 addEventListener('resize',size)
 $('tutSkip').onclick=tutEnd
 addEventListener('resize',()=>tut&&tutRender())
 addEventListener('blaze:settingsChanged',()=>tut&&setTimeout(tutRender,0))
}
function heldDir(){
 const down=(a,b)=>Number(keys.has(a)||keys.has(b))
 const x=down('KeyD','ArrowRight')-down('KeyA','ArrowLeft'),z=down('KeyW','ArrowUp')-down('KeyS','ArrowDown')
 return x||z?camera.axes(x,z):null
}
function input(){
 const down=(a,b)=>Number(keys.has(a)||keys.has(b))
 return camera.axes(joy.x+down('KeyD','ArrowRight')-down('KeyA','ArrowLeft'),joy.z+down('KeyW','ArrowUp')-down('KeyS','ArrowDown'))
}
function size(){
 renderer.setPixelRatio(Math.min(devicePixelRatio,Math.sqrt((mobile?pixelBudget:1500000)/(innerWidth*innerHeight))))
 renderer.setSize(innerWidth,innerHeight,false);camera.resize();firstFrame=true
}
function frame(now){
 const delta=Math.min(.1,Math.max(0,(now-previous)/1000))
 previous=now
 // A full-screen ad is open: freeze simulation and rendering until it closes.
 if(adHold){requestAnimationFrame(frame);return}
 // V5.9 hit-stop: sd is the simulation/visual time this frame feeds the loop (0.25x for ~0.16 s after a made dunk, else delta).
 const sd=hit.scale(delta),fx=qa?.paused?qa.takeFx():sd
 vfx?.update(fx)
 if(rig&&(spring.active||rig.group.matrixWorldNeedsUpdate)){rig.set(extraAngle(spring.update(fx),rig.goal.h.angle))}
 if(mode==='home'||mode==='play'||firstFrame){
  elapsed+=delta
  const menu=mode==='home'
  if(mode==='play'||menu){
   carry+=menu?delta:sd
   if(qa?.paused)carry=0
   const cmd=input()
   // V4 block hit-stop: freeze the simulation for 80 ms of real time.
   if(!menu&&game.hitstop>0){game.hitstop=Math.max(0,game.hitstop-delta);carry=0}
   while(carry>=DT){
    if(menu){game.time+=DT;game.dribble(game.owner)}
    else game.step(cmd)
    carry-=DT
    if(!menu&&game.hitstop>0){carry=0;break}
   }
  }
  // Keep the 120 Hz simulation and input clock independent of rendering.
  if(mobile&&!firstFrame&&now+1<nextDraw){requestAnimationFrame(frame);return}
  const gap=now-lastDraw,interval=1000/(menu?12:30)
  nextDraw=firstFrame||now-nextDraw>interval?now+interval:nextDraw+interval
  lastDraw=now
  if(mobile&&!firstFrame&&mode==='play'&&pixelBudget>400000){
   slowFrames=gap>43?slowFrames+1:Math.max(0,slowFrames-1)
   if(slowFrames>=15){pixelBudget=Math.max(400000,pixelBudget-120000);slowFrames=0;size()}
  }
  if(mode==='play'){log?.frame(now);if(tut)tutFrame(now);hud()}
  actors.update(game)
  const cam=camera.track(game,Math.min(.1,gap/1000),menu)
  scene.draw(renderer,cam,elapsed,firstFrame)
  firstFrame=false
  if(mode==='play'&&game.done&&game.dead===0)finish()
 }
 requestAnimationFrame(frame)
}
// QA hook (only with #qa in the URL): deterministic frame-by-frame capture. No UI.
function installQA(){
 const q={paused:false,presses:[],fxq:0,takeFx(){const v=q.fxq;q.fxq=0;return v}}
 qa=q
 window.__qa={
  get game(){return game},
  get mode(){return mode},
  get screen(){return screen},
  get tutorial(){return tut},
  get rig(){return rig},
  get hitStop(){return hit},
  get cam(){return scene?.follow?.camera},
  pause(on=true){q.paused=!!on;carry=0;return q.paused},
  // Advance exactly round(s*120) fixed simulation steps with empty human input (plus queued presses on the first step).
  step(seconds=1/120){
   const n=Math.max(0,Math.round(seconds*120))
   for(let i=0;i<n;i++){
    if(i===0)while(q.presses.length){const [b,d]=q.presses.shift();press(b,d)}
    game.step({x:0,z:0})
   }
   q.fxq+=n/120
   return n
  },
  anim(){return 'classic'},
  // Layout QA: open any screen by name; finish() ends a real match with the given score through the real finish() path.
  open(name,arg){return qaOpen(name,arg)},
  finish(o){return qaFinish(o)},
  press(button,dir=null){q.presses.push([button,dir])},
  set(fn){return fn(game)}
 }
}
const nap=ms=>new Promise(r=>setTimeout(r,ms))
async function qaStart(m){
 if(m==='cup'){if(career.continueOffer)career.declineContinue();start(true)}else if(m==='career')start(false,'career');else start(false)
 for(let i=0;i<500&&mode!=='play';i++)await nap(20)
 if(mode!=='play')throw Error('match did not start (mode '+mode+')')
}
// Scores the match through MatchManager.dispatch (the same events the duel emits): a points list per side, winner's last basket last.
function qaDrive({you,cpu,sudden=false,timeout=false,winner}){
 const m=game.match,ids=m.state.players,d=e=>m.dispatch(e)
 const give=(p,pts)=>{
  if(m.state.possession!==p)d({type:'turnover',player:m.state.possession})
  if(m.state.streaks[ids.indexOf(p)]+1>=m.state.streakConfig.threshold){d({type:'shotMissed',player:p});d({type:'offensiveRebound',player:p})}
  d({type:'shotMade',player:p,points:pts})
 }
 const split=n=>[...Array(n>>1).fill(2),...(n&1?[1]:[])]
 const A=split(you),B=split(cpu),pa=ids[0],pb=ids[1]
 if(sudden){
  for(let i=0;i<Math.max(A.length,B.length);i++){if(A[i])give(pa,A[i]);if(B[i])give(pb,B[i])}
  d({type:'tick',dt:m.state.remainingMs});give(winner==='cpu'?pb:pa,1);return
 }
 const youWin=you>cpu,W=youWin?A:B,L=youWin?B:A,pw=youWin?pa:pb,pl=youWin?pb:pa
 if(timeout){for(let i=0;i<Math.max(A.length,B.length);i++){if(A[i])give(pa,A[i]);if(B[i])give(pb,B[i])}d({type:'tick',dt:m.state.remainingMs});return}
 if(Math.max(you,cpu)<11||Math.min(you,cpu)>=11)throw Error('winner needs 11 or 12, loser under 11')
 const head=W.slice(0,-1)
 for(let i=0;i<Math.max(head.length,L.length);i++){if(L[i])give(pl,L[i]);if(head[i])give(pw,head[i])}
 give(pw,W.at(-1))
}
async function qaFinish(o={}){
 const {you=11,cpu=7,mode:m='quick'}=o
 if(m==='crown'){
  for(let round=0;round<3;round++){
   await qaStart('cup');qaDrive({you:11,cpu:round+4});finish()
   if(round<2)await nap(30)
  }
  return mode
 }
 await qaStart(m==='defense'?'quick':m)
 if(m==='defense')kind='defense'
 qaDrive({you,cpu,sudden:o.sudden,timeout:o.timeout,winner:o.winner})
 finish()
 return mode
}
async function qaOpen(name,arg){
 const needMatch=()=>mode==='play'||mode==='pause'?0:qaStart('quick')
 switch(name){
  case 'home':home();break
  case 'intro':introDialog();break
  case 'howto':instructions(home);break
  case 'howtoPause':await needMatch();pause();instructions(pause);break
  case 'settings':settingsMenu(home);break
  case 'settingsPause':await needMatch();pause();settingsMenu(pause);break
  case 'career':careerScreen();break
  case 'locker':locker();break
  case 'records':records();break
  case 'report':testReport(home);break
  case 'bracket':bracket();break
  case 'pause':await needMatch();pause();break
  case 'tutorial':beginTutorial(progress.quickRival(),home,{replay:true});if(arg)tut.go(arg);tutRender();break
  case 'preparing':start(false,'career',arg);break
  case 'saveError':onSaveError(new Error('qa'));break
  default:throw Error('unknown screen '+name)
 }
 await nap(60)
 return screen
}
async function boot(){
 initCareer()
 renderer=new T.WebGLRenderer({antialias:!mobile,powerPreference:'high-performance'})
 renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap
 renderer.domElement.addEventListener('webglcontextlost',()=>log?.error('WebGL context lost'))
 document.body.prepend(renderer.domElement)
 scene=await createVenue(0,innerWidth/innerHeight)
 const west=scene.goals[1]
 for(const part of [west.support,west.ring,west.clips,west.strings])part.visible=false
 // Cache the court shadows without baking the moving players into them.
 const moving=new T.Group()
 scene.scene.add(moving)
 if(mobile){
  scene.scene.mobileActors=moving
  renderer.shadowMap.autoUpdate=false;renderer.shadowMap.needsUpdate=true
 }
 actors=await athletes(moving,mobile)
 // Rebound landing marker: a flat HUD ring on the floor, not court art.
 marker=new T.Mesh(new T.RingGeometry(.26,.36,40),new T.MeshBasicMaterial({color:0xffb347,transparent:true,opacity:.85,depthWrite:false}))
 marker.rotation.x=-Math.PI/2;marker.visible=false;marker.renderOrder=5;moving.add(marker)
 rig=makeRimRig(scene.goals[0])
 vfx=createRimBurst(T,rig.group)
 camera=broadcast(scene);size();controls();selectDifficulty(level);sound()
 if(location.hash.includes('qa'))installQA()
 home();debugControls();frame(performance.now());$('loading').hidden=true;maybeIntro()
}
boot().catch(err=>{$('loadText').textContent='Court unavailable. Open in a WebGL 2 browser. '+err.message;console.error(err)})
