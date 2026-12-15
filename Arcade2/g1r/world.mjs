// Shared SI geometry, not an accepted game build.
export const G=9.81,DT=1/120,BALL_RADIUS=.120,BALL_MASS=.600,RIM_RADIUS=.234,RIM_TUBE=.009,RIM_Y=3.041,INNER_RADIUS=.225;
export const COURT=Object.freeze({length:19,width:10,hoopX:8,arc:5.25,corner:4.45,boardFront:.376,boardWidth:1.80,boardHeight:1.05,boardBottom:2.90,boardThickness:.04,netLength:.420,netHooks:12});
export const add=(a,b)=>a.map((v,i)=>v+b[i]),sub=(a,b)=>a.map((v,i)=>v-b[i]),mul=(a,s)=>a.map(v=>v*s);
export const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0),cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
export const len=a=>Math.hypot(...a),unit=a=>len(a)>1e-10?mul(a,1/len(a)):[0,1,0];
export const mix=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t),clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
export function basket(x=8,sign=1,id='R',z=0){return {x,z,sign,id,angle:0,omega:0,y:RIM_Y}}
export function frame(h,angle=h.angle){
 const s=h.sign,c=Math.cos(angle),v=Math.sin(angle),u=[s*c,v,0],n=[-s*v,c,0],w=[0,0,s];
 const pivot=[h.x+s*RIM_RADIUS,RIM_Y,h.z],center=sub(pivot,mul(u,RIM_RADIUS));
 return {u,n,w,pivot,center,toLocal:p=>{const d=sub(p,center);return [dot(d,u),dot(d,n),dot(d,w)]},toWorld:p=>add(center,add(mul(u,p[0]),add(mul(n,p[1]),mul(w,p[2]))))};
}
export function netAnchors(h){const f=frame(h);return Array.from({length:COURT.netHooks},(_,i)=>{const a=i*2*Math.PI/COURT.netHooks;return f.toWorld([RIM_RADIUS*Math.cos(a),-RIM_TUBE,RIM_RADIUS*Math.sin(a)])})}
export function boardBox(h){const f=h.x+h.sign*COURT.boardFront,b=f+h.sign*COURT.boardThickness;return {lo:[Math.min(f,b),COURT.boardBottom,h.z-COURT.boardWidth/2],hi:[Math.max(f,b),COURT.boardBottom+COURT.boardHeight,h.z+COURT.boardWidth/2]}}
export function shotPoints(p,h,soleRadius=.13){const x=(p[0]-h.x)*h.sign,z=Math.abs(p[2]-h.z),cornerStart=-Math.sqrt(COURT.arc**2-COURT.corner**2);return (x>=cornerStart?z-soleRadius>COURT.corner:Math.hypot(x,z)-soleRadius>COURT.arc)?3:2}
