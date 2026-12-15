import test from 'node:test';
import assert from 'node:assert/strict';
import {MatchManager,validateResult,memoryStorage} from '../gameplay-systems/index.mjs';
import {Duel,cpuCourt} from './duel.mjs';
import {CourtBrain,DefenseMemory,canCpuShoot,guardTarget} from './tactics.mjs';
import {loadControls,saveControls,stickVector} from './settings.mjs';
import {shotPoints,BALL_RADIUS} from '../g1r/world.mjs';
const match=()=>new MatchManager({matchId:'m',players:['P','A'],streetRules:true});
const send=(m,type,player,extra={})=>m.dispatch({type,player,...extra});
test('V3 offensive rebound resets exactly 8 seconds, not 12',()=>{const m=match();m.dispatch({type:'tick',dt:8000});send(m,'shotMissed','P');const r=send(m,'offensiveRebound','P');assert.equal(r.state.shotClockMs,8000);assert.equal(r.state.possession,'P');assert.equal(r.events[0].type,'offensiveRebound');assert.throws(()=>send(m,'offensiveRebound','P'))});
test('V3 defensive rebound changes possession, forbids shots until clear, replays',()=>{const m=match();send(m,'shotMissed','P');const r=send(m,'defensiveRebound','A');assert.equal(r.state.possession,'A');assert.equal(r.state.clearRequired,'A');assert.throws(()=>send(m,'shotMade','A',{points:2}));assert.throws(()=>send(m,'ballCleared','P'));send(m,'ballCleared','A');send(m,'shotMade','A',{points:1});m.dispatch({type:'tick',dt:180000});assert.deepEqual(validateResult(m.result()),m.result())});
test('V3 clear violation transfers possession and clears gate',()=>{const m=match();send(m,'shotMissed','P');send(m,'defensiveRebound','A');m.dispatch({type:'tick',dt:12000});assert.equal(m.state.possession,'P');assert.equal(m.state.clearRequired,null)});
test('V3 live adapter uses defended basket arc to clear, blocks charge and finish',()=>{const g=new Duel({matchId:'liveclear',players:['you','cpu'],firstPossession:'cpu',difficulty:'Medium'},cpuCourt(),{seed:44});g.players[1].brain=null;g.send({type:'shotMissed',player:'cpu'});const a=g.players[0];a.x=-7;a.z=0;g.turnover(a,'Rebound');assert.equal(g.state.clearRequired,'you');g.press('shot');g.press('finish');assert.equal(a.act,null);for(let i=0;i<120;i++)g.step();assert.equal(g.state.clearRequired,'you');for(let i=0;i<120*3&&g.state.clearRequired;i++)g.step({x:1,z:0});assert.equal(g.state.clearRequired,null);assert.equal(shotPoints([a.x,0,a.z],g.court.h[1]),3);assert.equal(shotPoints(g.ball.p,g.court.h[1],BALL_RADIUS),3)});
test('V3 live adapter offensive rebound event after a physical loose ball pickup',()=>{const g=new Duel({matchId:'liveboard',players:['you','cpu'],difficulty:'Medium'},cpuCourt(),{seed:11});g.players[1].brain=null;g.send({type:'tick',dt:3000});g.send({type:'shotMissed',player:'you'});const a=g.players[0];g.shot={id:99,a,loose:true,kind:'shot'};g.ball=g.court.release([a.x,.7,a.z],[0,0,0],99);g.fly();assert.equal(g.state.shotClockMs,8000);assert.equal(g.state.possession,'you');assert.equal(g.shot,null)});
test('V3 backcourt shots only in final two seconds',()=>{for(const t of [12000,3000,2001])assert.equal(canCpuShoot({backcourt:true,shotClockMs:t,remainingMs:180000}),false);assert.equal(canCpuShoot({backcourt:true,shotClockMs:2000,remainingMs:180000}),true);assert.equal(canCpuShoot({backcourt:true,shotClockMs:12000,remainingMs:1000}),true)});
test('V3 defense learns only completed positions, five repetitions Hard, none Easy',()=>{for(const l of ['Easy','Hard']){const m=new DefenseMemory(l);for(let i=0;i<4;i++){m.completed({move:'Drive',stopped:false});assert.equal(m.hint,null)}m.completed({move:'Drive',stopped:false});assert.equal(m.hint,l==='Hard'?'Drive':null)}});
test('V3 adaptive drive cut improves geometric interception margin and Easy unchanged',()=>{const attacker={x:2,z:0,dir:1,vx:3,vz:0},defender={x:3,z:0},plan={action:'Guard',mistaken:false,side:1};for(const l of ['Easy','Hard']){const m=new DefenseMemory(l),before=guardTarget({level:l,attacker,defender,plan,onFire:false,learned:m.hint});for(let i=0;i<5;i++)m.completed({move:'Drive',stopped:false});const after=guardTarget({level:l,attacker,defender,plan,onFire:false,learned:m.hint});if(l==='Hard')assert.ok(after.x>before.x);else assert.deepEqual(after,before)}});
test('V3 fire defense closes guard distance',()=>{const args={level:'Medium',attacker:{x:2,z:0,dir:1,vx:0,vz:0},defender:{x:3,z:0},plan:{action:'Guard',mistaken:false,side:1},learned:null};assert.ok(guardTarget({...args,onFire:true}).x<guardTarget({...args,onFire:false}).x)});
test('V3 seeded delayed decisions reproducible',()=>{const a=new CourtBrain('Hard',{seed:45}),b=new CourtBrain('Hard',{seed:45}),o={hasBall:true,opponentHasBall:false,distanceToHoop:4,distanceToOpponent:2,openLane:.8,shotQuality:.5,opponentShot:0,looseBallDistance:1,shotClockMs:10000,remainingMs:180000,backcourt:false,outside:false};for(let i=0;i<20;i++)assert.deepEqual(a.update(i*100,o),b.update(i*100,o))});
test('V3 control settings persistence, radial clamp, deadzone, event hook',()=>{const storage=memoryStorage(),events=[];assert.deepEqual(loadControls(storage),{leftHanded:false,sensitivity:1});const settings=saveControls(storage,{leftHanded:true,sensitivity:1.5},e=>events.push(e));assert.deepEqual(loadControls(storage),settings);assert.equal(events[0].type,'settingsChanged');assert.deepEqual(stickVector(.01,.01,settings),{x:0,z:0});assert.deepEqual(stickVector(.5,0,settings),{x:.75,z:0});assert.deepEqual(stickVector(2,0,settings),{x:1,z:0});assert.throws(()=>saveControls(storage,{leftHanded:true,sensitivity:20}))});

