import {VERSION,AD_COINS,check,id,int,country,clone,same} from './rules.mjs';
import {validateResult} from './match.mjs';
import {validateSettlement} from './tournament.mjs';
export const COSMETICS=Object.freeze({'Jersey-Ember':60,'Jersey-Ocean':60,'Shoes-Classic':80,'Headband-Blaze':40});
export function memoryStorage(){const m=new Map();return {getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,String(v)),removeItem:k=>m.delete(k)}}
function name(x){check(typeof x==='string'&&x===x.trim()&&x.length>0&&x.length<=32,'Invalid player name');return x}
function validate(p,playerId){
 check(p&&p.schema===1&&p.version===VERSION&&p.playerId===playerId,'Unsupported profile');name(p.displayName);country(p.country);int(p.blazeCoins);
 const s=p.stats;for(const k of ['wins','losses','bestWinStreak','tournaments','championships'])int(s?.[k]);
 check(Number.isSafeInteger(s.streak)&&Math.abs(s.streak)<=s.wins+s.losses&&s.bestWinStreak<=s.wins&&s.championships<=s.tournaments,'Invalid stats');
 check(Array.isArray(p.inventory)&&new Set(p.inventory).size===p.inventory.length&&p.inventory.every(x=>Object.hasOwn(COSMETICS,x)),'Invalid inventory');
 check(Array.isArray(p.receipts)&&new Set(p.receipts.map(r=>JSON.stringify([r.kind,r.id]))).size===p.receipts.length,'Invalid receipts');
 for(const r of p.receipts){check(['match','tournament','ad','purchase'].includes(r.kind)&&r.data!==undefined,'Invalid receipt');id(r.id)}return p;
}
// Single-writer local storage port; one write commits stats, balance and receipt atomically.
export class ProfileStore{
 #storage;#key;#player;
 constructor({storage,playerId,displayName='Player',countryCode=null}){
  check(storage&&typeof storage.getItem==='function'&&typeof storage.setItem==='function','Storage adapter required');this.#storage=storage;this.#player=id(playerId);this.#key='blaze.profile.v1:'+playerId;
  if(storage.getItem(this.#key)===null)storage.setItem(this.#key,JSON.stringify({schema:1,version:VERSION,playerId,displayName:name(displayName),country:country(countryCode),stats:{wins:0,losses:0,streak:0,bestWinStreak:0,tournaments:0,championships:0},blazeCoins:0,inventory:[],receipts:[]}));
  else this.#read();
 }
 #read(){return validate(JSON.parse(this.#storage.getItem(this.#key)),this.#player)}
 get state(){return clone(this.#read())}
 #apply(kind,key,data,fn){
  id(key);const p=this.#read(),r=p.receipts.find(r=>r.kind===kind&&r.id===key);
  if(r){check(same(r.data,data),'Conflicting receipt');return {applied:false,profile:clone(p)}}
  fn(p);p.receipts.push({kind,id:key,data:clone(data)});validate(p,this.#player);this.#storage.setItem(this.#key,JSON.stringify(p));return {applied:true,profile:clone(p)};
 }
 recordMatch(result){
  const r=validateResult(result);check(r.players.includes(this.#player),'Wrong match player');
  return this.#apply('match',r.matchId,r,p=>{const s=p.stats;if(r.winner===p.playerId){s.wins++;s.streak=Math.max(0,s.streak)+1;s.bestWinStreak=Math.max(s.bestWinStreak,s.streak)}else{s.losses++;s.streak=Math.min(0,s.streak)-1}});
 }
 recordTournament(settlement){
  const s=validateSettlement(settlement);check(s.playerId===this.#player,'Wrong tournament player');
  return this.#apply('tournament',s.tournamentId,s,p=>{
   const receipts=s.matchIds.map(k=>p.receipts.find(r=>r.kind==='match'&&r.id===k));check(receipts.every(Boolean),'Record matches first');
   check(receipts.every((r,i)=>((r.data.winner===p.playerId)===(i<receipts.length-1||s.placement==='Champion'))),'Placement does not match recorded results');
   p.stats.tournaments++;if(s.placement==='Champion')p.stats.championships++;p.blazeCoins=int(p.blazeCoins+s.coins);
  });
 }
 creditAdReceipt({attemptId,placement,mode}){
  check(placement==='PostMatchCosmetic'&&mode==='local-test','No live ad provider');return this.#apply('ad',id(attemptId),{placement,mode},p=>{p.blazeCoins=int(p.blazeCoins+AD_COINS)});
 }
 purchaseCosmetic(item){check(Object.hasOwn(COSMETICS,item),'Unknown cosmetic');return this.#apply('purchase',item,{item},p=>{check(!p.inventory.includes(item)&&p.blazeCoins>=COSMETICS[item],'Insufficient coins or owned');p.blazeCoins-=COSMETICS[item];p.inventory.push(item)})}
}
