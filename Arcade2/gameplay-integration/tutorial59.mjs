// V5.9 interactive first-match tutorial. Pure state machine: no DOM, no timers that advance a step.
// Every step waits for the player to perform the real input on the real court; the game events are the only thing that advance it.
export const TUTORIAL_KEY='blaze.tutorial.v1'
export const TUTORIAL_TEXT=Object.freeze({
 swipe:'SWIPE DRIBBLE LEFT OR RIGHT TO SHAKE YOUR DEFENDER',
 stepback:'SWIPE BACK FOR A STEP-BACK, THEN HOLD SHOOT AND RELEASE IN THE GREEN',
 shoot:'SWIPE BACK FOR A STEP-BACK, THEN HOLD SHOOT AND RELEASE IN THE GREEN',
 block:'ON DEFENSE: TAP BLOCK AS YOUR RIVAL GOES UP',
 ready:'READY FOR THE STREETS'
})
// Phase -> visible step number (3 steps) and the button the finger hint points at.
const META={
 swipe:{step:1,target:'cross',finger:'swipe-x'},
 stepback:{step:2,target:'cross',finger:'swipe-back'},
 shoot:{step:2,target:'shot',finger:'hold'},
 block:{step:3,target:'shot',finger:'tap'},
 ready:{step:3,target:null,finger:null}
}
const ORDER=['swipe','stepback','shoot','block','ready']
// A storage failure must never trap the player in the tutorial: treat it as already seen.
export function tutorialSeen(store){try{return store.getItem(TUTORIAL_KEY)==='1'}catch{return true}}
export function markTutorialSeen(store){try{store.setItem(TUTORIAL_KEY,'1')}catch{}}
// A fixed-seat stand-in for the CPU brain: the rival stands still and never reaches, steals or blocks. The scripted attack in step 3
// is started by tick() below; no physics, speed or rule differs from a real match.
export const idleBrain=()=>({policy:null,update:()=>null,reset(){},learn(){},defenseHint:null})
const ATTACKS=['shot','lay','dunk']
// The rival is in the rising part of an attack: gathered, not yet released.
export const rising=a=>!!a&&!!a.act&&ATTACKS.includes(a.act.kind)&&!a.act.released&&a.act.gather!==false
export function createTutorial({human='you',onChange=()=>{}}={}){
 const t={
  phase:'swipe',atkAt:null,looseAt:null,
  get step(){return META[this.phase].step},
  get steps(){return 3},
  get text(){return TUTORIAL_TEXT[this.phase]},
  get target(){return META[this.phase].target},
  get finger(){return META[this.phase].finger},
  get done(){return this.phase==='ready'},
  // The game seat that needs a fresh sandbox: the human attacks in steps 1-2, the rival attacks in step 3.
  get humanAttacks(){return this.phase!=='block'&&this.phase!=='ready'},
  go(next){const prev=this.phase;if(prev===next)return;this.phase=next;this.atkAt=null;this.looseAt=null;onChange(prev,next)},
  // Feed every game event. Returns true when the phase advanced.
  event(e,g){
   const was=this.phase
   if(this.phase==='swipe'&&e.type==='DribbleMove'&&e.player===human&&(e.move==='cross'||e.move==='inout'))this.go('stepback')
   else if(this.phase==='stepback'&&e.type==='DribbleMove'&&e.player===human&&e.move==='stepback')this.go('shoot')
   else if(this.phase==='shoot'&&e.type==='Release'&&e.player===human&&e.kind==='shot')this.go('block')
   else if(this.phase==='block'&&e.type==='BlockTry'&&e.player===human&&rising(g?.players?.find(p=>p.id!==human)))this.go('ready')
   return was!==this.phase
  },
  // True when the sandbox no longer matches the step (a basket flipped possession): build a fresh one for the same step.
  needsRespawn(g){
   if(this.done)return false
   // A missed shot nobody picks up must not strand the player: after 3.5 s of loose ball the step starts over.
   if(g.shot?.loose){this.looseAt??=g.time;if(g.time-this.looseAt>3.5){this.looseAt=null;return true}return false}
   this.looseAt=null
   if(g.dead>0||g.shot)return false
   const mine=g.state.possession===human
   return this.humanAttacks?!mine:mine
  },
  // Called every frame during step 3: after a short pause the rival starts a real jump shot. This never advances the step.
  tick(g){
   if(this.phase!=='block')return false
   const cpu=g.players.find(p=>p.id!==human)
   if(!cpu||g.state.possession!==cpu.id||g.shot||g.dead>0||cpu.act||cpu.cool>0)return false
   if(this.atkAt===null)this.atkAt=g.time+1.5
   if(g.time<this.atkAt)return false
   this.atkAt=null
   return g.charge(cpu,.62)
  }
 }
 return t
}
export const PHASES=ORDER
