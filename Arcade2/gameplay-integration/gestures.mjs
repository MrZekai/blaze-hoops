// V5.3 gesture layer: pure helpers, no DOM. Screen space is x right, y UP
// (the same orientation as the stick's z), so camera.axes(x,y) can consume it.
export const SWIPE={minTravel:22}
// swipe(dx,dy): dx,dy are screen travel in CSS px with y pointing DOWN, as pointer events report them.
// Returns null for a tap or any non-finite input, else a unit vector snapped to 8 directions.
export function swipe(dx,dy,opts={}){
 const min=Number.isFinite(opts.minTravel)?opts.minTravel:SWIPE.minTravel
 if(!Number.isFinite(dx)||!Number.isFinite(dy))return null
 if(Math.hypot(dx,dy)<Math.max(min,1e-9))return null
 const k=Math.round(Math.atan2(-dy,dx)/(Math.PI/4)),r=k*Math.PI/4
 const c=v=>Math.abs(v)<1e-12?0:v
 return {x:c(Math.cos(r)),y:c(Math.sin(r))}
}
