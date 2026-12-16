import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Duel,cpuCourt} from './duel.mjs'
import {HIT_STOP,createHitStop,RIM_SPRING,springCurve,createRimSpring,extraAngle,DUNK_CAM,holdAttack,fitDemand,punchStep,punchEase,clampDunkGoal,GLOW_SECONDS,glowAllowed} from './feel59.mjs'
import {BURST,BURST_LITE,createBurstSim} from './vfx53.mjs'
import {makeSound} from './audio.mjs'

const src=f=>readFileSync(new URL(f,import.meta.url),'utf8')
const main=src('./main.mjs'),html=src('./index.html'),cam=src('./camera.mjs'),audioSrc=src('./audio.mjs')
const DEG=180/Math.PI

test('hit-stop: 0.25x for 0.16 s of real time, then real time again; total slowed time is exact',()=>{
 assert.equal(HIT_STOP.scale,.25);assert.equal(HIT_STOP.seconds,.16)
 const h=createHitStop()
 assert.equal(h.scale(.016),.016,'idle is a pass-through')
 h.trigger()
 let real=0,sim=0
 for(let i=0;i<100&&(h.active||i===0);i++){sim+=h.scale(1/60);real+=1/60}
 assert.ok(!h.active)
 // 0.16 s real at 0.25x = 0.04 s of sim; frames are 1/60 so the last frame is partial.
 const slowedReal=Math.ceil(.16*60)/60
 assert.ok(Math.abs(sim-(.16*.25+(slowedReal-.16)))<1e-9,'partial last frame is split exactly: '+sim)
 assert.equal(h.scale(.02),.02)
 h.trigger();h.clear();assert.equal(h.scale(.02),.02,'clear cancels')
 assert.equal(h.scale(-1),0);assert.equal(h.scale(NaN),0)
})

// Replays main.mjs frame(): real frames feed carry+=sd, a fixed 1/120 step runs per DT, the human command is a pure function of the step index.
function run(steps,useHitStop,frameDt){
 const spec={matchId:'d59',difficulty:'Medium',players:['you','cpu1'],firstPossession:'you',format:'half'},ev=[]
 let g;g=new Duel(spec,cpuCourt(),{seed:12345,emit:e=>ev.push(e.type+':'+(g?g.time.toFixed(4):'ctor'))})
 const h=createHitStop(),DT=1/120
 let carry=0,n=0,frames=0
 const cmdAt=i=>({x:Math.sin(i/37)*.8,z:Math.cos(i/53)*.6})
 g.players[0].x=g.players[0].dir*6.7
 while(n<steps){
  frames++
  if(useHitStop&&frames===3)h.trigger()
  carry+=h.scale(frameDt)
  while(carry>=DT-1e-12&&n<steps){g.step(cmdAt(n));n++;carry-=DT}
 }
 const snap=JSON.stringify({t:g.time,p:g.players.map(p=>[p.x,p.z,p.vx,p.vz,p.jump,p.act?.kind??null,p.act?.t??null]),b:[...g.ball.p],s:g.state.score??null,ev})
 return {snap,frames}
}
test('determinism: the same inputs for the same number of steps give a byte-identical state with and without hit-stop',()=>{
 for(const [dt,steps] of [[1/60,1500],[1/30,1500],[.1,900]]){
  const a=run(steps,false,dt),b=run(steps,true,dt)
  assert.equal(a.snap,b.snap,'hit-stop changed physics at frame dt '+dt)
  assert.ok(b.frames>=a.frames,'hit-stop only stretches real time')
 }
})

test('rim spring: first peak 12-14 degrees, never above rest, rings out by 0.5-0.7 s',()=>{
 let peak=0,tp=0,min=0
 for(let t=0;t<1;t+=.001){const a=springCurve(t);if(a>peak){peak=a;tp=t}min=Math.min(min,a)}
 assert.ok(peak*DEG>=12&&peak*DEG<=14,'peak '+peak*DEG)
 assert.ok(tp<.15,'peak is early: '+tp);assert.ok(min>=0)
 assert.ok(springCurve(.5)*DEG<2,'ringing out by 0.5 s: '+springCurve(.5)*DEG)
 assert.equal(springCurve(.75),0);assert.equal(springCurve(0),0);assert.equal(springCurve(-1),0)
 const s=createRimSpring();assert.equal(s.update(.01),0);s.trigger()
 let seen=0;for(let i=0;i<200;i++)seen=Math.max(seen,s.update(1/120))
 assert.ok(seen*DEG>11);assert.ok(!s.active,'spring ends itself')
 assert.equal(RIM_SPRING.seconds,.5)
})
test('rim spring is composed with, not added to, the physical hinge (visual only)',()=>{
 assert.equal(extraAngle(.2,0),.2);assert.ok(Math.abs(extraAngle(.2,.15)-.05)<1e-12)
 assert.equal(extraAngle(.1,.28),0,'a deeper physical hinge is never exceeded');assert.equal(extraAngle(.1,-.3),.1)
 assert.equal(extraAngle(.1,undefined),.1)
 // main.mjs only reads rig.goal.h.angle; it never writes the hinge or touches the scoring objects.
 assert.doesNotMatch(main,/h\.angle\s*=[^=]/,'main must not write the hinge')
 assert.match(main,/rig\.set\(extraAngle\(spring\.update\(fx\),rig\.goal\.h\.angle\)\)/)
})

