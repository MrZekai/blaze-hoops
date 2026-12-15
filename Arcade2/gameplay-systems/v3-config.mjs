// Gameplay-only tuning. No physics, speed, reach or scoring multipliers.
const freeze=v=>{if(v&&typeof v==='object'){Object.values(v).forEach(freeze);Object.freeze(v)}return v};
export const V3=freeze({
 version:3, offensiveReboundMs:8000, closeRange:3.1, lateShotMs:2000,
 controls:{leftHanded:false,sensitivity:1,deadZone:.075,minSensitivity:.5,maxSensitivity:1.75},
 tactics:{
  Easy:{drive:.75,mid:.025,outside:.72,aimError:.13,guardGap:.60,lead:.17,finishRange:3.1,recoverGap:.90,anticipate:4.0},
  Medium:{drive:.80,mid:.045,outside:.58,aimError:.10,guardGap:.62,lead:.17,finishRange:3.0,recoverGap:1.2,anticipate:3.4},
  Hard:{drive:.94,mid:.10,outside:.04,aimError:.085,guardGap:.82,lead:.13,finishRange:2.72,recoverGap:1.65,anticipate:0}
 },
 adaptation:{minimum:5,dominance:.8,lookback:5},
 ads:{maxCoinMultiplier:2}
});
