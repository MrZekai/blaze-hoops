# G1R checkpoint — in progress, not accepted
Owner authorized application of the three 2026-12-15 Astra design documents. Work on this branch only. Core, physics-lab and feel-lab are preserved. No paid resources, no external runtime backend, no agents. G1R is a single playable attack/defense position with two adults, real mocap-derived movement, rear camera, shared physics and sound. No full product scope until G1R visual acceptance.

## Implemented and tested separately
- Legacy root displacement 0.495718 m vs wrist 0.006013 m; old net counter 236 first pass, 2474 final. Old method rejected.
- SI geometry: rim top 3.050 m, inside 0.450 m, ring tube 0.018 m diameter, 12 net anchors, 0.420 m net. Arc/court defined once in world.mjs.
- New physical ball with spin, friction impulses, swept board/rim/floor and direction-sensitive passage. 51 synthetic sensor fixtures, 20 drops, 10000 shot sweep: 1390 clear contact-free makes independently checked; 8591 contact cases, 19 guard-band cases remain unclassified. No false or duplicate score in the checked cases. This is not a complete score acceptance. No loaded hinge dynamics.
- Two-way rope-ball XPBD-style prototype: calibrated lower rope slack allows passage; 20 downward, 20 upward, 20 lateral controlled tests. Downward pairs all lost energy relative to bare ball; upward/lateral scored zero. Actual visual plausibility, high speed CCD and post-contact scoring integration pending.
- Seven CMU BVH candidates verified at pinned revision; no raw files committed; retargeting not yet performed.
- Interactive Three.js contact lab is an isolated physics diagnostic with original synthesized contact audio; not a playable basketball match, not a dunk motion demo. Browser audio stream smoke does not verify audible quality or Android latency. No claim of device FPS.
## Next blockers
Real two-handed rig/MPFB retarget, foot contact and root continuity, hand-driven ball, player/defender interaction, locomotion/camera/input integration, contact sound mix and normal-speed gameplay record. Need Anderson Rohr original free package if possible; no payment or upload of restricted raw assets. See mocap-manifest.json. G1R has not passed and G2 is not started. Later modes, progression, rankings, ads remain requirements, not implemented.
