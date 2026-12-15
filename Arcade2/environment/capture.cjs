// Dev-only visual acceptance. Use a local Playwright and its Chromium build.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright')
const fs=require('node:fs'),path=require('node:path')
const {pathToFileURL}=require('node:url')
const target=process.argv[2]||'Blaze_Hoops_Worlds.html'
const out=process.argv[3]||'evidence'
const movie=process.argv.includes('--movie')
const list=['Brooklyn_Underground','Sunset_Coast','Neon_District','Skyline_Rooftop']
fs.mkdirSync(out,{recursive:true})
;(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROMIUM_BIN||undefined,headless:true,args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']})
 const errors=[]
 const p=await b.newPage({viewport:movie?{width:960,height:504}:{width:800,height:432},deviceScaleFactor:movie?1:2,isMobile:true,hasTouch:true})
 p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,512))})
 p.on('pageerror',e=>errors.push(e.message))
 try{
  const log=[]
  await p.goto(pathToFileURL(path.resolve(target)).href+'?test=1')
  await p.waitForFunction(()=>window.done,null,{timeout:70000})
  const snap=async s=>p.evaluate(s=>window.capture(s),s)
  for(let id=0;id<4;id++){
   if(movie){
    const count=72
    for(let i=0;i<count;i++){
     let n=count*id+i,file=path.join(out,String(n).padStart(4,'0')+'.jpg')
     if(fs.existsSync(file))continue
     const jpg=await p.evaluate(async([id,i])=>{
      const first=i<28,f=first?i/27:(i-28)/43
      const ease=f*f*(3-2*f)
      const yaw=first?-.12+.27*ease:[.21,-.51,-.82,.81][id]+[.66,.68,.85,-.68][id]*ease
      await window.capture(String(id)+(first?'0':'1')+'_'+yaw)
      return document.querySelector('canvas').toDataURL('image/jpeg',.934).split(',')[1]
     },[id,i])
     if(errors.length)throw Error(errors[0])
     fs.writeFileSync(file,Buffer.from(jpg,'base64'))
     if(i%18===0)console.log(n,list[id],new Date().toISOString())
    }
    continue
   }
   const record=await snap(id+'0')
   await p.screenshot({path:path.join(out,list[id]+'.png')})
   await snap(id+'1_'+[.48,-.41,-.66,.57][id]+'_bare')
   await p.screenshot({path:path.join(out,list[id]+'_Orbit.png')})
   if(id===0){
    await snap('02')
    await p.screenshot({path:path.join(out,'Rim.png')})
    await snap('03')
    await p.screenshot({path:path.join(out,'Overhead.png')})
   }
   await snap(id+'0_0_west')
   const physics=await p.evaluate(()=>{
     const l=window.lab,e=l.env()
     let ports=e.ports(),h=e.h
     const start=h[1].angle
     l.load();l.step(24);let angle=h[1].angle;l.step(144)
     let end=h[1].angle
     l.startShot();l.step(270)
     let s=l.shot()
     return {ports,start,angle,end,events:s.events.map(x=>x.type),limits:s.solverLimits,errors:l.renderer.getContext().getError()}
   })
   log.push({name:list[id],...record,...physics})
   console.log(list[id],record.triangles,physics.events,physics.angle,physics.end)
  }
  if(errors.length)throw Error(errors.join(' '))
  if(!movie)fs.writeFileSync(path.join(out,'observations.json'),JSON.stringify({browser:b.version(),device:'Chromium emulated 800 x 432 CSS / DPR 2, SwiftShader WebGL 2',data:log,errors},null,2))
 }finally{await b.close()}
})().catch(e=>{console.error(e.message);process.exitCode=1})

