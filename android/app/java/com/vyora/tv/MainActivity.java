package com.vyora.tv;

import android.app.Activity;
import android.graphics.Color;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.speech.tts.TextToSpeech;
import android.util.Log;
import android.view.KeyEvent;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.ConsoleMessage;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.TextView;

import java.util.Locale;

public class MainActivity extends Activity {

    private static final String TAG = "VyoraTV";
    private static final String INDEX_URL = "file:///android_asset/index.html";

    private FrameLayout root;
    private WebView web;
    private LocalServer localServer;
    private TextToSpeech tts;
    private String defaultWebUserAgent;
    private boolean ttsReady = false;
    private final Handler ui = new Handler(Looper.getMainLooper());

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        try {
        configureWindowForDevice();

        root = new FrameLayout(this);
        root.setBackgroundColor(Color.BLACK);
        root.setLayoutParams(new ViewGroup.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));

        setContentView(root);

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setAllowFileAccess(true);
        s.setAllowContentAccess(true);
        s.setAllowFileAccessFromFileURLs(true);
        s.setAllowUniversalAccessFromFileURLs(true);
        // Keep every navigation inside this WebView. Multiple-window support would
        // let a proxied page (or a target="_blank" link that slipped past the
        // injected click handler) spawn an OS-level browser window, which breaks
        // the self-contained Chrome-like experience.
        s.setSupportMultipleWindows(false);
        s.setJavaScriptCanOpenWindowsAutomatically(false);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_ALWAYS_ALLOW);
        s.setCacheMode(WebSettings.LOAD_DEFAULT);
        defaultWebUserAgent = WebSettings.getDefaultUserAgent(this);
        s.setUserAgentString(defaultWebUserAgent + " VyoraTV/1.0 (Android)");

        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                // Do not intercept or cancel internal iframe, webproxy, or http/https navigations
                return false;
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onConsoleMessage(ConsoleMessage m) {
                Log.d(TAG, "console: " + m.message() + " @" + m.lineNumber());
                return true;
            }
        });
        web.addJavascriptInterface(new TvBridge(this), "VyoraBridge");

        initTts();

        /*
         * The platform engine runs INSIDE the app.
         *
         * The bundle used to be opened from file:///android_asset/index.html.
         * Every relative /api/... URL then resolved to file:///api/... and never
         * answered: no channel logos, no web proxy (the browser could not open
         * a single site) and no downloads. The embedded server serves the same
         * bundle over http://127.0.0.1:<port> and implements the API, so the UI
         * is same-origin with the engine and everything works.
         */
        localServer = new LocalServer(this);
        int port = localServer.start();
        if (port > 0) {
            web.loadUrl("http://127.0.0.1:" + port + "/index.html");
        } else {
            Log.w(TAG, "local server unavailable, falling back to bundled file");
            web.loadUrl(INDEX_URL);
        }
        } catch (Throwable fatal) {
            Log.e(TAG, "fatal startup failure", fatal);
            showStartupFailure(fatal);
        }
    }

    private void showStartupFailure(Throwable error) {
        try {
            FrameLayout failureRoot = new FrameLayout(this);
            failureRoot.setBackgroundColor(Color.rgb(8, 12, 20));
            TextView message = new TextView(this);
            message.setTextColor(Color.WHITE);
            message.setTextSize(16);
            message.setPadding(40, 48, 40, 48);
            String detail = error == null ? "Unknown startup error" :
                    error.getClass().getSimpleName() + ": " +
                    (error.getMessage() == null ? "No details" : error.getMessage());
            message.setText("VYORA TV could not finish starting.\\n\\n" + detail +
                    "\\n\\nPlease share this error with support.");
            failureRoot.addView(message, new FrameLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
            setContentView(failureRoot);
        } catch (Throwable fallbackError) {
            Log.e(TAG, "could not show startup diagnostic", fallbackError);
            finish();
        }
    }

    /** Keep TV immersive while allowing phone status/navigation bars and portrait layout. */
    private void configureWindowForDevice() {
        boolean tv = getPackageManager().hasSystemFeature("android.software.leanback");
        getWindow().setStatusBarColor(Color.rgb(6, 7, 13));
        getWindow().setNavigationBarColor(Color.rgb(6, 7, 13));
        View decor = getWindow().getDecorView();
        if (tv) {
            decor.setSystemUiVisibility(View.SYSTEM_UI_FLAG_FULLSCREEN
                    | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                    | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY);
        } else {
            decor.setSystemUiVisibility(0);
            getWindow().clearFlags(android.view.WindowManager.LayoutParams.FLAG_FULLSCREEN);
        }
    }

    /** Apply a real WebView User-Agent, not only a CSS viewport width. */
    public void setBrowserDisplayMode(String mode) {
        if (web == null) return;
        WebSettings settings = web.getSettings();
        if ("desktop".equalsIgnoreCase(mode)) {
            settings.setUserAgentString("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 VyoraTV/1.0");
        } else if ("mobile".equalsIgnoreCase(mode)) {
            settings.setUserAgentString("Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36 VyoraTV/1.0");
        } else {
            settings.setUserAgentString((defaultWebUserAgent == null ? WebSettings.getDefaultUserAgent(this) : defaultWebUserAgent)
                    + " VyoraTV/1.0 (Android)");
        }
    }

    private void initTts() {
        try {
            tts = new TextToSpeech(this, new TextToSpeech.OnInitListener() {
                @Override
                public void onInit(int status) {
                    ttsReady = (status == TextToSpeech.SUCCESS);
                    if (ttsReady) {
                        try {
                            tts.setLanguage(Locale.US);
                        } catch (Throwable ignored) {
                        }
                    }
                }
            });
        } catch (Throwable t) {
            Log.e(TAG, "tts init failed", t);
        }
    }

    public void speak(String text) {
        if (text == null || text.trim().isEmpty()) return;
        ui.post(new Runnable() {
            @Override
            public void run() {
                if (ttsReady && tts != null) {
                    try {
                        tts.speak(text, TextToSpeech.QUEUE_FLUSH, null, "vyora-ad");
                    } catch (Throwable ignored) {
                    }
                }
            }
        });
    }

    /** Base URL of the embedded engine (used to resolve relative app URLs). */
    public String localBaseUrl() {
        int p = localServer != null ? localServer.getPort() : -1;
        return p > 0 ? ("http://127.0.0.1:" + p) : "http://127.0.0.1:8787";
    }

    private void showOverlay(String title, String detail) {
        String text = title == null ? "" : title;
        if (detail != null && !detail.isEmpty()) {
            text = text + "\n" + detail;
        }
        text = text + "\n" + getString(R.string.player_hint);
        overlay.setText(text);
        overlay.setVisibility(View.VISIBLE);
        overlay.bringToFront();
        ui.removeCallbacks(hideOverlay);
        ui.postDelayed(hideOverlay, 5000);
    }

    private final Runnable hideOverlay = new Runnable() {
        @Override
        public void run() {
            if (player != null && player.isActive()) {
                overlay.setVisibility(View.GONE);
            }
        }
    };

    public void setPlayerVolume(float v) {
        player.setVolume(Math.max(0f, Math.min(1f, v)));
    }

    public float getPlayerVolume() {
        return player.getVolume();
    }

    public void toggleMute() {
        float v = player.getVolume();
        setPlayerVolume(v <= 0.01f ? 1f : 0f);
    }

    /* ---------------- remote keys ---------------- */

    private void dispatchKey(String key) {
        // Deliver remote input to the focused DOM control so React handlers,
        // text fields, and TV spatial-navigation logic see the same target.
        // Enter activates focused controls explicitly because synthetic DOM
        // KeyboardEvents do not trigger the browser's native default click.
        String script = "(function(){"
                + "var key='" + key + "';"
                + "var target=document.activeElement||document.body;"
                + "if(key==='Enter'&&target&&target.matches('button:not([disabled]),a[href],[role=button],[role=tab]')){target.click();return;}"
                + "target.dispatchEvent(new KeyboardEvent('keydown',{key:key,bubbles:true,cancelable:true}));"
                + "})()";
        web.evaluateJavascript(script, null);
    }

    @Override
    public boolean onKeyDown(int keyCode, KeyEvent event) {
        switch (keyCode) {
            case KeyEvent.KEYCODE_CHANNEL_UP:
            case KeyEvent.KEYCODE_DPAD_UP:
                dispatchKey(event.getKeyCode() == KeyEvent.KEYCODE_CHANNEL_UP ? "ChannelUp" : "ArrowUp");
                return true;
            case KeyEvent.KEYCODE_CHANNEL_DOWN:
            case KeyEvent.KEYCODE_DPAD_DOWN:
                dispatchKey(event.getKeyCode() == KeyEvent.KEYCODE_CHANNEL_DOWN ? "ChannelDown" : "ArrowDown");
                return true;
            case KeyEvent.KEYCODE_DPAD_LEFT:
                dispatchKey("ArrowLeft");
                return true;
            case KeyEvent.KEYCODE_DPAD_RIGHT:
                dispatchKey("ArrowRight");
                return true;
            case KeyEvent.KEYCODE_DPAD_CENTER:
            case KeyEvent.KEYCODE_ENTER:
                dispatchKey("Enter");
                return true;
            case KeyEvent.KEYCODE_BACK:
                handleBackNavigation();
                return true;
            default:
                return super.onKeyDown(keyCode, event);
        }
    }

    /**
     * Route Android phone gesture/back-button and TV remote BACK through the
     * web app first. Only finish the Activity when the web UI has no prior
     * screen to return to.
     */
    private void handleBackNavigation() {
        if (web == null) {
            finish();
            return;
        }
        web.evaluateJavascript(
                "(function(){try{return window.__vyoraBack ? window.__vyoraBack() : 'exit';}catch(e){return 'exit';}})()",
                value -> {
                    if (value == null || !"true".equals(value.replace("\"", ""))) {
                        finish();
                    }
                });
    }

    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        handleBackNavigation();
    }

    @Override
    protected void onPause() {
        super.onPause();
        if (web != null) web.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (web != null) web.onResume();
    }

    @Override
    protected void onDestroy() {
        if (localServer != null) localServer.stop();
        if (tts != null) {
            try {
                tts.stop();
                tts.shutdown();
            } catch (Throwable ignored) {
            }
        }
        if (web != null) {
            web.removeJavascriptInterface("VyoraBridge");
            web.destroy();
        }
        super.onDestroy();
    }
}
