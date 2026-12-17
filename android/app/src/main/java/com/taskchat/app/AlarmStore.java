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
                try {
                    int id = Integer.parseInt(k);
                    JSONObject item = obj.optJSONObject(k);
                    if (item != null) map.put(id, item);
                } catch (NumberFormatException ignored) {
                    // Ignore malformed key without dropping remaining alarms
                }
            }
        } catch (Exception ignored) {}
        return map;
    }

    public static synchronized void saveAlarms(Context ctx, Map<Integer, JSONObject> map) {
        saveAlarmsInternal(ctx, map, false);
    }

    private static void saveAlarmsInternal(Context ctx, Map<Integer, JSONObject> map, boolean synchronous) {
        JSONObject obj = new JSONObject();
        for (Map.Entry<Integer, JSONObject> entry : map.entrySet()) {
            try {
                obj.put(String.valueOf(entry.getKey()), entry.getValue());
            } catch (Exception ignored) {}
        }
        SharedPreferences.Editor editor = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
                .edit()
                .putString(KEY_ALARMS, obj.toString());
        if (synchronous) {
            editor.commit();
        } else {
            editor.apply();
        }
    }

    public static synchronized void syncAlarms(Context ctx, JSONArray incoming) {
        Map<Integer, JSONObject> existing = loadAlarms(ctx);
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
                        && messageId.equals(prev.optString("messageId", ""))
                        && projectId.equals(prev.optString("projectId", ""))
                        && title.equals(prev.optString("title", ""))
                        && body.equals(prev.optString("body", ""));

                if (!unchanged) {
                    scheduleSystemAlarm(ctx, id, messageId, projectId, title, body, atMs);
                }
                next.put(id, item);
            }
        }

        for (Integer oldId : existing.keySet()) {
            if (!next.containsKey(oldId)) {
                cancelSystemAlarm(ctx, oldId);
            }
        }

        saveAlarmsInternal(ctx, next, false);
    }

    public static synchronized void cancelAllAlarms(Context ctx) {
        Map<Integer, JSONObject> existing = loadAlarms(ctx);
        for (Integer id : existing.keySet()) {
            cancelSystemAlarm(ctx, id);
        }
        saveAlarmsInternal(ctx, new HashMap<>(), false);
    }

    public static synchronized void upsertAlarmRecord(
            Context ctx,
            int id,
            String messageId,
            String projectId,
            String title,
            String body,
            long atMs
    ) {
        Map<Integer, JSONObject> map = loadAlarms(ctx);
        try {
            JSONObject item = new JSONObject();
            item.put("id", id);
            item.put("messageId", messageId != null ? messageId : "");
            item.put("projectId", projectId != null ? projectId : "");
            item.put("title", title != null ? title : "TaskChat Alarm");
            item.put("body", body != null ? body : "Scheduled task");
            item.put("atMs", atMs);
            map.put(id, item);
            saveAlarmsInternal(ctx, map, true);
        } catch (Exception ignored) {}
    }

    public static synchronized void removeAlarmRecord(Context ctx, int id) {
        Map<Integer, JSONObject> map = loadAlarms(ctx);
        if (map.remove(id) != null) {
            saveAlarmsInternal(ctx, map, true);
        }
    }

    public static synchronized void rescheduleAfterBoot(Context ctx) {
        long now = System.currentTimeMillis();
        Map<Integer, JSONObject> alarms = loadAlarms(ctx);
        Map<Integer, JSONObject> active = new HashMap<>();
        boolean pruned = false;

        for (Map.Entry<Integer, JSONObject> entry : alarms.entrySet()) {
            JSONObject obj = entry.getValue();
            long atMs = obj.optLong("atMs", 0L);
            if (atMs > now + 1000L) {
                scheduleSystemAlarm(
                        ctx,
                        entry.getKey(),
                        obj.optString("messageId", ""),
                        obj.optString("projectId", ""),
                        obj.optString("title", "TaskChat Alarm"),
                        obj.optString("body", "Scheduled task"),
                        atMs
                );
                active.put(entry.getKey(), obj);
            } else {
                pruned = true;
            }
        }

        if (pruned) {
            saveAlarmsInternal(ctx, active, true);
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
            sp.edit().putString(KEY_ACTIONS, arr.toString()).commit();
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
