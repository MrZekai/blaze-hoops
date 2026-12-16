// Per-object draw/triangle attribution of the main pass (and the reflection pass separately) in a live match.
const {open}=require('./harness.cjs');const fs=require('fs');
(async()=>{
 const file=process.argv[2],outp=process.argv[3];
 const {b,p,pump}=await open(file);
 await pump(5);await p.tap('#quick');await pump(3);await p.waitForFunction(()=>__dbg.mode==='play',null,{timeout:60000});await pump(60);
 const res=await p.evaluate(async()=>{
  const {scene,renderer,actors}=__dbg,G=window.__gl,recs=new Map();
  const path=o=>{const a=[];while(o&&o!==scene.scene){const i=o.parent.children.indexOf(o);a.unshift(i);o=o.parent}return a.join('.')};
  scene.scene.traverse(o=>{
   const ob=o.onBeforeRender,oa=o.onAfterRender;let snap;
   o.onBeforeRender=function(...r){snap=[G.main.draws,G.main.tris,G.off.draws,G.off.tris];return ob.apply(this,r)};
   o.onAfterRender=function(...r){
    let k=recs.get(o);if(!k){k={path:path(o),type:o.type+(o.isInstancedMesh?'(inst'+o.count+')':'')+(o.isSkinnedMesh?'(skin)':''),name:o.name,
      mat:(Array.isArray(o.material)?'arr'+o.material.length:o.material?.type+(o.material?.transparent?'-T':'')),
      geoTris:o.geometry?(o.geometry.index?o.geometry.index.count/3:o.geometry.attributes.position.count/3):0,
      verts:o.geometry?.attributes?.position?.count,castShadow:o.castShadow,hasUserCull:o.frustumCulled,draws:0,tris:0,rdraws:0,rtris:0,n:0};recs.set(o,k)}
    k.draws+=G.main.draws-snap[0];k.tris+=G.main.tris-snap[1];k.rdraws+=G.off.draws-snap[2];k.rtris+=G.off.tris-snap[3];k.n++
    return oa.apply(this,r)};
  });
  // run a main-pass frame; also force a reflection pass once
  const t=__dbg.scene;
  for(let i=0;i<3;i++){window.__qaStamp+=100;const cb=window.__qaRAF.splice(0);for(const j of cb)j.cb(window.__qaStamp)}
  // count per-frame render submits for recs reset
  for(const k of recs.values()){k.draws=k.tris=k.rdraws=k.rtris=k.n=0}
  const g0=JSON.stringify(G);
  const before={m:{...G.main},o:{...G.off}};
  window.__qaStamp+=33.3;const cb=window.__qaRAF.splice(0);for(const j of cb)j.cb(window.__qaStamp)
  const info={...renderer.info.render};
  // forced reflection pass (what a camera move triggers): main + offscreen
  const m1={m:{...G.main},o:{...G.off}};for(const k of recs.values()){k.rdraws=k.rtris=0;k.d0=k.draws;k.t0=k.tris}
  const [rr,cam,tt]=window.__lastDraw;scene.draw(rr,cam,tt+5,true);
  const forced={mainDraws:G.main.draws-m1.m.draws,mainTris:G.main.tris-m1.m.tris,offDraws:G.off.draws-m1.o.draws,offTris:G.off.tris-m1.o.tris};
  for(const k of recs.values()){k.draws=k.d0??k.draws;k.tris=k.t0??k.tris}
  return {recs:[...recs.values()],info,forced,main:{d:G.main.draws-before.m.draws,t:G.main.tris-before.m.tris},off:{d:G.off.draws-before.o.draws,t:G.off.tris-before.o.tris}};
 });
 fs.writeFileSync(outp,JSON.stringify(res,null,1));
 console.log('forced reflection frame',JSON.stringify(res.forced));console.log('info',JSON.stringify(res.info),'gl main',JSON.stringify(res.main),'offscreen',JSON.stringify(res.off),'objects rendered',res.recs.filter(r=>r.n).length);
 await b.close();
})();
