import {chromium} from 'playwright';import fs from 'node:fs';
const browser=await chromium.launch({headless:true,args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--autoplay-policy=no-user-gesture-required']});const page=await browser.newPage({viewport:{width:1080,height:608}});const errors=[];page.on('pageerror',e=>errors.push(String(e)));
await page.goto('http://127.0.0.1:8080/Arcade2/g1r/evidence/Blaze_Hoops_G1R_Contact_Lab.html');await page.waitForFunction(()=>window.g1rLab);
const tests=[];for(const name of ['Clean shot','Power finish','From below','Side contact','Rim test']){await page.locator('[data-test="'+name+'"]').click();await page.waitForFunction(()=>window.g1rLab.state().time>2.5,{timeout:40000});tests.push(await page.evaluate(()=>window.g1rLab.state()))}
await page.locator('[data-test="Clean shot"]').click();await page.waitForFunction(()=>window.g1rLab.state().time>.8);await page.screenshot({path:'Arcade2/g1r/evidence/contact-lab.png'});
const audio=await page.evaluate(()=>!!window.g1rLab.audioStream()?.getAudioTracks().length);
fs.writeFileSync('Arcade2/g1r/evidence/browser-lab.json',JSON.stringify({tests,errors,audioTrackAvailable:audio},null,2));await browser.close();
if(errors.length||!audio||!tests[0].swish||!tests[1].swish||tests[2].swish||tests[3].swish)throw Error('Contact lab smoke failed');
