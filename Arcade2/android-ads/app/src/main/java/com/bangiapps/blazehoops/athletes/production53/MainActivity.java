package com.bangiapps.blazehoops.athletes.production53;

import android.app.Activity;
import android.os.Bundle;
import android.view.View;
import android.view.WindowManager;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.LinearLayout;

/**
 * Same WebView host as Arcade2/android/src/MainActivity.java (settings ported unchanged), inside a vertical
 * layout: the WebView on top and a native banner container underneath. The banner never floats over the game:
 * when it is shown the layout shrinks the WebView above it.
 */
public final class MainActivity extends Activity {
    private WebView game;
    private AdBridge ads;

    private void immersive() {
        getWindow().getDecorView().setSystemUiVisibility(
            View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_FULLSCREEN |
            View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN |
            View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_LAYOUT_STABLE);
    }

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        immersive();
        game = new WebView(this);
        game.setBackgroundColor(0xff080b13);
        WebSettings settings = game.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setAllowFileAccessFromFileURLs(false);
        settings.setAllowUniversalAccessFromFileURLs(false);
        settings.setMediaPlaybackRequiresUserGesture(true);
        settings.setBuiltInZoomControls(false);
        settings.setDisplayZoomControls(false);
        settings.setSupportZoom(false);
        game.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) { return true; }
            @Override public boolean shouldOverrideUrlLoading(WebView v, String url) { return true; }
        });

        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setBackgroundColor(0xff080b13);
        // WebView takes all the height the banner container does not use.
        root.addView(game, new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, 0, 1f));
        FrameLayout bannerHolder = new FrameLayout(this);
        bannerHolder.setBackgroundColor(0xff080b13);
        bannerHolder.setVisibility(View.GONE);
        root.addView(bannerHolder, new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT));
        setContentView(root);

        ads = new AdBridge(this, game, bannerHolder);
        game.addJavascriptInterface(ads.jsInterface(), "BlazeAdsNative");
        game.loadUrl("file:///android_asset/index.html");
        ads.start();
    }

    @Override public void onWindowFocusChanged(boolean focused) { super.onWindowFocusChanged(focused); if (focused) immersive(); }

    @Override protected void onPause() {
        if (game != null) {
            game.evaluateJavascript("dispatchEvent(new Event('blur'))", null);
            // While a full-screen ad is open keep the page's JS alive so the reward / closed events are delivered at once.
            if (ads == null || !ads.isFullScreenAdOpen()) { game.onPause(); game.pauseTimers(); }
        }
        if (ads != null) ads.onPause();
        super.onPause();
    }

    @Override protected void onResume() {
        super.onResume();
        if (game != null) { game.onResume(); game.resumeTimers(); }
        if (ads != null) ads.onResume();
        immersive();
    }

    @Override public void onBackPressed() {
        if (game != null) game.evaluateJavascript("dispatchEvent(new KeyboardEvent('keydown',{code:'Escape',bubbles:true}))", null);
    }

    @Override protected void onDestroy() {
        if (ads != null) { ads.destroy(); ads = null; }
        if (game != null) { game.destroy(); game = null; }
        super.onDestroy();
    }
}
