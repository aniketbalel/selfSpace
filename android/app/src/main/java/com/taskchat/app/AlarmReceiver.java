package com.taskchat.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.media.AudioAttributes;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Build;
import android.os.PowerManager;
import android.provider.Settings;
import androidx.core.app.NotificationCompat;
import org.json.JSONObject;
import java.util.Map;

public class AlarmReceiver extends BroadcastReceiver {
    public static final String ALARM_CHANNEL_ID = "taskchat_fullscreen_alarms";

    @Override
    public void onReceive(Context context, Intent intent) {
        if (intent == null) return;
        String action = intent.getAction();

        if (Intent.ACTION_BOOT_COMPLETED.equals(action) ||
                "android.intent.action.QUICKBOOT_POWERON".equals(action)) {
            rescheduleAfterBoot(context);
            return;
        }

        int id = intent.getIntExtra("id", 1001);
        String messageId = intent.getStringExtra("messageId");
        String projectId = intent.getStringExtra("projectId");
        String title = intent.getStringExtra("title");
        String body = intent.getStringExtra("body");
        if (title == null || title.isEmpty()) title = "TaskChat Alarm";
        if (body == null || body.isEmpty()) body = "Scheduled task reminder";

        AlarmStore.removeAlarmRecord(context, id);
        ensureAlarmChannel(context);

        Intent fullScreenIntent = new Intent(context, AlarmActivity.class);
        fullScreenIntent.setFlags(
                Intent.FLAG_ACTIVITY_NEW_TASK |
                Intent.FLAG_ACTIVITY_CLEAR_TOP |
                Intent.FLAG_ACTIVITY_SINGLE_TOP
        );
        fullScreenIntent.putExtra("id", id);
        fullScreenIntent.putExtra("messageId", messageId);
        fullScreenIntent.putExtra("projectId", projectId);
        fullScreenIntent.putExtra("title", title);
        fullScreenIntent.putExtra("body", body);

        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            flags |= PendingIntent.FLAG_IMMUTABLE;
        }
        PendingIntent fullScreenPendingIntent = PendingIntent.getActivity(
                context,
                id,
                fullScreenIntent,
                flags
        );

        NotificationCompat.Builder builder = new NotificationCompat.Builder(context, ALARM_CHANNEL_ID)
                .setSmallIcon(android.R.drawable.ic_lock_idle_alarm)
                .setContentTitle(title)
                .setContentText(body)
                .setPriority(NotificationCompat.PRIORITY_MAX)
                .setCategory(NotificationCompat.CATEGORY_ALARM)
                .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
                .setAutoCancel(true)
                .setOngoing(true)
                .setFullScreenIntent(fullScreenPendingIntent, true)
                .setContentIntent(fullScreenPendingIntent);

        NotificationManager nm = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm != null) {
            nm.notify(id, builder.build());
        }

        // Briefly wake screen so lock-screen fullScreenIntent renders visibly on OEM phones
        try {
            PowerManager pm = (PowerManager) context.getSystemService(Context.POWER_SERVICE);
            if (pm != null) {
                @SuppressWarnings("deprecation")
                PowerManager.WakeLock wl = pm.newWakeLock(
                        PowerManager.FULL_WAKE_LOCK
                                | PowerManager.ACQUIRE_CAUSES_WAKEUP
                                | PowerManager.ON_AFTER_RELEASE,
                        "taskchat:alarm_wakeup"
                );
                wl.acquire(3000L);
            }
        } catch (Exception ignored) {}

        // Only invoke direct startActivity when allowed without background-launch black screen
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q || Settings.canDrawOverlays(context)) {
            try {
                context.startActivity(fullScreenIntent);
            } catch (Exception ignored) {}
        }
    }

    private void rescheduleAfterBoot(Context context) {
        long now = System.currentTimeMillis();
        Map<Integer, JSONObject> alarms = AlarmStore.loadAlarms(context);
        for (Map.Entry<Integer, JSONObject> entry : alarms.entrySet()) {
            JSONObject obj = entry.getValue();
            long atMs = obj.optLong("atMs", 0L);
            if (atMs > now + 1000L) {
                AlarmStore.scheduleSystemAlarm(
                        context,
                        entry.getKey(),
                        obj.optString("messageId", ""),
                        obj.optString("projectId", ""),
                        obj.optString("title", "TaskChat Alarm"),
                        obj.optString("body", "Scheduled task"),
                        atMs
                );
            }
        }
    }

    private void ensureAlarmChannel(Context context) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager nm = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null || nm.getNotificationChannel(ALARM_CHANNEL_ID) != null) return;

        Uri alarmSound = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM);
        if (alarmSound == null) {
            alarmSound = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION);
        }
        AudioAttributes attrs = new AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_ALARM)
                .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                .build();

        NotificationChannel channel = new NotificationChannel(
                ALARM_CHANNEL_ID,
                "TaskChat Full-Screen Alarms",
                NotificationManager.IMPORTANCE_HIGH
        );
        channel.setDescription("Full-screen wake-up alarms for TaskChat tasks");
        channel.enableVibration(true);
        channel.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
        channel.setSound(alarmSound, attrs);
        nm.createNotificationChannel(channel);
    }
}
