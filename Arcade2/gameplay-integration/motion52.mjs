// Parked: not shipped in V5.3 (excluded from build.py).
import {glb} from 'runtime/kit.mjs'
const aliases=['06_02','06_14','124_05','06_02','102_28','127_21','124_06','127_21','127_21','127_21','127_21','124_05','06_14','127_21','124_05','127_21','124_05','16_08','102_28']
const alias=name=>aliases[Number(name.slice(0,2))-1]||'06_02'
export async function motion52(scene,players){
 const {animations}=await glb('aiMotions');players.forEach(p=>p.setClips(animations))
 const clips=Object.fromEntries(animations.map(c=>[c.name,c])),list=animations.map(c=>c.name)
 let source='original',preview=null,settings={blend:.15,movement:1,dribble:1,shot:1,dunk:1,camera:1}
 const byNumber=n=>list.find(x=>x.startsWith(String(n).padStart(2,'0')+'_'))
 const choose=(a,g)=>a.act?.kind==='shot'||a.act?.kind==='pump'?3:a.act?.kind==='dunk'?(a.act.twoHands?8:9):a.act?.kind==='lay'?7:a.act?.kind==='block'?14:a.act?.kind==='board'?6:a.cross>0?2:a!==g.owner?5:1
 return {
  setSource(value){source=value==='ai'?'ai':'original'},
  setSettings(next){Object.assign(settings,next)},
  preview(who,name){
   if(!clips[name])return 'Action unavailable.'
   const ids=who==='both'?[0,1]:[who==='cpu'?1:0],start=performance.now(),duration=clips[name].duration*1200
   preview={ids,name,start,duration,until:start+duration}
   return source==='ai'?'Playing '+name:'Nearest original: CMU_'+alias(name)+'_Original'
  },
  update(game,dt){
   const now=performance.now();if(preview&&now>preview.until)preview=null
   players.forEach((p,i)=>{
    const a=game.players[i],number=choose(a,game),rate=number===3?settings.shot:[7,8,9].includes(number)?settings.dunk:[1,2].includes(number)?settings.dribble:settings.movement;p.setAI(source==='ai'?byNumber(number):null,rate,settings.blend)
    if(!preview?.ids.includes(i))return
    const phase=Math.min(.999,(now-preview.start)/preview.duration)
    if(source==='ai'){
     const jump=[3,6,7,8,9,10,11,14,15,16,17].includes(Number(preview.name.slice(0,2)))?.25*Math.sin(Math.PI*phase):0
     p.rawPreview(a,preview.name,phase,jump)
    }else {const view=Object.create(game);view.time=game.time+(now-preview.start)/1000;p.animate(a,view,[alias(preview.name),phase])}
   })
  },
  previewing(){return !!preview && performance.now()<=preview.until},
  actions:[list,list]
 }
}
