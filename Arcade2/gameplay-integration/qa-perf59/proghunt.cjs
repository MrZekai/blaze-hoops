const {open}=require('./harness.cjs');const fs=require('fs');
const src=fs.readFileSync(__dirname+'/measure.cjs','utf8');const script=src.match(/const script=`([\s\S]*?)`;/)[1];
(async()=>{
 const {b,p,pump}=await open(process.argv[2]);await p.evaluate(script);
 const base=await p.evaluate(()=>__dbg.renderer.info.programs.length);
 await pump(5);const home=await p.evaluate(()=>__dbg.renderer.info.programs.length);
 await p.dispatchEvent('#quick','click');await pump(3);await p.waitForFunction(()=>__dbg.mode==='play',null,{timeout:60000});
 const r=await p.evaluate(async()=>{
  const R=__dbg.renderer,rows=[];let last=R.info.programs.length;const start=last;
  for(let f=0;f<900;f++){window.__feed(f%300);window.__qaStamp+=1000/30;const a=performance.now();for(const j of window.__qaRAF.splice(0))if(!j.cancelled)j.cb(window.__qaStamp);const dt=performance.now()-a;
   const n=R.info.programs.length;if(n>last){rows.push({frame:f,programsNow:n,newPrograms:n-last,ms:+dt.toFixed(1),names:R.info.programs.slice(last).map(x=>x.name+':'+x.cacheKey.slice(0,40))});last=n}}
  return {start,rows}});
 console.log('programs at boot',base,'after home frames',home,JSON.stringify(r,null,0));await b.close();
})();
