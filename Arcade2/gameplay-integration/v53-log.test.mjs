import test from 'node:test'
import assert from 'node:assert/strict'
import {matchLog} from './match-log.mjs'

const mk=()=>{
 const g={time:12.5,players:[{x:1,z:2,cool:0,act:null},{x:3,z:4,act:null}],ball:{p:[1,1,1]},state:{scores:[0,0]}}
 const store={v:null,setItem(k,v){this.v=v},getItem(){return this.v}}
 return {g,log:matchLog(store,g,{difficulty:'Medium',players:['you','cpu']})}
}

test('Log: DribbleMove events are recorded with the move name',()=>{
 const {log}=mk()
 for(const move of ['cross','inout','stepback','spin'])log.record({type:'DribbleMove',player:'you',move})
 const r=log.report()
 for(const move of ['cross','inout','stepback','spin'])assert.match(r,new RegExp('you DribbleMove '+move))
 assert.match(r,/"you DribbleMove":4/)
})
test('Log: AnkleBreaker events carry the breaker, the victim and the move',()=>{
 const {log}=mk()
 log.record({type:'AnkleBreaker',by:'you',on:'cpu',move:'stepback'})
 log.record({type:'AnkleBreaker',by:'cpu',on:'you',move:'cross'})
 const r=log.report()
 assert.match(r,/you AnkleBreaker stepback on=cpu/)
 assert.match(r,/cpu AnkleBreaker cross on=you/)
 assert.match(r,/"you AnkleBreaker":1/)
})
test('Log: input lines show swipe direction or plain tap',()=>{
 const {log}=mk()
 log.press('cross',true,{x:1,z:0})
 log.press('finish',false)
 log.press('cross',true,{x:-.71,z:.71})
 const r=log.report()
 assert.match(r,/input cross accepted dir=1\.00,0\.00/)
 assert.match(r,/input finish buffered tap/)
 assert.match(r,/dir=-0\.71,0\.71/)
 assert.doesNotMatch(r,/NaN|undefined/)
})
test('Log: malformed direction never throws; 64-event cap still holds',()=>{
 const {log}=mk()
 log.press('cross',true,{x:NaN,z:'a'});log.press('cross',true,null)
 for(let i=0;i<200;i++)log.record({type:'DribbleMove',player:'you',move:'cross'})
 const rows=log.report().split('\n'),start=rows.indexOf('Recent events (s) | gap in m | ball x,y,z')
 assert.equal(rows.length-start-1,64)
 assert.doesNotMatch(log.report(),/NaN|undefined/)
})

import {readFileSync} from 'node:fs'
test('Wiring: main shows the move toasts and reuses existing audio cues',()=>{
 const main=readFileSync(new URL('./main.mjs',import.meta.url),'utf8')
 assert.match(main,/MOVE_TEXT=\{cross:'CROSSOVER',inout:'IN & OUT',stepback:'STEP BACK',spin:'SPIN'\}/)
 assert.match(main,/'ANKLE BREAKER!'/);assert.match(main,/'ANKLES BROKEN'/)
 assert.match(main,/log\?\.press\(id,ok,dir\)/)
})
