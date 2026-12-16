// V5.9 tutorial end-to-end (standalone QA): REAL touch events through the first-career-match tutorial, Skip excluded. Usage: node Arcade2/gameplay-integration/qa-tutorial.cjs <built.html> <outdir> [WxH]
// End-to-end tutorial run on a built HTML with REAL touch events. Usage: node tutorial.cjs <built.html> <outdir> [WxH]
let chromium;for(const n of [process.env.PLAYWRIGHT_MODULE,'playwright','/opt/npm-tools/node_modules/playwright'].filter(Boolean)){try{({chromium}=require(n));break}catch{}}
const [file,out,size='915x412']=process.argv.slice(2),[W,H]=size.split('x').map(Number)
const UA='Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 Chrome/131 Mobile Safari/537.36'
;(async()=>{
 const b=await chromium.launch({executablePath:'/usr/bin/google-chrome',args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']})
 const ctx=await b.newContext({viewport:{width:W,height:H},deviceScaleFactor:1,hasTouch:true,isMobile:true,userAgent:UA})
 const p=await ctx.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message))
 await p.addInitScript(()=>{for(const C of [WebGL2RenderingContext,WebGLRenderingContext])for(const f of ['drawElements','drawArrays','drawElementsInstanced','drawArraysInstanced','drawRangeElements']){const o=C.prototype[f];if(o)C.prototype[f]=function(...a){return window.__noDraw?undefined:o.apply(this,a)}}})
 const log=(...a)=>console.log(...a)
 await p.goto('file://'+file+'#qa,tutorial');await p.waitForFunction(()=>document.getElementById('loading').hidden,null,{timeout:180000})
 const c=await ctx.newCDPSession(p)
 const send=(type,x,y)=>c.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x,y,id:1}]})
 const ctr=async id=>{const r=await p.locator(id).boundingBox();return {x:r.x+r.width/2,y:r.y+r.height/2}}
 const phase=()=>p.evaluate(()=>window.__qa.tutorial?.phase??null)
 const shot=async (name,wait=2500)=>{await p.evaluate(()=>{window.__qa.pause(true);window.__noDraw=false});await p.waitForTimeout(wait);await p.screenshot({path:out+'/'+name+'.jpg',type:'jpeg',quality:82});await p.evaluate(()=>{window.__noDraw=true;window.__qa.pause(false)})}
 const swipe=async(id,dx,dy,ms=120)=>{const o=await ctr(id);await send('touchStart',o.x,o.y);for(let k=1;k<=6;k++){await send('touchMove',o.x+dx*k/6,o.y+dy*k/6);await p.waitForTimeout(ms/6)}await send('touchEnd');await p.waitForTimeout(200)}
 const pref='tut_'+size+'_'
 await p.screenshot({path:out+'/'+pref+'0_home.jpg',type:'jpeg',quality:80})
 // first career match -> tutorial (flag unset)
 await p.tap('#continueCareer');await p.waitForFunction(()=>window.__qa.mode==='play'&&window.__qa.tutorial,null,{timeout:60000})
 await p.evaluate(()=>{window.__noDraw=true})
 log('phase after start:',await phase(),'| score hidden:',await p.evaluate(()=>document.getElementById('score').hidden),'| clock frozen start:',await p.evaluate(()=>window.__qa.game.state.elapsedMs))
 await shot(pref+'1_swipe')
 await p.waitForTimeout(4000);log('after 4 s idle, phase:',await phase(),'elapsedMs',await p.evaluate(()=>window.__qa.game.state.elapsedMs))
 await swipe('#cross',0,-0.01);log('tap (no travel) -> phase',await phase())
 await p.waitForTimeout(700)
 await swipe('#cross',-48,0,120);log('sideways swipe -> phase',await phase())
 await shot(pref+'2_stepback')
 await p.waitForTimeout(600)
 await swipe('#cross',0,48,120);log('back swipe -> phase',await phase())
 await shot(pref+'3_shoot')
 // hold shoot ~0.5 s then release
 const s=await ctr('#shot');await send('touchStart',s.x,s.y);await p.waitForTimeout(450)
 await shot(pref+'3b_meter')
 await send('touchEnd');await p.waitForTimeout(600);log('released shot -> phase',await phase())
 await p.waitForFunction(()=>{const g=window.__qa.game;return g&&g.state.possession!=='you'&&window.__qa.tutorial?.phase==='block'},null,{timeout:20000}).catch(()=>{})
 await p.waitForTimeout(500)
 await shot(pref+'4_block_wait')
 // wait for the rival to rise, then tap Block
 await p.waitForFunction(()=>{const g=window.__qa.game,c=g.players[1];return c.act&&c.act.kind==='shot'&&!c.act.released},null,{timeout:30000,polling:15})
 const bo=await ctr('#shot');await send('touchStart',bo.x,bo.y);await send('touchEnd')
 await p.waitForTimeout(400);log('block during rise -> phase',await phase())
 await shot(pref+'5_ready',500)
 await p.waitForFunction(()=>window.__qa.tutorial===null,null,{timeout:20000})
 await p.waitForTimeout(500)
 const st=await p.evaluate(()=>({mode:window.__qa.mode,tut:!!window.__qa.tutorial,scores:window.__qa.game.state.scores,remaining:window.__qa.game.state.remainingMs,isTut:window.__qa.game.tutorial,flag:localStorage.getItem('blaze.tutorial.v1'),scoreHidden:document.getElementById('score').hidden}))
 log('after READY -> real match:',JSON.stringify(st))
 await shot(pref+'6_real_match')
 // gesture counters in the match log
 await p.tap('#pause');await p.waitForTimeout(800)
 const rep=await p.evaluate(()=>localStorage.getItem('blaze.v52.lastTest')||'');log((rep.split('\n').find(l=>l.startsWith('Gestures'))||'(no Gestures line)'))
 log('errors',JSON.stringify(errs));await b.close()
})()
