// V5.8 layout rule: no dialog scrolls; the action bar is pinned outside the paged body.
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {join,dirname} from 'node:path'
import {fileURLToPath} from 'node:url'
const HERE=dirname(fileURLToPath(import.meta.url))
const main=readFileSync(join(HERE,'main.mjs'),'utf8'),html=readFileSync(join(HERE,'index.html'),'utf8')
const rules=sel=>[...html.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter(m=>m[1].split(',').some(x=>x.trim().endsWith(sel))).map(m=>m[2])

test('panel is a flex column that never scrolls; no later rule re-enables scrolling',()=>{
 const own=rules('#panel')
 assert.ok(own.some(r=>/display:flex/.test(r)&&/flex-direction:column/.test(r)&&/overflow:hidden/.test(r)),'#panel flex column + overflow:hidden')
 const last=own.filter(r=>/overflow\s*:/.test(r)).at(-1)
 assert.match(last,/overflow:hidden/,'last #panel overflow rule must be hidden')
 assert.ok(!own.some(r=>/overflow(-y)?:\s*(auto|scroll)/.test(r)&&html.indexOf(r)>html.indexOf('V5.8 layout rule')),'no auto/scroll after V5.8 block')
})
test('pinned action bar exists, is a fixed-size flex item outside the paged body',()=>{
 assert.ok(rules('#panel .pbar').some(r=>/flex:none/.test(r)),'.pbar flex:none')
 assert.ok(rules('#panel .phead').some(r=>/flex:none/.test(r)),'.phead flex:none')
 const body=rules('#panel .pbody').find(r=>/overflow:hidden/.test(r))
 assert.ok(body&&/min-height:0/.test(body),'.pbody clips and shrinks (pages instead of scrolling)')
 assert.ok(!rules('#panel .pbar').some(r=>/overflow/.test(r)&&!/overflow:hidden/.test(r)))
})
test('shared dialog() renders header, body and bar as siblings; bar is not inside the body',()=>{
 const fn=main.slice(main.indexOf('function dialog('),main.indexOf('function layoutPages'))
 assert.match(fn,/class="phead"/);assert.match(fn,/class="pbody">'\+content\+'<\/div>'/);assert.match(fn,/class="pbar/)
 assert.ok(fn.indexOf('</div></div><div class="pbody">')>0&&fn.indexOf('class="pbar')>fn.indexOf('class="pbody"'))
 assert.match(main,/id="pgPrev"/);assert.match(main,/id="pgNext"/);assert.match(main,/id="pgNum"/)
})
test('no dialog passes its buttons inside the scrolling content: every caller supplies the action bar',()=>{
 for(const id of ['storyNext','again','return','careerBack','lockerBack','recordsBack','ok','resume','setBack','copyReport','enter','storyStart'])
  assert.ok(main.includes("'"+id+"'")||main.includes('id="'+id+'"'),id)
 assert.ok(!/<div class="pbody">[^]*main-btn/.test(html),'index.html')
 assert.ok(!/overflow-y:\s*(auto|scroll)/.test(main))
})
test('result screen: primary first, Main menu next, offers in the bar, Details swaps in place',()=>{
 const fn=main.slice(main.indexOf('function resultScreen('),main.indexOf('function resume()'))
 assert.ok(fn.indexOf("'<div class=\"row1\">'+primary+menu")>0)
 assert.match(fn,/class="offers"/);assert.match(fn,/id="rdet"/);assert.match(fn,/view==='tiles'\?'details':'tiles'/)
 assert.match(fn,/KEY EARNED · /)
})
test('QA hook exposes open() and finish() and the layout guard script exists',()=>{
 assert.match(main,/open\(name,arg\)\{return qaOpen/);assert.match(main,/finish\(o\)\{return qaFinish/)
 assert.match(readFileSync(join(HERE,'qa-layout.cjs'),'utf8'),/scrollHeight > el\.clientHeight \+ 1/)
})
