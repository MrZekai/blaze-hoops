const {open}=require('./harness.cjs');
(async()=>{const {b,p}=await open(process.argv[2]);const r=await p.evaluate(()=>({firstDrawMs:+__dbg.stat.draw.toFixed(1),programs:__dbg.renderer.info.programs.length}));console.log(process.argv[2].split('/').pop(),JSON.stringify(r));await b.close()})();
