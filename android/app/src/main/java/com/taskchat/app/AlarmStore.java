package com.taskchat.app;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;
import org.json.JSONArray;
import org.json.JSONObject;
import java.util.HashMap;
import java.util.Iterator;
import java.util.Map;

public final class AlarmStore {
    private static final String PREFS = "taskchat_native_alarms_v1";
    private static final String KEY_ALARMS = "scheduled_alarms";
    private static final String KEY_ACTIONS = "pending_actions";
    public static final String ACTION_TRIGGER_ALARM = "com.taskchat.app.ACTION_TRIGGER_ALARM";

    private AlarmStore() {}

    public static synchronized Map<Integer, JSONObject> loadAlarms(Context ctx) {
        Map<Integer, JSONObject> map = new HashMap<>();
        SharedPreferences sp = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        String raw = sp.getString(KEY_ALARMS, "{}");
        try {
            JSONObject obj = new JSONObject(raw);
            Iterator<String> keys = obj.keys();
            while (keys.hasNext()) {
                String k = keys.next();
                int id = Integer.parseInt(k);
                JSONObject item = obj.optJSONObject(k);
                if (item != null) map.put(id, item);
            }
        } catch (Exception ignored) {}
        return map;
    }

    public static synchronized void saveAlarms(Context ctx, Map<Integer, JSONObject> map) {
        JSONObject obj = new JSONObject();
        for (Map.Entry<Integer, JSONObject> entry : map.entrySet()) {
            try {
                obj.put(String.valueOf(entry.getKey()), entry.getValue());
            } catch (Exception ignored) {}
        }
        ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
                .edit()
                .putString(KEY_ALARMS, obj.toString())
                .apply();
    }

    public static synchronized void removeAlarmRecord(Context ctx, int id) {
        Map<Integer, JSONObject> map = loadAlarms(ctx);
        if (map.remove(id) != null) {
            saveAlarms(ctx, map);
        }
    }

    public static synchronized void queueAction(Context ctx, String action, String messageId, String projectId) {
        SharedPreferences sp = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        String raw = sp.getString(KEY_ACTIONS, "[]");
        try {
            JSONArray arr = new JSONArray(raw);
            JSONObject item = new JSONObject();
            item.put("action", action);
            item.put("messageId", messageId != null ? messageId : "");
            item.put("projectId", projectId != null ? projectId : "");
            arr.put(item);
            sp.edit().putString(KEY_ACTIONS, arr.toString()).apply();
        } catch (Exception ignored) {}
    }

    public static synchronized JSONArray drainActions(Context ctx) {
        SharedPreferences sp = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        String raw = sp.getString(KEY_ACTIONS, "[]");
        sp.edit().putString(KEY_ACTIONS, "[]").apply();
        try {
            return new JSONArray(raw);
        } catch (Exception e) {
            return new JSONArray();
        }
    }

    private static PendingIntent buildTriggerPendingIntent(
            Context ctx,
            int id,
            String messageId,
            String projectId,
            String title,
            String body
    ) {
        Intent intent = new Intent(ctx, AlarmReceiver.class);
        intent.setAction(ACTION_TRIGGER_ALARM);
        intent.putExtra("id", id);
        intent.putExtra("messageId", messageId);
        intent.putExtra("projectId", projectId);
        intent.putExtra("title", title);
        intent.putExtra("body", body);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            flags |= PendingIntent.FLAG_IMMUTABLE;
        }
        return PendingIntent.getBroadcast(ctx, id, intent, flags);
    }

    private static PendingIntent buildShowPendingIntent(Context ctx, int id) {
        Intent show = new Intent(ctx, MainActivity.class);
        show.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            flags |= PendingIntent.FLAG_IMMUTABLE;
        }
        return PendingIntent.getActivity(ctx, id, show, flags);
    }

    public static void scheduleSystemAlarm(
            Context ctx,
            int id,
            String messageId,
            String projectId,
            String title,
            String body,
            long atMs
    ) {
        AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;
        PendingIntent pi = buildTriggerPendingIntent(ctx, id, messageId, projectId, title, body);
        try {
            AlarmManager.AlarmClockInfo info = new AlarmManager.AlarmClockInfo(atMs, buildShowPendingIntent(ctx, id));
            am.setAlarmClock(info, pi);
        } catch (SecurityException se) {
            try {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                    am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, atMs, pi);
                } else {
                    am.setExact(AlarmManager.RTC_WAKEUP, atMs, pi);
                }
            } catch (Exception ignored) {
                am.set(AlarmManager.RTC_WAKEUP, atMs, pi);
            }
        }
    }

    public static void cancelSystemAlarm(Context ctx, int id) {
        AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;
        PendingIntent pi = buildTriggerPendingIntent(ctx, id, "", "", "", "");
        am.cancel(pi);
        pi.cancel();
    }
}
