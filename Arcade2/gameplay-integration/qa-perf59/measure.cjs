// usage: node measure.cjs <html> <label> <outdir>   -> runs timing, cpu profile, allocation sampling (each in a fresh page, same seed)
const {open}=require('./harness.cjs');const fs=require('fs');
const FRAMES=+process.env.FRAMES||300;
const script=`
 window.__feed=(f)=>{
  const k=(t,c)=>dispatchEvent(new KeyboardEvent(t,{code:c,bubbles:true,cancelable:true}));
  const S={0:['d','ArrowRight'],40:['u','ArrowRight'],41:['d','ArrowUp'],80:['u','ArrowUp'],82:['d','KeyC'],83:['u','KeyC'],90:['d','ArrowLeft'],130:['u','ArrowLeft'],135:['d','Space'],155:['u','Space'],
   180:['d','ArrowUp'],225:['u','ArrowUp'],228:['d','KeyX'],229:['u','KeyX'],250:['d','ArrowRight'],285:['u','ArrowRight']};
  const a=S[f%300];if(a)k(a[0]==='d'?'keydown':'keyup',a[1]);
 };`;
function resolver(html,c){
 const map=JSON.parse(html.match(/<script\s+type="importmap"\s*>([\s\S]*?)<\/script>/)[1]).imports,src={};
 for(const [k,v] of Object.entries(map))src[k]=Buffer.from(v.split(',')[1],'base64').toString('utf8');
 const cache={};
 return async(scriptId,url)=>{if(cache[scriptId]!==undefined)return cache[scriptId];let name=url?url.slice(0,24):'native';
  try{const {scriptSource}=await c.send('Debugger.getScriptSource',{scriptId});
   for(const [k,v] of Object.entries(src))if(v===scriptSource){name=k;break}}catch(e){}
  return cache[scriptId]=name};
}
async function boot(file){
 const h=await open(file);const {p,pump}=h;
 await p.evaluate(script);
 await pump(5);await p.dispatchEvent('#quick','click');await pump(3);await p.waitForFunction(()=>__dbg.mode==='play',null,{timeout:60000});await pump(90);
 return h;
}
const run=(p,n,mem=true)=>p.evaluate(async([n,mem])=>{
 const G=window.__gl,S=__dbg.stat,rows=[];
 for(let f=0;f<n;f++){
  window.__feed(f);
  const g0=[G.main.draws,G.main.tris,G.off.draws,G.off.tris,G.bufBytes,G.bufCalls,G.texBytes,G.texCalls],s0=[S.au,S.draw];
  const h0=mem?performance.memory.usedJSHeapSize:0;
  window.__qaStamp+=1000/30;const t0=performance.now();
  for(const j of window.__qaRAF.splice(0))if(!j.cancelled)j.cb(window.__qaStamp);
  const wall=performance.now()-t0,h1=mem?performance.memory.usedJSHeapSize:0;
  rows.push([wall,S.au-s0[0],S.draw-s0[1],G.main.draws-g0[0],G.main.tris-g0[1],G.off.draws-g0[2],G.off.tris-g0[3],G.bufBytes-g0[4],G.bufCalls-g0[5],G.texBytes-g0[6],G.texCalls-g0[7],h1-h0]);
 }
 return rows;
},[n,mem]);
(async()=>{
 const [file,label,outdir]=process.argv.slice(2);fs.mkdirSync(outdir,{recursive:true});
 const res={label,frames:FRAMES};
 const PH=process.env.PHASES||'tpa';
 // 1. timing + counters
 if(PH.includes('t')){const {b,p}=await boot(file);const rows=await run(p,FRAMES);
  const col=i=>rows.map(r=>r[i]),avg=a=>a.reduce((x,y)=>x+y,0)/a.length,sorted=a=>[...a].sort((x,y)=>x-y);
  const heap=col(11);
  res.timing={wallMsFrame:{avg:avg(col(0)),p50:sorted(col(0))[FRAMES>>1],p95:sorted(col(0))[Math.floor(FRAMES*.95)],p99:sorted(col(0))[Math.floor(FRAMES*.99)],max:Math.max(...col(0))},
   actorsUpdateMs:avg(col(1)),sceneDrawMs:avg(col(2)),
   mainDraws:avg(col(3)),mainTris:avg(col(4)),offDrawsPerFrame:avg(col(5)),offTrisPerFrame:avg(col(6)),
   bufferUploadBytesPerFrame:avg(col(7)),bufferUploadCallsPerFrame:avg(col(8)),texUploadBytesPerFrame:avg(col(9)),texUploadCallsPerFrame:avg(col(10)),
   heapGrowthBytesPerFrame:heap.filter(x=>x>0).reduce((a,b)=>a+b,0)/FRAMES,minorGcEvents:heap.filter(x=>x<-200000).length,
   reflectionFrames:col(5).filter(x=>x>0).length};
  await b.close();}
 // 2. CPU profile
 if(PH.includes('p')){const {b,ctx,p,html}=await boot(file);const c=await ctx.newCDPSession(p);await c.send('Debugger.enable');await c.send('Profiler.enable');await c.send('Profiler.setSamplingInterval',{interval:200});
  await c.send('Profiler.start');await run(p,FRAMES,false);const {profile}=await c.send('Profiler.stop');
  const res0=resolver(html,c);const names={};for(const n of profile.nodes)names[n.id]=await res0(n.callFrame.scriptId,n.callFrame.url);
  const byId=Object.fromEntries(profile.nodes.map(n=>[n.id,n])),self={};let total=0;
  profile.samples.forEach((id,i)=>{const n=byId[id],cf=n.callFrame,dt=profile.timeDeltas[i]/1000;total+=dt;
   const mod=names[n.id];const k=(cf.functionName||'(anon)')+' | '+mod+':'+(cf.lineNumber+1)+':'+(cf.columnNumber+1);self[k]=(self[k]||0)+dt});
  const idle=Object.entries(self).filter(([k])=>k.startsWith('(idle)')||k.startsWith('(program)')).reduce((a,[,v])=>a+v,0);
  const kid={};for(const n of profile.nodes)for(const c of n.children||[])kid[c]=n.id;
  const selfNode={};profile.samples.forEach((id,i)=>{selfNode[id]=(selfNode[id]||0)+profile.timeDeltas[i]/1000});
  const incl={},inclNode={};const calc=id=>{const n=byId[id];let t=selfNode[id]||0;for(const c of n.children||[])t+=calc(c);inclNode[id]=t;return t};calc(profile.nodes[0].id);
  const keyOf=n=>(n.callFrame.functionName||'(anon)')+' | '+names[n.id]+':'+(n.callFrame.lineNumber+1);
  for(const n of profile.nodes){const k=keyOf(n);incl[k]=(incl[k]||0)+inclNode[n.id]-(()=>{let a=0;let p=kid[n.id];while(p){if(keyOf(byId[p])===k){a=inclNode[n.id];break}p=kid[p]}return a})()}
  const callers={};for(const n of profile.nodes)if(n.callFrame.functionName==='computeVertexNormals'&&kid[n.id]){let p=byId[kid[n.id]];const k=keyOf(p);callers[k]=(callers[k]||0)+inclNode[n.id]}
  res.inclusive=Object.entries(incl).filter(([k,v])=>!k.startsWith('(')&&v/FRAMES>.15).sort((a,b)=>b[1]-a[1]).slice(0,40).map(([k,v])=>({fn:k,inclMsPerFrame:+(v/FRAMES).toFixed(3)}));
  res.computeVertexNormalsCallers=Object.entries(callers).map(([k,v])=>({caller:k,inclMsPerFrame:+(v/FRAMES).toFixed(3)}));
  res.profile={totalMs:total,idleProgramMs:idle,activeMs:total-idle,frames:FRAMES,top:Object.entries(self).sort((a,b)=>b[1]-a[1]).filter(([k])=>!k.startsWith('(idle)')&&!k.startsWith('(program)')).slice(0,30).map(([k,v])=>({fn:k,selfMs:+v.toFixed(1),msPerFrame:+(v/FRAMES).toFixed(3)}))};
  await b.close();}
 // 3. allocation sampling (includes objects collected by GC)
 if(PH.includes('a')){const {b,ctx,p,html}=await boot(file);const c=await ctx.newCDPSession(p);await c.send('Debugger.enable');const res1=resolver(html,c);await c.send('HeapProfiler.enable');await c.send('HeapProfiler.collectGarbage');
  await c.send('HeapProfiler.startSampling',{samplingInterval:256,includeObjectsCollectedByMajorGC:true,includeObjectsCollectedByMinorGC:true});
  await run(p,FRAMES,false);const {profile}=await c.send('HeapProfiler.stopSampling');
  const map={};let total=0;
  const nodes=[];const collect=n=>{nodes.push(n);n.children.forEach(collect)};collect(profile.head);const nm=new Map();for(const n of nodes)nm.set(n,await res1(n.callFrame.scriptId,n.callFrame.url));
  const par=new Map();for(const n of nodes)for(const c of n.children)par.set(c,n);
  const chainOf=n=>{const a=[];let x=n;for(let i=0;i<4&&x;i++){a.push((x.callFrame.functionName||'(anon)')+'@'+nm.get(x)+':'+(x.callFrame.lineNumber+1));x=par.get(x)}return a.join(' < ')};
  const chains={};for(const n of nodes){if(n.selfSize>0){const k=chainOf(n);chains[k]=(chains[k]||0)+n.selfSize}}
  const walk=(n)=>{const cf=n.callFrame;const self=n.selfSize;total+=self;const k=(cf.functionName||'(anon)')+' | '+nm.get(n)+':'+(cf.lineNumber+1);map[k]=(map[k]||0)+self;n.children.forEach(walk)};
  walk(profile.head);
  res.allocChains=Object.entries(chains).sort((a,b)=>b[1]-a[1]).slice(0,25).map(([k,v])=>({chain:k,bytesPerFrame:Math.round(v/FRAMES)}));
  res.alloc={totalBytes:total,bytesPerFrame:total/FRAMES,top:Object.entries(map).sort((a,b)=>b[1]-a[1]).slice(0,15).map(([k,v])=>({fn:k,bytesPerFrame:Math.round(v/FRAMES)}))};
  await b.close();}
 fs.writeFileSync(outdir+'/measure_'+label+'.json',JSON.stringify(res,null,1));
 console.log(JSON.stringify(res.timing,null,1));console.log('js self ms/frame (excl program/idle)',(res.profile.activeMs/FRAMES).toFixed(2),'alloc B/frame',Math.round(res.alloc.bytesPerFrame));
})();
