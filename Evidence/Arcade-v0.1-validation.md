# Arcade v0.1 validation — 2026-12-15

## Actual checks
- Game HTML blob: 559bc58ba40209514326e3847ebe661c16161e91, verified identical to browser-tested file.
- Chromium actual keyboard movement and timed shot: passed.
- Chromium 844x390 simulated mobile touchscreen through CDP: movement and green-meter-timed shot passed. A fixed wall-clock 750 ms hold missed once; this is a timing-based shot, not a fixed-time guarantee.
- Pause/resume, full accelerated 6-pair duel (24–16 in one run), score and result screen: passed.
- Controlled fixtures using actual simulation: 5 consecutive 3-point makes = 21 points, one eligible second chance, no double retry, buzzer timeout, released shot valid at buzzer, block, steal, dunk, overtime, draw: passed.
- No JS exceptions in passing test runs.
- Android CI: https://github.com/MrZekai/blaze-hoops/actions/runs/49544088723 — success; APK committed to Arcade/Builds. apksigner v1/v2/v3 verification true. aapt2 confirms package com.bangiapps.blazehoops, min API 23, target API 35, launchable MainActivity.
- APK SHA256: 334efed05783bb2a6d71adab45c2269f9a660cba19dfd1fbbf815b5f0a47e1b8; 29,162 bytes.

## Not verified
Physical Android execution, real device multi-touch, sustained 60 FPS, persistent progress across browser sessions, Android audio/vibration, release signing, custom launcher icon, store compliance. Browser test environment prevented normal URL navigation, so unchanged HTML was loaded directly. APK build succeeded with Java/tooling deprecation warnings. No Play Store upload. No paid resources or extra services were purchased. User approved scope reduction to a small 2.5D game; simplified shot/animation physics rather than original 3D implementation.
