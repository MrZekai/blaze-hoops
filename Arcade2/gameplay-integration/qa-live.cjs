// Standalone QA only. Run at repository root.
// node Arcade2/gameplay-integration/qa-live.cjs ../outputs/Blaze_Hoops_Brooklyn.html
const fs = require('fs');
const path = require('path');
function playwright() {
  for (const name of [process.env.PLAYWRIGHT_MODULE, 'playwright', 'playwright-core'].filter(Boolean)) {
    try { return require(name); } catch {}
  }
  throw Error('Install playwright or set PLAYWRIGHT_MODULE');
}
const instrumentation = String.raw`
;(() => {
  let observed, stats, lastActor, actionCounts;
  const keyboard = (code, down) => {
    if (keys.has(code) === down) return;
    dispatchEvent(new KeyboardEvent(down?'keydown':'keyup', {code, bubbles:true, cancelable:true}));
    actionCounts[code+(down?'Down':'Up')] = (actionCounts[code+(down?'Down':'Up')]||0)+1;
  };
  const sample = () => {
    const poses=actors.players.map(a=>a.root.position.toArray());
    if(lastActor && poses.some((p,i)=>p.some((v,j)=>Math.abs(v-lastActor[i][j])>.001)))stats.actorMovedFrames++;
    lastActor=poses;
    stats.renderedFrames++;
    stats.drawCalls=renderer.info.render.calls;
    stats.triangles=renderer.info.render.triangles;
    stats.camera=camera.cam.position.toArray();
    stats.scoreboard=[$('homePts').textContent,$('cpuPts').textContent].map(Number);
    stats.actorPosesMatch=poses.every((p,i)=>Math.abs(p[0]-game.players[i].x)<1e-6&&Math.abs(p[2]-game.players[i].z)<1e-6);
  };
  window.__liveQA={
    get mode(){return mode},
    pump(){
      window.__qaStamp+=1000/60;
      const callbacks=window.__qaRAF.splice(0);
      for(const item of callbacks)if(!item.cancelled)item.cb(window.__qaStamp);
      if(observed===game && stats)sample();
      return mode;
    },
    observe(){
      observed=game;lastActor=null;actionCounts={};
      stats={difficulty:spec.difficulty,physicalScores:0,scoreChanges:0,pairedScores:0,
        releases:0,misses:0,renderedFrames:0,actorMovedFrames:0,pending:[],errors:[]};
      const original=game.emit;
      game.emit=e=>{
        if(e.type==='Release')stats.releases++;
        if(e.type==='Miss')stats.misses++;
        if(e.type==='Score'){stats.physicalScores++;stats.pending.push(e.shotId)}
        if(e.type==='scoreChanged'){
          stats.scoreChanges++;
          if(stats.pending.length) {stats.pending.shift();stats.pairedScores++}
          else stats.errors.push('scoreChanged without physical Score');
        }
        original(e);
      };
      return {players:game.state.players,difficulty:spec.difficulty};
    },
    batch(count){
      for(let i=0;i<count && mode==='play' && !(game.done&&game.dead===0);i++){
        const a=game.players[0],d=game.players[1],b=game.ball.p;
        let cmd={x:0,z:0};
        if(!game.dead&&!game.done){
          if(a.act?.kind==='shot'&&!a.act.released){
            if(a.act.t>=.52)keyboard('Space',false);
          }else{
            keyboard('Space',false);keyboard('KeyX',false);keyboard('KeyC',false);
            let tx,tz;
            if(game.shot){
              tx=b[0];tz=b[2];
              if(game.shot.loose && Math.hypot(a.x-tx,a.z-tz)<1.15 && !a.act)keyboard('Space',true);
            }else if(game.owner===a){
              const distance=hoopDistance(a),separation=Math.hypot(a.x-d.x,a.z-d.z);
              if(!a.act&&distance<2.1)keyboard('KeyX',true);
              else if(!a.act&&distance<5.4&&separation>1.35)keyboard('Space',true);
              else if(!a.act&&separation<1.05)keyboard('KeyC',true);
              tx=7.6;tz=distance>3.2?-2.25:0;
            }else{
              tx=d.x-.65;tz=d.z;
              if(!a.act&&Math.hypot(a.x-d.x,a.z-d.z)<1.05)keyboard('KeyC',true);
              if(d.act?.gather&&!a.act&&Math.hypot(a.x-d.x,a.z-d.z)<1.8)keyboard('Space',true);
            }
            if(tx!==undefined){const dx=tx-a.x,dz=tz-a.z,l=Math.max(1,Math.hypot(dx,dz));cmd={x:dx/l,z:dz/l}}
          }
        }
        game.step(cmd);
      }
      return {done:game.done,dead:game.dead,elapsedMs:game.state.elapsedMs,mode};
    },
    report(){
      const r=game.match.result(),p=career.profile.state;
      const receipt=p.receipts.find(x=>x.kind==='match'&&x.id===r.matchId);
      return {...stats,pending:stats.pending.length,actions:actionCounts,
        matchEnd:{winner:r.winner,reason:r.finishReason,elapsedMs:r.elapsedMs,scores:r.scores},
        shots:r.players.map((id,i)=>({id,hits:r.hits[i],attempts:r.attempts[i]})),
        nets:scene.goals.map(g=>({contacts:g.net.events.length,peakDisplacement:g.net.peakDisplacement})),
        resultMode:mode,summary:$('panel').innerText,persisted:!!receipt,
        persistedResultMatches:!!receipt&&JSON.stringify(receipt.data.result)===JSON.stringify(r),
        profile:{wins:p.stats.wins,losses:p.stats.losses,coins:p.blazeCoins},
        webglLost:renderer.getContext().isContextLost()};
    }
  };
})();
`;

