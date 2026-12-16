import test from 'node:test'
import assert from 'node:assert/strict'
import {Duel,cpuCourt,hoopDistance} from './duel.mjs'
import {ReferenceBotV4} from './v4-bots.mjs'
import {profilePolicy} from './tactics.mjs'
import {V4} from '../gameplay-systems/v4-config.mjs'
import {COURT,DT} from '../g1r/world.mjs'

// V5.6 block timing and Easy/Medium finishing. Harness copied from v55-block.test.mjs (that file is not changed).
const mulberry=a=>()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}
const seedOf=(i,salt)=>(Math.imul(i+1,2654435761)+Math.imul(salt+1,40503))>>>0
const ACTS=['shot','lay','dunk']
// Scripted human-like defender: stays between the ball handler and the hoop using the attacker's position from
// 0.20 s ago, presses block once per attacker act after a random 0.10-0.30 s (extra: added reaction time).
export class ScriptedDefender{
 constructor(seed,{extra=0}={}){this.rng=mulberry(seed);this.hist=[];this.at=null;this.seen=null;this.extra=extra}
 input(g){
  const d=g.players.find(p=>p.id===g.human),a=g.players[1-d.i]
  if(g.dead||g.done)return {x:0,z:0}
  if(g.shot){
   const b=g.ball.p
   if(g.shot.loose&&Math.hypot(d.x-b[0],d.z-b[2])<1.1)g.press('shot')
   return g.shot.loose?{x:(b[0]-d.x)*1.5,z:(b[2]-d.z)*1.5}:{x:0,z:0}
  }
  this.hist.push({x:a.x,z:a.z});if(this.hist.length>25)this.hist.shift()
  const seen=this.hist[0]
  if(ACTS.includes(a.act?.kind)&&a.act.gather!==false){
   if(this.seen!==a.act){this.seen=a.act;this.at=g.time+this.extra+.10+this.rng()*.20}
  }
  if(this.at!==null&&g.time>=this.at-1e-9){this.at=null;g.press('shot')}
  const dx=a.dir*COURT.hoopX-seen.x,dz=-seen.z,l=Math.hypot(dx,dz)||1
  return {x:(seen.x+dx/l*.9-d.x)*1.4,z:(seen.z+dz/l*.9-d.z)*1.4}
 }
}
// One possession in half court. defender: 'script' (CPU attacks) or 'cpu' (scripted attacker). Returns counters.
function possession({difficulty,seed,defender,extra=0,style='Driver'}){
 const m={releases:0,blocks:0,tries:0,contests:0,makes:0,dunkMakes:0,layMakes:0,shotMakes:0,scored:0,steals:0}
 const spec={matchId:'v55:'+seed,difficulty,players:['h','cpu1'],firstPossession:defender==='script'?'cpu1':'h',format:'half'}
 const cpu='cpu1',att=defender==='script'?cpu:'h'
 let g,last=null,over=false
 const bot=defender==='script'?new ScriptedDefender(seed,{extra}):new ReferenceBotV4(style,{seed,timingSigmaS:.045})
 g=new Duel(spec,cpuCourt(),{seed,human:'h',emit:e=>{
  if(g&&bot.onEvent)bot.onEvent(e,g)
  if(e.type==='Release'&&e.player===att){m.releases++;last=e.kind}
  else if(e.type==='Block'&&e.player!==att)m.blocks++
  else if(e.type==='BlockTry'&&e.player!==att)m.tries++
  else if(e.type==='Contest')m.contests++
  else if(e.type==='Steal'&&e.player!==att)m.steals++
  else if(e.type==='scoreChanged'&&e.player===att){m.makes++;m.scored=1;if(last==='dunk')m.dunkMakes++;else if(last==='lay')m.layMakes++;else m.shotMakes++;over=true}
  else if(e.type==='possessionChanged')over=true
 }})
 for(let i=0;i<120*40&&!over&&!g.done;i++)g.step(bot.input(g))
 return m
}
export function measure(n,difficulty,defender,opts={}){
 const t={possessions:n,releases:0,blocks:0,tries:0,contests:0,makes:0,dunkMakes:0,layMakes:0,shotMakes:0,scored:0,steals:0}
 for(let i=0;i<n;i++){const m=possession({difficulty,seed:seedOf(i,difficulty.length*7+(defender==='cpu'?5:0)),defender,style:i%2?'Shooter':'Driver',...opts});for(const k in m)t[k]+=m[k]}
 const pct=(a,b)=>b?+(100*a/b).toFixed(1):null
 return {...t,blockRatePct:pct(t.blocks,t.releases),blockPerTryPct:pct(t.blocks,t.tries),scorePerPossessionPct:pct(t.scored,n),dunkShareOfMakesPct:pct(t.dunkMakes,t.makes)}
}
export function table(N=200){
 const rows=[]
 const cols=({blockRatePct,blockPerTryPct,scorePerPossessionPct,dunkShareOfMakesPct,releases,blocks,tries,contests,makes})=>({blockRatePct,blockPerTryPct,scorePerPossessionPct,dunkShareOfMakesPct,releases,blocks,tries,contests,makes})
 for(const [label,defender,opts] of [['human-def literal (press 0.10-0.30 s after act)','script',{extra:0}],['human-def PRIMARY (0.20 s reaction + 0.10-0.30 s)','script',{extra:.2}],['human-def slow (0.30 s reaction + 0.10-0.30 s)','script',{extra:.3}],['CPU defends scripted attacker','cpu',{}]])
  for(const difficulty of ['Easy','Medium','Hard'])rows.push(label+' | '+difficulty+' | '+JSON.stringify(cols(measure(N,difficulty,defender,opts))))
 return rows
}

