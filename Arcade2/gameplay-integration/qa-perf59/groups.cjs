// node groups.cjs attrib.json  -> markdown breakdown table
const r=require(require('path').resolve(process.argv[2]));
const g={};const add=(k,x,f)=>{const a=g[k]||(g[k]={d:0,t:0,rd:0,rt:0,objs:0});a.d+=x.draws;a.t+=x.tris;a.rd+=x.rdraws;a.rt+=x.rtris;a.objs++};
for(const x of r.recs.filter(x=>x.n&&x.path)){
 const p=x.path.split('.');let k;
 if(p[0]==='0'){
  const i=+p[1];
  if(i<=3||i>=4&&i<=7)k='Hoop assembly + net (east goal)';
  else if(i===8)k='Street furnishings: solid (benches/bins/poles/props)';
  else if(i===9)k='Street furnishings: ornament (fences/buildings/trees/lamps/signs)';
  else if(i===10)k='Light glows (sprites)';
  else if(i===11)k='Spectators (2 instanced draws)';
  else k='other 0.'+i;
 }else if(p[0]==='1')k='Sky dome';
 else if(p[0]==='5')k='Court floor';
 else if(p[0]==='6'){
  const pl=p[1];
  if(pl==='2')k='Ball (+ seams)';
  else if(pl==='3')k='Rebound marker';
  else if(pl==='4'||pl==='5')k='VFX';
  else{
   const q=p[2],who='Player '+(pl==='0'?'A (home)':'B (rival)');
   if(q==='0'&&p[3]==='0'&&p[4]==='0')k=who+': skinned body';
   else if(q==='0')k=who+': head/hair/headband (bone-attached, batched)';
   else if(q==='1')k=who+': jersey (CPU-rebuilt)';
   else if(q==='2')k=who+': shorts (CPU-rebuilt)';
   else if(q==='3')k=who+': waistband (CPU-rebuilt)';
   else if(q==='4'||q==='5')k=who+': socks (CPU-rebuilt)';
   else if(q==='6'||q==='7')k=who+': shoes (rigid)';
   else k=who+': shadow blobs';
  }
 }else k='other '+x.path;
 add(k,x);
}
const rows=Object.entries(g).sort((a,b)=>b[1].d-a[1].d);
let D=0,T=0,RD=0,RT=0;for(const [,v] of rows){D+=v.d;T+=v.t;RD+=v.rd;RT+=v.rt}
console.log('| Group | draws | triangles | % draws | % tris | reflection-pass draws (when it fires) |\n|---|---:|---:|---:|---:|---:|');
for(const [k,v] of rows)console.log(`| ${k} | ${v.d} | ${Math.round(v.t).toLocaleString('en')} | ${(100*v.d/D).toFixed(1)} | ${(100*v.t/T).toFixed(1)} | ${v.rd} |`);
console.log(`| **Total** | **${D}** | **${Math.round(T).toLocaleString('en')}** | | | ${RD} |`);
