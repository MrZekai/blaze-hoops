import {check,id,int,country,timestamp,clone,same} from './rules.mjs';
import {validateSettlement} from './tournament.mjs';
export function weekStartUtc(ms){timestamp(ms);const d=new Date(ms),day=(d.getUTCDay()+6)%7;d.setUTCHours(0,0,0,0);d.setUTCDate(d.getUTCDate()-day);return d.getTime()}
export class LocalLeaderboard{
 #entries=new Map();
 constructor(entries=[]){check(Array.isArray(entries),'Entries required');for(const e of entries)this.submit(e.settlement,e.identity)}
 submit(settlement,identity){
  const s=validateSettlement(settlement);check(identity&&['local-player','test-fixture'].includes(identity.kind)&&identity.playerId===s.playerId,'Invalid identity');
  check(typeof identity.displayName==='string'&&identity.displayName===identity.displayName.trim()&&identity.displayName.length>0&&identity.displayName.length<=32,'Invalid display name');country(identity.country);
  if(s.difficulty!=='Hard')return {accepted:false,reason:'HardOnly'};
  const e={settlement:s,identity:{kind:identity.kind,playerId:id(identity.playerId),displayName:identity.displayName,country:identity.country}};
  const key=s.tournamentId,old=this.#entries.get(key);if(old){check(same(old,e),'Conflicting entry');return {accepted:false,reason:'Duplicate'}}
  this.#entries.set(key,e);return {accepted:true,reason:'LocalOnly'};
 }
 export(){return clone([...this.#entries.values()])}
 standings({scope='Global',countryCode=null,period='Weekly',nowMs=Date.now(),includeFixtures=false}={}){
  check(['Global','Country'].includes(scope)&&['Weekly','AllTime'].includes(period),'Invalid filter');timestamp(nowMs);country(countryCode);check(scope!=='Country'||countryCode!==null,'Country required');
  const start=period==='Weekly'?weekStartUtc(nowMs):0,rows=new Map();
  for(const {settlement:s,identity:i} of this.#entries.values()){
   if(i.kind==='test-fixture'&&!includeFixtures||s.completedAt<start||s.completedAt>nowMs||scope==='Country'&&i.country!==countryCode)continue;
   const key=JSON.stringify([i.kind,i.playerId]);let r=rows.get(key);if(!r){r={playerId:i.playerId,displayName:i.displayName,country:i.country,kind:i.kind,points:0,tournaments:0,lastAt:-1};rows.set(key,r)}
   r.points=int(r.points+s.competitionPoints);r.tournaments++;
   if(s.completedAt>=r.lastAt){r.displayName=i.displayName;r.country=i.country;r.lastAt=s.completedAt}
  }
  const sorted=[...rows.values()].sort((a,b)=>b.points-a.points||a.kind.localeCompare(b.kind)||a.playerId.localeCompare(b.playerId));let rank=0;
  return {source:'Local test data - not a live global ranking',verified:false,scope,period,weekStart:period==='Weekly'?start:null,rows:sorted.map((r,i)=>{if(!i||r.points!==sorted[i-1].points)rank=i+1;const {lastAt,...rest}=r;return {...rest,rank}})};
 }
}
