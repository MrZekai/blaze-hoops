import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {STORY,RIVAL_IDS,rankFor,storyState,afterMatch,chapterView,beatenFromSignatures} from './story55.mjs'
import {V4} from '../gameplay-systems/v4-config.mjs'
import {createProgress} from './progress-v4.mjs'

const ids=n=>RIVAL_IDS.slice(0,n)
const read=f=>readFileSync(new URL(f,import.meta.url),'utf8').replace(/\r\n/g,'\n')

test('story data matches the brief and the seven V4 rivals', () => {
 assert.equal(STORY.title,'CROWN OF THE STREETS')
 assert.deepEqual([...STORY.intro],["No trophies. No name. Just a ball, a court, and seven players in your way.","Beat them all. Take the Brooklyn Crown."])
 assert.deepEqual(STORY.chapters.map(c=>c.title),['Nobody Knows You','Earn Your Respect','Break the Hierarchy','One Step Away','Take the Crown'])
 assert.deepEqual(STORY.chapters.flatMap(c=>c.rivals),V4.rivals.map(r=>r.id))
 assert.deepEqual(Object.keys(STORY.cards),V4.rivals.map(r=>r.id))
 assert.equal(STORY.cards.cpu7.post,"Then go take it. The bracket's waiting.")
 for(const c of Object.values(STORY.cards))assert.ok(c.nickname&&c.pre&&c.post)
})

test('ranks by rivals beaten and crown', () => {
 const want=['Nobody','Challenger','Challenger','Contender','Contender','Street Elite','Street Elite','Street Elite']
 want.forEach((rank,n)=>assert.equal(rankFor(n),rank,'beaten '+n))
 assert.equal(storyState({beaten:ids(7),crownWon:true}).rank,'Crown Champion')
 assert.equal(storyState({beaten:ids(7),crownWon:true,crownDefended:true}).rank,'Crown Defender')
 assert.equal(storyState({beaten:ids(7),crownDefended:true}).rank,'Street Elite','defense without a crown is ignored')
})

test('percent, chapter, next rival, crown unlock and keys', () => {
 const s0=storyState({beaten:[]})
 assert.deepEqual([s0.percent,s0.chapterIndex,s0.chapterTitle,s0.nextRivalId,s0.crownUnlocked,s0.beatenCount,s0.total],[0,1,'Nobody Knows You','cpu1',false,0,7])
 assert.equal(s0.keys.length,7);assert.ok(s0.keys.every(k=>k===false))
 const expectChapter=[1,1,2,2,3,3,4,5]
 for(let n=0;n<=7;n++){
  const s=storyState({beaten:ids(n)})
  assert.equal(s.chapterIndex,expectChapter[n],'chapter at '+n)
  assert.equal(s.percent,n*10)
  assert.equal(s.nextRivalId,n<7?'cpu'+(n+1):null)
  assert.equal(s.crownUnlocked,n===7)
  assert.equal(s.keys.filter(Boolean).length,n)
 }
 assert.equal(storyState({beaten:ids(7)}).chapterTitle,'Take the Crown')
 const won=storyState({beaten:ids(7),crownWon:true})
 assert.deepEqual([won.percent,won.nextRivalId,won.chapterIndex],[100,null,5])
 assert.equal(storyState({beaten:['cpu3']}).nextRivalId,'cpu1','out-of-order wins keep the first unbeaten rival next')
})

test('corrupt or missing input is safe', () => {
 for(const bad of [undefined,null,42,'x',[],{},{beaten:'cpu1'},{beaten:[null,7,{}],crownWon:'yes'},{beaten:['nope','cpu1','cpu1']}]){
  const s=storyState(bad)
  assert.ok(s.beatenCount>=0&&s.beatenCount<=7)
  assert.ok(s.percent>=0&&s.percent<=100)
 }
 assert.equal(storyState({beaten:['nope','cpu1','cpu1']}).beatenCount,1)
 assert.equal(storyState(null).rank,'Nobody')
 assert.deepEqual(beatenFromSignatures(undefined),[])
 assert.doesNotThrow(()=>afterMatch(null,null))
 assert.equal(afterMatch(null,null).newlyBeaten,false)
})

