import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {swipe,SWIPE,gestureMode,holdDue,HOLD_MS} from './gestures.mjs'

const near=(v,x,y)=>{assert.ok(v,'expected a swipe');assert.ok(Math.abs(v.x-x)<1e-9&&Math.abs(v.y-y)<1e-9,JSON.stringify(v)+' != '+x+','+y)}
const S=Math.SQRT1_2

test('Swipe: travel below the 22 px threshold is a tap',()=>{
 assert.equal(SWIPE.minTravel,22)
 assert.equal(swipe(0,0),null)
 assert.equal(swipe(21.9,0),null)
 assert.equal(swipe(15,15),null)           // 21.2 px
 assert.notEqual(swipe(22,0),null)
 assert.equal(swipe(10,10,{minTravel:5})!==null,true)
 assert.equal(swipe(30,0,{minTravel:40}),null)
})
test('Swipe: eight directions, screen y is up (dy is reported downwards)',()=>{
 near(swipe(40,0),1,0)
 near(swipe(-40,0),-1,0)
 near(swipe(0,-40),0,1)       // finger moves up the screen
 near(swipe(0,40),0,-1)
 near(swipe(40,-40),S,S)
 near(swipe(-40,-40),-S,S)
 near(swipe(40,40),S,-S)
 near(swipe(-40,40),-S,-S)
})
test('Swipe: angles snap to the nearest of 8 directions with unit length',()=>{
 near(swipe(40,-10),1,0)      // 14 deg
 near(swipe(40,-25),S,S)      // 32 deg
 near(swipe(10,-40),0,1)
 near(swipe(-40,-10),-1,0)
 for(let deg=0;deg<360;deg+=7){
  const r=deg*Math.PI/180,v=swipe(60*Math.cos(r),-60*Math.sin(r))
  assert.ok(Math.abs(Math.hypot(v.x,v.y)-1)<1e-9)
  const snapped=Math.round(deg/45)*45%360,e=snapped*Math.PI/180
  assert.ok(Math.abs(v.x-Math.cos(e))<1e-9&&Math.abs(v.y-Math.sin(e))<1e-9,deg+' deg')
 }
})
test('Swipe: NaN, Infinity, undefined and bad options never throw and never swipe',()=>{
 for(const [x,y] of [[NaN,5],[5,NaN],[Infinity,0],[0,-Infinity],[undefined,undefined],[null,null]])assert.equal(swipe(x,y),null)
 assert.equal(swipe(),null)
 near(swipe(30,0,{minTravel:NaN}),1,0)    // falls back to the default threshold
 assert.equal(swipe(10,0,{minTravel:NaN}),null)
 assert.equal(swipe(0,0,{minTravel:0}),null) // zero travel is never a swipe
 assert.ok(Object.is(swipe(40,0).y,0)&&Object.is(swipe(0,-40).x,0),'no -0 or 1e-17 residue')
})

// Static wiring checks: the browser is not available here, so the contract is pinned in the source text.
const main=readFileSync(new URL('./main.mjs',import.meta.url),'utf8')
const html=readFileSync(new URL('./index.html',import.meta.url),'utf8')
const log=readFileSync(new URL('./match-log.mjs',import.meta.url),'utf8')
test('Wiring: Shoot still presses on pointerdown and releases on pointerup; Dribble and Dunk wait for tap or swipe',()=>{
 assert.match(main,/const gesture=id!=='shot'/)
 assert.match(main,/if\(gesture\)swipes\.set\(e\.pointerId,\{x:e\.clientX,y:e\.clientY,done:false\}\);else press\(id\)/)
 assert.match(main,/if\(e\.type==='pointerup'\)press\('release'\)\s*\r?\n\s*else game\.cancelInput\(\)/)
 assert.match(main,/press\(id,camera\.axes\(v\.x,v\.y\)\)/)
 assert.match(main,/if\(s&&!s\.done&&e\.type==='pointerup'\)press\(id\)/)   // cancel and lost capture fire nothing
 assert.match(main,/function press\(id,dir\)\{const ok=game\.press\(id,dir\)/)
 assert.match(main,/swipes\.clear\(\)/)
})
test('Wiring: keyboard C and X use the held WASD/arrow direction, else the plain tap',()=>{
 assert.match(main,/const buttonMap=\{Space:'shot',KeyC:'cross',KeyX:'finish'\}/)
 assert.match(main,/held=id!=='shot'\?heldDir\(\):null/)
 assert.match(main,/press\(id,held\|\|undefined\)/)
})
test('HUD wording: Dribble label, swipe arrows, how-to-play lines, 5.3 strings',()=>{
 assert.match(main,/att\?'Dribble':'Steal'/)
 assert.doesNotMatch(main,/att\?'Cross'/)
 assert.match(html,/id="cross">[\s\S]*<span>Dribble<\/span><\/button>/)
 assert.equal((html.match(/class="sw [nswe]"/g)||[]).length,4)
 assert.match(html,/\.act \.sw\{[^}]*position:absolute[^}]*pointer-events:none/)
 assert.match(main,/Swipe Dribble sideways to cross over, back to step back, forward to spin\./)
 assert.match(main,/Catch the defender leaning the wrong way to break his ankles\./)
 assert.match(main,/Swipe Dunk to pick the finish: forward power, sideways one-hand, back reverse\./)
 assert.match(main,/'Blaze Hoops 5\.3'/);assert.match(log,/Blaze Hoops 5\.3 \|/)
 assert.doesNotMatch(main+log,/Blaze Hoops 5\.2/)
})

// V5.3.1: Steal / Jump / Board must fire on pointerdown; only offence waits for a swipe.
test('gestureMode: swipe only when the human holds the ball and no shot or loose ball is live',()=>{
 assert.equal(gestureMode({hasBall:true,live:false}),'swipe')
 assert.equal(gestureMode({hasBall:false,live:false}),'instant')   // defence: Steal / Jump
 assert.equal(gestureMode({hasBall:true,live:true}),'instant')     // own shot in the air
 assert.equal(gestureMode({hasBall:false,live:true}),'instant')    // loose ball: Board
 for(const bad of [undefined,null,{},{hasBall:'yes'},{hasBall:1,live:0}])assert.equal(gestureMode(bad),'instant','fails open to the immediate press')
 assert.equal(gestureMode(),'instant')
})
test('holdDue: an offence tap fires after 140 ms held without a swipe, never early, never twice',()=>{
 assert.equal(HOLD_MS,140)
 assert.equal(holdDue({t0:1000,done:false},1139),false)
 assert.equal(holdDue({t0:1000,done:false},1140),true)
 assert.equal(holdDue({t0:1000,done:true},2000),false)   // a swipe already fired
 assert.equal(holdDue(undefined,2000),false)
 assert.equal(holdDue({t0:NaN,done:false},2000),false)
})
test('Wiring: instant mode presses on pointerdown with no swipe record; offence keeps swipe plus 140 ms hold tap',()=>{
 assert.match(main,/gestureMode\(\{hasBall:game\.state\.possession==='you',live:!!game\.shot\}\)/)
 assert.match(main,/if\(gesture&&gestureMode\([^\n]*==='instant'\)\{press\(id\);return\}/)
 assert.match(main,/setTimeout\([^\n]*HOLD_MS\)/)
 assert.match(main,/clearTimeout\(s\.timer\)/)
})
