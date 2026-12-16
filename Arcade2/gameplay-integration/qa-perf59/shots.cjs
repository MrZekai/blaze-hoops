// node shots.cjs <html> <prefix>  -> 4 fixed-state screenshots (+ cloth hashes at each state) at identical simulation state
const {open}=require('./harness.cjs');const fs=require('fs');
const hashFn=`
 window.__hash=()=>{
  const sc=__dbg.scene.scene,moving=sc.children.find(c=>{let f=false;if(c.type==='Group')c.traverse(o=>{if(o.isSkinnedMesh)f=true});return f});
  let h1=0x811c9dc5,h2=0;const out={};
  const mix=(arr,tag)=>{const u=new Uint32Array(arr.buffer,arr.byteOffset,arr.length);let h=0x811c9dc5;for(let i=0;i<u.length;i++){h^=u[i];h=Math.imul(h,16777619)}out[tag]=(h>>>0).toString(16)};
  for(let pl=0;pl<2;pl++){const root=moving.children[pl];
   for(let q=1;q<=5;q++){const m=root.children[q];if(!m||!m.geometry)continue;mix(m.geometry.attributes.position.array,'p'+pl+'q'+q+'pos');mix(m.geometry.attributes.normal.array,'p'+pl+'q'+q+'nrm')}}
  return out};`;
(async()=>{
 const [file,prefix]=process.argv.slice(2);
 const {b,p,pump}=await open(file);await p.evaluate(hashFn);
 const shot=async name=>{await p.screenshot({path:prefix+'_'+name+'.png'});}
 const hashes={};
 // 1 home screen (menu draws at 12 fps; pump 36 frames of 1/30 s)
 await pump(36);await shot('home');hashes.home=await p.evaluate(()=>__hash());
 // 2 match idle
 await p.tap('#quick');await pump(3);await p.waitForFunction(()=>__dbg.mode==='play',null,{timeout:60000});
 await pump(90);await shot('idle');hashes.idle=await p.evaluate(()=>__hash());
 // 4 defender close-up (camera override after the normal tracking, same sim state)
 await p.evaluate(()=>{window.__cu=(cam,g)=>{const d=g.players[1],a=g.players[0];
   const dx=d.x-a.x,dz=d.z-a.z,l=Math.hypot(dx,dz)||1;
   cam.position.set(d.x-dz/l*1.9-dx/l*.6,1.25,d.z+dx/l*1.9-dz/l*.6);cam.lookAt(d.x,1.0,d.z);cam.fov=45;cam.updateProjectionMatrix();cam.updateMatrixWorld()}});
 await pump(2);await shot('defender');hashes.defender=await p.evaluate(()=>__hash());
 await p.evaluate(()=>{window.__cu=null});
 // 3 mid-dunk: teleport the human next to the rim with the ball, press finish, advance a fixed number of frames
 const info=await p.evaluate(()=>{const g=__dbg.game,a=g.players[0];const hx=g.owner.dir*8;
   __qa.set(gm=>{const A=gm.players[0];A.x=hx-gm.owner.dir*1.0;A.z=.2;A.vx=3*gm.owner.dir;A.vz=0;A.fx=gm.owner.dir;A.fz=0;A.jump=0});
   const ok=g.press('finish');return {ok,kind:a.act?.kind,style:a.act?.style}});
 const trace=[];
 for(let i=0;i<40;i++){await pump(1);const s=await p.evaluate(()=>{const a=__dbg.game.players[0];return [a.act?.kind,a.act?.t&&+a.act.t.toFixed(3),+a.jump.toFixed(2)]});trace.push(s);if(i===9){await shot('dunk');hashes.dunk=await p.evaluate(()=>__hash());hashes.dunkState=s}}
 hashes.trace=trace.slice(0,14);
 fs.writeFileSync(prefix+'_hashes.json',JSON.stringify(hashes,null,1));
 console.log('dunk state',JSON.stringify(hashes.dunkState),'info',JSON.stringify(info));
 await b.close();
})();
