package com.bangiapps.blazehoops.athletes.production53;

/**
 * The ONLY place ad unit IDs live.
 *
 * This build serves Google TEST ads only: these are the demo ad unit IDs Google publishes at
 * https://developers.google.com/admob/android/test-ads (read 2026-12-16). Production ad unit IDs
 * (and the production AdMob app ID) must NEVER be committed to this repository.
 */
final class AdUnits {
    private AdUnits() {}

    /** Google demo "Anchored Adaptive Banner" unit. */
    static final String TEST_BANNER = "ca-app-pub-3940256099942544/9214589741";
    /** Google demo "Interstitial" unit. */
    static final String TEST_INTERSTITIAL = "ca-app-pub-3940256099942544/1033173712";
    /** Google demo "Rewarded" unit. */
    static final String TEST_REWARDED = "ca-app-pub-3940256099942544/5224354917";
}
