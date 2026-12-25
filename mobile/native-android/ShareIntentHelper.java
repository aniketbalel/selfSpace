package com.taskchat.app;

import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.provider.OpenableColumns;
import android.util.Base64;
import android.webkit.MimeTypeMap;
import org.json.JSONArray;
import org.json.JSONObject;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

public final class ShareIntentHelper {
    private static final Object LOCK = new Object();
    private static JSONObject pendingShare = null;
    private static final Map<String, SharedFileEntry> stagedFiles = new HashMap<>();

    public static class SharedFileEntry {
        public final String id;
        public final String name;
        public final String mime;
        public final File file;

        public SharedFileEntry(String id, String name, String mime, File file) {
            this.id = id;
            this.name = name;
            this.mime = mime;
            this.file = file;
        }
    }

    private ShareIntentHelper() {}

    public static void handleShareIntent(Activity activity, Intent intent) {
        if (activity == null || intent == null) return;
        String action = intent.getAction();
        String type = intent.getType();
        if (!Intent.ACTION_SEND.equals(action) && !Intent.ACTION_SEND_MULTIPLE.equals(action)) {
            return;
        }

        cleanupOldStagedDir(activity);

        String sharedText = intent.getStringExtra(Intent.EXTRA_TEXT);
        String sharedSubject = intent.getStringExtra(Intent.EXTRA_SUBJECT);
        if (sharedText == null) {
            CharSequence cs = intent.getCharSequenceExtra(Intent.EXTRA_TEXT);
            if (cs != null) sharedText = cs.toString();
        }

        List<SharedFileEntry> staged = new ArrayList<>();
        if (type != null && type.startsWith("image/")) {
            if (Intent.ACTION_SEND.equals(action)) {
                Uri uri = getStreamUriCompat(intent);
                if (uri != null) {
                    SharedFileEntry entry = copySharedUriToCache(activity, uri, type);
                    if (entry != null) staged.add(entry);
                }
            } else if (Intent.ACTION_SEND_MULTIPLE.equals(action)) {
                List<Uri> uris = getStreamUrisCompat(intent);
                if (uris != null) {
                    int limit = Math.min(uris.size(), 10);
                    for (int i = 0; i < limit; i++) {
                        SharedFileEntry entry = copySharedUriToCache(activity, uris.get(i), type);
                        if (entry != null) staged.add(entry);
                    }
                }
            }
        }

        boolean hasText = (sharedText != null && !sharedText.trim().isEmpty())
                || (sharedSubject != null && !sharedSubject.trim().isEmpty());
        if (hasText || !staged.isEmpty()) {
            receiveSharedPayload(sharedSubject, sharedText, staged);
            intent.removeExtra(Intent.EXTRA_TEXT);
            intent.removeExtra(Intent.EXTRA_SUBJECT);
            intent.removeExtra(Intent.EXTRA_STREAM);
            intent.setAction(Intent.ACTION_MAIN);
        }
    }

    private static void receiveSharedPayload(String subject, String text, List<SharedFileEntry> files) {
        String cleanText = text != null ? text.trim() : "";
        String cleanSubject = subject != null ? subject.trim() : "";
        boolean hasFiles = files != null && !files.isEmpty();
        if (cleanText.isEmpty() && cleanSubject.isEmpty() && !hasFiles) return;

        JSONArray filesArr = new JSONArray();
        JSONObject payload = new JSONObject();
        try {
            synchronized (LOCK) {
                if (hasFiles) {
                    for (SharedFileEntry entry : files) {
                        stagedFiles.put(entry.id, entry);
                        JSONObject item = new JSONObject();
                        item.put("id", entry.id);
                        item.put("name", entry.name);
                        item.put("mime", entry.mime);
                        item.put("size", entry.file.length());
                        filesArr.put(item);
                    }
                }
            }
            payload.put("subject", cleanSubject);
            payload.put("text", cleanText);
            payload.put("files", filesArr);
        } catch (Exception ignored) {
            return;
        }

        synchronized (LOCK) {
            pendingShare = payload;
        }

        TaskChatNativeModule.emitShareEvent(payload.toString());
    }

    public static String drainPendingShareJson() {
        JSONObject result;
        synchronized (LOCK) {
            result = pendingShare;
            pendingShare = null;
        }
        return result != null ? result.toString() : null;
    }

