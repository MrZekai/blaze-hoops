// Test APK only. No identifiers, network or per-frame storage writes.
const key='blaze.v52.lastTest'
const tracked=new Set(['Boundary','WallBounce','StealWindup','Steal','BlockTry','Contest','BlockImpact','Dunk','Release','Miss','scoreChanged','Rebound','possessionChanged','shotClockExpired','matchEnded','BufferedInput','BufferExpired','Out','DribbleMove','AnkleBreaker'])
const n=x=>Number(x).toFixed(2)
export function matchLog(store,g,spec){
 const rows=[],errors=[],counts={}
 let last=0,total=0,frames=0,stalls=0,worst=0,checkpoint=0
 // V5.9: how Dribble/Dunk touches ended (swipe = direction read, tapHold = 140 ms timer, tapUp = released before the threshold).
 const gest={down:0,swipe:0,tapHold:0,tapUp:0,cancel:0,dragTap:0,maxTap:0}
 const expired={}
 function row(text){
  if(rows.length>=64)rows.shift()
  rows.push(n(g.time)+' '+text)
 }
 function record(e){
  if(!tracked.has(e.type))return
  const who=e.player??e.by??e.to??'',id=who+' '+e.type
  counts[id]=(counts[id]||0)+1
  if(e.type==='BufferExpired'){const k=(e.button||'?')+' '+(e.reason||'?');expired[k]=(expired[k]||0)+1}
  const [a,d]=g.players,p=g.ball.p
  const detail=[e.style,e.move,e.feedback,e.button,e.reason,e.points,e.on?'on='+e.on:'',e.type==='Contest'?'shooter='+e.shooter+' '+e.kind+(e.missed?' missed':''):''].filter(Boolean).join(' ')
  row(id+' '+detail+' gap='+n(Math.hypot(a.x-d.x,a.z-d.z))+' ball='+p.map(n).join(','))
 }
 function report(){
  return ['Blaze Hoops 5.3 | '+spec.difficulty+' | '+spec.players.join(' vs ')+' | '+g.state.scores.join('-')+' | '+n(g.time)+'s',
   'Render FPS '+(frames?(1000*frames/total).toFixed(1):'n/a')+' | worst '+Math.round(worst)+'ms | frames >80ms '+stalls,
   'Gestures: swipes detected '+gest.swipe+' | taps '+(gest.tapHold+gest.tapUp)+' (hold-timer '+gest.tapHold+', on release '+gest.tapUp+') | cancelled '+gest.cancel+' | touches '+gest.down+' | taps with drag >= 6px '+gest.dragTap+' (max tap travel '+Math.round(gest.maxTap)+'px)',
   'Expired presses: '+Object.values(expired).reduce((s,v)=>s+v,0)+' '+JSON.stringify(expired),
   'Errors '+errors.length,...errors,JSON.stringify(counts),'Recent events (s) | gap in m | ball x,y,z',...rows].join('\n')
 }
 function save(){try{store.setItem(key,report())}catch{}}
 function error(message){
  if(errors.length>=6)return
  errors.push(n(g.time)+' '+String(message).replace(/data:[^ ]+/g,'[module]').slice(0,180));save()
 }
 return {record,report,save,error,
  // kind: down | swipe | tapHold | tapUp | cancel. travel: finger travel in CSS px at that moment.
  gesture(kind,travel=0){
   if(!Object.hasOwn(gest,kind)||kind==='dragTap'||kind==='maxTap')return
   gest[kind]++
   if(kind==='tapHold'||kind==='tapUp'){const d=Number.isFinite(travel)?travel:0;gest.maxTap=Math.max(gest.maxTap,d);if(d>=6)gest.dragTap++}
  },
  press(button,ok,dir){
   const [a,d]=g.players
   const sw=dir&&Number.isFinite(dir.x)&&Number.isFinite(dir.z)?'dir='+n(dir.x)+','+n(dir.z):'tap'
   row('input '+button+' '+(ok?'accepted':'buffered')+' '+sw+' '+(a.act?.style||a.act?.kind||'-')+' vs '+(d.act?.kind||'-')+' @'+n(d.act?.t||0)+' cooldown='+n(a.cool)+' pos='+n(a.x)+','+n(a.z))
  },
  resume(){last=0},
  frame(now){
   if(last&&now>last){
    const ms=now-last
    total+=ms;frames++;worst=Math.max(ms,worst)
    if(ms>80){stalls++;if(ms>180&&stalls<=5)row('frame '+Math.round(ms)+'ms')}
   }
   last=now
   if(g.time-checkpoint>=12){checkpoint=g.time;save()}
  }
 }
}
export function lastReport(store){
 try{return store.getItem(key)}catch{return null}
}
