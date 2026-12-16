import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {BURST,createBurstSim,ramp} from './vfx53.mjs'

const finite=a=>{for(let i=0;i<a.length;i++)if(!Number.isFinite(a[i]))return false;return true}
const RIM=3.041

test('VFX: idle simulation is not active and draws nothing',()=>{
 const s=createBurstSim()
 assert.equal(s.active,false);assert.equal(s.n,0)
 s.update(.016);assert.equal(s.active,false);assert.equal(s.n,0)
})
test('VFX: normal burst is up to 48 sprites for 0.8 s; fire is up to 96 sprites for 1.3 s plus a ring flash',()=>{
 assert.equal(BURST.normal.count,48);assert.equal(BURST.normal.life,.8);assert.equal(BURST.normal.ring,0)
 assert.equal(BURST.fire.count,96);assert.equal(BURST.fire.life,1.3);assert.ok(BURST.fire.ring>0)
 const s=createBurstSim()
 assert.equal(s.trigger('normal',8,RIM,0),true)
 assert.equal(s.n,48);assert.equal(s.duration,.8);assert.equal(s.ringCount,0)
 s.trigger('fire',8,RIM,0)
 assert.equal(s.flameCount+s.emberCount,96);assert.equal(s.ringCount,BURST.fire.ring);assert.equal(s.n,96+BURST.fire.ring);assert.equal(s.duration,1.3)
 assert.ok(s.n<=s.capacity)
})
test('VFX: unknown mode or bad position is refused and leaves the sim idle',()=>{
 const s=createBurstSim()
 assert.equal(s.trigger('bogus',0,0,0),false);assert.equal(s.trigger('normal',NaN,0,0),false);assert.equal(s.trigger('fire',0,Infinity,0),false)
 assert.equal(s.active,false)
})
test('VFX: flame sprites start at the stated world size and shrink over life; embers are smaller',()=>{
 for(const [mode,lo,hi] of [['normal',.30,.55],['fire',.45,.9]]){
  const s=createBurstSim();s.trigger(mode,8,RIM,0)
  const first=Array.from(s.sizes.slice(0,s.flameCount))
  for(const v of first)assert.ok(v>=lo-1e-6&&v<=hi+1e-6,mode+' size '+v)
  assert.ok(Math.max(...first)-Math.min(...first)>.05,'sizes vary')
  const meanEmber=s.sizes.slice(s.flameCount,s.flameCount+s.emberCount).reduce((a,b)=>a+b,0)/s.emberCount
  assert.ok(meanEmber<lo,'embers smaller than flames')
  const sum=()=>s.sizes.slice(0,s.flameCount).reduce((a,b)=>a+b,0)
  let prev=sum()
  for(let i=0;i<20;i++){s.update(.02);const now=sum();assert.ok(now<=prev+1e-6,'shrinking');prev=now}
 }
})
test('VFX: colour ramp goes white-yellow, orange, deep red, then fades monotonically to zero',()=>{
 const o=[0,0,0]
 const near=(a,b)=>a.every((v,i)=>Math.abs(v-b[i])<1e-6)
 assert.ok(near(ramp(0,o),[1,.95,.6]))
 assert.ok(near(ramp(.35,o),[1,.45,.08]))
 assert.ok(near(ramp(.75,o),[.6,.08,.02]))
 assert.ok(near(ramp(1,o),[0,0,0]));assert.ok(near(ramp(5,o),[0,0,0]));assert.ok(near(ramp(-1,o),[1,.95,.6]))
 let prev=Infinity
 for(let a=0;a<=1.0001;a+=.01){const [r,g,b]=ramp(a,o),l=r+g+b;assert.ok(l<=prev+1e-9,'brightness never rises at '+a);assert.ok(r<=1&&g<=1&&b<=1&&r>=0&&g>=0&&b>=0);prev=l}
})
test('VFX: flame sprites rise (mean upward velocity), column heights roughly 1 m normal and 1.8 m on fire, embers fall',()=>{
 for(const [mode,lo,hi] of [['normal',.7,1.5],['fire',1.3,2.4]]){
  const s=createBurstSim();s.trigger(mode,8,RIM,0)
  const y0=Array.from({length:s.flameCount},(_,i)=>s.positions[i*3+1])
  s.update(.02)
  let vy=0;for(let i=0;i<s.flameCount;i++)vy+=(s.positions[i*3+1]-y0[i])/.02
  vy/=s.flameCount
  assert.ok(vy>2.5&&vy<4.6,mode+' mean upward speed '+vy)
  let top=0,mean=0
  for(let t=0.02;t<s.duration;t+=.02){s.update(.02)}
  // re-run to read the peak heights of every flame sprite
  const p=createBurstSim();p.trigger(mode,8,RIM,0)
  const peak=new Float32Array(p.flameCount)
  for(let t=0;t<p.duration;t+=.01){p.update(.01);for(let i=0;i<p.flameCount;i++)peak[i]=Math.max(peak[i],p.positions[i*3+1]-RIM)}
  for(const v of peak){top=Math.max(top,v);mean+=v}
  mean/=peak.length
  assert.ok(mean>=lo&&mean<=hi,mode+' mean peak height '+mean)
 }
 const s=createBurstSim();s.trigger('normal',8,RIM,0)
 for(let i=0;i<40;i++)s.update(.019)
 const e=s.flameCount*3+1
 assert.ok(s.positions[e]<RIM+3,'embers do not shoot upward forever')
})
test('VFX: sprites spawn on the rim ring (about 0.23 m around the hoop centre)',()=>{
 const s=createBurstSim();s.trigger('fire',8,RIM,0)
 for(let i=0;i<s.flameCount;i++){const r=Math.hypot(s.positions[i*3]-8,s.positions[i*3+2]);assert.ok(r<=.24,'flame '+r)}
})
test('VFX: every particle is dead after its lifetime and the sim goes idle',()=>{
 for(const mode of ['normal','fire']){
  const s=createBurstSim();s.trigger(mode,8,RIM,0)
  const life=s.duration
  for(let t=0;t<life-.02;t+=1/60)s.update(1/60)
  assert.equal(s.active,true,mode+' still alive just before the end')
  s.update(.05)
  assert.equal(s.active,false,mode);assert.equal(s.n,0)
  assert.ok(s.colors.every(v=>v===0),'all colours zero (invisible under additive blending)')
  assert.ok(s.sizes.every(v=>v===0))
 }
})
test('VFX: positions, colours and sizes are finite at every step, including hostile dt values',()=>{
 const s=createBurstSim();s.trigger('fire',-8,RIM,0)
 for(const dt of [0,.001,.016,.1,NaN,-1,Infinity,undefined,null,'x',.016,.016]){s.update(dt);assert.ok(finite(s.positions)&&finite(s.colors)&&finite(s.sizes),'dt '+dt)}
 for(let i=0;i<120;i++){s.update(1/60);assert.ok(finite(s.positions)&&finite(s.colors)&&finite(s.sizes))}
 for(const c of s.colors)assert.ok(c>=0&&c<=1.0001)
})
test('VFX: re-trigger restarts the burst; arrays are reused (no allocation)',()=>{
 const s=createBurstSim(),p=s.positions,c=s.colors,z=s.sizes
 s.trigger('normal',8,3,0);for(let i=0;i<20;i++)s.update(.016)
 s.trigger('fire',8,3,0);assert.equal(s.time,0);assert.equal(s.n,96+BURST.fire.ring)
 assert.strictEqual(s.positions,p);assert.strictEqual(s.colors,c);assert.strictEqual(s.sizes,z)
})
test('VFX: QA freeze holds the clock at 35% of life until released, then the burst finishes',()=>{
 for(const [mode,life] of [['fire',1.3],['normal',.8]]){
  const s=createBurstSim();s.trigger(mode,8,RIM,0,.35)
  for(let i=0;i<300;i++)s.update(.016)
  assert.ok(Math.abs(s.time-.35*life)<1e-9,mode+' time '+s.time);assert.equal(s.active,true)
  const snap=Array.from(s.positions)
  s.update(.05);assert.deepEqual(Array.from(s.positions),snap,'frozen frame is stable')
  s.release()
  for(let i=0;i<200;i++)s.update(.016)
  assert.equal(s.active,false)
 }
 const s=createBurstSim();s.trigger('normal',8,RIM,0,.35);s.trigger('normal',8,RIM,0)
 assert.equal(s.hold,null,'a normal trigger clears the freeze')
 assert.equal(createBurstSim().trigger('normal',0,0,0,5),true)
})
test('Wiring: one Points draw call with a per-particle size attribute, additive, no depth write, hidden when idle; QA keys only with #vfxtest',()=>{
 const v=readFileSync(new URL('./vfx53.mjs',import.meta.url),'utf8')
 const main=readFileSync(new URL('./main.mjs',import.meta.url),'utf8')
 assert.equal((v.match(/new T\.Points\(/g)||[]).length,1)
 assert.match(v,/AdditiveBlending/);assert.match(v,/depthWrite:false/);assert.match(v,/visible=false/)
 assert.match(v,/onBeforeCompile/);assert.match(v,/attribute float aSize/);assert.match(v,/gl_PointSize = size \* aSize/)
 assert.match(v,/c\.width=c\.height=64/)
 assert.doesNotMatch(v,/TextureLoader|fetch\(|Image\(/)
 assert.match(main,/createRimBurst\(T,rig\.group\)/,'V5.9: the burst lives in the rim rig so it follows the rim spring');assert.match(main,/vfx\?\.update\(fx\)/,'V5.9: updated on the hit-stop clock')
 assert.match(main,/location\.hash\.includes\('vfxtest'\)/)
 for(const k of ['KeyF','KeyG','KeyH','KeyJ'])assert.match(main,new RegExp(k))
 assert.match(main,/rimBurst\(0,e\.code==='KeyH',\.35\)/)
 assert.match(main,/case 'Dunk':/)
})
