package com.harsharadhya.freegain;

import android.app.Notification;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ServiceInfo;
import android.media.AudioAttributes;
import android.media.Ringtone;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import android.os.VibrationEffect;
import android.os.Vibrator;
import androidx.core.app.NotificationCompat;
import androidx.core.content.ContextCompat;

/**
 * Lightweight ForegroundService that owns the looping alarm ringtone and vibration
 * so Android 14-16 does not kill playback when the device is locked or app is closed.
 */
public class RegainAlarmService extends Service {
    public static final String ACTION_START = "com.harsharadhya.freegain.ALARM_SERVICE_START";
    public static final String ACTION_STOP = "com.harsharadhya.freegain.ALARM_SERVICE_STOP";
    private static final long AUTO_STOP_MS = 30_000L;

    private Ringtone activeRingtone;
    private PowerManager.WakeLock wakeLock;
    private final Handler handler = new Handler(Looper.getMainLooper());
    private final Runnable autoStopRunnable = new Runnable() {
        @Override
        public void run() {
            stopAlarmAndSelf();
        }
    };

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent != null && ACTION_STOP.equals(intent.getAction())) {
            stopAlarmAndSelf();
            return START_NOT_STICKY;
        }

        String title = intent != null ? intent.getStringExtra("title") : null;
        String body = intent != null ? intent.getStringExtra("body") : null;
        if (title == null || title.trim().isEmpty()) {
            title = "Timer Complete!";
        }
        if (body == null || body.trim().isEmpty()) {
            body = "Open Freegain to continue your session.";
        }

        RegainAlarmReceiver.ensureAlarmChannel(this);
        Notification notification = buildAlarmNotification(title, body);
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                startForeground(
                    RegainAlarmReceiver.NOTIFICATION_ID,
                    notification,
                    ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK
                );
            } else {
                startForeground(RegainAlarmReceiver.NOTIFICATION_ID, notification);
            }
        } catch (Exception ignored) {
            if (canPostNotifications(this)) {
                try {
                    NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
                    if (nm != null) {
                        nm.notify(RegainAlarmReceiver.NOTIFICATION_ID, notification);
                    }
                } catch (Exception ignored2) {
                }
            }
        }

        acquireWakeLock();
        startVibration();
        startRingtone();
        launchDismissActivity(title, body);
        RegainAlarmReceiver.clearPersistedAlarm(this);

        handler.removeCallbacks(autoStopRunnable);
        handler.postDelayed(autoStopRunnable, AUTO_STOP_MS);
        return START_NOT_STICKY;
    }

    private void launchDismissActivity(String title, String body) {
        try {
            Intent dismissIntent = new Intent(this, AlarmDismissActivity.class);
            dismissIntent.putExtra("title", title);
            dismissIntent.putExtra("body", body);
            dismissIntent.addFlags(
                Intent.FLAG_ACTIVITY_NEW_TASK
                    | Intent.FLAG_ACTIVITY_CLEAR_TOP
                    | Intent.FLAG_ACTIVITY_SINGLE_TOP
            );
            startActivity(dismissIntent);
        } catch (Exception ignored) {
            // Android 14+ may restrict background activity starts; fullScreenIntent covers lock screen
        }
    }

    @Override
    public void onDestroy() {
        stopPlaybackAndWakeLock();
        super.onDestroy();
    }

    private void acquireWakeLock() {
        try {
            PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
            if (pm != null) {
                if (wakeLock != null && wakeLock.isHeld()) {
                    wakeLock.release();
                }
                wakeLock = pm.newWakeLock(
                    PowerManager.PARTIAL_WAKE_LOCK,
                    "regain:phaseAlarmWakeLock"
                );
                wakeLock.setReferenceCounted(false);
                wakeLock.acquire(AUTO_STOP_MS + 5_000L);
            }
        } catch (Exception ignored) {
        }
    }

    private void startVibration() {
        try {
            Vibrator vibrator = (Vibrator) getSystemService(Context.VIBRATOR_SERVICE);
            if (vibrator != null && vibrator.hasVibrator()) {
                long[] pattern = new long[]{0, 450, 220, 450, 220, 650};
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    vibrator.vibrate(VibrationEffect.createWaveform(pattern, -1));
                } else {
                    vibrator.vibrate(pattern, -1);
                }
            }
        } catch (Exception ignored) {
        }
    }

    private void startRingtone() {
        stopRingtoneOnly();
        try {
            String customUriStr = RegainBlockStore.getAlarmRingtoneUri(this);
            Uri customUri = null;
            if (customUriStr != null && !customUriStr.trim().isEmpty()) {
                try {
                    customUri = Uri.parse(customUriStr.trim());
                } catch (Exception ignored) {
                    customUri = null;
                }
            }
            Uri[] candidates = new Uri[]{
                customUri,
                RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM),
                RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE),
                RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION)
            };

            Ringtone rt = null;
            for (Uri candidate : candidates) {
                if (candidate == null) continue;
                try {
                    Ringtone attempt = RingtoneManager.getRingtone(this, candidate);
                    if (attempt != null) {
                        rt = attempt;
                        break;
                    }
                } catch (Exception ignored) {
                    // Try next fallback URI
                }
            }
            if (rt == null) return;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
                rt.setAudioAttributes(
                    new AudioAttributes.Builder()
                        .setUsage(AudioAttributes.USAGE_ALARM)
                        .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                        .build()
                );
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                rt.setLooping(true);
            }
            rt.play();
            activeRingtone = rt;
        } catch (Exception ignored) {
        }
    }

    private void stopRingtoneOnly() {
        try {
            if (activeRingtone != null && activeRingtone.isPlaying()) {
                activeRingtone.stop();
            }
        } catch (Exception ignored) {
        }
        activeRingtone = null;
    }

    private void stopPlaybackAndWakeLock() {
        handler.removeCallbacks(autoStopRunnable);
        stopRingtoneOnly();
        if (wakeLock != null && wakeLock.isHeld()) {
            try {
                wakeLock.release();
            } catch (Exception ignored) {
            }
        }
        wakeLock = null;
    }

    private void stopAlarmAndSelf() {
        stopPlaybackAndWakeLock();
        try {
            stopForeground(true);
        } catch (Exception ignored) {
        }
        stopSelf();
    }

    private Notification buildAlarmNotification(String title, String body) {
        int piFlags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            piFlags |= PendingIntent.FLAG_IMMUTABLE;
        }

        Intent dismissIntent = new Intent(this, AlarmDismissActivity.class);
        dismissIntent.putExtra("title", title);
        dismissIntent.putExtra("body", body);
        dismissIntent.setFlags(
            Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP
        );
        PendingIntent dismissPi = PendingIntent.getActivity(this, 4210, dismissIntent, piFlags);

        Intent stopIntent = new Intent(this, RegainAlarmReceiver.class);
        stopIntent.setAction(RegainAlarmReceiver.ACTION_STOP_ALARM);
        PendingIntent stopPi = PendingIntent.getBroadcast(this, 4211, stopIntent, piFlags);

        return new NotificationCompat.Builder(this, RegainAlarmReceiver.CHANNEL_ID)
            .setSmallIcon(android.R.drawable.ic_lock_idle_alarm)
            .setContentTitle(title)
            .setContentText("Swipe right to turn off alarm")
            .setStyle(new NotificationCompat.BigTextStyle().bigText(body))
            .setPriority(NotificationCompat.PRIORITY_MAX)
            .setCategory(NotificationCompat.CATEGORY_ALARM)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setAutoCancel(true)
            .setOngoing(true)
            .setContentIntent(dismissPi)
            .setDeleteIntent(stopPi)
            .setFullScreenIntent(dismissPi, true)
            .setVibrate(new long[]{0, 450, 220, 450, 220, 650})
            .addAction(android.R.drawable.ic_menu_close_clear_cancel, "Stop Alarm", stopPi)
            .build();
    }

    static boolean canPostNotifications(Context ctx) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) {
            return true;
        }
        return ContextCompat.checkSelfPermission(
            ctx,
            android.Manifest.permission.POST_NOTIFICATIONS
        ) == PackageManager.PERMISSION_GRANTED;
    }
}
