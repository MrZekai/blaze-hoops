export const VERSION='blaze-1', MATCH_MS=180000, SHOT_MS=12000, TARGET=11;
export const LEVELS=Object.freeze(['Easy','Medium','Hard']);
export const REWARDS=Object.freeze({Champion:Object.freeze([150,100]),'Runner-up':Object.freeze([75,60]),Semifinal:Object.freeze([40,30]),Quarterfinal:Object.freeze([20,10])});
export const AD_COINS=20;
export function check(ok,msg){if(!ok)throw Error(msg)}
export function id(x){check(typeof x==='string'&&x.length>0&&x.length<=128&&x===x.trim(),'Invalid ID');return x}
export function int(x,min=0,max=Number.MAX_SAFE_INTEGER){check(Number.isSafeInteger(x)&&x>=min&&x<=max,'Invalid integer');return x}
export function level(x){check(LEVELS.includes(x),'Invalid difficulty');return x}
export function country(x){check(x===null||typeof x==='string'&&/^[A-Z]{2}$/.test(x),'Invalid country code');return x}
export function timestamp(x){return int(x,0,253402300799999)}
export function clone(x){return JSON.parse(JSON.stringify(x))}
export function same(a,b){return JSON.stringify(a)===JSON.stringify(b)}
