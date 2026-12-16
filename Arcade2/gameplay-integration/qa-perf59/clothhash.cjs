// node clothhash.cjs <html> <out.json>: per-frame combined FNV hash of all cloth position+normal buffers over the scripted 300-frame match
const {open}=require('./harness.cjs');const fs=require('fs');
const src=fs.readFileSync(__dirname+'/measure.cjs','utf8');const script=src.match(/const script=`([\s\S]*?)`;/)[1];
(async()=>{
 const [file,out]=process.argv.slice(2);
 const {b,p,pump}=await open(file);await p.evaluate(script);
 await pump(5);await p.dispatchEvent('#quick','click');await pump(3);await p.waitForFunction(()=>__dbg.mode==='play',null,{timeout:60000});await pump(90);
 const hs=await p.evaluate(async()=>{
  const sc=__dbg.scene.scene,moving=sc.children.find(c=>{let f=false;if(c.type==='Group')c.traverse(o=>{if(o.isSkinnedMesh)f=true});return f});
  const hash=()=>{let h=0x811c9dc5;for(let pl=0;pl<2;pl++){const root=moving.children[pl];for(let q=1;q<=5;q++){const m=root.children[q];for(const a of [m.geometry.attributes.position.array,m.geometry.attributes.normal.array]){const u=new Uint32Array(a.buffer,a.byteOffset,a.length);for(let i=0;i<u.length;i++){h^=u[i];h=Math.imul(h,16777619)}}}}return h>>>0};
  const simhash=()=>{let h=0x811c9dc5;const mixn=x=>{const f=new Float64Array([x]),u=new Uint32Array(f.buffer);for(const v of u){h^=v;h=Math.imul(h,16777619)}};
   const g=__dbg.game;for(const v of g.ball.p)mixn(v);for(const v of g.ball.v)mixn(v);for(const a of g.players){mixn(a.x);mixn(a.z);mixn(a.vx);mixn(a.vz);mixn(a.jump)}
   mixn(g.state.scores?g.state.scores[0]:0);
   for(const gl of __dbg.scene.goals)for(const n of gl.net.nodes){for(const v of n.p)mixn(v)}return h>>>0};
  const out=[];
  for(let f=0;f<300;f++){window.__feed(f);window.__qaStamp+=1000/30;for(const j of window.__qaRAF.splice(0))if(!j.cancelled)j.cb(window.__qaStamp);out.push([hash(),simhash()])}
  return out});
 fs.writeFileSync(out,JSON.stringify(hs));console.log('frames',hs.length,'clothUnique',new Set(hs.map(x=>x[0])).size,'simUnique',new Set(hs.map(x=>x[1])).size);await b.close();
})();
