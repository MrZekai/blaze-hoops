import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Duel,cpuCourt} from './duel.mjs'
import {holdDue,holdAction,HOLD_MS,DRAG_ARM_PX,DRAG_GRACE_MS} from './gestures.mjs'
import {createTutorial,tutorialSeen,markTutorialSeen,idleBrain,TUTORIAL_KEY,TUTORIAL_TEXT,rising} from './tutorial59.mjs'
import {matchLog} from './match-log.mjs'

const src=f=>readFileSync(new URL(f,import.meta.url),'utf8')
const main=src('./main.mjs'),html=src('./index.html'),logSrc=src('./match-log.mjs')

// ---------------------------------------------------------------- swipe swallowed by the hold timer (defect fix)
test('holdAction: a finger already dragging is not a tap yet; a resting finger still taps at 140 ms',()=>{
 assert.equal(HOLD_MS,140);assert.equal(DRAG_ARM_PX,6);assert.equal(DRAG_GRACE_MS,450)
 const t=(travel,done=false)=>({t0:1000,done,travel})
 assert.equal(holdAction(t(0),1139),null,'not due')
 assert.equal(holdAction(t(0),1140),'tap','rest -> tap at 140 ms (unchanged)')
 assert.equal(holdAction(t(5.9),1140),'tap','below the arm distance is still a rest')
 assert.equal(holdAction(t(6),1140),'wait','dragging 6 px at 140 ms: wait for the swipe')
 assert.equal(holdAction(t(15),1140),'wait','15 px at 140 ms was a swallowed swipe before V5.9')
 assert.equal(holdAction(t(21.9),1300),'wait')
 assert.equal(holdAction(t(15),1449),'wait')
 assert.equal(holdAction(t(15),1450),'tap','a drag that never reaches 22 px still ends as a tap after 450 ms')
 assert.equal(holdAction(t(15,true),1500),null,'a fired gesture never fires again')
 assert.equal(holdAction({t0:1000,done:false},1200),'tap','no travel recorded behaves like a rest')
 assert.equal(holdAction({t0:1000,done:false,travel:NaN},1200),'tap')
 assert.equal(holdAction(undefined,1200),null)
 assert.equal(holdDue({t0:1000,done:false},1140),true,'holdDue itself is unchanged')
})
test('Wiring: pointer handlers track travel, re-arm while dragging, count gestures; release/cancel paths unchanged',()=>{
 assert.match(main,/holdAction\(s,performance\.now\(\)\+1\)/)
 assert.match(main,/s\.travel=Math\.hypot\(dx,dy\)/)
 assert.match(main,/setTimeout\([^\n]*HOLD_MS\)/)
 assert.match(main,/log\?\.gesture\('swipe',s\.travel\)/)
 assert.match(main,/log\?\.gesture\('tapHold',s\.travel\)/)
 assert.match(main,/log\?\.gesture\(e\.type==='pointerup'\?'tapUp':'cancel',s\.travel\)/)
 assert.match(main,/if\(s&&!s\.done&&e\.type==='pointerup'\)press\(id\)/)
})
// ---------------------------------------------------------------- match log: swipe vs tap counters
test('Log: gesture counters report swipes detected vs taps (hold timer / release), cancels, drag taps and max tap travel',()=>{
 const g={time:1,players:[{x:0,z:0,cool:0,act:null},{x:1,z:1,act:null}],ball:{p:[0,1,0]},state:{scores:[0,0]}}
 const log=matchLog({setItem(){},getItem(){return null}},g,{difficulty:'Easy',players:['you','cpu1']})
 assert.match(log.report(),/Gestures: swipes detected 0 \| taps 0 \(hold-timer 0, on release 0\) \| cancelled 0 \| touches 0 \| taps with drag >= 6px 0 \(max tap travel 0px\)/)
 for(const k of ['down','down','down','down','down','swipe'])log.gesture(k,30)
 log.gesture('tapHold',15);log.gesture('tapUp',2);log.gesture('cancel',0);log.gesture('tapUp',NaN)
 log.gesture('bogus',1);log.gesture('maxTap',99);log.gesture('dragTap',99)
 assert.match(log.report(),/Gestures: swipes detected 1 \| taps 3 \(hold-timer 1, on release 2\) \| cancelled 1 \| touches 5 \| taps with drag >= 6px 1 \(max tap travel 15px\)/)
 assert.doesNotMatch(log.report(),/NaN|undefined/)
 assert.match(logSrc,/gesture\(kind,travel=0\)/)
})
// ---------------------------------------------------------------- tutorial sandbox
const mk=(first='you',{tutorial=true,seed=7}={})=>{
 const events=[],spec={matchId:'t59',difficulty:'Easy',players:['you','cpu1'],firstPossession:first,format:'half'}
 let g
 g=new Duel(spec,cpuCourt(),{seed,human:'you',tutorial,emit:e=>{events.push(e);if(g)tut?.event(e,g)}})
 g.players[1].brain=idleBrain()
 return {g,events}
}
let tut=null
const run=(g,s)=>{for(let i=0,n=Math.round(s*120);i<n;i++)g.step({x:0,z:0})}