    public static JSONObject readSharedFile(String id) throws Exception {
        if (id == null || !id.matches("^[a-zA-Z0-9_-]{4,80}$")) {
            throw new IllegalArgumentException("Invalid shared file id");
        }
        SharedFileEntry entry;
        synchronized (LOCK) {
            entry = stagedFiles.remove(id);
        }
        if (entry == null || entry.file == null || !entry.file.exists()) {
            throw new IllegalStateException("Shared file not found");
        }
        try (FileInputStream fis = new FileInputStream(entry.file);
             ByteArrayOutputStream bos = new ByteArrayOutputStream()) {
            byte[] buf = new byte[16384];
            int n;
            while ((n = fis.read(buf)) != -1) {
                bos.write(buf, 0, n);
            }
            String b64 = Base64.encodeToString(bos.toByteArray(), Base64.NO_WRAP);
            JSONObject ret = new JSONObject();
            ret.put("name", entry.name);
            ret.put("mime", entry.mime);
            ret.put("base64", b64);
            return ret;
        } finally {
            try {
                entry.file.delete();
            } catch (Exception ignored) {}
        }
    }

    public static void discardSharedFiles(List<String> ids) {
        if (ids == null || ids.isEmpty()) return;
        synchronized (LOCK) {
            for (String id : ids) {
                SharedFileEntry entry = stagedFiles.remove(id);
                if (entry != null && entry.file != null) {
                    try {
                        entry.file.delete();
                    } catch (Exception ignored) {}
                }
            }
        }
    }

    @SuppressWarnings("deprecation")
    private static Uri getStreamUriCompat(Intent intent) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            return intent.getParcelableExtra(Intent.EXTRA_STREAM, Uri.class);
        }
        return intent.getParcelableExtra(Intent.EXTRA_STREAM);
    }

    @SuppressWarnings("deprecation")
    private static List<Uri> getStreamUrisCompat(Intent intent) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            return intent.getParcelableArrayListExtra(Intent.EXTRA_STREAM, Uri.class);
        }
        return intent.getParcelableArrayListExtra(Intent.EXTRA_STREAM);
    }

    private static SharedFileEntry copySharedUriToCache(Context ctx, Uri uri, String fallbackMime) {
        if (uri == null) return null;
        final long maxBytes = 25L * 1024L * 1024L;
        String mime = ctx.getContentResolver().getType(uri);
        if (mime == null || mime.isEmpty() || "image/*".equals(mime)) {
            mime = (fallbackMime != null && !"image/*".equals(fallbackMime)) ? fallbackMime : "image/jpeg";
        }
        if (!mime.toLowerCase().startsWith("image/") || mime.toLowerCase().contains("svg")) {
            return null;
        }

        String displayName = queryDisplayName(ctx, uri);
        if (displayName == null || displayName.trim().isEmpty()) {
            String ext = MimeTypeMap.getSingleton().getExtensionFromMimeType(mime);
            displayName = "shared_photo." + (ext != null && !ext.isEmpty() ? ext : "jpg");
        }
        displayName = displayName.replaceAll("[\\\\/:*?\"<>|]", "_");

        String id = UUID.randomUUID().toString().replace("-", "");
        File dir = new File(ctx.getCacheDir(), "shared_incoming");
        if (!dir.exists()) dir.mkdirs();
        File outFile = new File(dir, id);

        try (InputStream in = ctx.getContentResolver().openInputStream(uri);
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
            return new SharedFileEntry(id, displayName, mime, outFile);
        } catch (Exception e) {
            if (outFile.exists()) outFile.delete();
            return null;
        }
    }

    private static String queryDisplayName(Context ctx, Uri uri) {
        try (Cursor cursor = ctx.getContentResolver().query(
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
        } catch (Exception ignored) {}
        return null;
    }

    public static void cleanupOldStagedDir(Context ctx) {
        try {
            File dir = new File(ctx.getCacheDir(), "shared_incoming");
            if (!dir.exists()) return;
            long cutoff = System.currentTimeMillis() - (6L * 60L * 60L * 1000L);
            File[] list = dir.listFiles();
            if (list != null) {
                for (File f : list) {
                    if (f.lastModified() < cutoff) f.delete();
                }
            }
        } catch (Exception ignored) {}
    }
}
