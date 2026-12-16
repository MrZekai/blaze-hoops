import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
const src=f=>readFileSync(new URL(f,import.meta.url),'utf8')
const main=src('./main.mjs'),html=src('./index.html')

test('match HUD: the mode-description line (#pace) is gone, the bottom hint stays',()=>{
 assert.doesNotMatch(html,/id="pace"/);assert.doesNotMatch(html,/#pace/)
 assert.doesNotMatch(main,/\$\('pace'\)/)
 assert.match(html,/id="hint"/);assert.match(main,/setHudText\(\$\('hint'\),hint\)/)
})
test('home screen never shows through a dialog (Career, Locker, Records, Settings, How to play, intro all use #overlay)',()=>{
 assert.match(html,/body:has\(#overlay:not\(\[hidden\]\)\) #home\{visibility:hidden\}/)
 assert.match(main,/\$\('overlay'\)\.hidden=false;setScreen\(/,'every dialog opens through the one overlay path')
 assert.equal((main.match(/\$\('overlay'\)\.hidden=false/g)||[]).length,1)
})
test('result screen: primary button pulses subtly and not under prefers-reduced-motion; ad offers untouched',()=>{
 const rule=html.match(/#panel #again,#panel #storyNext\{animation:resultPulse[^}]*\}/)
 assert.ok(rule,'pulse rule');assert.match(rule[0],/infinite/)
 const kf=html.match(/@keyframes resultPulse\{[^\n]*\}\}/)[0]
 assert.doesNotMatch(kf,/transform|scale/,'no geometry change: neighbouring buttons never overlap (qa-layout caught a 3.5% scale overlap)');assert.match(kf,/brightness\(1\.12\)/,'subtle')
 assert.match(html,/prefers-reduced-motion:reduce\)\{#panel #again,#panel #storyNext\{animation:none\}\}/)
 // owner decision pending: the number of rewarded offers on the result screen must not change in V5.9.
 assert.equal((main.match(/adbtn|offers/g)||[]).length,15,'same as V5.8 (9ce3942)')
})
