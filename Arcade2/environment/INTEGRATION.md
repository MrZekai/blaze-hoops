# GPT-6.2 · Blaze Hoops environment handoff

## Contract

Integrate from the environment-production branch, preserving the existing G1R kernels. The staged runtime folder in the ZIP is ready to copy as one unit. Import binding.mjs once. It has no side effects on the DOM and creates no render loop. The gallery is a separate client. Keep its static hero and opponent out of the match. The switch for crowd only affects sideline spectators. Detach game-owned nodes before disposing the previous world.

Use a single Three.js instance. The supplied modules are pinned to r180. If the host already uses another revision, point all Three imports and addons to a single compatible revision and recheck shaders, glTF loading and shadows together. Do not mix the r187 lab bundle and the r180 renderer. Serve staged modules as text/javascript through the application's asset host. The all-in-one viewer also works from file storage.

## Minimal integration

```js
import {createVenue, Three, DT} from './runtime/binding.mjs'

const renderer = new Three.WebGLRenderer({antialias:true})
renderer.shadowMap.enabled = true
renderer.shadowMap.type = Three.PCFSoftShadowMap
renderer.setSize(innerWidth, innerHeight)
document.body.appendChild(renderer.domElement)

const court = await createVenue(0, innerWidth / innerHeight, {crowd:true})
const ball = court.release([8,3.8,.06], [0,-3,0], 101)
let previous = performance.now(), remaining = 0

function render(now) {
  const dt = Math.min(.075, (now - previous) / 1000)
  previous = now
  remaining += dt
  while (remaining >= DT) {
    court.advance(ball, [0,0])
    remaining -= DT
  }
  const camera = court.follow.track([1.32,0,-1.23], [3.47,0,-.36], ball.p, 1, 0, dt)
  court.draw(renderer, camera, now/1000)
  requestAnimationFrame(render)
}
requestAnimationFrame(render)
```

This small host example draws the environment only. The physical ball has no visual object until the game binds its ball mesh to ball.p and ball.q. Add both player rigs and the visual ball to court.scene. Pass foot-root positions in the track call. Forward resize to the renderer and camera.aspect. Advance exactly one physics owner. If the host already advances PhysicalBall, move that work into the adapter or reproduce its sequence once. Calling both paths doubles the simulation speed.

## Coordinates and physical authority

| Property | Value or binding |
|---|---|
| System | Right handed, metres, +Y up, floor y = 0, centre [0,0,0] |
| Court | G1R arcade 19 × 10 m, X along play, Z across it. No FIBA full-size claim |
| Arcade arc | 5.25 m radius, straight corners at ±4.45 m. Painted key and free throw lines are presentation guides |
| East and west | court.h[0] at [+8,3.041,0] and court.h[1] at [−8,3.041,0]. Signs +1 and −1 |
| Rim | Centreline radius 0.234 m, tube radius 0.009 m, top 3.050 m, inner diameter 0.450 m |
| Board | Width 1.80, height 1.05, thickness 0.04 m. Bottom 2.90 m. Front is 0.376 m beyond rim centre in attack direction |
| Physical ball | Radius 0.120 m, mass 0.600 kg, spin in world space |
| Net | 12 physical top anchors, nominal length 0.420 m. Live rope links drive the visible strands |
| Contact ports | Call court.ports() each time a fresh centre, hinge, anchor set or board AABB is needed |
| Initial pose | [1.32, 0, −1.23]. Viewer body clamp ±9.22 X, ±4.72 Z |
| Camera envelope | ±11.42 X, ±5.72 Z. Inspection Y 0.35 to 13 m. Provide additional obstruction sweeps for the final character rig |

## Order of operations

1. Load a single court by ID. Store its h references. A new court invalidates old physical ball references. Recreate the ball on transition and await loading before resuming the match.
2. Feed movement and the measured hand release point before each 1/120 s step. For free flight, create the projectile with release(position, velocity, shotId, spin). For possession with no free ball, call advance(null, loads). A single free physical ball is supported.
3. Supply external rim torque in N·m as [east, west] from actual contacts. The gallery applies a short 54 N·m test. In the match derive load from contact force and lever arm. The hinge is spring-damped and limited. It is not a validated body-hanging or bidirectional rigid-body solver.
4. advance handles hinge velocity, the shared ball step, active net constraints, and mesh synchronisation. Read each event once using its shotId and id. Score comes only from the G1R passage sensor. A central swish may pass without NetContact. Do not invent a rope impulse or a second score. Board, Rim, Floor and NetContact can feed audio when that system is ready.
5. Update actor, ball and camera visuals, then call draw(renderer,camera,elapsedSeconds). Keep the default framebuffer active on entry. The projected floor reflection uses a reduced render target. Pass true as the fourth argument on discontinuities. The panorama moves with the camera. Screen-space vegetation, lighting and reflection code remain in the live loader.
6. track takes player, defender, ball, attackSign, close, dt, yaw. Positions are arrays, dt is seconds and yaw is radians. Use a smooth 0..1 close envelope only after a dunk is committed. Maintain a court-relative control basis through changes in direction. The viewer's Finish angle is a second inspection tool.
7. Remove match-owned nodes before court.dispose(). Release their textures, actions and listeners according to host ownership. Swap the world without duplicating render loops.

## Limits and release gates

The boards, rim tubes, net anchors and floor bind to G1R. Decorative bolts, support posts, protective pads, furniture, spectators and adjoining Brooklyn court supplies have no new gameplay collision volumes. Keep play within the court. Add out-of-bounds handling before enabling free-roam rebounds. Validate sideline visibility, high ball framing and real rig contact after integration. The static GLBs carry world metadata and named rims. They omit the two test players and live effects. Avoid loading them on top of the runtime.

No paid services, paid models, new tracking, advertising, authentication, online ranking or device benchmarks are required for this handoff. The next work item is the immersive 1v1 integration with real mocap, controls, defender, shot and dunk systems and an event-driven sound pass. Preserve the environment geometry and the four scene identities.

