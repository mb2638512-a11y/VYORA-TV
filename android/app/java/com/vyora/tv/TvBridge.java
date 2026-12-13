package com.vyora.tv;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.util.Log;
import android.webkit.JavascriptInterface;
import android.widget.Toast;

/** Android shell bridge. It deliberately contains no media playback engine. */
public class TvBridge {
    private static final String TAG = "VyoraBridge";
    private final MainActivity act;

    public TvBridge(MainActivity act) {
        this.act = act;
    }

    /** Hand the provider URL to Android's own app chooser / registered handler. */
    @JavascriptInterface
    public void openExternal(final String url, final String referer, final String ua) {
        act.runOnUiThread(() -> {
            if (url == null || url.trim().isEmpty()) return;
            try {
                Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
                if (referer != null && !referer.isEmpty()) {
                    intent.putExtra("http-referrer", referer);
                    intent.putExtra("Referer", referer);
                }
                if (ua != null && !ua.isEmpty()) {
                    intent.putExtra("http-user-agent", ua);
                    intent.putExtra("User-Agent", ua);
                }
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                if (intent.resolveActivity(act.getPackageManager()) == null) {
                    Toast.makeText(act,
                            "No installed app can open this provider source.",
                            Toast.LENGTH_LONG).show();
                    return;
                }
                act.startActivity(intent);
            } catch (Throwable error) {
                Log.e(TAG, "Provider handoff failed", error);
                Toast.makeText(act, "Could not open the provider source.", Toast.LENGTH_LONG).show();
            }
        });
    }

    @JavascriptInterface
    public void speak(final String text) {
        act.speak(text);
    }

    @JavascriptInterface
    public void setBrowserDisplayMode(final String mode) {
        act.runOnUiThread(() -> act.setBrowserDisplayMode(mode));
    }

    @JavascriptInterface
    public void installApk(final String urlOrPath) {
        act.runOnUiThread(() -> {
            try {
                String target = urlOrPath;
                if (target != null && target.startsWith("/")) {
                    target = act.localBaseUrl() + target;
                }
                Intent intent = new Intent(Intent.ACTION_VIEW);
                intent.setDataAndType(Uri.parse(target), "application/vnd.android.package-archive");
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_GRANT_READ_URI_PERMISSION);
                act.startActivity(intent);
            } catch (Throwable error) {
                Log.e(TAG, "installApk failed", error);
                try {
                    String target = urlOrPath;
                    if (target != null && target.startsWith("/")) target = act.localBaseUrl() + target;
                    Intent fallback = new Intent(Intent.ACTION_VIEW, Uri.parse(target));
                    fallback.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    act.startActivity(fallback);
                } catch (Throwable fallbackError) {
                    Log.e(TAG, "APK download fallback failed", fallbackError);
                }
            }
        });
    }

    @JavascriptInterface
    public void exitApp() {
        act.runOnUiThread(act::finish);
    }

    @JavascriptInterface
    public void toast(final String message) {
        act.runOnUiThread(() ->
                Toast.makeText(act, message == null ? "" : message, Toast.LENGTH_LONG).show());
    }
}
