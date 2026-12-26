package ai.regainapp.focus;

import android.app.AlarmManager;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.media.AudioAttributes;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Build;
import android.os.PowerManager;
import androidx.core.app.NotificationCompat;
import androidx.core.content.ContextCompat;

/**
 * Fires an exact alarm via RegainAlarmService when a Focus or Break phase completes,
 * persists scheduled alarms for BOOT_COMPLETED rescheduling, and checks POST_NOTIFICATIONS.
 */
public class RegainAlarmReceiver extends BroadcastReceiver {
    public static final String ACTION_PHASE_ALARM = "ai.regainapp.focus.ACTION_PHASE_ALARM";
    public static final String ACTION_STOP_ALARM = "ai.regainapp.focus.ACTION_STOP_ALARM";
    public static final String CHANNEL_ID = "regain_phase_alarm_v1";
    public static final int NOTIFICATION_ID = 4201;
    private static final int ALARM_REQUEST_CODE = 4202;

    private static final String PREFS_NAME = "regain_alarm_prefs";
    private static final String KEY_TRIGGER_MS = "alarm_trigger_ms";
    private static final String KEY_TITLE = "alarm_title";
    private static final String KEY_BODY = "alarm_body";
    private static final String KEY_PHASE = "alarm_phase";
    private static final String KEY_IS_BREAK = "alarm_is_break";

    @Override
    public void onReceive(Context context, Intent intent) {
        if (intent == null) return;
        String action = intent.getAction();
        Context appCtx = context.getApplicationContext();

        if (Intent.ACTION_BOOT_COMPLETED.equals(action)) {
            reschedulePersistedAlarm(appCtx);
            return;
        }

        if (ACTION_STOP_ALARM.equals(action)) {
            stopAlarmSound(appCtx);
            return;
        }

        String title = intent.getStringExtra("title");
        String body = intent.getStringExtra("body");
        boolean isBreak = intent.getBooleanExtra("isBreak", false);

        if (title == null || title.trim().isEmpty()) {
            title = isBreak ? "Break Complete!" : "Focus Complete — Break Time!";
        }
        if (body == null || body.trim().isEmpty()) {
            body = isBreak
                ? "Your break is over. Tap to start your next focus session."
                : "Great work! Step back and enjoy your break.";
        }

        wakeAndRing(appCtx, title, body);
    }

    public static void scheduleAlarm(
        Context ctx,
        long triggerAtMs,
        String title,
        String body,
        String phase,
        boolean isBreak
    ) {
        Context appCtx = ctx.getApplicationContext();
        AlarmManager am = (AlarmManager) appCtx.getSystemService(Context.ALARM_SERVICE);
        if (am == null || triggerAtMs <= System.currentTimeMillis() + 250L) {
            return;
        }

        cancelAlarm(appCtx);

        // Persist alarm metadata so BOOT_COMPLETED can reschedule after reboot
        persistAlarm(appCtx, triggerAtMs, title, body, phase, isBreak);

        Intent intent = new Intent(appCtx, RegainAlarmReceiver.class);
        intent.setAction(ACTION_PHASE_ALARM);
        intent.putExtra("title", title);
        intent.putExtra("body", body);
        intent.putExtra("phase", phase);
        intent.putExtra("isBreak", isBreak);

        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            flags |= PendingIntent.FLAG_IMMUTABLE;
        }
        PendingIntent pi = PendingIntent.getBroadcast(appCtx, ALARM_REQUEST_CODE, intent, flags);

