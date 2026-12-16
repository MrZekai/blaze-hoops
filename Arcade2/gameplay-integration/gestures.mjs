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
// V5.3.1: Dribble/Dunk buttons are Steal/Jump/Board without the ball. Those must fire on pointerdown (block timing),
// so swipes are only read on offence with the ball and no shot or loose ball live. Unknown input fails open to 'instant'.
export const HOLD_MS=140
export function gestureMode(s){return s&&s.hasBall===true&&s.live===false?'swipe':'instant'}
// On offence a finger held HOLD_MS without a swipe fires the plain tap, so a tap never waits for release longer than that.
export function holdDue(t,now){return !!t&&t.done===false&&Number.isFinite(t.t0)&&Number.isFinite(now)&&now-t.t0>=HOLD_MS}
// V5.9 defect fix. Real-touch probe (qa59/swipe_probe.cjs, Chrome + CDP touch, phone frame rate) showed that any drag still
// under the 22 px threshold when the 140 ms hold timer fires was turned into a plain tap and the rest of the drag was thrown
// away (15 px at 140 ms -> tap; 23 px at 140 ms -> swipe). A deliberate, slightly slow swipe therefore never became a dribble move.
// A finger that has started to move (>= DRAG_ARM_PX) is a drag in progress: the hold timer waits for it (up to DRAG_GRACE_MS
// after touch-down). Release before the threshold is still a tap, and a finger that rests without moving still taps at HOLD_MS.
export const DRAG_ARM_PX=6
export const DRAG_GRACE_MS=450
// null: nothing due. 'tap': fire the plain tap now. 'wait': a drag is in progress, look again shortly.
export function holdAction(t,now){
 if(!holdDue(t,now))return null
 return Number.isFinite(t.travel)&&t.travel>=DRAG_ARM_PX&&now-t.t0<DRAG_GRACE_MS?'wait':'tap'
}
