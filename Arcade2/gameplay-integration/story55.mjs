// V5.6 "Crown of the Streets": presentation + progress layer over the existing V4 systems.
// Pure data and functions (no DOM, no three.js, no storage). "Beaten" is derived from the
// signature items the game already persists (progress.state.signatures); nothing is duplicated.
import {V4} from '../gameplay-systems/v4-config.mjs'

export const STORY=Object.freeze({
 title:'CROWN OF THE STREETS',
 intro:Object.freeze(['No trophies. No name. Just a ball, a court, and seven players in your way.','Beat them all. Take the Brooklyn Crown.']),
 chapters:Object.freeze([
  Object.freeze({n:1,title:'Nobody Knows You',rivals:Object.freeze(['cpu1','cpu2'])}),
  Object.freeze({n:2,title:'Earn Your Respect',rivals:Object.freeze(['cpu3','cpu4'])}),
  Object.freeze({n:3,title:'Break the Hierarchy',rivals:Object.freeze(['cpu5','cpu6'])}),
  Object.freeze({n:4,title:'One Step Away',rivals:Object.freeze(['cpu7'])}),
  Object.freeze({n:5,title:'Take the Crown',rivals:Object.freeze([]),crown:true})
 ]),
 cards:Object.freeze({
  cpu1:Object.freeze({nickname:'The Welcome',pre:"New face? Court's open. Show me something.",post:'Alright. You belong out here.'}),
  cpu2:Object.freeze({nickname:'The Wall',pre:'Nothing easy gets past me.',post:'You earned every one of those.'}),
  cpu3:Object.freeze({nickname:'First Step',pre:'Try to stay in front of me.',post:"Okay. You're quicker than you look."}),
  cpu4:Object.freeze({nickname:'Deadeye',pre:'Leave me open once. Just once.',post:"Didn't think you'd close out that fast."}),
  cpu5:Object.freeze({nickname:'Lockdown',pre:"Respect isn't handed out here.",post:"You've got mine."}),
  cpu6:Object.freeze({nickname:'Skyline',pre:"The rim's mine tonight.",post:"That one's going to sting for a while."}),
  cpu7:Object.freeze({nickname:'The Crown',pre:'Everybody wants the crown. Few can carry it.',post:"Then go take it. The bracket's waiting."})
 })
})
export const RIVAL_IDS=Object.freeze(V4.rivals.map(r=>r.id))
export const TOTAL=RIVAL_IDS.length

export function rankFor(count,crownWon=false,crownDefended=false){
 if(crownWon)return crownDefended?'Crown Defender':'Crown Champion'
 if(count>=5)return 'Street Elite'
 if(count>=3)return 'Contender'
 if(count>=1)return 'Challenger'
 return 'Nobody'
}
// Corrupt or missing input is treated as empty: unknown ids and duplicates are ignored.
function clean(input){
 const i=input&&typeof input==='object'?input:{}
 const beaten=Array.isArray(i.beaten)?RIVAL_IDS.filter(id=>i.beaten.includes(id)):[]
 const crownWon=i.crownWon===true,crownDefended=crownWon&&i.crownDefended===true
 return {beaten,crownWon,crownDefended}
}
export function beatenFromSignatures(signatures){
 const sigs=Array.isArray(signatures)?signatures:[]
 return V4.rivals.filter(r=>sigs.includes(r.signature)).map(r=>r.id)
}
export function storyState(input){
 const {beaten,crownWon,crownDefended}=clean(input)
 const count=beaten.length,nextRivalId=RIVAL_IDS.find(id=>!beaten.includes(id))??null
 const crownUnlocked=count===TOTAL
 let chapterIndex
 if(nextRivalId)chapterIndex=STORY.chapters.find(c=>c.rivals.includes(nextRivalId)).n
 else chapterIndex=5
 return {
  rank:rankFor(count,crownWon,crownDefended),beatenCount:count,total:TOTAL,
  percent:crownWon?100:Math.round(count/TOTAL*70),
  chapterIndex,chapterTitle:STORY.chapters[chapterIndex-1].title,
  nextRivalId,crownUnlocked,crownWon,crownDefended,
  keys:RIVAL_IDS.map(id=>beaten.includes(id))
 }
}
// prev: the input before the match. result: {winner:'you'|id, rival:id, crownWon?:boolean}.
export function afterMatch(prev,result){
 const a=clean(prev),r=result&&typeof result==='object'?result:{}
 const win=r.winner==='you',isNew=win&&RIVAL_IDS.includes(r.rival)&&!a.beaten.includes(r.rival)
 const next={beaten:isNew?[...a.beaten,r.rival]:a.beaten,crownWon:a.crownWon||(win&&r.crownWon===true),crownDefended:a.crownDefended}
 const before=storyState(a),after=storyState(next)
 const done=(s,n)=>{const c=STORY.chapters[n-1];return c.rivals.length>0&&c.rivals.every(id=>s.keys[RIVAL_IDS.indexOf(id)])}
 const chapterCompleted=[1,2,3,4].some(n=>!done(before,n)&&done(after,n))||(!before.crownWon&&after.crownWon)
 return {newlyBeaten:isNew,rankChanged:before.rank!==after.rank,chapterCompleted,state:after}
}
// Chapter list for the Career screen: every rival is 'beaten', 'next' or 'locked' (look only).
export function chapterView(input){
 const s=storyState(input),beaten=s.keys
 return STORY.chapters.map(c=>({
  n:c.n,title:c.title,crown:!!c.crown,
  state:c.crown?(s.crownWon?'beaten':s.crownUnlocked?'next':'locked'):c.rivals.every(id=>beaten[RIVAL_IDS.indexOf(id)])?'beaten':c.n===s.chapterIndex?'next':'locked',
  rivals:c.rivals.map(id=>({id,state:beaten[RIVAL_IDS.indexOf(id)]?'beaten':id===s.nextRivalId?'next':'locked'}))
 }))
}
