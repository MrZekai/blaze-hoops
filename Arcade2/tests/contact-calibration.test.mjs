import assert from 'node:assert/strict';
import {Dribble} from '../src/core/dribble.mjs';
import {Ball,BALL_RADIUS,DT} from '../src/core/ball.mjs';
const cases=[{name:'stationary',v:0,cross:0},{name:'moving',v:3,cross:0},{name:'crossover',v:1.5,cross:.60}];const rows=[];
for(const c of cases){const d=new Dribble();d.push([0,.98,0],[0,.98,c.cross],[c.v,0,0]);for(let i=1;i<=180&&d.phase!=='caught'&&d.phase!=='loose';i++)d.step(DT,[c.v*i*DT,.98,c.cross],[c.v,0,0]);assert.equal(d.phase,'caught');assert(d.events.some(e=>e.type==='Bounce'));const catchEvent=d.events.find(e=>e.type==='Catch');assert(catchEvent.gap<=.035);rows.push({name:c.name,events:d.events})}
const b=new Ball([0,1.8+BALL_RADIUS,0],[0,0,0],[]);let apex=0,hit=false;for(let i=0;i<300;i++){b.step(DT);if(b.events.some(e=>e.type==='Floor'))hit=true;if(hit)apex=Math.max(apex,b.p[1]-BALL_RADIUS)}assert(apex>=1.035&&apex<=1.085);console.log(JSON.stringify({firstReboundHeightM:apex,dribbles:rows},null,2));
