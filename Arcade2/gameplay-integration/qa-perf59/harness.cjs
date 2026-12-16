// QA/perf only (not part of the build). Usage, from the repo root, e.g.:
//   python3 Arcade2/gameplay-integration/build.py /tmp/x.html
//   node Arcade2/gameplay-integration/qa-perf59/measure.cjs /tmp/x.html label /tmp/out   (PHASES=t|p|a, FRAMES=300)
//   node .../attrib.cjs /tmp/x.html /tmp/attrib.json && node .../groups.cjs /tmp/attrib.json
//   node .../shots.cjs /tmp/x.html /tmp/perf_x ; python3 .../pixdiff.py a.png b.png ; node .../clothhash.cjs /tmp/x.html /tmp/h.json
// Shared deterministic harness for the Blaze Hoops perf work (v59).
// Serves a built HTML with main.mjs patched in memory (probe appended), seeded Math.random,
// a manual requestAnimationFrame pump (fixed 1000/30 ms stamps) and GL call counters.
const fs=require('fs');
const {chromium}=(()=>{for(const n of [process.env.PLAYWRIGHT_MODULE,'/opt/npm-tools/node_modules/playwright','playwright'].filter(Boolean)){try{return require(n)}catch{}}throw Error('Install playwright or set PLAYWRIGHT_MODULE')})();
const probe=String.raw`
function __probe(){{
 const stat={au:0,draw:0,cam:0,n:0,names:{}};
 const au=actors.update.bind(actors);actors.update=g=>{const a=performance.now();au(g);stat.au+=performance.now()-a};
 const dr=scene.draw.bind(scene);scene.draw=(...r)=>{window.__lastDraw=r;const a=performance.now();dr(...r);stat.draw+=performance.now()-a};
 const tr=camera.track.bind(camera);
 camera.track=(...a)=>{const c=tr(...a);const f=window.__cu;if(f){f(c,game)}return c};
 window.__dbg={stat,get renderer(){return renderer},get scene(){return scene},get actors(){return actors},get camera(){return camera},get game(){return game},get mode(){return mode},T};
}}
`;
function patch(html){
  const pattern=/<script\s+type=["']importmap["']\s*>([\s\S]*?)<\/script>/;
  const map=JSON.parse(html.match(pattern)[1]);
  const url=map.imports['game/main.mjs'];
  const main=Buffer.from(url.split(',')[1],'base64').toString('utf8');
  const hook="if(location.hash.includes('qa'))installQA()";if(!main.includes(hook))throw Error('hook line missing');
  map.imports['game/main.mjs']='data:text/javascript;base64,'+Buffer.from(main.replace(hook,hook+';__probe()')+'\n'+probe).toString('base64');
  return html.replace(pattern,()=>'<script type="importmap">'+JSON.stringify(map)+'</script>');
}
const init=()=>{
  // seeded Math.random (mulberry32) so the duel seed and every random() user is identical across builds
  let s=0x9e3779b9;Math.random=()=>{s|=0;s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
  window.__qaRAF=[];window.__qaStamp=0;
  window.requestAnimationFrame=cb=>{const j={cb};window.__qaRAF.push(j);return j};
  window.cancelAnimationFrame=j=>{if(j)j.cancelled=true};
  // GL counters
  const C=window.__gl={main:{draws:0,tris:0},off:{draws:0,tris:0},bufBytes:0,bufCalls:0,texBytes:0,texCalls:0,uniformCalls:0};
  const gc=HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext=function(t,...a){
    const g=gc.call(this,t,...a);
    if(g&&t&&t.startsWith('webgl')&&!g.__w){
      g.__w=1;let fb=null;
      const bf=g.bindFramebuffer.bind(g);g.bindFramebuffer=(tg,f)=>{if(tg===g.FRAMEBUFFER||tg===g.DRAW_FRAMEBUFFER)fb=f;return bf(tg,f)};
      const tri=(m,c,n=1)=>m===4?c/3*n:(m===5||m===6)?Math.max(0,c-2)*n:0;
      const rec=(m,c,n)=>{const b=fb?C.off:C.main;b.draws++;b.tris+=tri(m,c,n)};
      for(const [name,fn] of [
        ['drawElements',(m,c)=>rec(m,c,1)],['drawArrays',(m,f,c)=>rec(m,c,1)],
        ['drawElementsInstanced',(m,c,t2,o,n)=>rec(m,c,n)],['drawArraysInstanced',(m,f,c,n)=>rec(m,c,n)],
        ['drawRangeElements',(m,s0,e,c)=>rec(m,c,1)]]){
        const o=g[name].bind(g);g[name]=(...r)=>{fn(...r);return o(...r)}}
      const bd=g.bufferData.bind(g);g.bufferData=(t2,d,...r)=>{C.bufCalls++;C.bufBytes+=typeof d==='number'?d:d.byteLength;return bd(t2,d,...r)};
      const bs=g.bufferSubData.bind(g);g.bufferSubData=(t2,o,d,...r)=>{C.bufCalls++;C.bufBytes+=d.byteLength;return bs(t2,o,d,...r)};
      for(const name of ['texImage2D','texSubImage2D']){
        const o=g[name].bind(g);g[name]=(...r)=>{C.texCalls++;
          const last=r[r.length-1];let w,h;
          if(name==='texImage2D'){if(r.length>=9){w=r[3];h=r[4]}else{w=last.width||last.videoWidth;h=last.height||last.videoHeight}}
          else{if(r.length>=9){w=r[4];h=r[5]}else{w=last.width;h=last.height}}
          C.texBytes+=(w||0)*(h||0)*4;return o(...r)}}
      const ub=g.uniformMatrix4fv?1:0;
    }
    return g;
  };
};
async function open(file,{label='',mobileUA=true}={}){
  let html=fs.readFileSync(file,'utf8');html=patch(html);
  const b=await chromium.launch({executablePath:'/usr/bin/google-chrome',args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--js-flags=--expose-gc','--enable-precise-memory-info']});
  const ctx=await b.newContext(process.env.DESKTOP?{viewport:{width:800,height:360}}:{viewport:{width:800,height:360},deviceScaleFactor:2,hasTouch:true,isMobile:true,userAgent:'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 Chrome/131 Mobile Safari/537.36'});
  const p=await ctx.newPage();p.on('pageerror',e=>console.log('PAGEERR',e.message));
  p.on('console',m=>{if(m.type()==='error')console.log('CONSOLE',m.text().slice(0,200))});
  await p.addInitScript(init);
  await p.route('**/*',r=>r.request().url()==='http://blaze-qa.local/'?r.fulfill({status:200,contentType:'text/html',body:html}):r.abort());
  await p.goto('http://blaze-qa.local/#qa');
  await p.waitForFunction(()=>window.__dbg&&document.getElementById('loading').hidden,null,{timeout:240000});
  const pump=(n=1,ms=1000/30)=>p.evaluate(([n,ms])=>{for(let i=0;i<n;i++){window.__qaStamp+=ms;const cb=window.__qaRAF.splice(0);for(const j of cb)if(!j.cancelled)j.cb(window.__qaStamp)}},[n,ms]);
  return {b,ctx,p,pump,html};
}
module.exports={open,patch,probe};
