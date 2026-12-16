import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,mkdtempSync,statSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join,dirname} from 'node:path'
import {fileURLToPath} from 'node:url'
import {spawnSync} from 'node:child_process'
import {Duel,cpuCourt} from './duel.mjs'

const HERE=dirname(fileURLToPath(import.meta.url))
const spec={matchId:'v53',difficulty:'Medium',players:['you','cpu1'],firstPossession:'you',format:'half'}
const make=()=>{const g=new Duel(spec,cpuCourt(),{seed:1,emit:()=>{}});g.players[1].brain=null;return g}
const LAB={shot:1.5,dunk:1.5,movement:1.5}

test('(a) motionSettings cannot change shot window',()=>{
 const a=make(),b=make();b.motionSettings=LAB
 assert.equal(b.shotContext(b.players[0]).greenWidth,a.shotContext(a.players[0]).greenWidth)
})
test('(a) motionSettings cannot change movement distance',()=>{
 const a=make(),b=make();b.motionSettings=LAB
 const start=[a.players[0].x,a.players[0].z]
 for(let i=0;i<60;i++){a.step({x:1,z:0});b.step({x:1,z:0})}
 const da=Math.hypot(a.players[0].x-start[0],a.players[0].z-start[1]),db=Math.hypot(b.players[0].x-start[0],b.players[0].z-start[1])
 assert.ok(da>0.1)
 assert.equal(db,da)
})
test('(b) shipped sources contain no motion lab',()=>{
 const main=readFileSync(join(HERE,'main.mjs'),'utf8'),html=readFileSync(join(HERE,'index.html'),'utf8')
 for(const s of ['motion52','motion-ui','motionSettings'])assert.ok(!main.includes(s),'main.mjs has '+s)
 assert.ok(!html.includes('motion52'))
})
test('(c) built HTML ships no motion lab UI (V5.4: clips are embedded again for full-skeleton playback)',{timeout:300000},()=>{
 const out=join(mkdtempSync(join(tmpdir(),'v53-')),'g.html')
 const r=spawnSync('python3',[join(HERE,'build.py'),out],{encoding:'utf8'})
 assert.equal(r.status,0,r.stderr)
 const html=readFileSync(out,'utf8')
 assert.ok(!html.includes('motion52-toggle'))
 assert.ok(statSync(out).size<15500000,'size '+statSync(out).size)
})
