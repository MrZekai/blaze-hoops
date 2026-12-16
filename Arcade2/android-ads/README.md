# Blaze Hoops V5.7 - Gradle build with Google TEST ads

Debug-only Android project that wraps the offline game page and serves **Google test ads only**
(rewarded, interstitial, anchored adaptive banner). No production IDs, keys or servers of ours.
The no-ads fallback build is still `Arcade2/android/build.sh` (raw aapt2/d8, no Gradle).

## Build

    python3 Arcade2/gameplay-integration/build.py Arcade2/android-ads/app/src/main/assets/index.html
    cd Arcade2/android-ads && gradle :app:assembleDebug     # Gradle 8.14.3, JDK 17, Android SDK 35 + build-tools 35.0.0

CI: `.github/workflows/athletes-v5-android.yml` does exactly this and copies the APK to `Arcade2/Builds/Blaze_Hoops_V53.apk`.
No Gradle wrapper jar is committed.

## Versions (read 2026-12-16)

| Item | Version | Source |
| --- | --- | --- |
| com.google.android.gms:play-services-ads | 25.6.0 (latest in Google Maven on 2026-12-16; the quick-start page copy I could read still said 25.5.0) | maven-metadata.xml on dl.google.com/dl/android/maven2 |
| com.google.android.ump:user-messaging-platform | 4.0.0 (minSdk 23) | UMP quick-start + release notes |
| Android Gradle Plugin | 8.13.2 | chosen for stability; AGP 9.x was not used |
| Gradle | 8.14.3 | AGP 8.13 needs 8.13+ |
| compileSdk / targetSdk / minSdk | 35 / 35 / 24 | quick-start: minSdk 24, compileSdk 35 "or higher" |

Note: Google now labels this SDK "Legacy / maintenance mode" and recommends the GMA Next-Gen SDK. This build uses
`play-services-ads` as requested; migrating is a later decision.

## Test IDs (Google's published samples)

* App ID `ca-app-pub-3940256099942544~3347511713` (AndroidManifest meta-data)
* Banner (anchored adaptive) `ca-app-pub-3940256099942544/9214589741`
* Interstitial `ca-app-pub-3940256099942544/1033173712`
* Rewarded `ca-app-pub-3940256099942544/5224354917`

All unit IDs live in `AdUnits.java` (`TEST_BANNER`, `TEST_INTERSTITIAL`, `TEST_REWARDED`). CI fails if any other
`ca-app-pub-` publisher ID appears in this folder or in the built manifest. Never commit production IDs.

## Documentation read (2026-12-16)

* https://developers.google.com/admob/android/quick-start (tool returned a stored copy retrieved 2026-10-23)
* https://developers.google.com/admob/android/test-ads (last updated 2026-12-15)
* https://developers.google.com/admob/ump/android/quick-start and https://developers.google.com/admob/android/privacy/release-notes
* https://developers.google.com/admob/android/banner/adaptive (last updated 2026-10-27)
* https://developers.google.com/admob/android/interstitial (last updated 2026-12-03)
* https://developers.google.com/admob/android/rewarded (last updated 2026-12-14)

API signatures were also checked with `javap` against the 25.6.0 and UMP 4.0.0 jars from Google Maven.

## Bridge

JS -> native, `window.BlazeAdsNative` (main-thread hop inside): `showRewarded(attemptId)`, `showInterstitial()`,
`setBanner(boolean)`, `showPrivacyOptions()`, `requestState()`.

native -> JS, `window.__blazeAdEvent(json)`; `type` is one of: `ready {rewarded, interstitial, privacyOptions}`,
`adOpened {format}`, `adClosed {format}`, `rewardEarned {attemptId, rewardType, rewardAmount}`,
`rewardedDismissed {attemptId}`, `rewardedFailed {attemptId, reason: NotReady|ShowFailed|Busy}`,
`interstitialResult {status: notReady|busy|failed}`, `bannerState {visible, heightPx}`.
The SDK starts only after the UMP consent flow completes or is not required.

## Not covered

No server-side reward verification (the reward event is the SDK's client callback), no production AdMob account,
no `app-ads.txt`, no Play data-safety / AD_ID declarations. Those belong to the production build.
