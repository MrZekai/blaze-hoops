import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {GRAPHICS,validateGraphics,loadGraphics,saveGraphics,pixelPlan,defaultControls,CONTROL_LIMITS,loadControls,saveControls,ANIMATIONS,validateAnimation,loadAnimation,saveAnimation} from './settings.mjs'

const mem=()=>{const m=new Map();return {getItem:k=>m.has(k)?m.get(k):null,setItem:(k,v)=>m.set(k,String(v)),m}}

test('Graphics: only auto, performance and quality validate',()=>{
 assert.deepEqual([...GRAPHICS],['auto','performance','quality'])
 for(const g of GRAPHICS)assert.equal(validateGraphics(g),g)
 for(const bad of ['AUTO','turbo','',null,undefined,1,{},[],'auto '])assert.throws(()=>validateGraphics(bad))
})
test('Graphics: load falls back to auto for missing, corrupt or unreadable storage and never throws',()=>{
 const s=mem()
 assert.equal(loadGraphics(s),'auto')
 for(const raw of ['turbo','','{"a":1}','null','"quality"','\u0000','x'.repeat(5000)]){
  s.setItem('blaze.graphics.v1',raw);assert.equal(loadGraphics(s),'auto',raw.slice(0,12))
 }
 assert.equal(loadGraphics({getItem(){throw Error('denied')}}),'auto')
 assert.equal(loadGraphics(null),'auto');assert.equal(loadGraphics(undefined),'auto');assert.equal(loadGraphics({}),'auto')
})
test('Graphics: save validates, persists and round-trips; a failing store does not throw',()=>{
 const s=mem()
 for(const g of GRAPHICS){assert.equal(saveGraphics(s,g),g);assert.equal(loadGraphics(s),g)}
 assert.throws(()=>saveGraphics(s,'ultra'));assert.equal(loadGraphics(s),'quality')
 assert.equal(saveGraphics({setItem(){throw Error('full')}},'performance'),'performance')
})
test('Graphics: pixel budget plan matches the mobile logic (auto 640000, performance fixed 400000, quality 900000 stepping down)',()=>{
 assert.deepEqual(pixelPlan('auto'),{start:640000,floor:400000})
 assert.deepEqual(pixelPlan('performance'),{start:400000,floor:400000})
 assert.deepEqual(pixelPlan('quality'),{start:900000,floor:400000})
 assert.deepEqual(pixelPlan('bogus'),pixelPlan('auto'));assert.deepEqual(pixelPlan(undefined),pixelPlan('auto'))
})
test('Controls: defaults and limits come from V3.controls and reset restores them',()=>{
 const s=mem()
 saveControls(s,{leftHanded:true,sensitivity:1.5})
 assert.deepEqual(loadControls(s),{leftHanded:true,sensitivity:1.5})
 saveControls(s,defaultControls())
 assert.deepEqual(loadControls(s),{leftHanded:false,sensitivity:1})
 assert.equal(CONTROL_LIMITS.min,.5);assert.equal(CONTROL_LIMITS.max,1.75)
})

const main=readFileSync(new URL('./main.mjs',import.meta.url),'utf8')
const html=readFileSync(new URL('./index.html',import.meta.url),'utf8')
test('Wiring: Settings buttons on home and in the pause dialog; not on the HUD',()=>{
 assert.match(html,/<button id="settings" class="pill">Settings<\/button>/)
 assert.match(main,/\$\('settings'\)\.onclick=\(\)=>settingsMenu\(home\)/)
 assert.match(main,/button\('pauseSettings','Settings'\)/)
 assert.match(main,/\$\('pauseSettings'\)\.onclick=\(\)=>settingsMenu\(pause\)/)
 const hud=html.slice(html.indexOf('<section id="hud"'),html.indexOf('</section>',html.indexOf('<section id="hud"')))
 assert.doesNotMatch(hud,/settings/i)
 assert.match(main,/function settingsMenu\(back\)\{\s*if\(mode==='play'\)return/)
})
test('Wiring: settings dialog controls and ids',()=>{
 for(const id of ['setLeft','setSense','setSound','setGraphics','setReset'])assert.match(main,new RegExp('(id="'+id+'"|button\\(.'+id+'.)'),id)
 assert.match(main,/saveGraphics\(store,/);assert.match(main,/applyGraphics\(\)/)
 assert.match(main,/pixelPlan\(graphics\)/)
})
test('Wiring: left-handed mirrors pad and action buttons with CSS only',()=>{
 assert.match(main,/classList\.toggle\('lefty'/)
 for(const rule of [/\.lefty #pad\{[^}]*inset:29% 0 0 56%/,/\.lefty #stick\{[^}]*right:/,/\.lefty #actions\{[^}]*left:/,/\.lefty #shot\{[^}]*left:0/,/\.lefty #cross\{[^}]*right:0/,/\.lefty #finish\{[^}]*left:27%/])assert.match(html,rule,String(rule))
})

test('Animation: only new and classic validate; load is always classic (a stored new is ignored)',()=>{
 assert.deepEqual([...ANIMATIONS],['new','classic'])
 for(const v of ANIMATIONS)assert.equal(validateAnimation(v),v)
 for(const bad of ['New','full','',null,undefined,1,{},[],'new '])assert.throws(()=>validateAnimation(bad))
 const s=mem()
 assert.equal(loadAnimation(s),'classic')
 for(const raw of ['full','','{"a":1}','null','"classic"','\u0000','x'.repeat(5000)]){s.setItem('blaze.anim.v1',raw);assert.equal(loadAnimation(s),'classic',raw.slice(0,12))}
 s.setItem('blaze.anim.v1','new');assert.equal(loadAnimation(s),'classic','stored new is ignored')
 assert.equal(loadAnimation({getItem(){throw Error('denied')}}),'classic')
 assert.equal(loadAnimation(null),'classic');assert.equal(loadAnimation(undefined),'classic');assert.equal(loadAnimation({}),'classic')
})
test('Animation: save validates, persists and round-trips; a failing store does not throw',()=>{
 const s=mem()
 for(const v of ANIMATIONS){assert.equal(saveAnimation(s,v),v);assert.equal(loadAnimation(s),'classic')}
 assert.throws(()=>saveAnimation(s,'turbo'));assert.equal(loadAnimation(s),'classic')
 assert.equal(saveAnimation({setItem(){throw Error('full')}},'classic'),'classic')
})
