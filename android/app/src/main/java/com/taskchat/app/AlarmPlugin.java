package com.taskchat.app;

import android.app.NotificationManager;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import org.json.JSONArray;
import org.json.JSONObject;
import java.util.HashMap;
import java.util.Map;

@CapacitorPlugin(name = "TaskChatAlarm")
public class AlarmPlugin extends Plugin {

    @PluginMethod
    public void syncAlarms(PluginCall call) {
        Context ctx = getContext();
        JSArray incoming = call.getArray("alarms");
        Map<Integer, JSONObject> existing = AlarmStore.loadAlarms(ctx);
        Map<Integer, JSONObject> next = new HashMap<>();
        long now = System.currentTimeMillis();

        if (incoming != null) {
            for (int i = 0; i < incoming.length(); i++) {
                JSONObject item = incoming.optJSONObject(i);
                if (item == null) continue;
                int id = item.optInt("id", 0);
                long atMs = item.optLong("atMs", 0L);
                if (id <= 0 || atMs <= now + 1000L) continue;

                String messageId = item.optString("messageId", "");
                String projectId = item.optString("projectId", "");
                String title = item.optString("title", "TaskChat Alarm");
                String body = item.optString("body", "Scheduled task");

                JSONObject prev = existing.get(id);
                boolean unchanged = prev != null
                        && Math.abs(prev.optLong("atMs", 0L) - atMs) <= 1000L
                        && title.equals(prev.optString("title", ""))
                        && body.equals(prev.optString("body", ""));

                if (!unchanged) {
                    AlarmStore.scheduleSystemAlarm(ctx, id, messageId, projectId, title, body, atMs);
                }
                next.put(id, item);
            }
        }

        for (Integer oldId : existing.keySet()) {
            if (!next.containsKey(oldId)) {
                AlarmStore.cancelSystemAlarm(ctx, oldId);
            }
        }

        AlarmStore.saveAlarms(ctx, next);
        call.resolve();
    }

    @PluginMethod
    public void cancelAllAlarms(PluginCall call) {
        Context ctx = getContext();
        Map<Integer, JSONObject> existing = AlarmStore.loadAlarms(ctx);
        for (Integer id : existing.keySet()) {
            AlarmStore.cancelSystemAlarm(ctx, id);
        }
        AlarmStore.saveAlarms(ctx, new HashMap<>());
        call.resolve();
    }

    @PluginMethod
    public void drainPendingActions(PluginCall call) {
        JSONArray actions = AlarmStore.drainActions(getContext());
        JSObject ret = new JSObject();
        ret.put("actions", actions);
        call.resolve(ret);
    }

    @PluginMethod
    public void checkFullScreenIntentPermission(PluginCall call) {
        boolean granted = true;
        if (Build.VERSION.SDK_INT >= 34) {
            NotificationManager nm = (NotificationManager) getContext().getSystemService(Context.NOTIFICATION_SERVICE);
            granted = nm != null && nm.canUseFullScreenIntent();
        }
        JSObject ret = new JSObject();
        ret.put("granted", granted);
        call.resolve(ret);
    }

    @PluginMethod
    public void openFullScreenIntentSettings(PluginCall call) {
        try {
            if (Build.VERSION.SDK_INT >= 34) {
                Intent intent = new Intent("android.settings.MANAGE_APP_USE_FULL_SCREEN_INTENT");
                intent.setData(Uri.parse("package:" + getContext().getPackageName()));
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                getContext().startActivity(intent);
            } else {
                Intent intent = new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS);
                intent.putExtra(Settings.EXTRA_APP_PACKAGE, getContext().getPackageName());
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                getContext().startActivity(intent);
            }
        } catch (Exception ignored) {}
        call.resolve();
    }
}