test('dunk camera: ~20% closer, slightly lower, 0.25 s in and 0.5 s out, eased, within court and out of bodies',()=>{
 assert.equal(DUNK_CAM.closer,.2);assert.equal(DUNK_CAM.inSeconds,.25);assert.equal(DUNK_CAM.outSeconds,.5)
 assert.ok(DUNK_CAM.lower>0&&DUNK_CAM.lower<.3)
 let p=0;for(let i=0;i<30;i++)p=punchStep(p,.01,true);assert.ok(Math.abs(p-1)<1e-9,'full after 0.25 s '+p)
 p=0;for(let i=0;i<24;i++)p=punchStep(p,.01,true);assert.ok(p<1)
 p=1;for(let i=0;i<50;i++)p=punchStep(p,.01,false);assert.ok(Math.abs(p)<1e-9,'back after 0.5 s')
 assert.equal(punchEase(0),0);assert.equal(punchEase(1),1);assert.equal(punchEase(.5),.5)
 const b={minX:-10,maxX:9.3,minZ:-5.62,maxZ:5.62}
 let g=clampDunkGoal({x:1,z:1},[{x:1.2,z:1.1}],b)
 assert.ok(Math.hypot(g.x-1.2,g.z-1.1)>=DUNK_CAM.minPlayerDist-1e-9)
 g=clampDunkGoal({x:50,z:-50},[],b);assert.deepEqual(g,{x:9.3,z:-5.62})
 g=clampDunkGoal({x:-12,z:9},[{x:-9,z:5}],b);assert.ok(g.x>=-10&&g.z<=5.62)
 g=clampDunkGoal({x:2,z:2},[{x:2,z:2}],b);assert.ok(Math.hypot(g.x-2,g.z-2)>=DUNK_CAM.minPlayerDist-1e-9,'coincident bodies')
 assert.match(cam,/punch=punchStep\(punch,dt,!!dunk&&!home\)/);assert.match(cam,/clampDunkGoal\(goal,\[p,def\]/)
})

test('performance mode: smaller particle budget and no edge glow; reduced motion also skips the glow',()=>{
 for(const m of ['normal','fire']){assert.ok(BURST_LITE[m].count<BURST[m].count);assert.ok(BURST_LITE[m].count*2<=BURST[m].count)}
 const s=createBurstSim();s.trigger('normal',8,3.041,0,null,true);assert.equal(s.n,BURST_LITE.normal.count)
 s.trigger('normal',8,3.041,0,null,false);assert.equal(s.n,BURST.normal.count)
 s.trigger('fire',8,3.041,0,null,true);assert.equal(s.n,BURST_LITE.fire.count+BURST_LITE.fire.ring)
 assert.equal(glowAllowed('performance'),false);assert.equal(glowAllowed('high'),true);assert.equal(glowAllowed('high',true),false)
 assert.equal(GLOW_SECONDS,.2)
 assert.match(main,/graphics==='performance'\)\}/,'rimBurst passes the lite flag')
 assert.match(main,/glowAllowed\(/)
})

