package com.taskchat.app;

import android.app.KeyguardManager;
import android.app.NotificationManager;
import android.content.Context;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.media.AudioAttributes;
import android.media.MediaPlayer;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.VibrationAttributes;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.os.VibratorManager;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import androidx.appcompat.app.AppCompatActivity;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsCompat;

public class AlarmActivity extends AppCompatActivity {
    private MediaPlayer mediaPlayer;
    private Vibrator vibrator;
    private boolean launchingMainApp = false;
    private int alarmId = 1001;
    private String messageId = "";
    private String projectId = "";
    private String title = "TaskChat Alarm";
    private String body = "Scheduled task";

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
            setShowWhenLocked(true);
            setTurnScreenOn(true);
        }
        super.onCreate(savedInstanceState);

        getWindow().addFlags(
                WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON |
                WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED |
                WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON |
                WindowManager.LayoutParams.FLAG_ALLOW_LOCK_WHILE_SCREEN_ON
        );

        launchingMainApp = false;
        readExtras(getIntent());
        buildUi();
        startAlarmSoundAndVibration();
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        stopAndClearNotification();
        launchingMainApp = false;
        setIntent(intent);
        readExtras(intent);
        buildUi();
        startAlarmSoundAndVibration();
    }

    @Override
    protected void onUserLeaveHint() {
        super.onUserLeaveHint();
        if (!launchingMainApp && !isChangingConfigurations()) {
            stopAndClearNotification();
            finish();
        }
    }

    private void readExtras(Intent intent) {
        alarmId = 1001;
        messageId = "";
        projectId = "";
        title = "TaskChat Alarm";
        body = "Scheduled task";
        if (intent == null) return;
        alarmId = intent.getIntExtra("id", 1001);
        String m = intent.getStringExtra("messageId");
        String p = intent.getStringExtra("projectId");
        String t = intent.getStringExtra("title");
        String b = intent.getStringExtra("body");
        if (m != null) messageId = m;
        if (p != null) projectId = p;
        if (t != null && !t.isEmpty()) title = t;
        if (b != null && !b.isEmpty()) body = b;
    }

    private int dp(int value) {
        return Math.round(TypedValue.applyDimension(
                TypedValue.COMPLEX_UNIT_DIP,
                value,
                getResources().getDisplayMetrics()
        ));
    }

    private Button makeActionButton(String label, int bgColor, int textColor) {
        Button btn = new Button(this);
        btn.setText(label);
        btn.setTextColor(textColor);
        btn.setTextSize(15f);
        btn.setTypeface(Typeface.DEFAULT_BOLD);
        btn.setAllCaps(false);
        GradientDrawable shape = new GradientDrawable();
        shape.setColor(bgColor);
        shape.setCornerRadius(dp(14));
        btn.setBackground(shape);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                dp(52)
        );
        lp.topMargin = dp(12);
        btn.setLayoutParams(lp);
        return btn;
    }

    private void buildUi() {
        int bgColor = Color.parseColor("#0b141a");

        ScrollView scrollView = new ScrollView(this);
        scrollView.setFillViewport(true);
        scrollView.setBackgroundColor(bgColor);

        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setGravity(Gravity.CENTER);
        root.setBackgroundColor(bgColor);
        root.setPadding(dp(28), dp(36), dp(28), dp(36));
        root.setLayoutParams(new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.WRAP_CONTENT
        ));

        TextView badge = new TextView(this);
        badge.setText("TASKCHAT ALARM");
        badge.setTextColor(Color.parseColor("#10b981"));
        badge.setTextSize(12f);
        badge.setTypeface(Typeface.DEFAULT_BOLD);
        badge.setGravity(Gravity.CENTER);
        root.addView(badge);

        TextView titleView = new TextView(this);
        titleView.setText(title);
        titleView.setTextColor(Color.parseColor("#e9edef"));
        titleView.setTextSize(22f);
        titleView.setTypeface(Typeface.DEFAULT_BOLD);
        titleView.setGravity(Gravity.CENTER);
        LinearLayout.LayoutParams titleLp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
        );
        titleLp.topMargin = dp(16);
        titleView.setLayoutParams(titleLp);
        root.addView(titleView);

        TextView bodyView = new TextView(this);
        bodyView.setText(body);
        bodyView.setTextColor(Color.parseColor("#9aa8b1"));
        bodyView.setTextSize(16f);
        bodyView.setGravity(Gravity.CENTER);
        LinearLayout.LayoutParams bodyLp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
        );
        bodyLp.topMargin = dp(12);
        bodyLp.bottomMargin = dp(28);
        bodyView.setLayoutParams(bodyLp);
        root.addView(bodyView);

        Button doneBtn = makeActionButton("Mark Done", Color.parseColor("#10b981"), Color.parseColor("#04120c"));
        doneBtn.setOnClickListener(v -> {
            stopAndClearNotification();
            AlarmStore.queueAction(this, "done", messageId, projectId);
            launchMainApp();
        });
        root.addView(doneBtn);

        Button snoozeBtn = makeActionButton("Snooze 15 Minutes", Color.parseColor("#2a3942"), Color.parseColor("#fcd34d"));
        snoozeBtn.setOnClickListener(v -> {
            stopAndClearNotification();
            long nextAt = System.currentTimeMillis() + (15L * 60L * 1000L);
            AlarmStore.scheduleSystemAlarm(this, alarmId, messageId, projectId, title, body, nextAt);
            AlarmStore.upsertAlarmRecord(this, alarmId, messageId, projectId, title, body, nextAt);
            AlarmStore.queueAction(this, "snooze_15", messageId, projectId);
            finish();
        });
        root.addView(snoozeBtn);

        Button dismissBtn = makeActionButton("Dismiss", Color.parseColor("#1f2c34"), Color.parseColor("#e9edef"));
        dismissBtn.setOnClickListener(v -> {
            stopAndClearNotification();
            AlarmStore.queueAction(this, "dismiss", messageId, projectId);
            finish();
        });
        root.addView(dismissBtn);

        scrollView.addView(root);

        ViewCompat.setOnApplyWindowInsetsListener(scrollView, (v, windowInsets) -> {
            Insets insets = windowInsets.getInsets(
                    WindowInsetsCompat.Type.systemBars()
                    | WindowInsetsCompat.Type.displayCutout()
            );
            root.setPadding(
                    dp(28) + insets.left,
                    dp(36) + insets.top,
                    dp(28) + insets.right,
                    dp(36) + insets.bottom
            );
            return WindowInsetsCompat.CONSUMED;
        });

        setContentView(scrollView);
        ViewCompat.requestApplyInsets(scrollView);
    }

    private void releaseMediaPlayer() {
        MediaPlayer player = mediaPlayer;
        mediaPlayer = null;
        if (player == null) return;
        try {
            if (player.isPlaying()) player.stop();
        } catch (Exception ignored) {}
        try {
            player.release();
        } catch (Exception ignored) {}
    }

    private void cancelVibrator() {
        Vibrator current = vibrator;
        vibrator = null;
        if (current == null) return;
        try {
            current.cancel();
        } catch (Exception ignored) {}
    }

    @SuppressWarnings("deprecation")
    private Vibrator resolveVibrator() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            VibratorManager vm = (VibratorManager) getSystemService(Context.VIBRATOR_MANAGER_SERVICE);
            return vm != null ? vm.getDefaultVibrator() : null;
        }
        return (Vibrator) getSystemService(Context.VIBRATOR_SERVICE);
    }

    @SuppressWarnings("deprecation")
    private void vibratePreTiramisu(Vibrator target, long[] pattern) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            AudioAttributes alarmAttrs = new AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_ALARM)
                    .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                    .build();
            target.vibrate(VibrationEffect.createWaveform(pattern, 0), alarmAttrs);
        } else {
            target.vibrate(pattern, 0);
        }
    }

    private void startAlarmSoundAndVibration() {
        releaseMediaPlayer();
        try {
            Uri uri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM);
            if (uri == null) uri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE);
            if (uri == null) uri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION);
            if (uri != null) {
                MediaPlayer player = new MediaPlayer();
                mediaPlayer = player;
                player.setDataSource(this, uri);
                player.setAudioAttributes(
                        new AudioAttributes.Builder()
                                .setUsage(AudioAttributes.USAGE_ALARM)
                                .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                                .build()
                );
                player.setLooping(true);
                player.prepare();
                player.start();
            }
        } catch (Exception ignored) {
            releaseMediaPlayer();
        }

        cancelVibrator();
        try {
            vibrator = resolveVibrator();
            if (vibrator != null && vibrator.hasVibrator()) {
                long[] pattern = new long[]{0, 600, 400, 600, 400};
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                    VibrationAttributes vibAttrs = new VibrationAttributes.Builder()
                            .setUsage(VibrationAttributes.USAGE_ALARM)
                            .build();
                    vibrator.vibrate(VibrationEffect.createWaveform(pattern, 0), vibAttrs);
                } else {
                    vibratePreTiramisu(vibrator, pattern);
                }
            }
        } catch (Exception ignored) {}
    }

    private void stopAndClearNotification() {
        releaseMediaPlayer();
        cancelVibrator();
        try {
            NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm != null) nm.cancel(alarmId);
        } catch (Exception ignored) {}
    }

    private void startMainActivityAndFinish() {
        Intent main = new Intent(this, MainActivity.class);
        main.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        startActivity(main);
        finish();
    }

    private void launchMainApp() {
        KeyguardManager km = (KeyguardManager) getSystemService(Context.KEYGUARD_SERVICE);
        if (km != null && Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && km.isKeyguardLocked()) {
            launchingMainApp = true;
            km.requestDismissKeyguard(this, new KeyguardManager.KeyguardDismissCallback() {
                @Override
                public void onDismissSucceeded() {
                    startMainActivityAndFinish();
                }

                @Override
                public void onDismissCancelled() {
                    launchingMainApp = false;
                    finish();
                }

                @Override
                public void onDismissError() {
                    launchingMainApp = false;
                    startMainActivityAndFinish();
                }
            });
            return;
        }
        startMainActivityAndFinish();
    }

    @Override
    protected void onDestroy() {
        stopAndClearNotification();
        super.onDestroy();
    }
}
