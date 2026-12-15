import {chromium} from 'playwright';
import fs from 'node:fs';
const b=await chromium.launch({headless:true,args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const page=await b.newPage({viewport:{width:854,height:480},deviceScaleFactor:1});
page.on('pageerror',e=>console.error(e));await page.goto('http://127.0.0.1:8080/Arcade2/');await page.waitForFunction(()=>window.motionReady===true,{timeout:60000});
fs.mkdirSync('/tmp/blaze-frames',{recursive:true});fs.mkdirSync('Arcade2/evidence',{recursive:true});
const rows=[];for(let i=0;i<180;i++){const n=i<90?'Jumpshot':'OneHandDunk',t=(i%90)/30;const r=await page.evaluate(([n,t])=>window.motionFrame(n,t),[n,t]);rows.push(r);await page.screenshot({path:'/tmp/blaze-frames/'+String(i).padStart(3,'0')+'.png'});}
const model=await page.evaluate(()=>window.motionModel);fs.writeFileSync('Arcade2/evidence/motion.json',JSON.stringify({model,rows},null,2));await b.close();
