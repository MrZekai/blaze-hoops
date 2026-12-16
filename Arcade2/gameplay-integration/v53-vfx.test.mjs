import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {BURST,createBurstSim} from './vfx53.mjs'

const finite=a=>{for(let i=0;i<a.length;i++)if(!Number.isFinite(a[i]))return false;return true}

test('VFX: idle simulation is not active and draws nothing',()=>{
 const s=createBurstSim()
 assert.equal(s.active,false);assert.equal(s.n,0)
 s.update(.016);assert.equal(s.active,false);assert.equal(s.n,0)
})
test('VFX: normal burst is 24 sprites for 0.6 s, fire burst is 48 sprites plus a ring for 1.0 s',()=>{
 assert.equal(BURST.normal.count,24);assert.equal(BURST.normal.life,.6);assert.equal(BURST.normal.ring,0)
 assert.equal(BURST.fire.count,48);assert.equal(BURST.fire.life,1);assert.ok(BURST.fire.ring>0)
 const s=createBurstSim()
 assert.equal(s.trigger('normal',8,3.04,0),true)
 assert.equal(s.active,true);assert.equal(s.n,24);assert.equal(s.duration,.6)
 s.trigger('fire',8,3.04,0)
 assert.equal(s.flameCount,48);assert.equal(s.ringCount,BURST.fire.ring);assert.equal(s.n,48+BURST.fire.ring);assert.equal(s.duration,1)
 assert.ok(s.n<=s.capacity)
})
test('VFX: unknown mode or bad position is refused and leaves the sim idle',()=>{
 const s=createBurstSim()
 assert.equal(s.trigger('bogus',0,0,0),false);assert.equal(s.trigger('normal',NaN,0,0),false);assert.equal(s.trigger('fire',0,Infinity,0),false)
 assert.equal(s.active,false)
})
test('VFX: every particle is dead after its lifetime and the sim goes idle',()=>{
 for(const mode of ['normal','fire']){
  const s=createBurstSim();s.trigger(mode,8,3.04,0)
  const life=s.duration
  for(let t=0;t<life-.02;t+=1/60)s.update(1/60)
  assert.equal(s.active,true,mode+' still alive just before the end')
  s.update(.05)
  assert.equal(s.active,false,mode);assert.equal(s.n,0)
  assert.ok(s.colors.every(v=>v===0),'all colours zero (invisible under additive blending)')
 }
})
test('VFX: positions and colours are finite at every step, including hostile dt values',()=>{
 const s=createBurstSim();s.trigger('fire',-8,3.04,0)
 const steps=[0,.001,.016,.1,NaN,-1,Infinity,undefined,null,'x',.016,.016]
 for(const dt of steps){s.update(dt);assert.ok(finite(s.positions),'pos '+dt);assert.ok(finite(s.colors),'col '+dt)}
 for(let i=0;i<120;i++){s.update(1/60);assert.ok(finite(s.positions)&&finite(s.colors))}
 for(const c of s.colors)assert.ok(c>=0&&c<=1.0001)
})
test('VFX: burst starts at the rim and rises/spreads, particles stay near the rim',()=>{
 const s=createBurstSim();s.trigger('normal',8,3.04,0);s.update(.0001)
 for(let i=0;i<s.n;i++){assert.ok(Math.abs(s.positions[i*3]-8)<.2&&Math.abs(s.positions[i*3+1]-3.04)<.2)}
 for(let i=0;i<30;i++)s.update(.016)
 for(let i=0;i<s.n;i++){assert.ok(Math.hypot(s.positions[i*3]-8,s.positions[i*3+1]-3.04,s.positions[i*3+2])<4)}
})
test('VFX: re-trigger restarts the burst; update is allocation-free (typed arrays reused)',()=>{
 const s=createBurstSim(),p=s.positions,c=s.colors
 s.trigger('normal',8,3,0);for(let i=0;i<20;i++)s.update(.016)
 s.trigger('fire',8,3,0);assert.equal(s.time,0);assert.equal(s.n,s.flameCount+s.ringCount)
 assert.strictEqual(s.positions,p);assert.strictEqual(s.colors,c)
})
test('Wiring: one Points draw call, additive, no depth write, created once, hidden when idle; QA keys only with #vfxtest',()=>{
 const v=readFileSync(new URL('./vfx53.mjs',import.meta.url),'utf8')
 const main=readFileSync(new URL('./main.mjs',import.meta.url),'utf8')
 assert.equal((v.match(/new T\.Points\(/g)||[]).length,1)
 assert.match(v,/AdditiveBlending/);assert.match(v,/depthWrite:false/);assert.match(v,/visible=false/)
 assert.doesNotMatch(v,/TextureLoader|fetch\(|Image\(/)
 assert.match(main,/createRimBurst\(T,moving\)/);assert.match(main,/vfx\?\.update\(delta\)/)
 assert.match(main,/location\.hash\.includes\('vfxtest'\)/)
 assert.match(main,/KeyF/);assert.match(main,/KeyG/)
 assert.match(main,/case 'Dunk':/)
})