const none={x:0,z:0}
function jumpTrace(seat){
 const atk=seat==='you'?'cpu1':'you',spec={matchId:'v56',difficulty:'Medium',players:['you','cpu1'],firstPossession:atk,format:'half'}
 const g=new Duel(spec,cpuCourt(),{seed:3,emit:()=>{}});g.players[1].brain=null
 const a=g.players.find(p=>p.id===atk),d=g.players.find(p=>p.id===seat)
 Object.assign(a,{x:3,z:0,vx:0,vz:0,fx:1,fz:0,side:1});Object.assign(d,{x:5,z:0,vx:0,vz:0,fx:-1,fz:0});g.take(a)
 seat==='you'?g.press('shot'):g.defend(d,'block')
 const rows=[];let end=null
 for(let i=0;i<90;i++){g.step(none);rows.push([+(g.time).toFixed(4),d.jump]);if(end===null&&!d.act)end=i+1}
 return {rows,end,d}
}
test('block rise: 85% of peak hand height is reached 0.16-0.20 s after the press (was 0.21 s with the plain parabola)',()=>{
 const {rows}=jumpTrace('you'),t0=rows[0][0]-DT,peak=Math.max(...rows.map(r=>r[1]))
 const hit=rows.find(r=>r[1]>=.85*peak),t=hit[0]-t0
 assert.ok(t>=.16-1e-9&&t<=.20+DT,'85% at '+t)
 // analytic check of the same curve: riseP=2 is the old shape
 const at=P=>V4.block.loadS+(1-Math.pow(.15,1/P))/2*(V4.locks.block-V4.block.loadS)
 assert.ok(at(2)>.209&&at(2)<.211,'old shape '+at(2));assert.ok(at(V4.block.riseP)<=.2001&&at(V4.block.riseP)>=.16)
})
test('block lock time and peak height are unchanged (0.55 s, 0.65 m at the loadS+(lock-loadS)/2 instant)',()=>{
 assert.equal(V4.locks.block,.55);assert.equal(V4.block.loadS,.06);assert.equal(V4.block.gatherFrom,.29)
 const {rows,end}=jumpTrace('you'),peak=rows.reduce((m,r)=>r[1]>m[1]?r:m,[0,0])
 assert.ok(Math.abs(peak[1]-.65)<2e-3,'peak '+peak[1])
 const apex=V4.block.loadS+(V4.locks.block-V4.block.loadS)/2,t0=rows[0][0]-DT
 assert.ok(Math.abs(peak[0]-t0-apex)<=2*DT,'apex at '+(peak[0]-t0))
 assert.ok(end>=Math.round(.55/DT)-1&&end<=Math.ceil(.55/DT)+1,'lock ended after '+end+' steps')
 assert.equal(rows[6][1],0,'still loading at 58 ms')
})
test('block rise is identical for the human seat and the CPU seat',()=>{
 const h=jumpTrace('you'),c=jumpTrace('cpu1')
 assert.deepEqual(h.rows.map(r=>r[1]),c.rows.map(r=>r[1]));assert.equal(h.end,c.end)
})
test('Hard finishing policy is untouched; Easy yields more than Medium, Medium more than none',()=>{
 for(const p of ['All-Rounder','Shooter','Slasher','Defender']){
  const hard=profilePolicy('Hard',p);assert.equal(hard.finishYield,undefined);assert.equal(hard.yieldPull,undefined)
 }
 assert.deepEqual(V4.cpu.Hard,{checkSpaceS:1.3,swipeGapS:2.7,outside:.5,aimError:.05,guardGap:.58,contestedShot:.3,pumpFake:.6,attackMs:6000,stealRange:1.0})
 assert.ok(V4.cpu.Easy.finishYield>V4.cpu.Medium.finishYield&&V4.cpu.Medium.finishYield>0&&V4.cpu.Medium.finishYield<1)
 for(const l of ['Easy','Medium'])assert.ok(V4.cpu[l].yieldPull>=0&&V4.cpu[l].yieldPull<=1)
})
test('walled(): defender on the line to the rim within 1.5 m, identical for both seats',()=>{
 const g=new Duel({matchId:'w',difficulty:'Easy',players:['you','cpu1'],firstPossession:'cpu1',format:'half'},cpuCourt(),{seed:1,emit:()=>{}})
 const [y,c]=g.players
 const put=(a,d,ax,dx,dz)=>{Object.assign(a,{x:ax,z:0});Object.assign(d,{x:dx,z:dz})}
 for(const [a,d] of [[c,y],[y,c]]){
  const dir=a.dir
  put(a,d,5*dir,5*dir+1.0*dir,0);assert.equal(g.walled(a,d),true,'1.0 m ahead')
  put(a,d,5*dir,5*dir+1.6*dir,0);assert.equal(g.walled(a,d),false,'1.6 m is too far')
  put(a,d,5*dir,5*dir-1.0*dir,0);assert.equal(g.walled(a,d),false,'behind the ball handler')
  put(a,d,5*dir,5*dir+.5*dir,1.0);assert.equal(g.walled(a,d),false,'wide of the line')
 }
})
const rep=(N,label,difficulty,defender,opts)=>({label,...measure(N,difficulty,defender,opts)})
if(process.env.V56_REPORT)for(const [label,defender,opts] of [['literal','script',{extra:0}],['PRIMARY','script',{extra:.2}],['slow','script',{extra:.3}],['CPU defends','cpu',{}]])
 for(const d of ['Easy','Medium','Hard']){const m=measure(Number(process.env.V56_REPORT)||200,d,defender,opts);console.log(label+' | '+d+' | block '+m.blockRatePct+' | CPU/atk scores '+m.scorePerPossessionPct+' | dunk share '+m.dunkShareOfMakesPct)}
test('V5.6 balance targets (N=200 per cell)',{timeout:300000},()=>{
 const N=200,E=(k,o)=>measure(N,'Easy','script',o)
 const slow=measure(N,'Easy','script',{extra:.3}),prim=measure(N,'Easy','script',{extra:.2})
 assert.ok(slow.blockRatePct>=12,'Easy slow block '+slow.blockRatePct);assert.ok(slow.scorePerPossessionPct<=72,'Easy slow score '+slow.scorePerPossessionPct)
 assert.ok(prim.dunkShareOfMakesPct<=60,'Easy primary dunk share '+prim.dunkShareOfMakesPct)
 const med=measure(N,'Medium','script',{extra:.2});assert.ok(med.scorePerPossessionPct<=78,'Medium primary '+med.scorePerPossessionPct)
 const hard=measure(N,'Hard','script',{extra:.2});assert.ok(Math.abs(hard.scorePerPossessionPct-81.5)<=5,'Hard primary '+hard.scorePerPossessionPct)
 const hm=measure(N,'Hard','cpu',{});assert.ok(Math.abs(hm.scorePerPossessionPct-49.5)<=5,'Hard mirrored '+hm.scorePerPossessionPct)
})