test('glow overlay never blocks touches and is hidden when motion is reduced',()=>{
 assert.match(html,/<div id="glow" aria-hidden="true"><\/div>/)
 const css=html.match(/#glow\{[^}]*\}/)[0]
 assert.match(css,/pointer-events:none/);assert.match(css,/position:fixed/);assert.match(css,/inset\s+0\s+0/)
 assert.match(html,/@keyframes glow/);assert.match(html,/prefers-reduced-motion[^{]*\{[\s\S]*?#glow/)
 assert.match(html,/#glow\.on\{[^}]*\.2s/)
})

test('wiring: hit-stop scales only the render/step feed, flames follow the rim rig',()=>{
 assert.match(main,/const sd=hit\.scale\(delta\)/);assert.match(main,/carry\+=menu\?delta:sd/)
 assert.match(main,/function dunkImpact\(\)\{hit\.trigger\(\);spring\.trigger\(\);audio\.play\(\{type:'DunkImpact'\}\);glow\(\)\}/)
 assert.match(main,/rig\.center\(\)/);assert.match(main,/vfx=createRimBurst\(T,rig\.group\)/)
 assert.match(main,/case 'Dunk':dunkAt\[e\.player\]=game\.time;if\(!e\.missed\)dunkImpact\(\)/,'the package fires on the Dunk (rim grip) event, never for a missed dunk')
})

function fakeCtx(){
 const made={osc:0,src:0,gain:0}
 const param=()=>({value:0,setValueAtTime(){},linearRampToValueAtTime(){},exponentialRampToValueAtTime(){},setTargetAtTime(){},cancelScheduledValues(){}})
 const node=()=>({connect(){},disconnect(){},start(){},stop(){},gain:param(),frequency:param(),Q:param(),detune:param()})
 class C{constructor(){this.currentTime=1;this.state='running';this.sampleRate=8000;this.destination={}}
  createGain(){made.gain++;return node()}
  createOscillator(){made.osc++;return node()}
  createBufferSource(){made.src++;return node()}
  createBiquadFilter(){return node()}
  createBuffer(c,n){return {getChannelData:()=>new Float32Array(n)}}
  resume(){return Promise.resolve()}}
 return {C,made}
}
test('audio: DunkImpact synthesizes a thump plus metallic rattle; muted makes no voices; no audio assets',()=>{
 const {C,made}=fakeCtx();globalThis.AudioContext=C
 try{
  const s=makeSound();s.unlock();s.play({type:'DunkImpact'})
  assert.ok(made.osc>=1,'sub thump oscillator');assert.ok(made.src>=5,'rattle noise bursts: '+made.src)
  const before={...made};s.play({type:'DunkImpact'})
  assert.deepEqual(made,before,'0.5 s gap guard')
  const m=fakeCtx();globalThis.AudioContext=m.C
  const q=makeSound();q.unlock();q.mute(true);q.play({type:'DunkImpact'})
  assert.equal(m.made.osc+m.made.src,0,'Sound off -> silence')
 }finally{delete globalThis.AudioContext}
 assert.doesNotMatch(audioSrc,/\.(mp3|wav|ogg|m4a)\b|fetch\(|data:audio/)
})

// ------------------------------------------------------------------ Task 2b
test('impact timing: the Dunk (rim grip) event fires inside the rim hinge window, before the score, and carries missed=false for a clean dunk',()=>{
 const ev=[]
 let g;g=new Duel({matchId:'d59b',difficulty:'Medium',players:['you','cpu1'],firstPossession:'you',format:'half'},cpuCourt(),{seed:99,emit:e=>{if(['Dunk','scoreChanged','Release'].includes(e.type))ev.push({type:e.type,t:g?g.players[0].act?.t:null,missed:e.missed})}})
 const a=g.players[0],d=g.players[1];a.x=6.7;a.z=0;a.vx=3.5;d.x=-3;d.z=3.4;d.brain=null
 for(let i=0;i<4;i++)g.step({x:1,z:0})
 assert.equal(g.press('finish'),true)
 for(let i=0;i<150;i++)g.step({x:0,z:0})
 const dunk=ev.find(e=>e.type==='Dunk'),score=ev.find(e=>e.type==='scoreChanged')
 assert.ok(dunk,'a dunk grip event happened: '+JSON.stringify(ev));assert.equal(dunk.missed,false)
 assert.ok(dunk.t>=.551&&dunk.t<=.711,'grip inside the hinge window: '+dunk.t)
 assert.ok(score&&score.t>=dunk.t,'score comes after the grip')
 assert.ok(dunk.t<=.62,'impact is at the grip (~0.55-0.6 s into the dunk), not at the score')
})
test('camera hold: the attack framing is latched for the whole dunk, so a possession flip cannot swing the view before landing',()=>{
 let h=null
 h=holdAttack(h,true,false);assert.equal(h,null,'no dunk: follow the live possession')
 h=holdAttack(h,true,true);assert.equal(h,true,'latches the framing at dunk start')
 h=holdAttack(h,false,true);assert.equal(h,true,'make flips possession mid-air: still attack framing')
 h=holdAttack(h,false,true);assert.equal(h,true)
 h=holdAttack(h,false,false);assert.equal(h,null,'released when the dunker has landed (act ended)')
 assert.equal(holdAttack(null,false,true),false,'a CPU dunk latches its own framing')
 assert.match(cam,/held=holdAttack\(held,/);assert.match(cam,/const attack=held\?\?/)
})
test('camera fit: during the dunk the dunker, ball and rim decide the FOV; the other player stops constraining it as the punch eases in',()=>{
 assert.equal(fitDemand(.5,2,0),2,'no punch: unchanged old behaviour (max of everything)')
 assert.equal(fitDemand(.5,2,1),.5,'full punch: the defender may leave the frame')
 assert.ok(fitDemand(.5,2,.5)>.5&&fitDemand(.5,2,.5)<2)
 assert.equal(fitDemand(.9,.2,1),.9,'the dunker always fits')
 assert.match(cam,/demand=fitDemand\(demand,other,zoom\)/)
})