test('V3 close layup actually enters physical score sensor from above',()=>{
 const events=[],g=new Duel({matchId:'lay-arc',players:['you','cpu'],difficulty:'Medium'},cpuCourt(),{seed:7,emit:e=>events.push(e)});
 g.players[1].brain=null;const a=g.players[0],d=g.players[1];a.x=5.5;a.z=0;a.fx=1;a.fz=0;d.x=0;d.z=4;g.take(a);g.press('finish');
 for(let i=0;i<120*5&&!events.some(e=>e.type==='scoreChanged');i++)g.step();
 assert.equal(events.find(e=>e.type==='Release').kind,'lay');assert.equal(events.filter(e=>e.type==='Score').length,1);assert.equal(g.state.scores[0],1);
});

test('V3 feet outside arc alone cannot clear a ball still inside',()=>{
 const g=new Duel({matchId:'ball-clear',players:['you','cpu'],firstPossession:'cpu',difficulty:'Medium'},cpuCourt(),{seed:12});
 g.players[1].brain=null;g.send({type:'shotMissed',player:'cpu'});const a=g.players[0];a.x=-2.5;a.z=0;g.turnover(a,'Rebound');
 g.ball.p=[-5,.6,0];g.ball.v=[0,0,0];assert.equal(shotPoints([a.x,0,a.z],g.court.h[1]),3);
 g.step();assert.equal(g.state.clearRequired,'you');assert.equal(shotPoints(g.ball.p,g.court.h[1],BALL_RADIUS),2);
 for(let i=0;i<120&&g.state.clearRequired;i++)g.step({x:1,z:0});assert.equal(g.state.clearRequired,null);
});
