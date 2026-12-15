import {Three as T,createVenue,DT} from 'runtime/binding.mjs'
import {Duel,cpuFixture,timing,hoopDistance} from './duel.mjs'
import {createCareer} from './career.mjs'
import {athletes} from './athletes.mjs'
import {broadcast} from './camera.mjs'
import {makeSound} from './audio.mjs'
import {loadControls,saveControls,stickVector} from './settings.mjs'
import {AdController,NoAds} from './ads-adapter.mjs'
import {CONFIG,COSMETICS,memoryStorage,difficultyRecommendation} from '../gameplay-systems/index.mjs'

const $=id=>document.getElementById(id)
const audio=makeSound(),keys=new Set(),contacts=new Map()
const tags=['YOU','ROOK','KNOX','JET','DRE','MACK','VIC','SOL']
const tag=id=>id==='you'?'YOU':'CPU '+tags[Number(id.slice(3))]
const label=id=>id.replace('-',' ')
const clock=n=>Math.floor(n/60)+':'+String(n%60).padStart(2,'0')
const coin='<span class="coin">B</span> '
const button=(id,label,primary=false)=>'<button class="main-btn '+(primary?'primary':'')+'" id="'+id+'">'+label+'<span>›</span></button>'
const tile=(n,t)=>'<div class="tile"><b>'+n+'</b><span class="muted small">'+t+'</span></div>'
const line=(name,value)=>'<div class="item row spread"><span>'+name+'</span><strong class="reward">'+value+'</strong></div>'
let store,career,mode='loading',level='Medium',game,spec,cup=false,coinsAtStart=0,mute=false,gear=[],temporary=false
let scene,actors,camera,renderer,previous=0,carry=0,stick=null,joy={x:0,z:0},elapsed=0,until=0
let firstFrame=true,controlSettings,adController
const debug=new URLSearchParams(location.search).get('debug')==='1'||location.hash==='#debug'
function settingsEvent(e){window.dispatchEvent(new CustomEvent('blaze:settingsChanged',{detail:e.settings}))}
function debugControls(){
 if(!debug)return
 const panel=document.createElement('details');panel.style.cssText='position:fixed;z-index:9999;top:8px;left:8px;background:#17212c;color:white;padding:8px;border:1px solid #789;border-radius:6px;max-width:230px;font:13px sans-serif';panel.innerHTML='<summary>V3 Debug controls</summary><label><input id="debugLeft" type="checkbox"> Left-handed (layout hook)</label><br><label>Sensitivity <input id="debugSense" type="range" min="0.5" max="1.75" step="0.05"></label><output id="debugValue"></output>';document.body.append(panel)
 const left=panel.querySelector('#debugLeft'),sense=panel.querySelector('#debugSense'),out=panel.querySelector('#debugValue');left.checked=controlSettings.leftHanded;sense.value=controlSettings.sensitivity;out.value=sense.value
 const apply=()=>{controlSettings=saveControls(store,{leftHanded:left.checked,sensitivity:Number(sense.value)},settingsEvent);out.value=sense.value};left.onchange=apply;sense.oninput=apply
}
function initCareer(){
 try{
  store=window.localStorage;career=createCareer(store,cpuFixture)
  career.profile.recordLogin(Date.now())
 }catch(e){
  console.warn('Using session storage fallback',e.message)
  store=memoryStorage();temporary=true;career=createCareer(store,cpuFixture)
  career.profile.recordLogin(Date.now())
 }
 try{controlSettings=loadControls(store)}catch{controlSettings={leftHanded:false,sensitivity:1}}
 settingsEvent({settings:controlSettings})
 adController?.dispose();adController=new AdController({profile:career.profile,provider:new NoAds(),emit:e=>window.dispatchEvent(new CustomEvent('blaze:ad',{detail:e}))})
 level=store.getItem('bh.level')||'Medium'
 if(!Object.hasOwn(CONFIG.opponent,level))level='Medium'
 mute=store.getItem('bh.mute')==='1'
 const inventory=career.profile.state.inventory
 gear=(store.getItem('bh.outfit')||'').split(',').filter(id=>inventory.includes(id))
}
function sound(){
 audio.mute(mute);$('mute').textContent=mute?'Sound off':'Sound on'
}
function selectDifficulty(next){
 level=next
 for(const btn of $('difficulty').children)btn.classList.toggle('selected',btn.textContent===level)
}
function outfit(){
 actors.players[0].equip(gear)
 $('bank').textContent=career.profile.state.blazeCoins
}
function message(text,seconds=.89){
 $('toast').textContent=text;$('toast').hidden=false;until=game.time+seconds
}
function event(e){
 audio.play(e)
 const mine=e.player==='you'
 switch(e.type){
  case 'Release':if(mine)message(e.feedback+(e.quality>.38?'  /  CONTESTED':''),.66);break
  case 'scoreChanged':message((mine?'YOU':'CPU')+'  +'+e.points+(e.blaze?'   ON FIRE':''),1.22);break
  case 'shotClockExpired':message('Shot clock violation',1.2);break
  case 'clearRequired':if(mine)message('Clear beyond the arc',1.2);break
  case 'ballCleared':if(mine)message('Ball cleared',.65);break
  case 'offensiveRebound':if(mine)message('Offensive board  /  8s',.8);break
  case 'streakStarted':message((mine?'YOU':'CPU')+'  /  ON FIRE   ×2',1.6);break
  case 'streakEnded':if(e.reason==='Turnover')message('Streak over');break
  case 'suddenDeathStarted':message('Sudden death  /  Next basket wins',2.4);break
  case 'Block':case 'Rebound':case 'Steal':message((mine?'YOU':'CPU')+'  /  '+e.type,.71);break
  case 'Out':message('Out of bounds',1);break
  case 'possessionChanged':clearButtons();break
 }
}
function toggleHUD(on){
 $('hud').hidden=!on;$('overlay').hidden=true;$('home').hidden=on
}
function clearButtons(){
 keys.clear();contacts.clear()
 for(const n of document.querySelectorAll('.act'))n.classList.remove('pressed')
 stick=null;joy={x:0,z:0};$('knob').style.transform=''
}
function home(){
 mode='home';clearButtons();toggleHUD(false);cup=false;outfit()
 const run=career.run?.state
 $('crownText').textContent=run&&!run.champion?'Resume Crown':'Brooklyn Crown'
 if(temporary)$('location').textContent='Brooklyn  /  Session only'
 game=new Duel({players:['you','cpu1'],firstPossession:'you',matchId:'menu',difficulty:level},scene)
 actors.players[1].equip([],'08')
 game.players[1].x=3.48
 firstFrame=true
}
function dialog(title,content,close=home,subtitle='Brooklyn Underground'){
 clearButtons();$('overlay').hidden=false
 $('panel').innerHTML='<div class="row spread"><span class="small hot">'+subtitle+'</span>'+
 (close?'<button class="closer" aria-label="Close" id="close">×</button>':'')+'</div><h2>'+title+'</h2>'+content
 $('panel').scrollTop=0
 if(close)$('close').onclick=close
}
function instructions(back){
 dialog('Run the court',
 '<p><strong>Move</strong> with the left pad or WASD / arrows. Dribbling is automatic. Cross (C) swaps hands and gives a short burst.</p>'+
 '<p><strong>Hold Shoot</strong> or Space and let go in the green zone. Shoot from outside the arc for 2. Inside is 1. Get open first.</p>'+
 '<p><strong>Finish (X)</strong> inside the lane for a layup. Attack the rim at speed for a dunk. On defense, block with Space or reach with C. Chase a loose ball and tap Space for the rebound.</p>'+
 '<p>First to 11 or ahead after 3 minutes wins. Beat the 12-second clock at the rim. Ties go to sudden death.</p>'+
 '<p>Hit three in a row to catch fire. The next makes count double until you miss, lose the ball or concede a basket.</p>'+
 button('ok','Got it',true),back,'Controls  /  1v1')
 $('ok').onclick=back
}
function locker(){
 const s=career.profile.state
 const list=Object.entries(COSMETICS).map(([id,cost])=>{
  const owned=s.inventory.includes(id),equipped=gear.includes(id)
  return '<div class="item row spread"><span>'+label(id)+'</span><button data-gear="'+id+'" '+(!owned&&s.blazeCoins<cost?'disabled':'')+'>'+(owned?equipped?'Remove':'Equip':'Buy  ·  '+cost+' B')+'</button></div>'
 }).join('')
 dialog('Locker room','<div class="row spread"><div>'+coin+s.blazeCoins+' Blaze Coins</div><span class="muted small">Cosmetic only</span></div><div class="list">'+list+'</div><p>Win a match for '+CONFIG.economy.matchWin+' coins. Cup rounds and daily goals also pay out.</p>',home,temporary?'Session only':'Player 23  /  On this device')
 for(const btn of $('panel').querySelectorAll('[data-gear]'))btn.onclick=()=>{
  const id=btn.dataset.gear
  if(!s.inventory.includes(id))career.purchase(id)
  const was=gear.includes(id)
  gear=gear.filter(x=>x.split('-')[0]!==id.split('-')[0])
  if(!was)gear.push(id)
  store.setItem('bh.outfit',gear.join(','));outfit();locker()
 }
}
function records(){
 const p=career.profile,s=p.state.stats,day=p.dailyProgress(Date.now()),local=career.personal()
 dialog('Your records',
 '<div class="grid">'+tile(s.wins+'–'+s.losses,'Win / loss')+tile(s.bestWinStreak,'Best streak')+tile(s.championships,'Crowns')+'</div>'+
 '<div class="small">Hard Crown  /  This week</div><div class="list">'+line('Points',local.weekly.points+' / '+local.weekly.target)+
 line('Best run',local.bestTournamentPoints+' pts')+line('Best week',local.bestWeeklyPoints+' pts')+
 line('Best match',s.bestMatchScore+' pts')+'</div><div class="small">Daily goals  /  UTC</div><div class="list">'+
 line('Login streak',day.login.streak+' days')+day.quests.map(q=>line(q.name,q.claimed?'Complete':q.progress+' / '+q.target+'   ·   +'+q.coins+' B')).join('')+
 '</div><p>Personal results on this device. No online rankings are connected.</p>',home,temporary?'Session only':'Local profile')
}
function bracket(){
 const run=career.run?.state,active=run&&!run.champion
 const picked=active?run.difficulty:level
 const rounds=active?run.rounds.map(r=>'<div class="small">'+r[0].stage+'</div><div class="list">'+r.map(m=>line(m.players.map(p=>p?tag(p):'TBD').join('   vs   '),m.result?m.result.scores.join(' – '):m.players.includes('you')?'Play next':'—')).join('')+'</div>').join(''):'<p>Eight entrants. Three wins for the title. All seven rivals are CPU players. Each round is saved on this device.</p><div class="list">'+line('Quarterfinal','+40 B')+line('Semifinal','+30 B')+line('Final','+40 B')+line('Champion bonus','+100 B')+'</div>'
 dialog('Brooklyn Crown','<p>Round rewards settle when the cup ends. Only Hard earns weekly points.</p>'+button('enter',active?'Resume '+picked+' cup':'Enter on '+picked,true)+'<div class="list">'+rounds+'</div>',home,temporary?'Session only':'Single elimination  /  '+picked)
 $('enter').onclick=()=>start(true)
}
function onSaveError(err){
 console.error(err.message);mode='error'
 dialog('Save unavailable','<p>The device could not save this result. Existing records were kept. Check available storage before starting another game.</p>'+button('back','Back to court'),null,'Local storage')
 $('back').onclick=home
}
function start(isCup){
 mode='preparing';cup=isCup
 dialog('Brooklyn','<p>Setting up the court…</p>',null,isCup?'Brooklyn Crown':'Quick play')
 requestAnimationFrame(()=>requestAnimationFrame(()=>{
  try{
   if(cup){
    career.start(level);spec=career.next()
    if(!spec){home();records();return}
   }else spec={matchId:'quick-'+Date.now(),players:['you','cpu1'],firstPossession:'you',difficulty:level,stage:'Quick play'}
   coinsAtStart=career.profile.state.blazeCoins
   game=new Duel(spec,scene,{emit:event})
   actors.players[1].equip([],['08','08','11','02','35','41','17','06'][Number(spec.players[1].slice(3))])
   $('cpuName').textContent=cup?tag(spec.players[1]):'CPU'
   $('pace').innerHTML=spec.stage.toUpperCase()+'<br>'+spec.difficulty.toUpperCase()+'  ·  TO 11'
   $('toast').hidden=true;until=0
   carry=0;previous=performance.now();firstFrame=true;clearButtons();toggleHUD(true);mode='play';hud()
  }catch(e){onSaveError(e)}
 }))
}
function finish(){
 mode='result';clearButtons();$('hud').hidden=true
 const r=game.match.result(),win=r.winner==='you'
 try{
  const result=cup?career.finish(r):null
  if(!cup)career.profile.recordMatch(r,Date.now())
  adController.announce({placement:'PostMatchDouble',matchId:r.matchId});adController.announce({placement:'DailyBonus'})
  if(career.continueOffer)adController.announce({placement:'TournamentContinue',run:career.run})
  const p=career.profile.state,earned=p.blazeCoins-coinsAtStart
  const rec=cup&&result&&difficultyRecommendation(spec.difficulty,p.tournamentHistory)
  const text=result?result.placement==='Champion'?'Brooklyn champion':result.placement:win?'Victory':'Defeat'
  dialog(text,'<div class="grid">'+tile(r.scores.join(' – '),'You / CPU')+tile(r.hits[0]+' / '+r.attempts[0],'Shots made')+tile('+'+earned,'Blaze coins')+'</div>'+
   '<p>'+(r.finishReason==='SuddenDeath'?'Sudden death':r.finishReason==='TimeExpired'?'Final buzzer':'First to 11')+(result?'  ·  '+result.competitionPoints+' weekly points  ·  Winner: '+tag(result.champion):'')+'</p>'+
   (rec?'<p>Two titles in a row. Try '+rec.recommended+' next.</p>':'')+
   button('again',cup&&!result?'Next round':cup?'New tournament':'Play again',true)+button('return','Main menu'),null,spec.stage+'  /  '+spec.difficulty)
  $('again').onclick=()=>cup?bracket():start(false);$('return').onclick=home
 }catch(e){onSaveError(e)}
}
function resume(){
 mode='play';$('overlay').hidden=true;previous=performance.now();carry=0
}
function pause(){
 if(mode!=='play'&&mode!=='pause')return
 const holding=mode==='play'&&game.players[0].act?.kind==='shot'&&!game.players[0].act.released
 if(holding)game.press('release')
 mode='pause'
 dialog('Time out','<p>'+spec.stage+'  ·  '+spec.difficulty+'  ·  '+(cup?'Leaving restarts the current round.':'Leaving discards this match.')+'</p>'+
  button('resume','Resume',true)+button('guide','How to play')+button('audio',mute?'Turn sound on':'Mute sound')+button('leave','Leave match'),resume,'Paused')
 $('resume').onclick=resume;$('guide').onclick=()=>instructions(pause);$('leave').onclick=home
 $('audio').onclick=()=>{toggleMute();pause()}
}
function toggleMute(){mute=!mute;store.setItem('bh.mute',mute?'1':'0');sound()}
function hud(){
 const s=game.state,a=game.players[0],att=s.possession==='you',loose=game.shot?.loose
 $('homePts').textContent=s.scores[0];$('cpuPts').textContent=s.scores[1]
 $('time').textContent=s.phase==='sudden-death'?'OT':clock(Math.ceil(s.remainingMs/1000))
 $('clock').textContent=(s.shotClockMs/1000).toFixed(1);$('clock').classList.toggle('warn',s.shotClockMs<=3000)
 for(const [i,t] of [$('local'),$('away')].entries()){
  t.classList.toggle('active',s.possession===s.players[i]);t.classList.toggle('fire',s.onFire[i])
  t.querySelectorAll('i').forEach((el,k)=>el.classList.toggle('lit',k<s.streaks[i]))
 }
 const dist=hoopDistance(a)
 $('shot').lastChild.textContent=loose?'Board':att?'Shoot':'Block'
 const dunk=dist<2.02&&dist>.35&&(Math.hypot(a.vx,a.vz)>1.65||dist<1.24)
 $('finish').lastChild.textContent=loose?'Board':!att?'Jump':dunk?'Dunk':dist<=3.1?'Layup':'Pull up'
 $('cross').lastChild.textContent=att?'Cross':'Steal'
 const charging=a.act?.kind==='shot'&&!a.act.released
 $('meter').hidden=!charging
 if(charging){const p=timing(a.act.t)*100+'%';$('power').style.width=p;$('pin').style.left=p}
 $('toast').hidden=game.time>until
 const hint=s.clearRequired==='you'?'Clear beyond the defended arc':game.dead||game.shot&&!loose||a.act?.gather&&!charging?'':loose?'Chase the rebound':s.phase==='sudden-death'?'Next basket wins':s.onFire[0]?'ON FIRE   /   ×2':s.onFire[1]?'CPU ON FIRE   /   ×2':charging?'Release in the green':!att?'Defend  ·  Block or steal':dist<=3.1?'Attack the rim  ·  Finish':s.elapsedMs<6200?'Hold Shoot  ·  Release in green':''
 $('hint').textContent=hint;$('hint').hidden=!hint
}
function controls(){
 $('quick').onclick=()=>start(false);$('crown').onclick=bracket
 $('help').onclick=()=>instructions(home);$('records').onclick=records;$('profile').onclick=locker
 $('pause').onclick=pause;$('mute').onclick=toggleMute
 for(const b of $('difficulty').children)b.onclick=()=>{selectDifficulty(b.textContent);store.setItem('bh.level',level)}
 addEventListener('pointerdown',e=>{audio.unlock();if(e.target.closest('button:not(.act)'))audio.play({type:'UI'})},true)
 const buttonMap={Space:'shot',KeyC:'cross',KeyX:'finish'}
 addEventListener('keydown',e=>{
  if(e.repeat)return
  if(e.code==='Escape'){if(mode==='play')pause();else if(mode==='pause')resume();else $('close')?.click();return}
  if(mode!=='play')return
  audio.unlock();keys.add(e.code)
  if(buttonMap[e.code]){e.preventDefault();game.press(buttonMap[e.code])}
 })
 addEventListener('keyup',e=>{
  if(keys.delete(e.code)&&mode==='play'&&e.code==='Space')game.press('release')
 })
 for(const id of ['shot','finish','cross']){
  const b=$(id)
  b.onpointerdown=e=>{
   if(mode!=='play')return
   e.preventDefault();b.setPointerCapture(e.pointerId);contacts.set(e.pointerId,id);b.classList.add('pressed');game.press(id)
  }
  b.onpointerup=b.onpointercancel=b.onlostpointercapture=e=>{
   if(!contacts.delete(e.pointerId))return
   b.classList.remove('pressed')
   if(mode==='play'&&id==='shot')game.press('release')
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
}
function input(){
 const down=(a,b)=>Number(keys.has(a)||keys.has(b))
 return camera.axes(joy.x+down('KeyD','ArrowRight')-down('KeyA','ArrowLeft'),joy.z+down('KeyW','ArrowUp')-down('KeyS','ArrowDown'))
}
function size(){
 renderer.setPixelRatio(Math.min(devicePixelRatio,Math.sqrt(1500000/(innerWidth*innerHeight))))
 renderer.setSize(innerWidth,innerHeight,false);camera.resize();firstFrame=true
}
function frame(now){
 const delta=Math.min(.1,Math.max(0,(now-previous)/1000))
 previous=now
 if(mode==='home'||mode==='play'||firstFrame){
  elapsed+=delta
  const menu=mode==='home'
  if(mode==='play'||menu){
   carry+=delta
   const cmd=input()
   while(carry>=DT){
    if(menu){game.time+=DT;game.dribble(game.owner)}
    else game.step(cmd)
    carry-=DT
   }
  }
  if(mode==='play')hud()
  actors.update(game)
  const cam=camera.track(game,delta,menu)
  scene.draw(renderer,cam,elapsed,firstFrame)
  firstFrame=false
  if(mode==='play'&&game.done&&game.dead===0)finish()
 }
 requestAnimationFrame(frame)
}
async function boot(){
 initCareer()
 renderer=new T.WebGLRenderer({antialias:true,powerPreference:'high-performance'})
 renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap
 document.body.prepend(renderer.domElement)
 scene=await createVenue(0,innerWidth/innerHeight)
 actors=await athletes(scene.scene)
 camera=broadcast(scene);size();controls();selectDifficulty(level);sound()
 home();debugControls();frame(performance.now());$('loading').hidden=true
}
boot().catch(err=>{$('loadText').textContent='Court unavailable. Open in a WebGL 2 browser. '+err.message;console.error(err)})