(async () => {
  const filename=path.resolve(process.argv[2]||'../outputs/Blaze_Hoops_Brooklyn.html');
  let html=fs.readFileSync(filename,'utf8');
  const pattern=/<script\s+type=["']importmap["']\s*>([\s\S]*?)<\/script>/;
  const match=html.match(pattern);
  if(!match)throw Error('Built HTML has no import map');
  const map=JSON.parse(match[1]),url=map.imports['game/main.mjs'];
  if(!url?.startsWith('data:text/javascript;base64,'))throw Error('Expected bundled game/main.mjs');
  const main=Buffer.from(url.split(',')[1],'base64').toString('utf8');
  map.imports['game/main.mjs']='data:text/javascript;base64,'+Buffer.from(main+'\n'+instrumentation).toString('base64');
  html=html.replace(pattern,()=>'<script type="importmap">'+JSON.stringify(map)+'</script>');
  const {chromium}=playwright();
  const executablePath=process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE||process.env.CHROMIUM_PATH;
  const browser=await chromium.launch({executablePath,headless:true,
    args:['--enable-unsafe-swiftshader','--use-angle=swiftshader','--no-sandbox']});
  const output={source:path.basename(filename),sha256:require('crypto').createHash('sha256').update(fs.readFileSync(filename)).digest('hex'),renderer:'Chromium / SwiftShader / fixed-step input',matches:[],errors:[]};
  try{
    const page=await browser.newPage({viewport:{width:640,height:360},deviceScaleFactor:1});
    page.setDefaultTimeout(60000);
    page.on('pageerror',e=>output.errors.push(e.message));
    page.on('console',e=>{if(e.type()==='error')output.errors.push(e.text().slice(0,300))});
    await page.route('**/*',route=>route.request().url()==='http://blaze-qa.local/'
      ?route.fulfill({status:200,contentType:'text/html',body:html}):route.abort());
    await page.addInitScript(()=>{
      window.__qaRAF=[];window.__qaStamp=0;
      Object.defineProperty(performance,'now',{value:()=>window.__qaStamp});
      window.requestAnimationFrame=cb=>{const job={cb};window.__qaRAF.push(job);return job};
      window.cancelAnimationFrame=job=>{if(job)job.cancelled=true};
      let seed=61215;
      Math.random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296};
      let tick=0;Date.now=()=>Date.UTC(2026,11,15,12)+tick++;
    });
    await page.goto('http://blaze-qa.local/');
    await page.waitForFunction(()=>window.__liveQA?.mode==='home');
    for(const difficulty of ['Easy','Medium','Hard']){
      await page.locator('#difficulty button').filter({hasText:new RegExp('^'+difficulty+'$')}).click();
      await page.locator('#quick').click();
      for(let i=0;i<5;i++)await page.evaluate(()=>window.__liveQA.pump());
      await page.waitForFunction(()=>window.__liveQA.mode==='play');
      await page.evaluate(()=>window.__liveQA.observe());
      let status;
      for(let batch=0;batch<36;batch++){
        status=await page.evaluate(()=>window.__liveQA.batch(2400));
        await page.evaluate(()=>window.__liveQA.pump());
        if(status.done&&status.dead===0)break;
      }
      if(!status?.done)throw Error(difficulty+' did not finish within 720 simulated seconds');
      // The normal frame calls hud(), draws actors/camera/scene, then finish().
      for(let i=0;i<2;i++)await page.evaluate(()=>window.__liveQA.pump());
      const report=await page.evaluate(()=>window.__liveQA.report());
      output.matches.push(report);
      if(!report.persisted||!report.persistedResultMatches||report.resultMode!=='result')output.errors.push(difficulty+': summary/receipt missing');
      if(report.physicalScores!==report.scoreChanges||report.scoreChanges!==report.pairedScores||report.pending)output.errors.push(difficulty+': sensor/scoring mismatch');
      if(!report.actorMovedFrames||!report.actorPosesMatch||!report.drawCalls||report.webglLost)output.errors.push(difficulty+': render/movement failure');
      if(report.scoreboard.some((n,i)=>n!==report.matchEnd.scores[i]))output.errors.push(difficulty+': scoreboard mismatch');
      output.errors.push(...report.errors);
      await page.locator('#return').click();
    }
    output.ok=output.matches.length===3&&output.errors.length===0;
    console.log(JSON.stringify(output,null,2));
    if(!output.ok)process.exitCode=1;
  }finally{await browser.close()}
})().catch(error=>{console.log(JSON.stringify({ok:false,error:error.message}));process.exitCode=1});
