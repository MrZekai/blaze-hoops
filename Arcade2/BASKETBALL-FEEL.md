# Basketball feel — reference research and acceptance register
2026-12-15. Owner requires believable physical interactions, not named actions or effects that hide missing contact.
## Sources read
- USA Basketball coaching curriculum: https://www.usab.com/news/2025/10/usa-basketball-coaching-guidebook-player-development-curriculum — footwork, ball handling, shooting follow-through, rebounding, defense. Use as movement checklist, no external artwork.
- Basketball shot dynamics: https://pubmed.ncbi.nlm.nih.gov/17101533/ and https://pubmed.ncbi.nlm.nih.gov/9386207/ — launch angle, velocity, spin and rim/board contacts. Existing core now shared with motion demo. Spin coupling is pending.
- FIBA equipment: https://www.fiba.basketball/en/landing/official-basketball-rules — inspect standard court, rim and net dimensions before release. Arcade hanging is stylized, not a rule claim.
- https://github.com/mike007jd/vibebasketball — MIT, source files inspected: player, ball, animator, courtSfx, feedbackFx, court. Useful state-based dribble, gathers, physical feedback and procedural effects. Reference only, no source or assets copied.
- https://github.com/InteractiveComputerGraphics/PositionBasedDynamics — constraint-solver concepts, reference only. Existing original net solver uses pinned nodes and sphere contact.
- https://github.com/mrdoob/three.js/blob/dev/examples/jsm/animation/CCDIKSolver.js — IK reference, Three.js already MIT dependency. No new package.
- https://arxiv.org/abs/2208.06155 and https://www.gamedeveloper.com/design/video-understanding-why-your-game-feels-bad-and-how-to-fix-it- — sound coherence, impact timing, camera, readable effects.
## Mandatory contact chain
1. Input → weight shift → planted foot → acceleration; stop and cut without sliding.
2. Dribble: fingers guide ball down; floor contact and rebound; receiving hand meets ball; distinguish hand switch and crossover. No sine wave disconnected from hand.
3. Shot: gather, knee/hip extension, guide hand, release from fingertips, wrist snap, follow-through, landing. Physical launch only; score only after downward sensors.
4. Dunk: approach, gather, takeoff, ball driven below rim, palm on rim steel, fingers close, body swings while fixed to rim, rim tilts under load, release and landing. No instant teleport or hand floating. Short grip is arcade style.
5. Net: pinned top, widening/twisting when ball touches, recover after passage, misses do not trigger swish. Contact-driven audio, not timer.
6. Rebound: board/rim angle determines carom, player intercepts actual ball, possession changes. Steal/block require timed proximity and contact.
7. Feedback: floor thump, rim metallic resonance, backboard knock, net rustle, shoe squeak, landing and crowd; distinguish hit and miss, intensity proportional to contact; limited camera shake and haptics, effects never hide ball.
8. Two-hoop continuous play: inbound visible, no teleport while ball alive, predictable control, CPU can be outplayed. No scoreboard update without ball event.
## Current changes
- Repair duplicate JS axis identifier that blocked last proof; reuse already generated 38-bone rig.
- Integrate same collision/sensor kernel as physics lab into motion proof instead of a separate scripted shot flight.
- Original WebAudio contact sound and visible ball spin; net collision contact is one-way visual deformation, not fully coupled rigid/cloth simulation.
- New proof reports net displacement, contact count, grip duration and distance, right finger bones. No claim of natural grip or mobile performance until inspected.
- 38 bones is an explicit exception to previous 30-bone candidate target for right-hand articulation, still untested on phone.
- Prior 2 visual attempts rejected by owner; owner requested specific new contact behavior and continuing work. This is a focused contact correction, not a new character roster.
## Still missing
Locomotion cycles with planted feet; animated dribble hand contact; physically coupled ball spin/friction and net momentum; true torque from body onto hinge (current hinge is authored); live integrated full match renderer; robust AI, single-pot balancing; Android device and audio test. Do not mark G1/G2 or release accepted.
