// Exercises the staged modules from an in-process local fixture with no network.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright')
const fs=require('node:fs'),path=require('node:path')
const {pathToFileURL}=require('node:url')
;(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROMIUM_BIN||undefined,headless:true,args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']})
 const errors=[]
 try{
   const p=await b.newPage({viewport:{width:852,height:393},isMobile:true,hasTouch:true})
   p.on('pageerror',e=>errors.push(e.message))
   p.on('console',e=>{if(e.type()==='error')errors.push(e.text().slice(0,200))})
   await p.route('https://env.invalid/**',async route=>{
    const f=path.basename(new URL(route.request().url()).pathname)
    if(!f)return route.fulfill({contentType:'text/html',body:'<!doctype html><meta name="viewport" content="width=device-width">'})
    if(!/^[a-z0-9_-]+\.mjs$/i.test(f))return route.abort()
    return route.fulfill({contentType:'text/javascript',path:path.resolve(process.argv[2],f)})
   })
   await p.goto('https://env.invalid/')
   const checks=await p.evaluate(async()=>{
    const api=await import('./binding.mjs')
    const renderer=new api.Three.WebGLRenderer({antialias:true})
    renderer.setSize(852,393)
    const result=[]
    for(let id=0;id<4;id++){
      const v=await api.createVenue(id,852/393,{crowd:true})
      let moments=[]
      for(let dir of [1,-1]){
        const b=v.release([dir*8,3.8,0],[0,-3,0],id*2+(dir<0))
        for(let i=0;i<130;i++)v.advance(b)
        let g=v.goals[dir>0?0:1],q=g.h
        const camera=v.follow.track([1.32,0,-1.23],[1.32+dir*2.15,0,-.4],b.p,dir)
        v.draw(renderer,camera,0,true)
        g.support.updateMatrixWorld(true)
        let target=g.support.children.find(o=>o.material?.transparent)
        const box=new api.Three.Box3().setFromObject(target),dev=Math.max(...box.min.toArray().map((a,i)=>Math.abs(a-g.b.lo[i])),...box.max.toArray().map((a,i)=>Math.abs(a-g.b.hi[i])))
        const offset=v.release([dir*8+.060,3.8,0],[0,-3,0],id*2+10)
        for(let i=0;i<130;i++)v.advance(offset)
        const scores=b.events.filter(x=>x.type==='Score').length
        const data={direction:dir,boardErrorMetres:dev,loopRadius:g.ring.geometry.parameters.radius,ropeAnchors:v.ports()[dir>0?0:1].anchors.length,
           topY:g.ring.position.y+g.ring.geometry.parameters.tube,scores,centerNet:b.events.some(x=>x.type==='NetContact'),offsetNet:offset.events.some(x=>x.type==='NetContact'),offsetScores:offset.events.filter(x=>x.type==='Score').length,solverLimits:b.solverLimits+offset.solverLimits,gl:renderer.getContext().getError()}
        if(dev>.00001||Math.abs(data.topY-3.05)>.00001||scores!==1||!data.offsetNet||data.offsetScores!==1||data.gl||data.solverLimits)throw Error(JSON.stringify(data))
        moments.push(data)
      }
      result.push({name:v.c.name,moments})
      v.dispose();renderer.renderLists.dispose()
    }
    renderer.dispose()
    return result
   })
   if(process.argv[3]){
    await p.unrouteAll()
    await p.goto(pathToFileURL(path.resolve(process.argv[3])).href)
    await p.waitForSelector('#load',{state:'hidden',timeout:60000})
    await p.locator('#turn').tap()
    await p.locator('#flex').tap()
    await p.waitForFunction(()=>document.getElementById('mode').textContent==='Rim')
    await p.locator('#drop').tap()
    await p.locator('#court').selectOption('2')
    await p.waitForSelector('#load',{state:'hidden',timeout:60000})
    await p.waitForFunction(()=>document.getElementById('mode').textContent==='Follow')
    await p.locator('#cast').tap()
    await p.locator('#hide').tap()
    await p.touchscreen.tap(420,211)
    if(!await p.locator('#ui').isVisible())throw Error('HUD restore failed')
   }
   if(errors.length)throw Error(errors.join(','))
   console.log(JSON.stringify({checks,errors},null,2))
 }finally{await b.close()}
})().catch(e=>{console.error(e.message.slice(0,850));process.exitCode=1})

