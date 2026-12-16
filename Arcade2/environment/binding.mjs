// Entry point for the gameplay team. Owns neither an animation loop nor a canvas.
import * as Three from 'three'
import {characters} from 'actors'
import {loadCourt,FollowCamera,venues,bounds} from 'environment'
import {PhysicalBall} from 'physics'
import {DT} from 'world'
export {Three,PhysicalBall,DT,bounds,venues,loadCourt,FollowCamera}
export async function createVenue(id,aspect=16/9,{crowd=true}={}){
 const world=await loadCourt(id)
 if(crowd){
   await characters(world,{spectatorsOnly:true})
 }
 const camera=new FollowCamera(aspect)
 const release=(position,velocity,shotId,spin=[0,0,0])=>new PhysicalBall(position,velocity,world.h,shotId,spin)
 const idle={p:[0,0,0],v:[0,0,0],time:0}
 let live=[0,0],dirty=0
 function advance(ball=null,torques=[0,0]){
   if(ball&&(!ball.hoops||world.h.some((h,i)=>h!==ball.hoops[i])))throw Error('Use venue.release or the live basket references')
   world.goals.forEach((g,i)=>g.load(torques[i]||0))
   if(ball)ball.step(DT)
   world.goals.forEach((g,i)=>{
     if(!ball)g.h.angle+=g.h.omega*DT
     const near=ball&&Math.hypot(ball.p[0]-g.h.x,ball.p[1]-g.h.y,ball.p[2]-g.h.z)<1.07
     if(near||Math.abs(g.h.omega)>.0001||g.net.contact||torques[i])live[i]=180
     if(live[i]>0){g.net.step(ball||idle,DT);dirty|=1<<i;live[i]--}
   })
 }
 // V5.9 perf: three.js compiles a shader program the first time an object that needs it is drawn. The rim-burst
 // points and a MeshBasic variant first appeared mid-match (a 17-56 ms frame here, far more on a phone), so compile
 // everything that is in the scene (hidden objects included) once, before the first frame.
 let warmed=false
 return {...world,follow:camera,release,advance,draw(...args){
   if(!warmed){warmed=true;try{args[0].compile(world.scene,args[1])}catch(e){}}
   if(dirty){for(let i=0;i<2;i++)if(dirty&(1<<i))world.goals[i].sync();dirty=0}
   world.draw(...args)
 }}
}
