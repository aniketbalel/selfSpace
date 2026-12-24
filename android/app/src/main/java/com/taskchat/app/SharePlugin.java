package com.taskchat.app;

import android.content.Context;
import android.util.Base64;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

@CapacitorPlugin(name = "TaskChatShare")
public class SharePlugin extends Plugin {
    private static final Object LOCK = new Object();
    private static JSObject pendingShare = null;
    private static SharePlugin activeInstance = null;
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

    @Override
    public void load() {
        super.load();
        synchronized (LOCK) {
            activeInstance = this;
        }
    }

    @Override
    protected void handleOnDestroy() {
        synchronized (LOCK) {
            if (activeInstance == this) {
                activeInstance = null;
            }
        }
        super.handleOnDestroy();
    }

    public static void receiveSharedPayload(String subject, String text, List<SharedFileEntry> files) {
        String cleanText = text != null ? text.trim() : "";
        String cleanSubject = subject != null ? subject.trim() : "";
        boolean hasFiles = files != null && !files.isEmpty();
        if (cleanText.isEmpty() && cleanSubject.isEmpty() && !hasFiles) return;

        JSArray filesArr = new JSArray();
        synchronized (LOCK) {
            if (hasFiles) {
                for (SharedFileEntry entry : files) {
                    stagedFiles.put(entry.id, entry);
                    JSObject item = new JSObject();
                    item.put("id", entry.id);
                    item.put("name", entry.name);
                    item.put("mime", entry.mime);
                    item.put("size", entry.file.length());
                    filesArr.put(item);
                }
            }
        }

        JSObject payload = new JSObject();
        payload.put("subject", cleanSubject);
        payload.put("text", cleanText);
        payload.put("files", filesArr);

        SharePlugin instance;
        synchronized (LOCK) {
            pendingShare = payload;
            instance = activeInstance;
        }

        if (instance != null) {
            JSObject eventCopy = new JSObject();
            eventCopy.put("subject", cleanSubject);
            eventCopy.put("text", cleanText);
            eventCopy.put("files", filesArr);
            instance.notifyListeners("shareReceived", eventCopy);
        }
    }

    @PluginMethod
    public void drainPendingShare(PluginCall call) {
        JSObject result;
        synchronized (LOCK) {
            result = pendingShare;
            pendingShare = null;
        }
        JSObject ret = new JSObject();
        ret.put("share", result);
        call.resolve(ret);
    }

    @PluginMethod
    public void readSharedFile(PluginCall call) {
        String id = call.getString("id", "");
        if (id == null || !id.matches("^[a-zA-Z0-9_-]{4,80}$")) {
            call.reject("Invalid shared file id");
            return;
        }
        SharedFileEntry entry;
        synchronized (LOCK) {
            entry = stagedFiles.remove(id);
        }
        if (entry == null || entry.file == null || !entry.file.exists()) {
            call.reject("Shared file not found");
            return;
        }
        try (FileInputStream fis = new FileInputStream(entry.file);
             ByteArrayOutputStream bos = new ByteArrayOutputStream()) {
            byte[] buf = new byte[16384];
            int n;
            while ((n = fis.read(buf)) != -1) {
                bos.write(buf, 0, n);
            }
            String b64 = Base64.encodeToString(bos.toByteArray(), Base64.NO_WRAP);
            JSObject ret = new JSObject();
            ret.put("name", entry.name);
            ret.put("mime", entry.mime);
            ret.put("base64", b64);
            call.resolve(ret);
        } catch (Exception err) {
            call.reject("Failed to read shared file: " + err.getMessage());
        } finally {
            try {
                entry.file.delete();
            } catch (Exception ignored) {
            }
        }
    }

    @PluginMethod
    public void discardSharedFiles(PluginCall call) {
        JSArray ids = call.getArray("ids");
        if (ids != null) {
            synchronized (LOCK) {
                for (int i = 0; i < ids.length(); i++) {
                    String id = ids.optString(i, "");
                    SharedFileEntry entry = stagedFiles.remove(id);
                    if (entry != null && entry.file != null) {
                        try {
                            entry.file.delete();
                        } catch (Exception ignored) {
                        }
                    }
                }
            }
        }
        call.resolve();
    }

    public static void cleanupOldStagedDir(Context ctx) {
        try {
            File dir = new File(ctx.getCacheDir(), "shared_incoming");
            if (!dir.exists()) return;
            long cutoff = System.currentTimeMillis() - (6L * 60L * 60L * 1000L);
            File[] list = dir.listFiles();
            if (list != null) {
                for (File f : list) {
                    if (f.lastModified() < cutoff) {
                        f.delete();
                    }
                }
            }
        } catch (Exception ignored) {
        }
    }
}
