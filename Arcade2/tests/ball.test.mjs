import assert from 'node:assert/strict';
import {Ball,ScoreSensor,hoop,shotVelocity,seeded,DT} from '../src/core/ball.mjs';
const h=hoop(5,0,1,'R'),other=hoop(-5,0,-1,'L');
function play(p,v,hoops=[h],duration=3){const b=new Ball(p,v,hoops);for(let t=0;t<duration;t+=DT)b.step();return b}
const dunk=play([5,3.24,0],[0,-5.7,0]);assert.equal(dunk.events.filter(e=>e.type==='Score').length,1);
const outside=play([5.5,3.24,0],[0,-5.7,0]);assert.equal(outside.events.filter(e=>e.type==='Score').length,0);
const ring=play([5.245,3.55,0],[0,-5,0]);assert(ring.events.some(e=>e.type==='Rim'));
const board=play([4.95,3.70,.5],[6,0,0]);assert(board.events.some(e=>e.type==='Board'));
const floor=play([0,2,0],[0,0,0]);assert(floor.events.some(e=>e.type==='Floor'));
const sensor=new ScoreSensor([h,other]);sensor.segment([5,2.7,0],[5,3.3,0],1);assert.equal(sensor.events.length,0);sensor.segment([5,3.3,0],[5,2.7,0],1);sensor.segment([5,3.3,0],[5,2.7,0],1);assert.equal(sensor.events.length,1);
const left=play([-5,3.24,0],[0,-5.7,0],[h,other]);assert.equal(left.events.find(e=>e.type==='Score').hoop,'L');
const rng=seeded(9012);const rows=[];let total=0,scores=0,rims=0,boards=0,duplicate=0;
for(const d of [4,7])for(const pressure of [0,.9])for(const error of [0,.5,-.5,1,-1]){
 let makes=0,r=0,b=0;for(let i=0;i<500;i++){const p=[5-d,2.35,(rng()-.5)*.8],vel=shotVelocity(p,h,{error,pressure,rng}),match=play(p,vel,[h],2.2);const n=match.events.filter(e=>e.type==='Score').length;makes+=n>0;r+=match.events.some(e=>e.type==='Rim');b+=match.events.some(e=>e.type==='Board');duplicate+=n>1;total++;}scores+=makes;rims+=r;boards+=b;rows.push({distance:d,pressure,error,makes,attempts:500,rim:r,board:b});}
assert.equal(duplicate,0);console.log(JSON.stringify({total,scores,rims,boards,duplicate,rows},null,2));
