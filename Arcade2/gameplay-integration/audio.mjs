// Original procedural court sounds. No resources, timers, or audio before unlock.
export function makeSound(){
 let ctx,master,noise,muted=false,failed=false,voices=0,last=new Map(),sequence=0
 const random=(a,b)=>a+Math.random()*(b-a)
 function unlock(){
  if(failed)return
  try{
   if(!ctx){
    const Audio=globalThis.AudioContext||globalThis.webkitAudioContext
    if(!Audio)return
    ctx=new Audio();master=ctx.createGain();master.gain.value=muted?0:.52;master.connect(ctx.destination)
    noise=ctx.createBuffer(1,ctx.sampleRate*2,ctx.sampleRate)
    const samples=noise.getChannelData(0)
    for(let i=0;i<samples.length;i++)samples[i]=Math.random()*2-1
   }
   if(ctx.state==='suspended')ctx.resume()?.catch(()=>{})
  }catch{failed=true}
 }
 function mute(value){
  muted=Boolean(value)
  if(master){master.gain.cancelScheduledValues(ctx.currentTime);master.gain.setTargetAtTime(muted?0:.52,ctx.currentTime,.018)}
 }
 function voice({hz=100,to=hz,level=.1,duration=.15,delay=0,kind='sine',filter=700,q=.7,attack=.003}){
  if(voices>=18)return
  const start=ctx.currentTime+delay,end=start+duration,gain=ctx.createGain()
  const source=kind==='noise'?ctx.createBufferSource():ctx.createOscillator()
  let tone
  if(kind==='noise'){
   source.buffer=noise;tone=ctx.createBiquadFilter();tone.type='bandpass';tone.frequency.value=filter;tone.Q.value=q
   source.connect(tone);tone.connect(gain)
  }else{
   source.type=kind;source.frequency.setValueAtTime(hz,start);source.frequency.exponentialRampToValueAtTime(Math.max(1,to),end);source.connect(gain)
  }
  gain.gain.setValueAtTime(.0001,start);gain.gain.exponentialRampToValueAtTime(Math.max(.0002,level),start+Math.min(attack,duration*.3));gain.gain.exponentialRampToValueAtTime(.0001,end)
  gain.connect(master);voices++
  source.onended=()=>{voices--;source.disconnect();tone?.disconnect();gain.disconnect()}
  if(kind==='noise')source.start(start,random(0,.5));else source.start(start)
  source.stop(end+.015)
 }
 function thump(strength=.5){
  voice({hz:random(125,155),to:48,level:.24*strength,duration:.19})
  voice({kind:'noise',filter:550,level:.075*strength,duration:.035})
 }
 // V4: a struck steel ring is inharmonic. Five partials with non-integer ratios
 // (thin-ring / tube modes), higher modes decaying faster, plus a short metallic
 // contact burst. Impact strength scales level, brightness and ring time.
 function rim(strength=.5){
  const s=Math.min(1,Math.max(.12,strength)),f0=random(560,640)
  const modes=[[1,.085,.55],[2.32,.06,.38],[4.25,.04,.24],[6.63,.026,.15],[9.38,.014,.09]]
  for(const [ratio,level,ring] of modes){
   const hz=f0*ratio*random(.992,1.008)
   if(hz>9000)continue
   voice({hz,to:hz*.996,level:level*s*(ratio>4?.55+s*.6:1),duration:ring*(.55+s*.75),attack:.0015})
  }
  voice({kind:'noise',filter:random(2800,3600),q:.9,level:.11*s,duration:.028,attack:.001})
  voice({kind:'noise',filter:random(5200,6400),q:1.4,level:.05*s*s,duration:.018,attack:.001})
 }
 // V4: the board is a low, damped thud of glass/composite on a steel frame.
 function board(strength=.5){
  const s=Math.min(1,Math.max(.15,strength))
  voice({hz:random(92,104),to:52,level:.22*s,duration:.17,attack:.002})
  voice({hz:random(205,225),to:150,level:.07*s,duration:.09,attack:.002})
  voice({kind:'noise',filter:180,q:.45,level:.14*s,duration:.07,attack:.001})
  voice({kind:'noise',filter:900,q:.7,level:.035*s,duration:.025,attack:.001})
 }
 function crowd(level=.1){
  // Broad, soft formants suggest an audience exhaling and cheering together.
  voice({kind:'noise',filter:650,q:.5,level,duration:1.35,attack:.28})
  voice({kind:'noise',filter:1350,q:.6,level:level*.45,duration:1.1,delay:.1,attack:.22})
 }
 function play(event){
  if(!ctx||ctx.state!=='running'||muted||failed||!event)return
  const type=event.type,now=ctx.currentTime
  const gap=({BlockImpact:.3,StealWindup:.2,PumpFake:.2,Step:.23,Floor:.095,Dribble:.095,Rim:.085,Board:.12,NetContact:.2,scoreChanged:.7,DunkImpact:.5,UI:.09})[type]??.22
  // A floor contact and its dribble cue share one acoustic impact budget.
  const key=type==='Floor'||type==='Dribble'?'bounce':type
  if(now-(last.get(key)??-Infinity)<gap||voices>=15)return
  last.set(key,now)
  const impulse=Number(event.normalImpulse),strength=Number.isFinite(impulse)?Math.min(1,Math.max(.15,Math.abs(impulse)/5)):.6
  try{
   switch(type){
    case 'Floor':case 'Dribble':thump(strength);break
    case 'Rim':rim(strength);break
    case 'Board':board(strength);break
    case 'NetContact':voice({kind:'noise',filter:2400,q:.45,level:.065,duration:.22,attack:.018});break
    case 'Dunk':rim(.9);thump(.65);break
    // V5.9 made-dunk impact: a deep body thump (sub 62 -> 30 Hz) under a metallic rim rattle that rings out over ~0.45 s.
    case 'DunkImpact':
     voice({hz:62,to:30,level:.34,duration:.42,attack:.002})
     voice({kind:'noise',filter:170,q:.5,level:.16,duration:.11,attack:.001})
     rim(1)
     for(let k=0;k<5;k++)voice({kind:'noise',filter:random(3200,6200),q:2.2,level:.05*(1-k*.16),duration:.035,delay:.05+k*.085+random(0,.02),attack:.001})
     break
    case 'Step':
     voice({kind:'noise',filter:210,level:.018,duration:.04})
     if(++sequence%5===0&&Number(event.speed)>2)voice({kind:'noise',filter:random(1700,2400),q:16,level:.033,duration:.11,attack:.012})
     break
    case 'Block':thump(.6);voice({kind:'noise',filter:1000,level:.065,duration:.055});break
    case 'BlockImpact':voice({hz:70,to:38,level:.26,duration:.22,attack:.002});voice({kind:'noise',filter:1500,q:.6,level:.1,duration:.07,attack:.001});crowd(.07);break
    case 'StealWindup':voice({kind:'noise',filter:2600,q:3,level:.02,duration:.08,attack:.01});break
    case 'PumpFake':voice({kind:'noise',filter:600,q:1,level:.03,duration:.05});break
    case 'Steal':voice({kind:'noise',filter:750,level:.05,duration:.06});break
    case 'scoreChanged':crowd(.11);break
    case 'streakStarted':crowd(.085);break
    case 'matchEnded':crowd(.15);break
    case 'UI':voice({kind:'noise',filter:1100,q:1.5,level:.025,duration:.025});break
   }
  }catch{ /* Audio is optional on constrained or interrupted devices. */ }
 }
 return {unlock,mute,play}
}
