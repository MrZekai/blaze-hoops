import test from 'node:test'
import assert from 'node:assert/strict'
import {ProfileStore,memoryStorage,MatchManager,RewardedAds} from '../gameplay-systems/index.mjs'
import {AdHub,NoAds} from './ads-adapter.mjs'
import {createProgress} from './progress-v4.mjs'

const at=Date.UTC(2026,11,15,12)
function win(fixture){
 const m=new MatchManager({...fixture,streetRules:true});while(m.state.phase!=='finished'){const p=m.state.possession;m.dispatch(p===fixture.players[0]?{type:'shotMade',player:p,points:2}:{type:'turnover',player:p})}return m.result()
}
class FakeProvider{
 events={rewarded:new Set(),dismissed:new Set(),failed:new Set()};requests=[];ready=true;throwOnShow=false
 isAvailable(){return this.ready}
 show(r){if(this.throwOnShow)throw Error('boom');this.requests.push(r);return true}
 onRewarded(f){this.events.rewarded.add(f);return ()=>this.events.rewarded.delete(f)}
 onDismissed(f){this.events.dismissed.add(f);return ()=>this.events.dismissed.delete(f)}
 onFailed(f){this.events.failed.add(f);return ()=>this.events.failed.delete(f)}
 emit(type,id,extra={}){for(const f of this.events[type])f({attemptId:id,localTest:true,verified:true,...extra})}
}
function testSink(p,r){const a=new RewardedAds(p);a.begin({attemptId:r.attemptId,placement:r.placement,matchId:r.matchId??null,run:r.run??null});return a.completeTest(r.attemptId,r.completedAt).reward}
function setup(){
 const storage=memoryStorage(),profile=new ProfileStore({storage,playerId:'you'}),progress=createProgress(storage,profile,()=>at)
 profile.recordMatch(win({matchId:'m1',players:['you','cpu']}),at)
 const provider=new FakeProvider(),events=[]
 const hub=new AdHub({profile,progress,provider,rewardSink:r=>testSink(profile,r),now:()=>at,emit:e=>events.push(e)})
 return {storage,profile,progress,provider,events,hub}
}
const PM={placement:'PostMatchDouble',matchId:'m1'},EQ={placement:'ExtraQuest'}
// What is actually paid/persisted: coins from profile ad receipts + V4 extra-quest ledger.
const paid=s=>({adReceipts:s.profile.state.receipts.filter(r=>r.kind==='ad').length,ledger:s.progress.state.adLedger.length,rewardEvents:s.events.filter(e=>e.type==='adRewarded').length})

for(const [name,first,second] of [['PostMatchDouble then ExtraQuest',PM,EQ],['ExtraQuest then PostMatchDouble',EQ,PM]]){
 test('overlap '+name+': second request is rejected, one show call, one reward',()=>{
  const s=setup()
  const r1=s.hub.request({attemptId:'a1',...first}),r2=s.hub.request({attemptId:'a2',...second})
  console.log('REPRO',name,JSON.stringify({r1,r2,shows:s.provider.requests.length}))
  assert.equal(r1.accepted,true)
  assert.equal(r2.accepted,false)
  assert.equal(r2.reason,'AdInProgress')
  assert.equal(s.provider.requests.length,1)
  s.provider.emit('rewarded','a1');s.provider.emit('rewarded','a2')
  const p=paid(s);console.log('REPRO paid',name,JSON.stringify(p))
  assert.equal(p.rewardEvents,1)
  assert.equal(p.adReceipts+p.ledger,1)
 })
}

test('sequential requests still work (both placements, in turn)',()=>{
 const s=setup()
 assert.ok(s.hub.request({attemptId:'a1',...PM}).accepted);s.provider.emit('rewarded','a1')
 assert.ok(s.hub.request({attemptId:'a2',...EQ}).accepted);s.provider.emit('rewarded','a2')
 assert.equal(s.provider.requests.length,2)
 assert.equal(paid(s).rewardEvents,2)
})
test('duplicate callback pays once',()=>{
 for(const c of [PM,EQ]){const s=setup();assert.ok(s.hub.request({attemptId:'d1',...c}).accepted);s.provider.emit('rewarded','d1');s.provider.emit('rewarded','d1');assert.equal(paid(s).rewardEvents,1)}
})
test('wrong transaction id pays nothing, pending stays for the right id',()=>{
 for(const c of [PM,EQ]){const s=setup();assert.ok(s.hub.request({attemptId:'w1',...c}).accepted);s.provider.emit('rewarded','other');assert.equal(paid(s).rewardEvents,0);assert.equal(paid(s).adReceipts+paid(s).ledger,0);s.provider.emit('rewarded','w1');assert.equal(paid(s).rewardEvents,1)}
})
test('late callback from a rejected overlapping request pays nothing',()=>{
 const s=setup()
 s.hub.request({attemptId:'a1',...PM});s.hub.request({attemptId:'a2',...EQ})
 s.provider.emit('rewarded','a2')
 assert.equal(paid(s).rewardEvents,0)
 s.provider.emit('rewarded','a1')
 assert.equal(paid(s).rewardEvents,1)
})
for(const c of [PM,EQ])for(const how of ['reward','dismissed','failed','providerThrow','showFalse']){
 test('pending is released after '+how+' ('+c.placement+')',()=>{
  const s=setup()
  if(how==='providerThrow')s.provider.throwOnShow=true
  if(how==='showFalse')s.provider.show=()=>false
  assert.ok(s.hub.request({attemptId:'p1',...c}).accepted)
  if(how==='reward')s.provider.emit('rewarded','p1')
  if(how==='dismissed')s.provider.emit('dismissed','p1')
  if(how==='failed')s.provider.emit('failed','p1')
  s.provider.throwOnShow=false;s.provider.show=r=>{s.provider.requests.push(r);return true}
  const other=c===PM?EQ:PM
  const r=s.hub.request({attemptId:'p2',...other})
  assert.equal(r.accepted,true,JSON.stringify(r))
 })
}
test('NoAds stays the production default for AdHub',()=>{
 const storage=memoryStorage(),profile=new ProfileStore({storage,playerId:'you'}),progress=createProgress(storage,profile,()=>at)
 const hub=new AdHub({profile,progress,now:()=>at})
 for(const c of [PM,EQ])assert.equal(hub.request({attemptId:'n'+c.placement,...c}).accepted,false)
})
test('an attempt id is single-use across placements',()=>{
 const s=setup()
 assert.ok(s.hub.request({attemptId:'same',...PM}).accepted);s.provider.emit('rewarded','same')
 assert.deepEqual(s.hub.request({attemptId:'same',...EQ}),{accepted:false,reason:'DuplicateAttempt'})
 assert.equal(s.provider.requests.length,1)
})
