import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,mkdtempSync,writeFileSync} from 'node:fs'
import {spawnSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {tmpdir} from 'node:os'
import {join,dirname} from 'node:path'
import {fileURLToPath,pathToFileURL} from 'node:url'
import {register} from 'node:module'
import {Duel,cpuCourt} from './duel.mjs'
import {
 CLIPS,ACTION,MAX_STRETCH,FADE,WALK_ENTER,WALK_EXIT,STRIDE_M,keepTrack,stripTracks,makeRig,analyzeClips,setMeta,metaOf,pickClip,
 warpTime,warpPhase,advanceCursor,loopTime,newTag,noteEvent
} from './anim53.mjs'

const HERE=dirname(fileURLToPath(import.meta.url)),ROOT=join(HERE,'..')
const DT=1/120

// ---- real clip data: AI.glb.xz -> tiny GLB reader (no three.js)
const xz=spawnSync('xz',['-dc',join(ROOT,'athletes-v5','AI.glb.xz')],{maxBuffer:1<<28})
const HAVE_CLIPS=xz.status===0&&xz.stdout.length>1000
const skip=HAVE_CLIPS?false:'xz not available'
function readGlb(buf){
 const jl=buf.readUInt32LE(12),j=JSON.parse(buf.subarray(20,20+jl).toString()),bo=20+jl,bin=buf.subarray(bo+8)
 const acc=i=>{const a=j.accessors[i],v=j.bufferViews[a.bufferView],n={SCALAR:1,VEC3:3,VEC4:4}[a.type],off=(v.byteOffset||0)+(a.byteOffset||0),out=new Float32Array(a.count*n);for(let k=0;k<out.length;k++)out[k]=bin.readFloatLE(off+4*k);return out}
 const parent={};j.nodes.forEach((n,i)=>(n.children||[]).forEach(c=>parent[c]=i))
 const bones=j.nodes.map((n,i)=>({name:n.name,parent:parent[i]!==undefined?j.nodes[parent[i]].name:null,p:n.translation||[0,0,0],q:n.rotation||[0,0,0,1]}))
 const prop={translation:'position',rotation:'quaternion',scale:'scale'}
 const clips=j.animations.map(an=>{
  const tracks=an.channels.map(c=>{const s=an.samplers[c.sampler];return {name:j.nodes[c.target.node].name+'.'+prop[c.target.path],times:acc(s.input),values:acc(s.output)}})
  return {name:an.name,duration:Math.max(...tracks.map(t=>t.times[t.times.length-1])),tracks}
 })
 return {bones,clips}
}
const glb=HAVE_CLIPS?readGlb(xz.stdout):null
const meta=HAVE_CLIPS?analyzeClips(makeRig(glb.bones),glb.clips):null
if(meta)setMeta(meta)

test('clip table: the 19 shipped names exist in AI.glb and animate the same 15 bones',{skip},()=>{
 assert.deepEqual(glb.clips.map(c=>c.name),[...CLIPS])
 const animated=c=>c.tracks.filter(t=>t.name.endsWith('.quaternion')&&t.times.length>2).map(t=>t.name).sort().join()
 for(const c of glb.clips)assert.equal(animated(c),animated(glb.clips[0]),c.name)
})
test('track stripping: scale and non-pelvis position tracks are removed, ~54 tracks remain, and nothing translates the root',{skip},()=>{
 for(const c of glb.clips){
  assert.equal(c.tracks.length,159)
  // every translation track in the source is constant: a clip cannot move or lift the capsule
  for(const t of c.tracks.filter(t=>t.name.endsWith('.position'))){
   const n=t.values.length/t.times.length
   for(let i=0;i<t.values.length;i++)assert.ok(Math.abs(t.values[i]-t.values[i%n])<1e-5,c.name+' '+t.name+' moves')
  }
  const kept=stripTracks(c.tracks)
  assert.equal(kept.length,54,c.name)
  assert.ok(kept.every(t=>!t.name.endsWith('.scale')))
  assert.deepEqual(kept.filter(t=>t.name.endsWith('.position')).map(t=>t.name),['pelvis.position'])
  assert.equal(kept.filter(t=>t.name.endsWith('.quaternion')).length,53)
 }
 assert.ok(keepTrack('pelvis.position')&&!keepTrack('Root.position')&&!keepTrack('hand_l.scale')&&keepTrack('hand_l.quaternion'))
})
test('clip analysis: key instants, loops and heading are finite and inside the clip',{skip},()=>{
 for(const c of CLIPS){
  const m=meta[c]
  for(const v of [m.K,m.Ka,m.onset,m.stumble.s,m.stumble.e,m.run.s,m.run.p,m.calm.s,m.calm.p,m.dur])assert.ok(Number.isFinite(v),c)
  assert.ok(m.K>0&&m.K<m.dur&&m.Ka>0&&m.Ka<m.dur,c)
  assert.ok(m.run.s+m.run.p<=m.dur+1e-6&&m.calm.s+m.calm.p<=m.dur+1e-6,c+' loop window')
  assert.ok(m.stumble.e>m.stumble.s)
  assert.ok(Number.isFinite(m.yawAt(0))&&Number.isFinite(m.yawAt(m.dur)))
 }
})

// ---- synthetic sim situations (pickClip only reads these fields)
const player=(i,o={})=>({id:i?'cpu1':'you',i,x:2,z:0,vx:0,vz:0,walk:0,side:1,cross:0,slow:0,jump:0,act:null,caught:null,...o})
const world=(o={})=>{const a=player(0),d=player(1),g={time:10,dead:0,shot:null,owner:a,players:[a,d],state:{onFire:[false,false]},...o};return {a,d,g}}
const act=(kind,t,o={})=>({kind,t,...o})
function situations(){
 const out=[]
 const add=(name,build)=>{const w=world();const r=build(w);out.push({name,w,who:r?.who??w.a,tag:r?.tag})}
 add('owner idle',()=>{})
 add('owner moving',({a})=>{a.vx=4;a.vz=1})
 add('defender idle',({d})=>({who:d}))
 add('defender moving',({d})=>{d.vx=2;return {who:d}})
 add('cross (bare a.cross)',({a})=>{a.cross=.2})
 add('cross tag',({a,g})=>({tag:{...newTag(),move:'cross',at:g.time-.1}}))
 add('inout tag',({g})=>({tag:{...newTag(),move:'inout',at:g.time-.1}}))
 add('spin tag',({a,g})=>{a.cross=.2;return {tag:{...newTag(),move:'spin',at:g.time-.1}}})
 add('stepback tag',({g})=>({tag:{...newTag(),move:'stepback',at:g.time-.1,stepAt:g.time-.1}}))
 for(const k of ['shot','pump']){
  add(k,({a})=>{a.act=act(k,.3,{pumpAt:.2,gather:true})})
  add(k+' released',({a})=>{a.act=act(k,.7,{pumpAt:.2,released:true,apex:.5})})
 }
 add('fadeaway',({a,g})=>{a.act=act('shot',.3);return {tag:{...newTag(),stepAt:g.time-.3-.4}}})
 add('layup',({a})=>{a.act=act('lay',.3,{hand:-1})})
 for(const st of ['power','drive','side','reverse'])add('dunk '+st,({a})=>{a.act=act('dunk',.3,{style:st,hand:1,twoHands:st==='power'||st==='reverse'})})
 add('dunk on fire',({a,g})=>{a.act=act('dunk',.3,{style:'drive',hand:1});g.state.onFire[0]=true})
 add('dunk gripped',({a})=>{a.act=act('dunk',.6,{style:'power',released:true,grip:true,twoHands:true})})
 add('block',({a,d,g})=>{g.owner=d;a.act=act('block',.2)})
 add('board',({a,g})=>{g.owner=null;g.shot={loose:true};a.act=act('board',.2)})
 add('steal',({a,d,g})=>{g.owner=d;a.act=act('steal',.3)})
 add('stumble',({a,d,g})=>{g.owner=d;a.slow=.3;return {tag:{...newTag(),stumbleAt:g.time-.15}}})
 add('missed steal slow (not a stumble)',({a,d,g})=>{g.owner=d;a.slow=.3})
 add('celebration',({a,g})=>{g.dead=.5;return {tag:{...newTag(),scoredAt:g.time-.3}}})
 add('dead ball, no score',({g})=>{g.dead=.5})
 add('shot in flight',({a,g})=>{g.shot={loose:false}})
 return out
}
test('every simulation situation maps to an existing clip name with finite, clamped output',{skip},()=>{
 const names=new Set(CLIPS)
 for(const s of situations()){
  const p=pickClip(s.who,s.w.g,s.tag)
  assert.ok(names.has(p.clip),s.name+' -> '+p.clip)
  assert.ok(p.key.startsWith(p.clip+'|'),s.name)
  assert.ok(p.fade>0&&p.fade<=.15,s.name)
  if(p.loop){assert.equal(p.phase,null);assert.ok(p.rate>0)}
  else{assert.ok(Number.isFinite(p.phase)&&p.phase>=0&&p.phase<=.999,s.name+' phase '+p.phase)}
 }
})
test('mapping table',{skip},()=>{
 const get=(name)=>{const s=situations().find(x=>x.name===name);return pickClip(s.who,s.w.g,s.tag)}
 const n=i=>CLIPS[i-1]
 assert.equal(get('owner moving').clip,n(1));assert.equal(get('owner moving').seg,'run');assert.equal(get('owner moving').drive,'dist')
 assert.equal(get('owner idle').clip,n(1));assert.equal(get('owner idle').seg,'calm');assert.equal(get('owner idle').drive,'time')
 assert.equal(get('defender moving').clip,n(5));assert.equal(get('defender idle').clip,n(5))
 for(const k of ['cross (bare a.cross)','cross tag','inout tag'])assert.equal(get(k).clip,n(2),k)
 assert.equal(get('spin tag').clip,n(13));assert.equal(get('stepback tag').clip,n(12))
 assert.equal(get('shot').clip,n(3));assert.equal(get('pump').clip,n(3));assert.equal(get('fadeaway').clip,n(15))
 assert.equal(get('layup').clip,n(7))
 assert.equal(get('dunk power').clip,n(8));assert.equal(get('dunk drive').clip,n(9));assert.equal(get('dunk side').clip,n(9));assert.equal(get('dunk reverse').clip,n(10))
 assert.equal(get('dunk on fire').clip,n(16))
 assert.equal(get('block').clip,n(14));assert.equal(get('board').clip,n(6));assert.equal(get('steal').clip,n(5))
 assert.equal(get('stumble').clip,n(18));assert.notEqual(get('missed steal slow (not a stumble)').clip,n(18))
 assert.equal(get('celebration').clip,n(19));assert.notEqual(get('dead ball, no score').clip,n(19))
 assert.equal(get('shot in flight').clip,n(5))
 assert.equal(get('shot released').ball,'none');assert.equal(get('shot').ball,'shoot')
 assert.equal(get('dunk gripped').ball,'rim')
 // a shot more than FOLLOW_STEPBACK after the step-back is an ordinary jumper
 const w=world();w.a.act=act('shot',.3)
 assert.equal(pickClip(w.a,w.g,{...newTag(),stepAt:w.g.time-.3-.9}).clip,n(3))
})
test('hysteresis: the moving/idle loop switch uses separate enter and exit speeds',{skip},()=>{
 const w=world(),tag=newTag()
 const at=v=>{w.a.vx=v;return pickClip(w.a,w.g,tag).seg}
 assert.equal(at(.5),'calm');assert.equal(at(.7),'run');assert.equal(at(.5),'run');assert.equal(at(.3),'calm')
 assert.ok(WALK_EXIT<WALK_ENTER)
})
test('events set the per-player tags the state machine reads',()=>{
 const tags={}
 noteEvent(tags,{type:'DribbleMove',player:'you',move:'stepback'},5)
 noteEvent(tags,{type:'AnkleBreaker',by:'you',on:'cpu1',move:'cross'},5.1)
 noteEvent(tags,{type:'scoreChanged',player:'you'},6)
 assert.deepEqual([tags.you.move,tags.you.at,tags.you.stepAt,tags.you.scoredAt],['stepback',5,5,6])
 assert.equal(tags.cpu1.stumbleAt,5.1)
})

// ---- warping against the real simulation
function duel(){const events=[];const g=new Duel({players:['you','cpu1'],firstPossession:'you',format:'half',difficulty:'Easy',matchId:'v54'},cpuCourt(),{seed:21,emit:e=>events.push(e)});return {g,events}}
function record(setup,steps,who=(a)=>a){
 const {g,events}=duel();const [a,d]=g.players;d.brain=null;d.x=-3
 const tag=newTag(),rows=[];setup(g,a,d)
 const p=who(a,d)
 for(let i=0;i<steps;i++){
  g.step({x:0,z:0})
  while(events.length)noteEvent({you:tag,cpu1:tag},events.shift(),g.time)
  rows.push({p:{...pickClip(p,g,tag)},jump:p.jump,t:p.act?.t??null,act:p.act?.kind??null})
 }
 return rows
}
const argmaxJump=(rows,kind)=>{const r=rows.filter(x=>x.act===kind);let b=r[0];for(const x of r)if(x.jump>b.jump+1e-9)b=x;return b}
// Phase never runs backwards inside one contiguous action (a new clip, e.g. the celebration, starts its own phase).
const mono=(rows,label)=>{
 let prev=-1,key=null
 for(const r of rows){
  assert.ok(Number.isFinite(r.p.phase)&&r.p.phase>=0&&r.p.phase<=.999,label+' range')
  if(r.p.key!==key){key=r.p.key;prev=-1}
  assert.ok(r.p.phase>=prev-1e-12,label+' backwards '+prev+' -> '+r.p.phase+' in '+key);prev=r.p.phase
 }
}
test('simulation key instants used for warping match duel.mjs (jump apex within one 120 Hz step)',{skip},()=>{
 const shot=record((g,a)=>{g.take(a);a.x=5;g.press('shot');},140)
 assert.ok(Math.abs(argmaxJump(shot,'shot').t-ACTION.shot.key)<=DT+1e-9,'shot '+argmaxJump(shot,'shot').t)
 const lay=record((g,a)=>{g.take(a);a.x=7.8;a.z=1.5;g.press('finish',{x:1,z:0})},120)
 const kinds=new Set(lay.map(r=>r.act))
 const finishKind=kinds.has('dunk')?'dunk':'lay'
 assert.ok(Math.abs(argmaxJump(lay,finishKind).t-ACTION[finishKind].key)<=DT+1e-9,finishKind+' '+argmaxJump(lay,finishKind).t)
 const dunk=record((g,a)=>{g.take(a);a.x=7.04;g.press('finish',{x:1,z:0})},120)
 assert.ok(Math.abs(argmaxJump(dunk,'dunk').t-ACTION.dunk.key)<=DT+1e-9,'dunk')
})
test('block arc peaks at the loadS + (lock-loadS)/2 instant (rebound shares the formula and lock length)',{skip},()=>{
 const rows=record((g,a,d)=>{g.take(a);a.x=5;d.x=4.3;g.press('shot');g.defend(d,'block')},90,(a,d)=>d)
 const b=argmaxJump(rows,'block')
 assert.ok(b&&Math.abs(b.t-ACTION.block.key)<=DT+1e-9,'block '+b?.t)
})
test('one-shot phases are monotonic, clamped and the clip key instant lands on the simulation key instant',{skip},()=>{
 const cases={
  shot:record((g,a)=>{g.take(a);a.x=5;g.press('shot')},160),
  layup:record((g,a)=>{g.take(a);a.x=7.9;a.z=2;g.press('finish',{x:1,z:0})},120),
  power:record((g,a)=>{g.take(a);a.x=7.04;g.press('finish',{x:1,z:0})},120),
  steal:record((g,a,d)=>{g.take(d);d.x=3;a.x=3.8;g.defend(a,'steal')},90),
  cross:record((g,a)=>{g.take(a);g.cross(a)},60),
  spin:record((g,a)=>{g.take(a);a.x=3;g.skill(a,{x:1,z:0})},60)
 }
 for(const [k,rows] of Object.entries(cases)){
  const live=rows.filter(r=>!r.p.loop);assert.ok(live.length>10,k+' has one-shot frames')
  mono(live,k)
 }
 for(const [name,A] of [['shot',ACTION.shot],['dunk',ACTION.dunk],['lay',ACTION.lay],['block',ACTION.block],['board',ACTION.board],['steal',ACTION.steal]]){
  for(const clip of CLIPS){
   const m=metaOf(clip)
   // apex alignment: at the simulation key instant the clip is exactly on its key instant; one 120 Hz step either side is within MAX_STRETCH*step
   assert.ok(Math.abs(warpTime(m,A.key,A.end,A.key)-m.K)<1e-9,name+' '+clip)
   assert.ok(Math.abs(warpTime(m,A.key,A.end,A.key+DT)-m.K)<=MAX_STRETCH*DT+1e-9)
   assert.ok(Math.abs(warpTime(m,A.key,A.end,A.key-DT)-m.K)<=MAX_STRETCH*DT+1e-9)
   let prev=-1
   for(let t=-.05;t<=A.end+.2;t+=DT){const v=warpPhase(m,A.key,A.end,t);assert.ok(v>=prev-1e-12&&v>=0&&v<=.999,name+' '+clip+' '+t);prev=v}
  }
 }
})
test('pump rises toward the set point and returns; phase stays bounded and finite',{skip},()=>{
 const w=world(),a=w.a,m=metaOf(CLIPS[2]);let peak=0,last=null
 for(let t=0;t<.45;t+=DT){a.act=act('pump',t,{pumpAt:.15});const p=pickClip(a,w.g);assert.ok(p.phase>=0&&p.phase<=.999);peak=Math.max(peak,p.phase);last=p.phase}
 const shotAt=warpPhase(m,ACTION.shot.key,ACTION.shot.end,.15)
 assert.ok(Math.abs(peak-shotAt)<.01,'peak equals the shot phase at pumpAt')
 assert.ok(last<peak)
})
test('distance-driven loops advance in proportion to a.walk and never run backwards; time loops follow the period',{skip},()=>{
 const m=metaOf(CLIPS[0]),dist={loop:true,seg:'run',drive:'dist',rate:1},time={loop:true,seg:'calm',drive:'time',rate:.6}
 let u=.2
 for(const dWalk of [0,.01,.05,.2,.5]){
  const v=advanceCursor(u,dist,m,dWalk,.016)
  assert.ok(Math.abs(((v-u+1)%1)-dWalk)<1e-9,'advance '+dWalk)
 }
 assert.equal(advanceCursor(.3,dist,m,-.5,.016),.3,'a negative walk delta never rewinds')
 // one stride cycle of the clip per a.walk unit (STRIDE_M metres): doubling the speed doubles the cycle rate
 const speeds=[1,2,4],adv=speeds.map(s=>advanceCursor(0,dist,m,s*DT/STRIDE_M,DT))
 assert.ok(Math.abs(adv[1]/adv[0]-2)<1e-9&&Math.abs(adv[2]/adv[0]-4)<1e-9)
 const t=advanceCursor(0,time,m,5,.1)
 assert.ok(Math.abs(t-.1*.6/m.calm.p)<1e-9,'time loop ignores the walk')
 let cursor=0,total=0
 for(let i=0;i<600;i++){const n=advanceCursor(cursor,dist,m,3*DT/STRIDE_M,DT);total+=(n-cursor+1)%1;cursor=n}
 assert.ok(total>0)
 const win=m.run;for(const x of [0,.25,.5,.999])assert.ok(loopTime(win,x)>=win.s&&loopTime(win,x)<win.s+win.p)
})
test('fuzz: random states never produce NaN or an unknown clip',{skip},()=>{
 let seed=7;const r=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
 const kinds=[null,'shot','pump','lay','dunk','block','board','steal']
 const names=new Set(CLIPS)
 for(let n=0;n<4000;n++){
  const w=world(),a=r()<.5?w.a:w.d,k=kinds[Math.floor(r()*kinds.length)]
  a.vx=(r()-.5)*12;a.vz=(r()-.5)*12;a.cross=r()<.3?r()*.33:0;a.slow=r()<.2?r()*.5:0;a.i=r()<.5?0:1
  if(k)a.act=act(k,r()*1.3,{pumpAt:r()*.2,style:['power','drive','side','reverse',undefined][Math.floor(r()*5)],hand:r()<.5?-1:1,twoHands:r()<.5,released:r()<.5,grip:r()<.5,blocked:r()<.2})
  w.g.dead=r()<.2?r():0;w.g.time=r()*100
  const tag={...newTag(),move:['cross','spin','stepback','inout',null][Math.floor(r()*5)],at:w.g.time-r(),stepAt:r()<.5?w.g.time-r():NaN,stumbleAt:w.g.time-r(),scoredAt:w.g.time-r()*2}
  const p=pickClip(a,w.g,tag)
  assert.ok(names.has(p.clip));assert.ok(p.loop?p.phase===null:Number.isFinite(p.phase)&&p.phase>=0&&p.phase<=.999)
  assert.ok(Number.isFinite(p.rate)&&Number.isFinite(p.fade)&&Number.isFinite(p.t0)&&Number.isFinite(p.t1))
 }
})
test('crossfade timing constants: 0.12-0.18 s normally, 0.06 s into jumps and blocks',()=>{
 assert.equal(FADE.jump,.06);assert.ok(FADE.normal>=.12&&FADE.normal<=.18)
})

// ---- the Classic path is untouched and the new path allocates nothing of its own per frame
const athletesSrc=readFileSync(join(HERE,'athletes.mjs'),'utf8').replace(/\r\n/g,'\n')
test('Classic animate/performancePose/setClips/rawPreview text is byte-identical to V5.3.1 (hash of the region)',()=>{
 const a=athletesSrc.indexOf('function performancePose('),b=athletesSrc.indexOf(' // ---- V5.4 full-skeleton playback.')
 assert.ok(a>0&&b>a)
 assert.equal(createHash('sha256').update(athletesSrc.slice(a,b)).digest('hex'),'e3d85c36052ae5b3c80c484fe14549f475d3561d10e0037d37c844f8ea20860b')
})
test('animateFull allocates nothing of its own: no new, clone, closures over arrays or iterator helpers in its body',()=>{
 const a=athletesSrc.indexOf(' function animateFull('),b=athletesSrc.indexOf(' return {root,equip,animate,setClips')
 const body=athletesSrc.slice(a,b)
 assert.ok(body.length>2000)
 for(const bad of [/\bnew\s/,/\.clone\(/,/\bV\(/,/\.map\(/,/\.filter\(/,/\.forEach\(/,/\.entries\(/,/\[\.\.\./,/=>/,/\bquat\(/,/Array\.from/])assert.ok(!bad.test(body),String(bad))
})

// ---- headless integration with real three.js (stage the runtime, register a resolver, load Brooklyn.glb + AI.glb)
const py=spawnSync('python3',['--version'])
const canStage=HAVE_CLIPS&&py.status===0
test('headless: 1 mixer per player, never more than 2 active actions, finite pose, grounded feet, ball reachable by the dribbling hand',{skip:canStage?false:'python3/xz missing',timeout:240000},async()=>{
 const dir=mkdtempSync(join(tmpdir(),'v54-rt-'))
 const st=spawnSync('python3',[join(ROOT,'environment','stage.py'),join(dir,'rt')],{encoding:'utf8'});assert.equal(st.status,0,st.stderr)
 const hook=join(dir,'hook.mjs')
 writeFileSync(hook,`export async function resolve(s,c,n){if(s.startsWith('runtime/'))return {url:${JSON.stringify(pathToFileURL(join(dir,'rt')).href+'/')}+s.slice(8),shortCircuit:true};return n(s,c)}`)
 register(pathToFileURL(hook).href)
 const T=await import(pathToFileURL(join(dir,'rt','three.mjs')).href)
 const {GLTFLoader}=await import(pathToFileURL(join(dir,'rt','loader.mjs')).href)
 globalThis.window=globalThis
 const ctx=new Proxy({},{get:(t,k)=>k==='createRadialGradient'||k==='createLinearGradient'?()=>({addColorStop(){}}):k==='measureText'?()=>({width:10}):k==='getImageData'?()=>({data:new Uint8ClampedArray(4)}):typeof k==='symbol'?undefined:()=>{},set:()=>true})
 globalThis.document={createElement:n=>n==='canvas'?{width:0,height:0,getContext:()=>ctx,style:{}}:{style:{}},createElementNS:()=>({style:{}})}
 const parse=async buf=>new GLTFLoader().parseAsync(buf.buffer.slice(buf.byteOffset,buf.byteOffset+buf.length),'')
 const model=await parse(readFileSync(join(ROOT,'athletes-v5','Brooklyn.glb'))),ai=await parse(Buffer.from(xz.stdout))
 const {makeAthlete}=await import('./athletes.mjs')
 const tex=()=>new T.Texture(),maps=()=>({african:tex(),caucasian:tex()})
 const scene=new T.Group(),pl=[makeAthlete(model,scene,true,tex(),maps(),false),makeAthlete(model,scene,false,tex(),maps(),false)]
 const rep=pl[0].setFullClips(ai.animations);pl[1].setFullClips(ai.animations,rep.meta)
 assert.equal(rep.tracksAfter,54);assert.ok(rep.tracksBefore>rep.tracksAfter)
 // a short scripted match: idle, run, cross, shot, dunk, block
 const events=[],tags={}
 let g;g=new Duel({players:['you','cpu1'],firstPossession:'you',format:'half',difficulty:'Easy',matchId:'v54h'},cpuCourt(),{seed:21,emit:e=>{events.push(e)}})
 const [a,d]=g.players;g.take(a);a.x=2;d.x=-2
 const script=[[0,()=>{}],[240,()=>{g.cross(a)}],[360,()=>{g.skill(a,{x:0,z:1})}],[480,()=>{g.press('shot')}],[700,()=>{g.take(a);a.x=7.04;a.z=0;g.press('finish',{x:1,z:0})}],[900,()=>{g.take(a);a.x=5;d.x=4.3;d.z=0;g.press('shot');g.defend(d,'block')}]]
 let maxActive=0,frames=0,minFoot=9,reach=[]
 const bones=n=>{let o;pl[0].root.traverse(x=>{if(x.name===n)o=x});return o}
 const hl=bones('hand_l'),hr=bones('hand_r'),fl=bones('foot_l'),fr=bones('foot_r'),w=new T.Vector3(),b=new T.Vector3()
 for(let i=0;i<1100;i++){
  for(const [at,fn] of script)if(i===at)fn()
  g.step({x:i<240?.6:0,z:0})
  while(events.length)noteEvent(tags,events.shift(),g.time)
  if(i%4)continue
  for(const [j,p] of g.players.entries())pl[j].animateFull(p,g,tags[p.id]??(tags[p.id]=newTag()))
  frames++
  for(const k of [0,1]){const F=pl[k].fullState();maxActive=Math.max(maxActive,F.mixer._nActiveActions);assert.equal(F.mixer._root,pl[k].root.children[0])}
  pl[0].root.traverse(x=>{if(x.isBone)for(const v of x.matrixWorld.elements)assert.ok(Number.isFinite(v),'NaN bone '+x.name+' at step '+i)})
  if(!a.act&&a.jump===0){w.setFromMatrixPosition(fl.matrixWorld);minFoot=Math.min(minFoot,w.y);w.setFromMatrixPosition(fr.matrixWorld);minFoot=Math.min(minFoot,w.y)}
  const F=pl[0].fullState()
  if(F.pick.ball==='dribble'&&F.ik[a.side===1?1:0]>.99){
   const hand=a.side===1?hl:hr;w.setFromMatrixPosition(hand.matrixWorld);b.set(...g.ball.p);reach.push(w.distanceTo(b))
  }
 }
 assert.ok(frames>200);assert.ok(maxActive<=2,'active actions '+maxActive)
 assert.ok(minFoot>=.07&&minFoot<=.1,'lowest ankle stays on the floor: '+minFoot)
 assert.ok(reach.length>10,'dribbling hand reached the ball at full weight')
 assert.ok(Math.max(...reach)<.25,'hand within a palm of the ball when blended in: '+Math.max(...reach))
 // Classic still selectable: leaving Full releases the actions and animate() still runs on the same rig
 pl[0].leaveFull();assert.equal(pl[0].fullState().mixer._nActiveActions,0)
 pl[0].animate(a,g)
 pl[0].root.traverse(x=>{if(x.isBone)for(const v of x.matrixWorld.elements)assert.ok(Number.isFinite(v))})
})

// ---- wiring (source level, like the other V5.3 wiring tests)
const mainSrc=readFileSync(join(HERE,'main.mjs'),'utf8')
test('wiring: boot loads the clips once with a silent Classic fallback; settings, report header and QA hook exist',()=>{
 assert.equal(mainSrc.split("glb('aiMotions')").length-1,1,'clips are loaded exactly once')
 assert.ok(mainSrc.includes("catch(e){animNote='clips unavailable"))
 assert.ok(mainSrc.includes('id="setAnim"'))
 assert.ok(mainSrc.includes("saveAnimation(store,$('setAnim').value)"))
 assert.ok(mainSrc.includes("'anim='+(actors?.mode()==='full'?'full':'classic')"))
 assert.ok(mainSrc.includes("location.hash.includes('qa')"))
 for(const k of ['pause(','step(','anim(','press(','set('])assert.ok(mainSrc.includes('  '+k),'__qa.'+k)
 assert.ok(mainSrc.includes('Math.round(seconds*120)'))
 assert.ok(mainSrc.includes('if(qa?.paused)carry=0'))
})
