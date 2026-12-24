package com.taskchat.app;

import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.OpenableColumns;
import android.view.View;
import android.webkit.MimeTypeMap;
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
import java.io.FileOutputStream;
import java.io.InputStream;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

public class MainActivity extends BridgeActivity {
    private static final String META_PREFS = "taskchat_meta";
    private static final String KEY_LAST_VERSION_CODE = "last_version_code";

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        SplashScreen.installSplashScreen(this);
        EdgeToEdge.enable(this);
        long pendingUpgradeVersion = clearStaleWebCacheOnUpgrade();
        registerPlugin(AlarmPlugin.class);
        registerPlugin(SharePlugin.class);
        super.onCreate(savedInstanceState);
        handleShareIntent(getIntent());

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

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        handleShareIntent(intent);
    }

    private void handleShareIntent(Intent intent) {
        if (intent == null) return;
        String action = intent.getAction();
        String type = intent.getType();
        if (!Intent.ACTION_SEND.equals(action) && !Intent.ACTION_SEND_MULTIPLE.equals(action)) {
            return;
        }

        SharePlugin.cleanupOldStagedDir(this);

        String sharedText = intent.getStringExtra(Intent.EXTRA_TEXT);
        String sharedSubject = intent.getStringExtra(Intent.EXTRA_SUBJECT);
        if (sharedText == null) {
            CharSequence cs = intent.getCharSequenceExtra(Intent.EXTRA_TEXT);
            if (cs != null) sharedText = cs.toString();
        }

        List<SharePlugin.SharedFileEntry> staged = new ArrayList<>();
        if (type != null && type.startsWith("image/")) {
            if (Intent.ACTION_SEND.equals(action)) {
                Uri uri = getStreamUriCompat(intent);
                if (uri != null) {
                    SharePlugin.SharedFileEntry entry = copySharedUriToCache(uri, type);
                    if (entry != null) staged.add(entry);
                }
            } else if (Intent.ACTION_SEND_MULTIPLE.equals(action)) {
                List<Uri> uris = getStreamUrisCompat(intent);
                if (uris != null) {
                    int limit = Math.min(uris.size(), 10);
                    for (int i = 0; i < limit; i++) {
                        SharePlugin.SharedFileEntry entry = copySharedUriToCache(uris.get(i), type);
                        if (entry != null) staged.add(entry);
                    }
                }
            }
        }

        boolean hasText = (sharedText != null && !sharedText.trim().isEmpty())
                || (sharedSubject != null && !sharedSubject.trim().isEmpty());
        if (hasText || !staged.isEmpty()) {
            SharePlugin.receiveSharedPayload(sharedSubject, sharedText, staged);
            intent.removeExtra(Intent.EXTRA_TEXT);
            intent.removeExtra(Intent.EXTRA_SUBJECT);
            intent.removeExtra(Intent.EXTRA_STREAM);
            intent.setAction(Intent.ACTION_MAIN);
        }
    }

    @SuppressWarnings("deprecation")
    private Uri getStreamUriCompat(Intent intent) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            return intent.getParcelableExtra(Intent.EXTRA_STREAM, Uri.class);
        }
        return intent.getParcelableExtra(Intent.EXTRA_STREAM);
    }

    @SuppressWarnings("deprecation")
    private List<Uri> getStreamUrisCompat(Intent intent) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            return intent.getParcelableArrayListExtra(Intent.EXTRA_STREAM, Uri.class);
        }
        return intent.getParcelableArrayListExtra(Intent.EXTRA_STREAM);
    }

    private SharePlugin.SharedFileEntry copySharedUriToCache(Uri uri, String fallbackMime) {
        if (uri == null) return null;
        final long maxBytes = 25L * 1024L * 1024L;
        String mime = getContentResolver().getType(uri);
        if (mime == null || mime.isEmpty() || "image/*".equals(mime)) {
            mime = (fallbackMime != null && !"image/*".equals(fallbackMime)) ? fallbackMime : "image/jpeg";
        }
        if (!mime.toLowerCase().startsWith("image/") || mime.toLowerCase().contains("svg")) {
            return null;
        }

        String displayName = queryDisplayName(uri);
        if (displayName == null || displayName.trim().isEmpty()) {
            String ext = MimeTypeMap.getSingleton().getExtensionFromMimeType(mime);
            displayName = "shared_photo." + (ext != null && !ext.isEmpty() ? ext : "jpg");
        }
        displayName = displayName.replaceAll("[\\\\/:*?\"<>|]", "_");

        String id = UUID.randomUUID().toString().replace("-", "");
        File dir = new File(getCacheDir(), "shared_incoming");
        if (!dir.exists()) dir.mkdirs();
        File outFile = new File(dir, id);

        try (InputStream in = getContentResolver().openInputStream(uri);
             FileOutputStream out = new FileOutputStream(outFile)) {
            if (in == null) return null;
            byte[] buf = new byte[16384];
            long total = 0L;
            int n;
            while ((n = in.read(buf)) != -1) {
                total += n;
                if (total > maxBytes) {
                    outFile.delete();
                    return null;
                }
                out.write(buf, 0, n);
            }
            if (total <= 0L) {
                outFile.delete();
                return null;
            }
            return new SharePlugin.SharedFileEntry(id, displayName, mime, outFile);
        } catch (Exception e) {
            if (outFile.exists()) outFile.delete();
            return null;
        }
    }

    private String queryDisplayName(Uri uri) {
        try (Cursor cursor = getContentResolver().query(
                uri,
                new String[]{OpenableColumns.DISPLAY_NAME},
                null,
                null,
                null
        )) {
            if (cursor != null && cursor.moveToFirst()) {
                int idx = cursor.getColumnIndex(OpenableColumns.DISPLAY_NAME);
                if (idx >= 0) return cursor.getString(idx);
            }
        } catch (Exception ignored) {
        }
        return null;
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
