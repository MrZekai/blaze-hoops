// V5.3 dribble moves and finish requests: every tunable lives here.
export const MOVES={
 // Direction classification against the unit vector player -> hoop (f forward, l lateral).
 forwardCut:.75,        // f >= cut -> spin, f <= -cut -> step-back, else lateral
 maxSpeed:6.6,          // never exceed the existing crossover top speed
 cross:{impulse:2.4,speed:6.0,burstS:.20},
 inout:{impulse:2.4,speed:6.0,burstS:.20},
 stepback:{hopM:1.0,burstS:.22,impulse:3.2,speed:5.6},
 spin:{burstS:.30,impulse:2.0,speed:6.4,passBias:.45,crossS:.30},
 crossS:.33,            // a.cross window for cross/inout (same as the tap crossover)
 // Ankle breaker
 reachM:1.7,
 stumbleS:.45,
 commitSpeed:1.0,       // defender lateral/closing speed (m/s) that counts as committed
 leanM:.25,             // lateral offset that counts as a lean when nearly static
 staticSpeed:.6,
 repeatLockS:1.2,       // same move inside this window never breaks ankles
 // Finish requests (Task C)
 powerDist:1.24
}

// V5.5 blocking (identical for both players). Lunge: carry toward the predicted ball at the jump peak. Contest: hand near the ball at release without a clean block.
export const BLOCK55={
 lungeRangeM:2.2,lungeMaxM:.55,lungeWindowS:.25,capsuleM:.65,
 contestM:.55,missLay:.35,missDunk:.20,missOffsetM:.42,
 repressIgnoreS:.12
}