test('afterMatch transitions', () => {
 let r=afterMatch({beaten:[]},{winner:'you',rival:'cpu1'})
 assert.deepEqual([r.newlyBeaten,r.rankChanged,r.chapterCompleted],[true,true,false])
 r=afterMatch({beaten:['cpu1']},{winner:'you',rival:'cpu2'})
 assert.deepEqual([r.newlyBeaten,r.rankChanged,r.chapterCompleted],[true,false,true])
 r=afterMatch({beaten:ids(2)},{winner:'you',rival:'cpu3'})
 assert.deepEqual([r.newlyBeaten,r.rankChanged,r.chapterCompleted],[true,true,false])
 r=afterMatch({beaten:ids(2)},{winner:'cpu3',rival:'cpu3'})
 assert.deepEqual([r.newlyBeaten,r.rankChanged,r.chapterCompleted],[false,false,false],'a loss changes nothing')
 r=afterMatch({beaten:ids(2)},{winner:'you',rival:'cpu1'})
 assert.equal(r.newlyBeaten,false,'beating a beaten rival again is not new')
 r=afterMatch({beaten:ids(6)},{winner:'you',rival:'cpu7'})
 assert.deepEqual([r.newlyBeaten,r.rankChanged,r.chapterCompleted,r.state.crownUnlocked],[true,false,true,true])
 r=afterMatch({beaten:ids(7)},{winner:'you',rival:'cpu7',crownWon:true})
 assert.deepEqual([r.newlyBeaten,r.rankChanged,r.chapterCompleted],[false,true,true])
})

test('chapter view marks beaten / next / locked without removing anything', () => {
 const v=chapterView({beaten:['cpu1']})
 assert.deepEqual(v.map(c=>c.state),['next','locked','locked','locked','locked'])
 assert.deepEqual(v[0].rivals.map(x=>x.state),['beaten','next'])
 assert.deepEqual(v[1].rivals.map(x=>x.state),['locked','locked'])
 assert.equal(chapterView({beaten:ids(7)})[4].state,'next')
 assert.equal(chapterView({beaten:ids(7),crownWon:true})[4].state,'beaten')
})

test('beaten comes from the persisted signature items (no second store)', () => {
 const mem=new Map(),storage={getItem:k=>mem.has(k)?mem.get(k):null,setItem:(k,v)=>mem.set(k,String(v)),removeItem:k=>mem.delete(k)}
 const profile={state:{receipts:[],tournamentHistory:[],playerId:'you'}}
 const progress=createProgress(storage,profile,()=>Date.UTC(2026,11,16))
 assert.deepEqual(beatenFromSignatures(progress.state.signatures),[])
 progress.recordMatch({result:{matchId:'m1',players:['you','cpu2'],winner:'you',scores:[11,3]},difficulty:'Easy'})
 assert.deepEqual(beatenFromSignatures(progress.state.signatures),['cpu2'])
 assert.deepEqual([...mem.keys()].filter(k=>/story/i.test(k)),[],'story layer writes nothing to the career store')
})

test('main.mjs and index.html wire the story layer verbatim', () => {
 const main=read('main.mjs'),html=read('index.html'),story=read('story55.mjs')
 for(const id of ['quick','crown','career','continueCareer'])assert.ok(html.includes('id="'+id+'"'),'index.html id '+id)
 for(const id of ['storyStart','storyNext','careerBack'])assert.ok(main.includes('id="'+id+'"')||main.includes("button('"+id+"'"),'main.mjs id '+id)
 assert.ok(main.includes("$('quick').onclick=()=>start(false)")&&main.includes("$('crown').onclick=bracket"))
 for(const t of ['Continue career','Take the Crown','Defend the Crown','Career complete · replay rivals','Start career','KEY EARNED · ','Run it back →','Challenge ','Take the Crown →','Rivals beaten','Setting up the court…'])assert.ok(main.includes(t),'main.mjs: '+t)
 assert.ok(main.includes("'Rank'")&&main.includes("'Career'")&&main.includes("'Chapter '+st.chapterIndex+' — '+st.chapterTitle+' · '+st.beatenCount+'/'+st.total+' rivals'"))
 for(const t of ['CROWN OF THE STREETS','Nobody Knows You','Earn Your Respect','Break the Hierarchy','One Step Away','Take the Crown','The Welcome','The Wall','First Step','Deadeye','Lockdown','Skyline','The Crown',
  'No trophies. No name. Just a ball, a court, and seven players in your way.','Beat them all. Take the Brooklyn Crown.',
  "New face? Court's open. Show me something.",'Alright. You belong out here.','Nothing easy gets past me.','You earned every one of those.','Try to stay in front of me.',"Okay. You're quicker than you look.",
  'Leave me open once. Just once.',"Didn't think you'd close out that fast.","Respect isn't handed out here.","You've got mine.","The rim's mine tonight.","That one's going to sting for a while.",
  'Everybody wants the crown. Few can carry it.',"Then go take it. The bracket's waiting.",'Nobody','Challenger','Contender','Street Elite','Crown Champion','Crown Defender'])assert.ok(story.includes(t),'story55.mjs: '+t)
 assert.ok(html.includes('id="repTitle">Nobody<'))
})
