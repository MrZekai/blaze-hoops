// Central versioned tuning. No balance value is defined by renderer or physics.
function freeze(v){if(v&&typeof v==='object'){Object.values(v).forEach(freeze);Object.freeze(v)}return v}
export const CONFIG=freeze({
 version:2, rulesVersion:'blaze-2',
 match:{durationMs:180000,shotClockMs:12000,target:11,streak:{threshold:3,multiplier:2}},
 opponent:{
  Easy:{minReactionMs:420,maxReactionMs:600,errorRate:.28,shotThreshold:.32,simulationHitRange:[.35,.55]},
  Medium:{minReactionMs:260,maxReactionMs:400,errorRate:.14,shotThreshold:.55,simulationHitRange:[.44,.64]},
  Hard:{minReactionMs:150,maxReactionMs:250,errorRate:.05,shotThreshold:.76,simulationHitRange:[.53,.73]}
 },
 economy:{matchWin:20,roundCoins:{Quarterfinal:40,Semifinal:30,Final:40,'Round of 16':20,'Round of 32':15},champion:100,
  cosmeticTiers:{Common:40,Rare:80,Epic:160},cosmetics:{'Headband-Blaze':'Common','Jersey-Ember':'Rare','Jersey-Ocean':'Rare','Shoes-Classic':'Epic'}},
 daily:{loginCoins:[5,5,10,10,15,15,25],quests:[{id:'win-2',name:'Win 2 matches',metric:'wins',target:2,coins:20},{id:'blaze-3',name:'Score 3 Blaze baskets',metric:'blazeBaskets',target:3,coins:25}]},
 leaderboard:{weeklyGoal:200,placementPoints:{Champion:100,'Runner-up':60,Semifinal:30,Quarterfinal:10,'Round of 16':5,'Round of 32':2}},
 ads:{maxDailyRewards:3,dailyBonusCoins:20,placements:['PostMatchDouble','DailyBonus','TournamentContinue'],maxContinuesPerRun:1},
 progression:{consecutiveChampionships:2},
 tournaments:[{id:'brooklyn-crown',name:'Brooklyn Crown',court:'Brooklyn Underground',participantCount:8,unlock:{minWins:0,minChampionships:0}}]
});
export const LEVELS=Object.freeze(Object.keys(CONFIG.opponent));
