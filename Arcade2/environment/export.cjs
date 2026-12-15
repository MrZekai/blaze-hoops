// Portable interchange snapshots for art review. Runtime uses live Three meshes.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright')
const fs=require('node:fs'),path=require('node:path')
const {pathToFileURL}=require('node:url')
const output=process.argv[3]||'worlds'
fs.mkdirSync(output,{recursive:true})
const exporter='data:text/javascript;base64,'+fs.readFileSync(path.join(__dirname,'vendor','GLTFExporter.js')).toString('base64')
;(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROMIUM_BIN||undefined,headless:true,args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']})
 try{
  const p=await b.newPage({viewport:{width:720,height:384}})
  const url=pathToFileURL(path.resolve(process.argv[2]||'Blaze_Hoops_Worlds.html')).href+'?test=1'
  await p.goto(url);await p.waitForFunction(()=>window.done,null,{timeout:60000})
  let file=''
  await p.exposeFunction('savePart',s=>fs.appendFileSync(file,Buffer.from(s,'base64')))
  for(let id=0;id<4;id++){
   let title=['Brooklyn_Underground','Sunset_Coast','Neon_District','Skyline_Rooftop'][id]
   file=path.join(output,title+'.glb')
   fs.writeFileSync(file,Buffer.alloc(0))
   const result=await p.evaluate(async([id,exporter])=>{
     const {GLTFExporter}=await import(exporter)
     const {GLTFLoader}=await import('loader')
     const T=await import('three')
     await capture(id+'0_0_bare')
     const e=lab.env(),scene=e.scene.clone(false)
     scene.name=e.c.name;scene.background=null;scene.fog=null
     scene.userData={ports:e.ports(),bounds:e.bounds,units:'metres',notice:'Static inspection model. Use the live loader for physics and camera.'}
     for(const g of e.goals){
      g.ring.name='Rim_'+g.h.id;g.strings.name='Net_'+g.h.id;g.support.name='Support_'+g.h.id;g.clips.name='Hooks_'+g.h.id
     }
     for(const obj of e.scene.children){
       if(obj.isLight||obj.name==='Framing samples')continue
       const m=obj.clone(true)
       if(m.isMesh&&m.material.depthWrite===false){m.name='Distance panorama';m.position.set(0,1.4,0)}
       else if(m.isMesh)m.name='Painted court'
       scene.add(m)
     }
     let remove=[]
     scene.traverse(o=>{
       if(o.isSprite||(o.isInstancedMesh&&o.count===0))remove.push(o)
       if(!o.isMesh)return
       const m=o.material
       if(m.map&&!m.transparent&&!m.alphaTest)m.map.userData.mimeType='image/jpeg'
       if(m.normalMap)m.normalMap.userData.mimeType='image/jpeg'
     })
     remove.forEach(s=>s.removeFromParent())
     // Shared mesh instances use EXT_mesh_gpu_instancing. No shader code embedded.
     scene.updateMatrixWorld(true)
     const buffer=await new GLTFExporter().parseAsync(scene,{binary:true,onlyVisible:true,maxTextureSize:2560})
     const doc=JSON.parse(new TextDecoder().decode(new Uint8Array(buffer,20,new DataView(buffer).getUint32(12,true))))
     for(let k of doc.nodes.filter(o=>o.extensions?.EXT_mesh_gpu_instancing)){
       for(let v of Object.values(k.extensions.EXT_mesh_gpu_instancing.attributes)){
        if(!doc.accessors[v])throw Error('Missing accessor in '+JSON.stringify(k))
       }
     }
     const check=await new GLTFLoader().parseAsync(buffer,'')
     let nodes=0,meshes=0
     check.scene.traverse(o=>{nodes++;if(o.isMesh)meshes++})
     if(!check.scene.getObjectByName('Rim_east')||!check.scene.getObjectByName('Rim_west'))throw Error('Missing rim in GLB')
     const data=new Uint8Array(buffer)
     for(let i=0;i<data.length;i+=245760){
       let s=''
       for(let j=i;j<Math.min(i+245760,data.length);j+=8192)s+=String.fromCharCode(...data.subarray(j,Math.min(j+8192,data.length)))
       await window.savePart(btoa(s))
     }
     return {bytes:data.length,nodes,meshes}
   },[id,exporter])
   console.log(title,result)
   if(fs.statSync(file).size!==result.bytes)throw Error('GLB transfer failed')
  }
 }finally{await b.close()}
})().catch(e=>{console.error(e.message.slice(0,800));process.exitCode=1})

