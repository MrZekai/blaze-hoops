const {chromium}=(()=>{for(const n of [process.env.PLAYWRIGHT_MODULE,'/opt/npm-tools/node_modules/playwright','playwright'].filter(Boolean)){try{return require(n)}catch{}}throw Error('Install playwright or set PLAYWRIGHT_MODULE')})();const fs=require('fs');
const h=require('./harness.cjs');
(async()=>{
 const file=process.argv[2];
 for(const mode of ['auto','performance','quality']){
  const html=h.patch(fs.readFileSync(file,'utf8'));
  const b=await chromium.launch({executablePath:'/usr/bin/google-chrome',args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
  const ctx=await b.newContext({viewport:{width:800,height:360},deviceScaleFactor:2,hasTouch:true,isMobile:true,userAgent:'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 Chrome/131 Mobile Safari/537.36'});
  const p=await ctx.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));
  await p.addInitScript(([m])=>{localStorage.setItem('blaze.graphics.v1',m)},[mode]);
  await p.addInitScript(()=>{window.__qaRAF=[];window.__qaStamp=0;window.requestAnimationFrame=cb=>{const j={cb};window.__qaRAF.push(j);return j}});
  await p.route('**/*',r=>r.request().url()==='http://blaze-qa.local/'?r.fulfill({status:200,contentType:'text/html',body:html}):r.abort());
  await p.goto('http://blaze-qa.local/#qa');await p.waitForFunction(()=>window.__dbg&&document.getElementById('loading').hidden,null,{timeout:240000});
  const pump=n=>p.evaluate(n=>{for(let i=0;i<n;i++){window.__qaStamp+=33.3;for(const j of window.__qaRAF.splice(0))j.cb(window.__qaStamp)}},n);
  await pump(3);await p.dispatchEvent('#quick','click');await pump(3);await p.waitForFunction(()=>__dbg.mode==='play');await pump(20);
  const r=await p.evaluate(()=>{const c=document.querySelector('canvas');return {canvas:c.width+'x'+c.height,calls:__dbg.renderer.info.render.calls,tris:__dbg.renderer.info.render.triangles,pr:__dbg.renderer.getPixelRatio().toFixed(3)}});
  console.log(mode,JSON.stringify(r),'errors',errs.length);await b.close();
 }
})();
