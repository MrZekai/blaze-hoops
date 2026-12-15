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
 function rim(strength=.5){
  for(const [hz,level] of [[490,.11],[810,.055],[1330,.025]])voice({hz:hz*random(.98,1.02),to:hz*.99,level:level*strength,duration:random(.28,.42)})
 }
 function crowd(level=.1){
  // Broad, soft formants suggest an audience exhaling and cheering together.
  voice({kind:'noise',filter:650,q:.5,level,duration:1.35,attack:.28})
  voice({kind:'noise',filter:1350,q:.6,level:level*.45,duration:1.1,delay:.1,attack:.22})
 }
 function play(event){
  if(!ctx||ctx.state!=='running'||muted||failed||!event)return
  const type=event.type,now=ctx.currentTime
  const gap=({Step:.23,Floor:.095,Dribble:.095,Rim:.085,Board:.12,NetContact:.2,scoreChanged:.7,UI:.09})[type]??.22
  // A floor contact and its dribble cue share one acoustic impact budget.
  const key=type==='Floor'||type==='Dribble'?'bounce':type
  if(now-(last.get(key)??-Infinity)<gap||voices>=15)return
  last.set(key,now)
  const impulse=Number(event.normalImpulse),strength=Number.isFinite(impulse)?Math.min(1,Math.max(.15,Math.abs(impulse)/5)):.6
  try{
   switch(type){
    case 'Floor':case 'Dribble':thump(strength);break
    case 'Rim':rim(strength);break
    case 'Board':voice({kind:'noise',filter:280,level:.16*strength,duration:.075});voice({hz:185,to:110,level:.12*strength,duration:.12});break
    case 'NetContact':voice({kind:'noise',filter:2400,q:.45,level:.065,duration:.22,attack:.018});break
    case 'Dunk':rim(.9);thump(.65);break
    case 'Step':
     voice({kind:'noise',filter:210,level:.018,duration:.04})
     if(++sequence%5===0&&Number(event.speed)>2)voice({kind:'noise',filter:random(1700,2400),q:16,level:.033,duration:.11,attack:.012})
     break
    case 'Block':thump(.6);voice({kind:'noise',filter:1000,level:.065,duration:.055});break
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