test('Tutorial sandbox: match clock and shot clock never advance, rules and physics are untouched',()=>{
 const a=mk('you',{tutorial:true}).g,b=mk('you',{tutorial:false}).g
 const clock0=[a.state.remainingMs,a.state.shotClockMs]
 run(a,6);run(b,6)
 assert.equal(a.state.elapsedMs,0);assert.deepEqual([a.state.remainingMs,a.state.shotClockMs],clock0)
 assert.ok(b.state.elapsedMs>=5900,'a real match clock does run: '+b.state.elapsedMs)
 assert.deepEqual(a.state.scores,[0,0])
 // same inputs, same physics: the ball and players end in identical places with and without the flag
 const p=g=>JSON.stringify([g.players.map(q=>[q.x,q.z,q.vx,q.vz]),g.ball.p])
 assert.equal(p(a),p(b))
})
test('Step 1: only a registered sideways swipe move advances it; a plain tap, a spin, a step-back or waiting do not',()=>{
 tut=createTutorial()
 const {g,events}=mk('you')
 assert.equal(tut.phase,'swipe');assert.equal(tut.text,'SWIPE DRIBBLE LEFT OR RIGHT TO SHAKE YOUR DEFENDER');assert.equal(tut.target,'cross')
 run(g,12);assert.equal(tut.phase,'swipe','no timer advances a step')
 g.press('cross');run(g,1);assert.equal(tut.phase,'swipe','tap crossover has no direction')
 g.press('cross',{x:1,z:0});run(g,1);assert.equal(tut.phase,'swipe','forward swipe = spin')
 run(g,1);g.press('cross',{x:-1,z:0});assert.ok(!events.some(e=>e.move==='stepback')||tut.phase==='swipe','back swipe = step-back, not step 1')
 for(const p of g.players){p.cool=0;p.cross=0;p.act=null;p.mv=null}
 g.press('cross',{x:0,z:1});assert.equal(events.at(-1).type,'DribbleMove');assert.match(events.at(-1).move,/cross|inout/)
 assert.equal(tut.phase,'stepback')
})
test('Step 2: step-back first, then a released jump shot; a shot before the step-back does not count; a make is not required',()=>{
 tut=createTutorial()
 const {g,events}=mk('you')
 tut.go('stepback');assert.equal(tut.step,2);assert.equal(tut.text,TUTORIAL_TEXT.stepback);assert.equal(tut.target,'cross');assert.equal(tut.finger,'swipe-back')
 g.press('cross',{x:0,z:1});assert.equal(tut.phase,'stepback','a sideways swipe is not a step-back')
 for(const p of g.players){p.cool=0;p.cross=0;p.act=null;p.mv=null}
 g.press('cross',{x:-1,z:0});assert.equal(events.at(-1).move,'stepback');assert.equal(tut.phase,'shoot')
 assert.equal(tut.target,'shot');assert.equal(tut.finger,'hold');assert.equal(tut.text,TUTORIAL_TEXT.stepback,'same sentence all along step 2')
 run(g,.6)
 assert.equal(g.press('shot'),true);run(g,.3);assert.equal(tut.phase,'shoot','holding is not enough: it needs the release')
 g.press('release');run(g,.8)
 const rel=events.find(e=>e.type==='Release');assert.ok(rel&&rel.kind==='shot'&&rel.player==='you')
 assert.equal(tut.phase,'block');assert.equal(tut.step,3)
 const wrong=createTutorial();wrong.go('shoot');wrong.event({type:'Release',player:'you',kind:'lay'},g);assert.equal(wrong.phase,'shoot','a layup is not the jump-shot step')
 const early=createTutorial();early.event({type:'Release',player:'you',kind:'shot'},g);assert.equal(early.phase,'swipe','release before the step-back does nothing')
})
test('Step 3: the rival goes up by itself after a pause; Block pressed during the rise completes it, a late or early press does not',()=>{
 tut=createTutorial();tut.go('block')
 assert.equal(tut.text,'ON DEFENSE: TAP BLOCK AS YOUR RIVAL GOES UP');assert.equal(tut.humanAttacks,false)
 const {g,events}=mk('cpu1')
 const cpu=g.players[1]
 assert.equal(g.state.possession,'cpu1')
 g.press('shot');run(g,.4);assert.equal(tut.phase,'block','Block with the rival standing still is not "as he goes up"')
 for(const p of g.players){p.cool=0;p.act=null}
 let went=0;for(let i=0;i<120*4&&!cpu.act;i++){g.step({x:0,z:0});if(tut.tick(g))went++}
 assert.equal(went,1);assert.ok(rising(cpu),'rival is in the rising part of a jump shot');assert.ok(g.time>=1.5,'after a pause, not instantly: '+g.time)
 assert.equal(tut.phase,'block','the rival attack alone never advances the step')
 g.press('shot')
 assert.ok(events.some(e=>e.type==='BlockTry'&&e.player==='you'));assert.equal(tut.phase,'ready');assert.equal(tut.text,'READY FOR THE STREETS')
 // late: rival already released
 const t2=createTutorial();t2.go('block');const m2=mk('cpu1');m2.g.players[1].act={kind:'shot',released:true,t:.6,gather:true}
 t2.event({type:'BlockTry',player:'you'},m2.g);assert.equal(t2.phase,'block','after release it is too late')
})
test('Sandbox maintenance: a basket that flips possession triggers a fresh sandbox for the same step, never mid-flight or during dead ball',()=>{
 const t=createTutorial(),{g}=mk('you')
 assert.equal(t.needsRespawn(g),false)
 g.state.possession='cpu1';assert.equal(t.needsRespawn(g),true,'step 1 needs the human on offence')
 g.dead=.5;assert.equal(t.needsRespawn(g),false,'wait out the dead ball');g.dead=0
 g.shot={loose:false};assert.equal(t.needsRespawn(g),false,'ball in the air');g.shot=null
 g.state.possession='you'
 const b=createTutorial();b.go('block');assert.equal(b.needsRespawn(g),true,'step 3 needs the rival on offence')
 g.state.possession='cpu1';assert.equal(b.needsRespawn(g),false)
 // a loose ball nobody picks up for 3.5 s restarts the step; a quick rebound does not
 g.shot={loose:true};g.time=10;const lo=createTutorial();assert.equal(lo.needsRespawn(g),false);g.time=13.4;assert.equal(lo.needsRespawn(g),false);g.time=13.6;assert.equal(lo.needsRespawn(g),true);g.shot=null
 const r=createTutorial();r.go('ready');g.state.possession='cpu1';assert.equal(r.needsRespawn(g),false)
})
test('Tutorial flag: stored under blaze.tutorial.v1; unreadable storage never traps the player',()=>{
 assert.equal(TUTORIAL_KEY,'blaze.tutorial.v1')
 const store=new Map(),s={getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v)}
 assert.equal(tutorialSeen(s),false);markTutorialSeen(s);assert.equal(tutorialSeen(s),true);assert.equal(store.get('blaze.tutorial.v1'),'1')
 assert.equal(tutorialSeen({getItem(){throw Error('blocked')}}),true)
 assert.doesNotThrow(()=>markTutorialSeen({setItem(){throw Error('full')}}))
})
// ---------------------------------------------------------------- wiring: flow, Skip, replay, layout
test('Wiring: tutorial runs before the first career match only, behind the flag; Skip and Replay exist; QA can open it',()=>{
 assert.match(main,/if\(careerRival&&needTutorial\(\)\)\{beginTutorial\(careerRival,beginMatch\);return\}/)
 assert.match(main,/const needTutorial=\(\)=>!tutorialSeen\(store\)&&\(!location\.hash\.includes\('qa'\)\|\|location\.hash\.includes\('tutorial'\)\)/)
 assert.match(main,/\$\('tutSkip'\)\.onclick=tutEnd/)
 assert.match(main,/function tutEnd\(\)\{\s*if\(!tut\)return\s*markTutorialSeen\(store\)/,'Skip and completion both set the flag')
 assert.match(main,/\(back===home\?button\('setTutorial','Replay tutorial'\):''\)/,'Replay only from the home Settings, never mid-match')
 assert.match(main,/beginTutorial\(progress\.quickRival\(\),home,\{replay:true\}\)/)
 assert.match(main,/case 'tutorial':beginTutorial/)
 assert.match(main,/new Duel\(\{matchId:'tutorial-'[^\n]*tutorial:true\}\)/)
 assert.match(main,/if\(tut&&mode==='play'\)tut\.event\(e,game\)/)
 assert.match(main,/if\(tut\)tutFrame\(now\)/)
 assert.match(main,/\$\('score'\)\.hidden=on/,'score hidden during the tutorial')
 assert.match(main,/function beginMatch\(\)\{[\s\S]*game=new Duel\(spec,scene,\{emit:event\}\)/,'the real match is a fresh Duel (0-0, full clocks)')
})
test('HTML: banner, Skip (>=44 px), finger hint; reduced-motion respected; toast moves clear of the banner',()=>{
 assert.match(html,/<div id="tut" hidden role="status"/);assert.match(html,/<button id="tutSkip" class="pill" hidden>Skip<\/button>/);assert.match(html,/<div id="tutFinger" hidden aria-hidden="true">/)
 assert.match(html,/#tutSkip\{[^}]*min-width:44px;min-height:44px/)
 assert.match(html,/@media \(prefers-reduced-motion:reduce\)\{#tutFinger\{animation:none!important/)
 assert.match(html,/body\.tut #toast\{/)
 for(const k of ['tutX','tutBack','tutHold','tutTap'])assert.match(html,new RegExp('@keyframes '+k))
})
