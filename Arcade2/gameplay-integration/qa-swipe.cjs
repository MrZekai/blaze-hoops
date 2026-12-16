// V5.9 swipe guard (standalone QA, needs headless Chrome + playwright). Exit code 1 when a drag that crosses the 22 px threshold ends as a plain tap.
//   python3 Arcade2/gameplay-integration/build.py /tmp/v59.html && node Arcade2/gameplay-integration/qa-swipe.cjs /tmp/v59.html
// Real touch (CDP Input.dispatchTouchEvent) at the Dribble button. For every trial it records the page-observed pointer timeline
// and what the game registered, so the result can be read against how fast the finger actually moved.
// Draw calls are no-ops after load (software GL would otherwise run at ~3 fps and distort timing). Usage: node swipe_probe.cjs <built.html>
let chromium;for(const n of [process.env.PLAYWRIGHT_MODULE,'playwright','/opt/npm-tools/node_modules/playwright'].filter(Boolean)){try{({chromium}=require(n));break}catch{}}
const file=require('path').resolve(process.argv[2]||'/tmp/v59.html')
;(async()=>{
 const b=await chromium.launch({executablePath:'/usr/bin/google-chrome',args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']})
 const ctx=await b.newContext({viewport:{width:740,height:360},deviceScaleFactor:1,hasTouch:true,isMobile:true,userAgent:'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 Chrome/131 Mobile Safari/537.36'})
 const p=await ctx.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message))
 await p.addInitScript(()=>{for(const C of [WebGL2RenderingContext,WebGLRenderingContext])for(const f of ['drawElements','drawArrays','drawElementsInstanced','drawArraysInstanced','drawRangeElements']){const o=C.prototype[f];if(o)C.prototype[f]=function(...a){return window.__noDraw?undefined:o.apply(this,a)}}})
 await p.goto('file://'+file+'#qa');await p.waitForFunction(()=>document.getElementById('loading').hidden,null,{timeout:180000})
 await p.tap('#quick');await p.waitForFunction(()=>window.__qa.mode==='play',null,{timeout:60000})
 await p.evaluate(()=>{window.__noDraw=true;window.__qa.pause(true);window.__log=[];window.__t0=0
  const el=document.getElementById('cross');let x0=0
  for(const t of ['pointerdown','pointermove','pointerup','pointercancel'])el.addEventListener(t,e=>{if(t==='pointerdown'){window.__t0=performance.now();x0=e.clientX}window.__log.push({t:Math.round(performance.now()-window.__t0),e:t,dx:Math.round(e.clientX-x0)})},true)
  const g=window.__qa.game;const p0=g.press.bind(g);g.press=(b,d)=>{window.__log.push({t:Math.round(performance.now()-window.__t0),e:'PRESS '+b+(d?' SWIPE':' TAP')});return p0(b,d)}
  const e0=g.emit;g.emit=e=>{if(e.type==='DribbleMove')window.__log.push({t:Math.round(performance.now()-window.__t0),e:'MOVE '+e.move});e0(e)}})
 const c=await ctx.newCDPSession(p)
 const r=await p.locator('#cross').boundingBox(),o={x:r.x+r.width/2,y:r.y+r.height/2}
 console.log('button',Math.round(r.width)+'x'+Math.round(r.height)+' css px; touch-action:',await p.evaluate(()=>getComputedStyle(document.getElementById('cross')).touchAction))
 const send=(type,x,y)=>c.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x,y,id:1}]})
 async function trial(dx,steps,gapMs,restMs){
  await p.evaluate(()=>{window.__log.length=0;const g=window.__qa.game;g.buffer=null;for(const q of g.players){q.cool=0;q.cross=0;q.act=null}})
  await send('touchStart',o.x,o.y);if(restMs)await p.waitForTimeout(restMs)
  for(let k=1;k<=steps;k++){await send('touchMove',o.x+dx*k/steps,o.y);if(gapMs)await p.waitForTimeout(gapMs)}
  await send('touchEnd');await p.waitForTimeout(300)
  const log=await p.evaluate(()=>window.__log)
  const at140=(()=>{let v=0;for(const l of log)if(l.e==='pointermove'&&l.t<=140)v=l.dx;return v})()
  const res=log.filter(l=>l.e.startsWith('PRESS')||l.e.startsWith('MOVE')).map(l=>l.e+'@'+l.t).join(' ')
  const end=log.find(l=>l.e==='pointerup');
  const first=log.find(l=>l.e==='pointermove'),crossed=log.some(l=>l.e==='pointermove'&&Math.abs(l.dx)>=22)
  return {dx,travelAt140:at140,span:end?end.t:null,res,crossed,startedEarly:!!first&&first.t<=140,tap:/PRESS cross TAP/.test(res)}
 }
 const rows=[]
 for(const [dx,steps,gap,rest] of [[45,2,0,0],[45,4,0,0],[45,6,10,0],[45,6,25,0],[45,6,45,0],[45,6,70,0],[45,6,45,120],[45,4,20,200],[60,6,25,0],[30,4,10,0],[30,6,35,0]]){
  for(let i=0;i<3;i++)rows.push(await trial(dx,steps,gap,rest))
 }
 let bad=0
 for(const r of rows){const fail=r.crossed&&r.startedEarly&&r.tap;if(fail)bad++;console.log((fail?'FAIL ':'ok   ')+'target '+r.dx+'px | travel by 140ms: '+r.travelAt140+'px | gesture lasted '+r.span+'ms | game: '+(r.res||'(nothing)'))}
 console.log(bad?bad+' drag(s) crossed 22 px and still ended as a tap':'every drag that crossed 22 px became a swipe')
 console.log('errors',JSON.stringify(errs));await b.close();process.exit(bad||errs.length?1:0)
})()