        try {
            Intent showIntent = new Intent(appCtx, MainActivity.class);
            showIntent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
            PendingIntent showPi = PendingIntent.getActivity(appCtx, ALARM_REQUEST_CODE + 1, showIntent, flags);
            AlarmManager.AlarmClockInfo info = new AlarmManager.AlarmClockInfo(triggerAtMs, showPi);
            am.setAlarmClock(info, pi);
            return;
        } catch (Exception ignored) {
            // Fall through to exact/inexact idle-aware alarm
        }

        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAtMs, pi);
            } else {
                am.setExact(AlarmManager.RTC_WAKEUP, triggerAtMs, pi);
            }
        } catch (SecurityException ignored) {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAtMs, pi);
            } else {
                am.set(AlarmManager.RTC_WAKEUP, triggerAtMs, pi);
            }
        }
    }

    public static void cancelAlarm(Context ctx) {
        Context appCtx = ctx.getApplicationContext();
        clearPersistedAlarm(appCtx);

        AlarmManager am = (AlarmManager) appCtx.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;

        Intent intent = new Intent(appCtx, RegainAlarmReceiver.class);
        intent.setAction(ACTION_PHASE_ALARM);

        int flags = PendingIntent.FLAG_NO_CREATE;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            flags |= PendingIntent.FLAG_IMMUTABLE;
        }
        PendingIntent pi = PendingIntent.getBroadcast(appCtx, ALARM_REQUEST_CODE, intent, flags);
        if (pi != null) {
            am.cancel(pi);
            pi.cancel();
        }
    }

    public static void stopAlarmSound(Context ctx) {
        Context appCtx = ctx.getApplicationContext();
        try {
            Intent stopSvc = new Intent(appCtx, RegainAlarmService.class);
            stopSvc.setAction(RegainAlarmService.ACTION_STOP);
            appCtx.stopService(stopSvc);
        } catch (Exception ignored) {
        }
        try {
            NotificationManager nm = (NotificationManager) appCtx.getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm != null) {
                nm.cancel(NOTIFICATION_ID);
            }
        } catch (Exception ignored) {
        }
    }

    private static void persistAlarm(
        Context ctx,
        long triggerAtMs,
        String title,
        String body,
        String phase,
        boolean isBreak
    ) {
        SharedPreferences prefs = ctx.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        prefs.edit()
            .putLong(KEY_TRIGGER_MS, triggerAtMs)
            .putString(KEY_TITLE, title != null ? title : "")
            .putString(KEY_BODY, body != null ? body : "")
            .putString(KEY_PHASE, phase != null ? phase : "focus")
            .putBoolean(KEY_IS_BREAK, isBreak)
            .apply();
    }

    public static void clearPersistedAlarm(Context ctx) {
        SharedPreferences prefs = ctx.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        prefs.edit().remove(KEY_TRIGGER_MS).apply();
    }

    private static void reschedulePersistedAlarm(Context ctx) {
        SharedPreferences prefs = ctx.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        long triggerAtMs = prefs.getLong(KEY_TRIGGER_MS, 0L);
        if (triggerAtMs <= System.currentTimeMillis() + 500L) {
            clearPersistedAlarm(ctx);
            return;
        }
        String title = prefs.getString(KEY_TITLE, "Timer Complete!");
        String body = prefs.getString(KEY_BODY, "Open Freegain to continue your session.");
        String phase = prefs.getString(KEY_PHASE, "focus");
        boolean isBreak = prefs.getBoolean(KEY_IS_BREAK, false);
        ensureAlarmChannel(ctx);
        scheduleAlarm(ctx, triggerAtMs, title, body, phase, isBreak);
    }

    private void wakeAndRing(final Context ctx, String title, String body) {
        ensureAlarmChannel(ctx);

        // Use PARTIAL_WAKE_LOCK alone (never OR with deprecated ACQUIRE_CAUSES_WAKEUP)
        PowerManager.WakeLock wakeLock = null;
        try {
            PowerManager pm = (PowerManager) ctx.getSystemService(Context.POWER_SERVICE);
            if (pm != null) {
                wakeLock = pm.newWakeLock(
                    PowerManager.PARTIAL_WAKE_LOCK,
                    "regain:phaseAlarmReceiverWakeLock"
                );
                wakeLock.setReferenceCounted(false);
                wakeLock.acquire(10_000L);
            }
        } catch (Exception ignored) {
        }

        try {
            Intent svcIntent = new Intent(ctx, RegainAlarmService.class);
            svcIntent.setAction(RegainAlarmService.ACTION_START);
            svcIntent.putExtra("title", title);
            svcIntent.putExtra("body", body);
            ContextCompat.startForegroundService(ctx, svcIntent);
        } catch (Exception ignored) {
            // Fallback notification when background FGS start is restricted
            if (RegainAlarmService.canPostNotifications(ctx)) {
                try {
                    int piFlags = PendingIntent.FLAG_UPDATE_CURRENT;
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                        piFlags |= PendingIntent.FLAG_IMMUTABLE;
                    }
                    Intent openIntent = new Intent(ctx, MainActivity.class);
                    openIntent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
                    PendingIntent openPi = PendingIntent.getActivity(ctx, ALARM_REQUEST_CODE + 10, openIntent, piFlags);

                    Intent stopIntent = new Intent(ctx, RegainAlarmReceiver.class);
                    stopIntent.setAction(ACTION_STOP_ALARM);
                    PendingIntent stopPi = PendingIntent.getBroadcast(ctx, ALARM_REQUEST_CODE + 11, stopIntent, piFlags);

                    NotificationCompat.Builder builder = new NotificationCompat.Builder(ctx, CHANNEL_ID)
                        .setSmallIcon(android.R.drawable.ic_lock_idle_alarm)
                        .setContentTitle(title)
                        .setContentText(body)
                        .setPriority(NotificationCompat.PRIORITY_MAX)
                        .setCategory(NotificationCompat.CATEGORY_ALARM)
                        .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
                        .setAutoCancel(true)
                        .setContentIntent(openPi)
                        .setDeleteIntent(stopPi)
                        .setFullScreenIntent(openPi, true)
                        .addAction(android.R.drawable.ic_menu_close_clear_cancel, "Stop Alarm", stopPi);

                    NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
                    if (nm != null) {
                        nm.notify(NOTIFICATION_ID, builder.build());
                    }
                } catch (Exception ignored2) {
                }
            }
        } finally {
            if (wakeLock != null && wakeLock.isHeld()) {
                try {
                    wakeLock.release();
                } catch (Exception ignored) {
                }
            }
        }
    }

    public static void ensureAlarmChannel(Context ctx) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;
        if (nm.getNotificationChannel(CHANNEL_ID) != null) return;

        NotificationChannel channel = new NotificationChannel(
            CHANNEL_ID,
            "Freegain Timer & Break Alarms",
            NotificationManager.IMPORTANCE_HIGH
        );
        channel.setDescription("Rings when your focus sprint or break ends, even when locked.");
        channel.enableVibration(true);
        channel.setVibrationPattern(new long[]{0, 450, 220, 450, 220, 650});
        channel.setLockscreenVisibility(android.app.Notification.VISIBILITY_PUBLIC);
        channel.setBypassDnd(true);

        Uri alarmUri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM);
        if (alarmUri != null) {
            AudioAttributes attrs = new AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_ALARM)
                .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                .build();
            channel.setSound(alarmUri, attrs);
        }
        nm.createNotificationChannel(channel);
    }
}
