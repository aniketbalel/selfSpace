package com.taskchat.app;

import android.content.SharedPreferences;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import androidx.activity.EdgeToEdge;
import androidx.activity.OnBackPressedCallback;
import androidx.core.content.pm.PackageInfoCompat;
import androidx.core.graphics.Insets;
import androidx.core.splashscreen.SplashScreen;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;
import java.io.File;

public class MainActivity extends BridgeActivity {
    private static final String META_PREFS = "taskchat_meta";
    private static final String KEY_LAST_VERSION_CODE = "last_version_code";

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        SplashScreen.installSplashScreen(this);
        EdgeToEdge.enable(this);
        long pendingUpgradeVersion = clearStaleWebCacheOnUpgrade();
        registerPlugin(AlarmPlugin.class);
        super.onCreate(savedInstanceState);

        if (pendingUpgradeVersion >= 0L && getBridge() != null && getBridge().getWebView() != null) {
            getBridge().getWebView().clearCache(true);
            getSharedPreferences(META_PREFS, MODE_PRIVATE)
                    .edit()
                    .putLong(KEY_LAST_VERSION_CODE, pendingUpgradeVersion)
                    .apply();
        }

        // Ensure dark background behind status bar & bottom navigation bar
        int barBg = Color.parseColor("#0b141a");
        getWindow().getDecorView().setBackgroundColor(barBg);

        WindowInsetsControllerCompat controller =
                WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
        if (controller != null) {
            controller.setAppearanceLightStatusBars(false);
            controller.setAppearanceLightNavigationBars(false);
        }

        // Pad root content only for system bars & cutout not already consumed by Capacitor SystemBars.
        // Do NOT include WindowInsetsCompat.Type.ime() here: SystemBars already pads decorView for the IME,
        // so applying ime() again on content double-counts the keyboard height and collapses the WebView.
        View content = findViewById(android.R.id.content);
        if (content != null) {
            content.setBackgroundColor(barBg);
            ViewCompat.setOnApplyWindowInsetsListener(content, (v, windowInsets) -> {
                Insets insets = windowInsets.getInsets(
                        WindowInsetsCompat.Type.systemBars()
                        | WindowInsetsCompat.Type.displayCutout()
                );
                v.setPadding(insets.left, insets.top, insets.right, insets.bottom);
                return new WindowInsetsCompat.Builder(windowInsets)
                        .setInsets(
                                WindowInsetsCompat.Type.systemBars()
                                | WindowInsetsCompat.Type.displayCutout(),
                                Insets.NONE
                        )
                        .build();
            });
            ViewCompat.requestApplyInsets(content);
        }

        // Route Android hardware/gesture back to React (chat/modals -> root -> background)
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                if (getBridge() != null && getBridge().getWebView() != null) {
                    getBridge().getWebView().evaluateJavascript(
                            "window.__taskchatHandleBack ? window.__taskchatHandleBack() : false",
                            value -> {
                                if (!isFinishing() && !isDestroyed() && !"true".equals(value)) {
                                    moveTaskToBack(true);
                                }
                            }
                    );
                } else if (!isFinishing() && !isDestroyed()) {
                    moveTaskToBack(true);
                }
            }
        });
    }

    @SuppressWarnings("deprecation")
    private PackageInfo getCurrentPackageInfo() throws PackageManager.NameNotFoundException {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            return getPackageManager().getPackageInfo(
                    getPackageName(),
                    PackageManager.PackageInfoFlags.of(0)
            );
        }
        return getPackageManager().getPackageInfo(getPackageName(), 0);
    }

    /**
     * Clears WebView HTTP, V8 code, and leftover Service Worker caches whenever the APK
     * versionCode changes so in-place APK updates immediately load the newly bundled UI
     * without wiping IndexedDB or LocalStorage user data.
     *
     * @return the new versionCode to persist after WebView.clearCache(true) completes, or -1L if unchanged.
     */
    private long clearStaleWebCacheOnUpgrade() {
        try {
            PackageInfo pkgInfo = getCurrentPackageInfo();
            long currentVersion = PackageInfoCompat.getLongVersionCode(pkgInfo);
            SharedPreferences prefs = getSharedPreferences(META_PREFS, MODE_PRIVATE);
            long lastVersion = prefs.getLong(KEY_LAST_VERSION_CODE, -1L);
            if (lastVersion != currentVersion) {
                File dataDir = new File(getApplicationInfo().dataDir);
                String[] cacheDirs = new String[] {
                        "app_webview/Default/Service Worker",
                        "app_webview/Default/Cache",
                        "app_webview/Default/Code Cache",
                        "app_webview/Service Worker",
                        "cache/WebView"
                };
                for (String rel : cacheDirs) {
                    deleteRecursively(new File(dataDir, rel));
                }
                return currentVersion;
            }
        } catch (Exception ignored) {
        }
        return -1L;
    }

    private void deleteRecursively(File target) {
        if (target == null || !target.exists()) return;
        File[] children = target.listFiles();
        if (children != null) {
            for (File child : children) {
                deleteRecursively(child);
            }
        }
        target.delete();
    }
}
