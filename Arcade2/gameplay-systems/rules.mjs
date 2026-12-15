import {CONFIG,LEVELS} from './config.mjs';
export const VERSION=CONFIG.rulesVersion;
export const MATCH_MS=CONFIG.match.durationMs;
export const SHOT_MS=CONFIG.match.shotClockMs;
export const TARGET=CONFIG.match.target;
export function check(ok,msg){if(!ok)throw Error(msg)}
export function id(x){check(typeof x==='string'&&x.length>0&&x.length<=160&&x===x.trim(),'Invalid ID');return x}
export function int(x,min=0,max=Number.MAX_SAFE_INTEGER){check(Number.isSafeInteger(x)&&x>=min&&x<=max,'Invalid integer');return x}
export function level(x){check(LEVELS.includes(x),'Invalid difficulty');return x}
export function country(x){check(x===null||typeof x==='string'&&/^[A-Z]{2}$/.test(x),'Invalid country code');return x}
export function timestamp(x){return int(x,0,253402300799999)}
export function dayNumber(x){return Math.floor(timestamp(x)/86400000)}
export function clone(x){return JSON.parse(JSON.stringify(x))}
export function same(a,b){
 if(a===b)return true;if(!a||!b||typeof a!=='object'||typeof b!=='object'||Array.isArray(a)!==Array.isArray(b))return false;
 const ak=Object.keys(a),bk=Object.keys(b);return ak.length===bk.length&&ak.every(k=>Object.hasOwn(b,k)&&same(a[k],b[k]));
}
export function money(a,b){return int(a+b)}
