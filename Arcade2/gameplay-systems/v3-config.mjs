// Gameplay-only tuning. No physics, speed, reach or scoring multipliers.
const freeze=v=>{if(v&&typeof v==='object'){Object.values(v).forEach(freeze);Object.freeze(v)}return v};
export const V3=freeze({
 version:3, offensiveReboundMs:8000, closeRange:3.1, lateShotMs:2000,
 controls:{leftHanded:false,sensitivity:1,deadZone:.075,minSensitivity:.5,maxSensitivity:1.75},
 tactics:{
  Easy:{drive:.62,mid:.28,outside:.12,aimError:.34,guardGap:1.10,lead:.02,finishRange:2.55},
  Medium:{drive:.79,mid:.15,outside:.08,aimError:.19,guardGap:.78,lead:.11,finishRange:2.65},
  Hard:{drive:.93,mid:.07,outside:.04,aimError:.085,guardGap:.62,lead:.19,finishRange:2.72}
 },
 adaptation:{minimum:5,dominance:.8,lookback:5},
 ads:{maxCoinMultiplier:2}
});
