// V4 game-feel, half-court, rival, Rep and ad tuning. Decision/timing values only:
// no physics, speed, reach-advantage or scoring multiplier depends on difficulty or ads.
const freeze=v=>{if(v&&typeof v==='object'){Object.values(v).forEach(freeze);Object.freeze(v)}return v};
export const V4=freeze({
 version:4,
 input:{bufferS:.150,pumpFakeWindowS:.20,pumpFakeRecoverS:.25},
 locks:{block:.55,blockCool:.45,board:.55,boardCool:.45,stealCool:.60,stealMissSlowS:.5,stealMissSpeed:.6,finish:.85,crossCool:.47},
 facing:{carrierSpeed:2,carrierHoopDistance:3,defenderSpeed:2.5,defenderGap:3},
 shot:{
  setPointY:2.24,offGreenGain:3.5,greenHalfS:.065,minGreenHalfS:.026,pressureShrink:.45,distanceShrinkPerM:.05,distanceShrinkFromM:5.25,
  pressureRadius:.8,jumpPressureRadius:1.2,contestJumpRadius:1.0,contestJumpSpread:.05,pressureSpread:.11
 },
 steal:{windupS:.28,activeS:.09,endS:.50,reach:.38,arm:.80,handLow:.25,shieldLateral:.35},
 rebound:{boardRadius:1.30,groundRadius:.78,predictMaxS:3,catchHeight:1.9,chaseSpeed:5.6},
 boxOut:{radius:.9,contact:1.15,push:1.4},
 block:{hitstopMs:80,reach:.26,minBallY:2.05,gatherFrom:.29,loadS:.06,arm:.52,under:.12,finishFrom:.2,finishMinY:1.8,finishReach:.27,riseP:2.25},
 half:{checkX:2.0,defenderX:2.75,halfLine:0,minX:.32,clearX:1.25},
 // Per-difficulty CPU decision tuning on top of V3.tactics (release timing skill, spacing,
 // willingness to take a contested shot). Identical physics and rules for both sides.
 cpu:{
  Easy:{checkSpaceS:1.8,swipeGapS:3.8,outside:.35,aimError:.11,guardGap:.80,contestedShot:.75,pumpFake:.1,attackMs:5000,stealRange:.85,finishYield:.9,yieldPull:.8},
  Medium:{checkSpaceS:1.55,swipeGapS:3.2,outside:.45,aimError:.075,guardGap:.66,contestedShot:.45,pumpFake:.35,attackMs:5500,stealRange:.95,finishYield:.5,yieldPull:.8},
  Hard:{checkSpaceS:1.3,swipeGapS:2.7,outside:.5,aimError:.05,guardGap:.58,contestedShot:.3,pumpFake:.6,attackMs:6000,stealRange:1.0}
 },
 profiles:{
  'All-Rounder':{},
  Shooter:{outside:1.65,mid:1.6,drive:.86,contestBias:1,stealBias:.9},
  Slasher:{drive:1.05,outside:.45,mid:.7,finishRange:.25,stealBias:1},
  Defender:{guardGap:.86,stealBias:1.25,contestBias:1.12,outside:.8}
 },
 rivals:[
  {id:'cpu1',tag:'ROOK',profile:'All-Rounder',signature:'Sig-Rook-Wristband',item:"Rook's Wristband"},
  {id:'cpu2',tag:'KNOX',profile:'Defender',signature:'Sig-Knox-Armband',item:"Knox's Armband"},
  {id:'cpu3',tag:'JET',profile:'Slasher',signature:'Sig-Jet-Sleeve',item:"Jet's Sleeve"},
  {id:'cpu4',tag:'DRE',profile:'Shooter',signature:'Sig-Dre-Towel',item:"Dre's Towel"},
  {id:'cpu5',tag:'MACK',profile:'Defender',signature:'Sig-Mack-Chain',item:"Mack's Chain"},
  {id:'cpu6',tag:'VIC',profile:'Slasher',signature:'Sig-Vic-Kicks',item:"Vic's Laces"},
  {id:'cpu7',tag:'SOL',profile:'Shooter',signature:'Sig-Sol-Visor',item:"Sol's Visor"}
 ],
 rep:{
  win:{Easy:6,Medium:10,Hard:16},loss:2,rematchBonus:15,crownDefense:40,
  champion:{Easy:30,Medium:60,Hard:100},
  titles:[['Unknown',0],['Local Name',100],['Court King',300],['City Legend',700],['World Legend',1500]]
 },
 ads:{dailyLimit:6,trialMatches:3,extraQuestCoins:15,
  placements:['PostMatchDouble','DailyBonus','TournamentContinue','CosmeticTrial','ExtraQuest']}
});
export function repTitle(rep){let t=V4.rep.titles[0];for(const x of V4.rep.titles)if(rep>=x[1])t=x;const i=V4.rep.titles.indexOf(t),next=V4.rep.titles[i+1]??null;return {title:t[0],floor:t[1],next:next?{title:next[0],at:next[1]}:null}}
export function rivalOf(id){return V4.rivals.find(r=>r.id===id)??null}
