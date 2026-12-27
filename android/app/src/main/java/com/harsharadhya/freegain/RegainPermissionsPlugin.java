package com.harsharadhya.freegain;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.AppOpsManager;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ActivityInfo;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.drawable.Drawable;
import android.net.Uri;
import android.os.Build;
import android.os.PowerManager;
import android.os.Process;
import android.provider.Settings;
import android.text.TextUtils;
import android.util.Base64;
import android.view.Window;

import androidx.core.app.NotificationManagerCompat;
import androidx.core.content.ContextCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

import org.json.JSONArray;
import org.json.JSONException;

import java.io.ByteArrayOutputStream;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.Comparator;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

@CapacitorPlugin(
    name = "RegainPermissions",
    permissions = {
        @Permission(
            alias = "notifications",
            strings = { Manifest.permission.POST_NOTIFICATIONS }
        )
    }
)
public class RegainPermissionsPlugin extends Plugin {

    @Override
    @PluginMethod
    public void checkPermissions(PluginCall call) {
        Context ctx = getContext();
        JSObject result = new JSObject();
        result.put("usage", hasUsageStatsPermission(ctx));
        result.put("overlay", hasOverlayPermission(ctx));
        result.put("accessibility", hasAccessibilityPermission(ctx));
        result.put("notifications", hasNotificationPermission(ctx));
        result.put("battery", hasBatteryOptimizationExemption(ctx));
        call.resolve(result);
    }

    @PluginMethod
    public void openPermissionSetting(PluginCall call) {
        String permission = call.getString("permission", "");
        Context ctx = getContext();
        String pkg = ctx.getPackageName();
        boolean opened = false;

        try {
            switch (permission) {
                case "usage":
                    opened = tryStartIntent(ctx, new Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS));
                    if (!opened) {
                        opened = openAppDetails(ctx, pkg);
                    }
                    break;

                case "overlay":
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                        Intent overlayIntent = new Intent(
                            Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
                            Uri.parse("package:" + pkg)
                        );
                        opened = tryStartIntent(ctx, overlayIntent);
                    }
                    if (!opened) {
                        opened = openAppDetails(ctx, pkg);
                    }
                    break;

                case "accessibility":
                    opened = tryStartIntent(ctx, new Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS));
                    if (!opened) {
                        opened = tryStartIntent(ctx, new Intent(Settings.ACTION_SETTINGS));
                    }
                    break;

                case "notifications":
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                        Intent notifIntent = new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS);
                        notifIntent.putExtra(Settings.EXTRA_APP_PACKAGE, pkg);
                        opened = tryStartIntent(ctx, notifIntent);
                    }
                    if (!opened) {
                        opened = openAppDetails(ctx, pkg);
                    }
                    break;

                case "battery":
                    opened = openBatteryOptimizationSettings(ctx, pkg);
                    break;

                default:
                    opened = openAppDetails(ctx, pkg);
                    break;
            }
        } catch (Exception ignored) {
            opened = false;
        }

        JSObject result = new JSObject();
        result.put("opened", opened);
        call.resolve(result);
    }

    @PluginMethod
    public void requestNotificationPermission(PluginCall call) {
        Context ctx = getContext();
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) {
            JSObject result = new JSObject();
            result.put("granted", hasNotificationPermission(ctx));
            call.resolve(result);
            return;
        }

        boolean alreadyGranted =
            ContextCompat.checkSelfPermission(ctx, Manifest.permission.POST_NOTIFICATIONS)
                == PackageManager.PERMISSION_GRANTED
            && hasNotificationPermission(ctx);

        if (alreadyGranted) {
            JSObject result = new JSObject();
            result.put("granted", true);
            call.resolve(result);
            return;
        }

        requestPermissionForAlias("notifications", call, "notificationsPermissionCallback");
    }

    @PermissionCallback
    private void notificationsPermissionCallback(PluginCall call) {
        JSObject result = new JSObject();
        result.put("granted", hasNotificationPermission(getContext()));
        call.resolve(result);
    }

    @PluginMethod
    public void syncBlockerConfig(PluginCall call) {
        Context ctx = getContext();
        boolean masterEnabled = call.getBoolean("masterEnabled", false);
        boolean strictMode = call.getBoolean("strictMode", false);
        boolean focusTimerActive = call.getBoolean("focusTimerActive", false);
        long focusEndsAtMs = 0L;
        Object rawEndsAt = call.getData().opt("focusEndsAtMs");
        if (rawEndsAt instanceof Number) {
            focusEndsAtMs = ((Number) rawEndsAt).longValue();
        }

        JSArray appsArray = call.getArray("apps");
        JSONArray jsonApps = new JSONArray();
        if (appsArray != null) {
            try {
                jsonApps = new JSONArray(appsArray.toString());
            } catch (JSONException ignored) {
                jsonApps = new JSONArray();
            }
        }

        RegainBlockStore.saveConfig(
            ctx,
            masterEnabled,
            strictMode,
            focusTimerActive,
            focusEndsAtMs,
            jsonApps
        );
        if (call.getData().has("adultFilterEnabled")) {
            RegainBlockStore.setAdultFilterEnabled(
                ctx,
                call.getBoolean("adultFilterEnabled", false)
            );
        }

        JSObject result = new JSObject();
        result.put("synced", true);
        result.put("count", jsonApps.length());
        call.resolve(result);
    }

    @PluginMethod
    public void getBlockerStatus(PluginCall call) {
        Context ctx = getContext();
        JSObject result = new JSObject();
        result.put("accessibilityActive", hasAccessibilityPermission(ctx));
        result.put("serviceConnected", RegainAccessibilityService.isServiceRunning());
        result.put("overlayGranted", hasOverlayPermission(ctx));
        result.put("usageGranted", hasUsageStatsPermission(ctx));
        result.put("blockedCount", RegainBlockStore.getBlockedCount(ctx));
        result.put("syncedAppsCount", RegainBlockStore.getSyncedAppsCount(ctx));
        result.put("focusTimerActive", RegainBlockStore.isFocusTimerActive(ctx));
        call.resolve(result);
    }

    @PluginMethod
    public void getNativeUsageStats(PluginCall call) {
        Context ctx = getContext();
        Map<String, Integer> usage = RegainBlockStore.getAllUsageTodayMinutes(ctx);
        JSObject stats = new JSObject();
        for (Map.Entry<String, Integer> entry : usage.entrySet()) {
            stats.put(entry.getKey(), entry.getValue());
        }
        JSObject result = new JSObject();
        result.put("stats", stats);
        call.resolve(result);
    }

    private static final Set<String> EXCLUDED_SYSTEM_PACKAGES = new HashSet<>(Arrays.asList(
        "com.android.settings",
        "com.android.systemui",
        "com.android.phone",
        "com.google.android.dialer",
        "com.android.dialer",
        "com.android.emergency",
        "com.google.android.inputmethod.latin"
    ));

    private static final Set<String> DISTRACTED_PACKAGES = new HashSet<>(Arrays.asList(
        "com.instagram.android",
        "com.google.android.youtube",
        "com.snapchat.android",
        "com.facebook.katana",
        "com.zhiliaoapp.musically",
        "com.ss.android.ugc.trill",
        "com.reddit.frontpage",
        "com.twitter.android",
        "com.netflix.mediaclient",
        "com.discord",
        "tv.twitch.android.app",
        "com.pinterest",
        "com.amazon.avod.thirdpartyclient",
        "com.disney.disneyplus",
        "in.startv.hotstar",
        "com.jio.media.ondemand"
    ));

    private static final Set<String> PRODUCTIVE_PACKAGES = new HashSet<>(Arrays.asList(
        "com.notion.id",
        "notion.id",
        "md.obsidian",
        "com.google.android.apps.docs",
        "com.google.android.apps.docs.editors.docs",
        "com.google.android.apps.docs.editors.sheets",
        "com.google.android.apps.docs.editors.slides",
        "com.google.android.keep",
        "com.google.android.calendar",
        "com.microsoft.office.word",
        "com.microsoft.office.excel",
        "com.microsoft.office.onenote",
        "com.microsoft.teams",
        "com.Slack",
        "com.duolingo",
        "org.khanacademy.android",
        "com.coursera.android",
        "org.coursera.android",
        "com.udemy.android",
        "com.ichi2.anki",
        "com.todoist",
        "com.ticktick.task",
        "com.evernote",
        "com.github.android",
        "com.linear",
        "us.zoom.videomeetings",
        "com.google.android.apps.meetings",
        "com.google.android.apps.tachyon",
        "com.google.android.apps.classroom"
    ));

    @PluginMethod
    public void getInstalledApps(final PluginCall call) {
        final Context ctx = getContext().getApplicationContext();
        new Thread(new Runnable() {
            @Override
            public void run() {
                List<JSObject> appList = new ArrayList<>();
                try {
                    PackageManager pm = ctx.getPackageManager();
                    String ownPkg = ctx.getPackageName();
                    String defaultLauncherPkg = resolveDefaultLauncherPackage(pm);

                    Intent mainIntent = new Intent(Intent.ACTION_MAIN);
                    mainIntent.addCategory(Intent.CATEGORY_LAUNCHER);
                    List<ResolveInfo> resolveInfos = pm.queryIntentActivities(mainIntent, 0);

                    Set<String> seenPackages = new HashSet<>();
                    if (resolveInfos != null) {
                        for (ResolveInfo resolveInfo : resolveInfos) {
                            if (resolveInfo == null || resolveInfo.activityInfo == null) {
                                continue;
                            }
                            String pkg = resolveInfo.activityInfo.packageName;
                            if (TextUtils.isEmpty(pkg)) {
                                continue;
                            }
                            if (pkg.equals(ownPkg)
                                || (!TextUtils.isEmpty(defaultLauncherPkg) && pkg.equals(defaultLauncherPkg))
                                || EXCLUDED_SYSTEM_PACKAGES.contains(pkg)
                                || RegainBlockStore.isIgnoredPackage(pkg)) {
                                continue;
                            }
                            if (!seenPackages.add(pkg)) {
                                continue;
                            }

                            String name = pkg;
                            try {
                                CharSequence label = resolveInfo.loadLabel(pm);
                                if (label != null && label.length() > 0) {
                                    name = label.toString().trim();
                                }
                            } catch (Exception ignored) {
                                name = pkg;
                            }
                            if (TextUtils.isEmpty(name)) {
                                name = pkg;
                            }

                            String iconDataUrl = "";
                            try {
                                Drawable icon = resolveInfo.loadIcon(pm);
                                iconDataUrl = drawableToDataUrl(icon, 48);
                            } catch (Exception ignored) {
                                iconDataUrl = "";
                            }

                            ApplicationInfo appInfo = resolveInfo.activityInfo.applicationInfo;
                            String category = classifyAppCategory(pkg, appInfo);
                            boolean supportsFeedBlock = isFeedBlockSupported(pkg);
                            String feedBlockLabel = getFeedBlockLabel(pkg);

                            JSObject item = new JSObject();
                            item.put("packageName", pkg);
                            item.put("name", name);
                            item.put("iconDataUrl", iconDataUrl);
                            item.put("category", category);
                            item.put("supportsFeedBlock", supportsFeedBlock);
                            item.put("feedBlockLabel", feedBlockLabel);
                            appList.add(item);
                        }
                    }

                    Collections.sort(appList, new Comparator<JSObject>() {
                        @Override
                        public int compare(JSObject a, JSObject b) {
                            String nameA = a.optString("name", "");
                            String nameB = b.optString("name", "");
                            return nameA.compareToIgnoreCase(nameB);
                        }
                    });
                } catch (Exception ignored) {
                    // Return whatever apps were collected safely
                }

                JSArray jsArray = new JSArray();
                for (JSObject item : appList) {
                    jsArray.put(item);
                }

                JSObject result = new JSObject();
                result.put("apps", jsArray);
                call.resolve(result);
            }
        }).start();
    }

    private String resolveDefaultLauncherPackage(PackageManager pm) {
        try {
            Intent homeIntent = new Intent(Intent.ACTION_MAIN);
            homeIntent.addCategory(Intent.CATEGORY_HOME);
            ResolveInfo homeInfo = pm.resolveActivity(homeIntent, PackageManager.MATCH_DEFAULT_ONLY);
            if (homeInfo != null && homeInfo.activityInfo != null
                && !TextUtils.isEmpty(homeInfo.activityInfo.packageName)) {
                return homeInfo.activityInfo.packageName;
            }
        } catch (Exception ignored) {
            // Ignore and return empty string
        }
        return "";
    }

    private String classifyAppCategory(String pkg, ApplicationInfo appInfo) {
        if (DISTRACTED_PACKAGES.contains(pkg)) {
            return "distracted";
        }
        if (PRODUCTIVE_PACKAGES.contains(pkg)) {
            return "productive";
        }
        if (appInfo != null && Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            int cat = appInfo.category;
            if (cat == ApplicationInfo.CATEGORY_SOCIAL
                || cat == ApplicationInfo.CATEGORY_VIDEO
                || cat == ApplicationInfo.CATEGORY_GAME) {
                return "distracted";
            }
            if (cat == ApplicationInfo.CATEGORY_PRODUCTIVITY) {
                return "productive";
            }
        }
        return "other";
    }

    private boolean isFeedBlockSupported(String pkg) {
        return "com.instagram.android".equals(pkg)
            || "com.google.android.youtube".equals(pkg)
            || "com.snapchat.android".equals(pkg)
            || "com.facebook.katana".equals(pkg);
    }

    private String getFeedBlockLabel(String pkg) {
        if ("com.instagram.android".equals(pkg)) {
            return "Reels";
        }
        if ("com.google.android.youtube".equals(pkg)) {
            return "Shorts";
        }
        if ("com.snapchat.android".equals(pkg)) {
            return "Spotlight";
        }
        if ("com.facebook.katana".equals(pkg)) {
            return "Reels";
        }
        return "";
    }

    private String drawableToDataUrl(Drawable drawable, int sizePx) {
        if (drawable == null || sizePx <= 0) {
            return "";
        }
        Bitmap bitmap = null;
        ByteArrayOutputStream out = null;
        try {
            bitmap = Bitmap.createBitmap(sizePx, sizePx, Bitmap.Config.ARGB_8888);
            Canvas canvas = new Canvas(bitmap);
            drawable.setBounds(0, 0, canvas.getWidth(), canvas.getHeight());
            drawable.draw(canvas);
            out = new ByteArrayOutputStream();
            bitmap.compress(Bitmap.CompressFormat.PNG, 90, out);
            String base64 = Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP);
            return "data:image/png;base64," + base64;
        } catch (Exception ignored) {
            return "";
        } finally {
            if (bitmap != null) {
                bitmap.recycle();
            }
            if (out != null) {
                try {
                    out.close();
                } catch (Exception ignored) {
                    // Ignore close error
                }
            }
        }
    }

    @PluginMethod
    public void grantTemporaryUnlock(PluginCall call) {
        Context ctx = getContext();
        String pkg = call.getString("pkg", "");
        if (TextUtils.isEmpty(pkg)) {
            pkg = call.getString("packageName", "");
        }
        Integer minutesObj = call.getInt("minutes", 5);
        int minutes = minutesObj != null ? minutesObj : 5;
        RegainBlockStore.grantTemporaryUnlock(ctx, pkg, minutes);

        JSObject result = new JSObject();
        result.put("granted", !TextUtils.isEmpty(pkg) && minutes > 0);
        result.put("pkg", pkg);
        result.put("minutes", minutes);
        call.resolve(result);
    }

    @PluginMethod
    public void testNativeShield(PluginCall call) {
        Context ctx = getContext();
        String appName = call.getString("appName", "Instagram");
        String pkg = call.getString("pkg", "com.instagram.android");
        String reason = call.getString("reason", "Focus Session Active");
        boolean isFeedOnly = call.getBoolean("isFeedOnly", false);

        RegainAccessibilityService service = RegainAccessibilityService.getInstance();
        if (service != null && hasOverlayPermission(ctx)) {
            try {
                final String finalPkg = pkg;
                final String finalAppName = appName;
                final String finalReason = reason;
                final boolean finalIsFeedOnly = isFeedOnly;
                service.triggerTestOverlay(finalPkg, finalAppName, finalReason, finalIsFeedOnly);

                JSObject result = new JSObject();
                result.put("launched", true);
                result.put("mode", "overlay");
                call.resolve(result);
                return;
            } catch (Exception ignored) {
                // Fall back to BlockShieldActivity
            }
        }

        Intent intent = new Intent(ctx, BlockShieldActivity.class);
        intent.addFlags(
            Intent.FLAG_ACTIVITY_NEW_TASK
                | Intent.FLAG_ACTIVITY_CLEAR_TOP
                | Intent.FLAG_ACTIVITY_SINGLE_TOP
        );
        intent.putExtra(BlockShieldActivity.EXTRA_APP_NAME, appName);
        intent.putExtra(BlockShieldActivity.EXTRA_PKG, pkg);
        intent.putExtra(BlockShieldActivity.EXTRA_REASON, reason);
        intent.putExtra(BlockShieldActivity.EXTRA_IS_FEED_ONLY, isFeedOnly);
        intent.putExtra(BlockShieldActivity.EXTRA_USED_MINUTES, 0);
        intent.putExtra(BlockShieldActivity.EXTRA_LIMIT_MINUTES, 0);

        boolean launched = false;
        try {
            ctx.startActivity(intent);
            launched = true;
        } catch (Exception ignored) {
            launched = false;
        }

        JSObject result = new JSObject();
        result.put("launched", launched);
        result.put("mode", "activity");
        call.resolve(result);
    }

    @PluginMethod
    public void syncWidgetState(PluginCall call) {
        Context ctx = getContext();
        Integer focusObj = call.getInt("todayFocusMinutes", 0);
        Integer goalObj = call.getInt("dailyGoalMinutes", 120);
        Integer streakObj = call.getInt("streakDays", 0);
        Integer aiKeysObj = call.getInt("aiKeysCount", -1);
        Integer aiTokensObj = call.getInt("aiTokensToday", -1);
        int todayFocusMinutes = focusObj != null ? focusObj : 0;
        int dailyGoalMinutes = goalObj != null ? goalObj : 120;
        int streakDays = streakObj != null ? streakObj : 0;
        int aiKeysCount = aiKeysObj != null ? aiKeysObj : -1;
        int aiTokensToday = aiTokensObj != null ? aiTokensObj : -1;
        boolean isTimerRunning = call.getBoolean("isTimerRunning", false);
        String activeLabel = call.getString("activeLabel", "");

        RegainBlockStore.saveWidgetState(
            ctx,
            todayFocusMinutes,
            dailyGoalMinutes,
            streakDays,
            isTimerRunning,
            activeLabel,
            aiKeysCount,
            aiTokensToday
        );
        RegainWidgetProvider.updateAllWidgets(ctx);

        JSObject result = new JSObject();
        result.put("updated", true);
        call.resolve(result);
    }

    @PluginMethod
    public void requestPinWidget(PluginCall call) {
        Context ctx = getContext();
        boolean supported = false;
        boolean requested = false;

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            try {
                AppWidgetManager manager = AppWidgetManager.getInstance(ctx);
                if (manager != null && manager.isRequestPinAppWidgetSupported()) {
                    supported = true;
                    ComponentName provider = new ComponentName(ctx, RegainWidgetProvider.class);
                    requested = manager.requestPinAppWidget(provider, null, null);
                }
            } catch (Exception ignored) {
                requested = false;
            }
        }

        JSObject result = new JSObject();
        result.put("supported", supported);
        result.put("requested", requested);
        call.resolve(result);
    }

    private boolean hasUsageStatsPermission(Context ctx) {
        try {
            AppOpsManager appOps = (AppOpsManager) ctx.getSystemService(Context.APP_OPS_SERVICE);
            if (appOps == null) {
                return false;
            }
            int mode;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                mode = appOps.unsafeCheckOpNoThrow(
                    AppOpsManager.OPSTR_GET_USAGE_STATS,
                    Process.myUid(),
                    ctx.getPackageName()
                );
            } else {
                mode = appOps.checkOpNoThrow(
                    AppOpsManager.OPSTR_GET_USAGE_STATS,
                    Process.myUid(),
                    ctx.getPackageName()
                );
            }
            if (mode == AppOpsManager.MODE_DEFAULT) {
                return ctx.checkCallingOrSelfPermission(Manifest.permission.PACKAGE_USAGE_STATS)
                    == PackageManager.PERMISSION_GRANTED;
            }
            return mode == AppOpsManager.MODE_ALLOWED;
        } catch (Exception ignored) {
            return false;
        }
    }

    private boolean hasOverlayPermission(Context ctx) {
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                return Settings.canDrawOverlays(ctx);
            }
            return true;
        } catch (Exception ignored) {
            return false;
        }
    }

    private boolean hasAccessibilityPermission(Context ctx) {
        try {
            int enabled = Settings.Secure.getInt(
                ctx.getContentResolver(),
                Settings.Secure.ACCESSIBILITY_ENABLED,
                0
            );
            if (enabled != 1) {
                return false;
            }
            String enabledServices = Settings.Secure.getString(
                ctx.getContentResolver(),
                Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES
            );
            if (TextUtils.isEmpty(enabledServices)) {
                return false;
            }
            String pkg = ctx.getPackageName();
            String expectedCls = RegainAccessibilityService.class.getName();
            TextUtils.SimpleStringSplitter splitter = new TextUtils.SimpleStringSplitter(':');
            splitter.setString(enabledServices);
            while (splitter.hasNext()) {
                String service = splitter.next();
                if (TextUtils.isEmpty(service)) {
                    continue;
                }
                android.content.ComponentName cn = android.content.ComponentName.unflattenFromString(service);
                if (cn != null
                    && pkg.equals(cn.getPackageName())
                    && expectedCls.equals(cn.getClassName())) {
                    return true;
                }
            }
            return false;
        } catch (Exception ignored) {
            return false;
        }
    }

    private boolean hasNotificationPermission(Context ctx) {
        try {
            return NotificationManagerCompat.from(ctx).areNotificationsEnabled();
        } catch (Exception ignored) {
            return false;
        }
    }

    private boolean hasBatteryOptimizationExemption(Context ctx) {
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                PowerManager pm = (PowerManager) ctx.getSystemService(Context.POWER_SERVICE);
                return pm != null && pm.isIgnoringBatteryOptimizations(ctx.getPackageName());
            }
            return true;
        } catch (Exception ignored) {
            return false;
        }
    }

    @SuppressLint("BatteryLife")
    private boolean openBatteryOptimizationSettings(Context ctx, String pkg) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            Intent requestIntent = new Intent(
                Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS,
                Uri.parse("package:" + pkg)
            );
            if (tryStartIntent(ctx, requestIntent)) {
                return true;
            }
            if (tryStartIntent(ctx, new Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS))) {
                return true;
            }
        }
        return openAppDetails(ctx, pkg);
    }

    private boolean openAppDetails(Context ctx, String pkg) {
        Intent detailsIntent = new Intent(
            Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
            Uri.parse("package:" + pkg)
        );
        return tryStartIntent(ctx, detailsIntent);
    }

    private boolean tryStartIntent(Context ctx, Intent intent) {
        try {
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            ctx.startActivity(intent);
            return true;
        } catch (Exception ignored) {
            return false;
        }
    }

    @PluginMethod
    public void setScreenOrientation(PluginCall call) {
        final String mode = call.getString("mode", "auto");
        final Activity activity = getActivity();
        if (activity == null) {
            JSObject result = new JSObject();
            result.put("applied", false);
            call.resolve(result);
            return;
        }

        activity.runOnUiThread(new Runnable() {
            @Override
            public void run() {
                boolean applied = false;
                try {
                    Window window = activity.getWindow();
                    WindowInsetsControllerCompat controller = window != null
                        ? new WindowInsetsControllerCompat(window, window.getDecorView())
                        : null;

                    if ("landscape".equals(mode)) {
                        activity.setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE);
                        if (controller != null) {
                            controller.setSystemBarsBehavior(
                                WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
                            );
                            controller.hide(WindowInsetsCompat.Type.systemBars());
                        }
                        applied = true;
                    } else if ("portrait".equals(mode)) {
                        activity.setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_PORTRAIT);
                        if (controller != null) {
                            controller.show(WindowInsetsCompat.Type.systemBars());
                        }
                        applied = true;
                    } else {
                        activity.setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED);
                        if (controller != null) {
                            controller.show(WindowInsetsCompat.Type.systemBars());
                        }
                        applied = true;
                    }
                } catch (Exception ignored) {
                    applied = false;
                }
                JSObject result = new JSObject();
                result.put("applied", applied);
                call.resolve(result);
            }
        });
    }

    @PluginMethod
    public void schedulePhaseAlarm(PluginCall call) {
        Context ctx = getContext().getApplicationContext();
        double triggerRaw = call.getDouble("triggerAtMs", 0.0);
        long triggerAtMs = (long) triggerRaw;
        String title = call.getString("title", "Timer Complete!");
        String body = call.getString("body", "Open Freegain to continue your session.");
        String phase = call.getString("phase", "focus");
        boolean isBreak = call.getBoolean("isBreak", false);

        RegainAlarmReceiver.ensureAlarmChannel(ctx);
        RegainAlarmReceiver.scheduleAlarm(ctx, triggerAtMs, title, body, phase, isBreak);

        JSObject result = new JSObject();
        result.put("scheduled", triggerAtMs > System.currentTimeMillis());
        call.resolve(result);
    }

    @PluginMethod
    public void cancelPhaseAlarm(PluginCall call) {
        Context ctx = getContext().getApplicationContext();
        RegainAlarmReceiver.cancelAlarm(ctx);
        JSObject result = new JSObject();
        result.put("cancelled", true);
        call.resolve(result);
    }

    @PluginMethod
    public void stopAlarmSound(PluginCall call) {
        Context ctx = getContext().getApplicationContext();
        RegainAlarmReceiver.stopAlarmSound(ctx);
        JSObject result = new JSObject();
        result.put("stopped", true);
        call.resolve(result);
    }

    @PluginMethod
    public void triggerPhaseAlarmNow(PluginCall call) {
        Context ctx = getContext().getApplicationContext();
        String title = call.getString("title", "Timer Complete!");
        String body = call.getString("body", "Swipe right to turn off alarm.");

        boolean triggered = false;
        try {
            RegainAlarmReceiver.ensureAlarmChannel(ctx);
            Intent svcIntent = new Intent(ctx, RegainAlarmService.class);
            svcIntent.setAction(RegainAlarmService.ACTION_START);
            svcIntent.putExtra("title", title);
            svcIntent.putExtra("body", body);
            androidx.core.content.ContextCompat.startForegroundService(ctx, svcIntent);
            triggered = true;
        } catch (Exception e) {
            try {
                Intent svcIntent = new Intent(ctx, RegainAlarmService.class);
                svcIntent.setAction(RegainAlarmService.ACTION_START);
                svcIntent.putExtra("title", title);
                svcIntent.putExtra("body", body);
                ctx.startService(svcIntent);
                triggered = true;
            } catch (Exception ignored) {
                triggered = false;
            }
        }

        try {
            Activity activity = getActivity();
            Intent dismissIntent = new Intent(activity != null ? activity : ctx, AlarmDismissActivity.class);
            dismissIntent.putExtra("title", title);
            dismissIntent.putExtra("body", body);
            dismissIntent.addFlags(
                Intent.FLAG_ACTIVITY_NEW_TASK
                    | Intent.FLAG_ACTIVITY_CLEAR_TOP
                    | Intent.FLAG_ACTIVITY_SINGLE_TOP
            );
            if (activity != null) {
                activity.startActivity(dismissIntent);
            } else {
                ctx.startActivity(dismissIntent);
            }
            triggered = true;
        } catch (Exception ignored) {
            // RegainAlarmService notification fullScreenIntent provides backup
        }

        JSObject result = new JSObject();
        result.put("triggered", triggered);
        call.resolve(result);
    }

    @PluginMethod
    public void saveAndOpenPdf(final PluginCall call) {
        final Context ctx = getContext().getApplicationContext();
        final String rawName = call.getString("filename", "regain-study-notes.pdf");
        final String rawBase64 = call.getString("base64Data", "");
        if (TextUtils.isEmpty(rawBase64)) {
            call.reject("Missing PDF data");
            return;
        }
        final String safeName = (rawName != null && !rawName.trim().isEmpty())
            ? rawName.replaceAll("[^a-zA-Z0-9._-]", "_")
            : "regain-study-notes.pdf";
        final String finalName = safeName.toLowerCase(java.util.Locale.US).endsWith(".pdf")
            ? safeName
            : (safeName + ".pdf");

        new Thread(new Runnable() {
            @Override
            public void run() {
                try {
                    String b64 = rawBase64;
                    int commaIdx = b64.indexOf(',');
                    if (commaIdx >= 0) {
                        b64 = b64.substring(commaIdx + 1);
                    }
                    byte[] pdfBytes = android.util.Base64.decode(b64, android.util.Base64.DEFAULT);

                    // 1. Save a shareable copy in cacheDir/pdfs for FileProvider viewing/sharing
                    java.io.File pdfDir = new java.io.File(ctx.getCacheDir(), "pdfs");
                    if (!pdfDir.exists()) {
                        pdfDir.mkdirs();
                    }
                    java.io.File cacheFile = new java.io.File(pdfDir, finalName);
                    java.io.FileOutputStream fos = new java.io.FileOutputStream(cacheFile);
                    try {
                        fos.write(pdfBytes);
                        fos.flush();
                    } finally {
                        fos.close();
                    }

                    // 2. Also save into public Downloads/RegainNotes via MediaStore (Android 10+)
                    String savedLocation = cacheFile.getAbsolutePath();
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                        try {
                            android.content.ContentValues values = new android.content.ContentValues();
                            values.put(android.provider.MediaStore.MediaColumns.DISPLAY_NAME, finalName);
                            values.put(android.provider.MediaStore.MediaColumns.MIME_TYPE, "application/pdf");
                            values.put(
                                android.provider.MediaStore.MediaColumns.RELATIVE_PATH,
                                android.os.Environment.DIRECTORY_DOWNLOADS + "/RegainNotes"
                            );
                            android.content.ContentResolver resolver = ctx.getContentResolver();
                            android.net.Uri dlUri = resolver.insert(
                                android.provider.MediaStore.Downloads.EXTERNAL_CONTENT_URI,
                                values
                            );
                            if (dlUri != null) {
                                java.io.OutputStream out = resolver.openOutputStream(dlUri);
                                if (out != null) {
                                    try {
                                        out.write(pdfBytes);
                                        out.flush();
                                    } finally {
                                        out.close();
                                    }
                                    savedLocation = "Downloads/RegainNotes/" + finalName;
                                }
                            }
                        } catch (Exception ignored) {
                            // Cache copy still available for immediate open/share
                        }
                    }

                    // 3. Open PDF viewer or share sheet via FileProvider URI
                    android.net.Uri contentUri = androidx.core.content.FileProvider.getUriForFile(
                        ctx,
                        ctx.getPackageName() + ".fileprovider",
                        cacheFile
                    );

                    boolean opened = false;
                    try {
                        Intent viewIntent = new Intent(Intent.ACTION_VIEW);
                        viewIntent.setDataAndType(contentUri, "application/pdf");
                        viewIntent.addFlags(
                            Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK
                        );
                        ctx.startActivity(viewIntent);
                        opened = true;
                    } catch (Exception ignored) {
                        try {
                            Intent shareIntent = new Intent(Intent.ACTION_SEND);
                            shareIntent.setType("application/pdf");
                            shareIntent.putExtra(Intent.EXTRA_STREAM, contentUri);
                            shareIntent.addFlags(
                                Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK
                            );
                            Intent chooser = Intent.createChooser(shareIntent, "Open or Save Study Notes PDF");
                            chooser.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                            ctx.startActivity(chooser);
                            opened = true;
                        } catch (Exception ignored2) {
                            opened = false;
                        }
                    }

                    JSObject result = new JSObject();
                    result.put("saved", true);
                    result.put("opened", opened);
                    result.put("location", savedLocation);
                    result.put("filename", finalName);
                    call.resolve(result);
                } catch (Exception e) {
                    call.reject("Failed to save PDF: " + e.getMessage());
                }
            }
        }).start();
    }

    private boolean isNotificationListenerGranted(Context ctx) {
        String flat = Settings.Secure.getString(
            ctx.getContentResolver(),
            "enabled_notification_listeners"
        );
        if (TextUtils.isEmpty(flat)) {
            return false;
        }
        String targetPkg = ctx.getPackageName();
        String targetCls = RegainNotificationBlockerService.class.getName();
        String[] parts = flat.split(":");
        for (String part : parts) {
            if (TextUtils.isEmpty(part)) {
                continue;
            }
            android.content.ComponentName cn = android.content.ComponentName.unflattenFromString(part);
            if (cn != null
                && targetPkg.equals(cn.getPackageName())
                && targetCls.equals(cn.getClassName())) {
                return true;
            }
        }
        return false;
    }

    @PluginMethod
    public void saveSecureApiKeys(PluginCall call) {
        Context ctx = getContext().getApplicationContext();
        JSObject keysObj = call.getObject("apiKeys", new JSObject());
        boolean saved = SecureApiKeyStore.saveKeysJson(ctx, keysObj.toString());
        JSObject result = new JSObject();
        result.put("saved", saved);
        call.resolve(result);
    }

    @PluginMethod
    public void loadSecureApiKeys(PluginCall call) {
        Context ctx = getContext().getApplicationContext();
        org.json.JSONObject keys = SecureApiKeyStore.loadKeysJson(ctx);
        JSObject apiKeys = new JSObject();
        java.util.Iterator<String> it = keys.keys();
        while (it.hasNext()) {
            String k = it.next();
            apiKeys.put(k, keys.optString(k, ""));
        }
        JSObject result = new JSObject();
        result.put("apiKeys", apiKeys);
        call.resolve(result);
    }

    @PluginMethod
    public void getNotificationBlockerStatus(PluginCall call) {
        Context ctx = getContext().getApplicationContext();
        JSObject result = new JSObject();
        result.put("permissionGranted", isNotificationListenerGranted(ctx));
        result.put("enabled", RegainBlockStore.isNotifBlockEnabled(ctx));
        result.put("blockedCount", RegainBlockStore.getNotifBlockedCount(ctx));
        result.put("otpAllowedCount", RegainBlockStore.getOtpAllowedCount(ctx));
        call.resolve(result);
    }

    @PluginMethod
    public void setNotificationBlockerEnabled(PluginCall call) {
        Context ctx = getContext().getApplicationContext();
        boolean enabled = call.getBoolean("enabled", true);
        RegainBlockStore.setNotifBlockEnabled(ctx, enabled);
        JSObject result = new JSObject();
        result.put("enabled", enabled);
        call.resolve(result);
    }

    @PluginMethod
    public void openNotificationListenerSettings(PluginCall call) {
        Context ctx = getContext().getApplicationContext();
        Intent intent = new Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS);
        boolean opened = tryStartIntent(ctx, intent);
        JSObject result = new JSObject();
        result.put("opened", opened);
        call.resolve(result);
    }

    @PluginMethod
    public void getAlarmRingtone(PluginCall call) {
        Context ctx = getContext().getApplicationContext();
        JSObject result = new JSObject();
        result.put("uri", RegainBlockStore.getAlarmRingtoneUri(ctx));
        result.put("name", RegainBlockStore.getAlarmRingtoneName(ctx));
        call.resolve(result);
    }

    @PluginMethod
    public void clearAlarmRingtone(PluginCall call) {
        Context ctx = getContext().getApplicationContext();
        RegainBlockStore.saveAlarmRingtone(ctx, "", "");
        JSObject result = new JSObject();
        result.put("uri", "");
        result.put("name", "System Default Alarm");
        call.resolve(result);
    }

    @PluginMethod
    public void pickAlarmRingtone(PluginCall call) {
        Context ctx = getContext().getApplicationContext();
        try {
            Intent intent = new Intent(android.media.RingtoneManager.ACTION_RINGTONE_PICKER);
            intent.putExtra(
                android.media.RingtoneManager.EXTRA_RINGTONE_TYPE,
                android.media.RingtoneManager.TYPE_ALARM | android.media.RingtoneManager.TYPE_RINGTONE
            );
            intent.putExtra(android.media.RingtoneManager.EXTRA_RINGTONE_SHOW_DEFAULT, true);
            intent.putExtra(android.media.RingtoneManager.EXTRA_RINGTONE_SHOW_SILENT, false);
            intent.putExtra(android.media.RingtoneManager.EXTRA_RINGTONE_TITLE, "Choose Freegain Alarm Ringtone");
            String existing = RegainBlockStore.getAlarmRingtoneUri(ctx);
            if (!TextUtils.isEmpty(existing)) {
                intent.putExtra(
                    android.media.RingtoneManager.EXTRA_RINGTONE_EXISTING_URI,
                    Uri.parse(existing)
                );
            }
            startActivityForResult(call, intent, "onRingtonePicked");
        } catch (Exception e) {
            call.reject("Could not open ringtone picker: " + e.getMessage());
        }
    }

    @com.getcapacitor.annotation.ActivityCallback
    private void onRingtonePicked(PluginCall call, androidx.activity.result.ActivityResult result) {
        if (call == null) {
            return;
        }
        Context ctx = getContext().getApplicationContext();
        if (result == null || result.getResultCode() != Activity.RESULT_OK || result.getData() == null) {
            JSObject out = new JSObject();
            out.put("cancelled", true);
            out.put("uri", RegainBlockStore.getAlarmRingtoneUri(ctx));
            out.put("name", RegainBlockStore.getAlarmRingtoneName(ctx));
            call.resolve(out);
            return;
        }
        Uri uri = result.getData().getParcelableExtra(android.media.RingtoneManager.EXTRA_RINGTONE_PICKED_URI);
        if (uri == null) {
            RegainBlockStore.saveAlarmRingtone(ctx, "", "");
            JSObject out = new JSObject();
            out.put("cancelled", false);
            out.put("uri", "");
            out.put("name", "System Default Alarm");
            call.resolve(out);
            return;
        }
        String name = "Custom Ringtone";
        try {
            android.media.Ringtone rt = android.media.RingtoneManager.getRingtone(ctx, uri);
            if (rt != null) {
                String title = rt.getTitle(ctx);
                if (!TextUtils.isEmpty(title)) {
                    name = title;
                }
            }
        } catch (Exception ignored) {
        }
        RegainBlockStore.saveAlarmRingtone(ctx, uri.toString(), name);
        JSObject out = new JSObject();
        out.put("cancelled", false);
        out.put("uri", uri.toString());
        out.put("name", name);
        call.resolve(out);
    }

    @PluginMethod
    public void syncShieldQuotes(PluginCall call) {
        Context ctx = getContext().getApplicationContext();
        JSObject quotesObj = call.getObject("quotesByCategory");
        if (quotesObj != null) {
            RegainBlockStore.saveShieldQuotesJson(ctx, quotesObj.toString());
        }
        JSObject result = new JSObject();
        result.put("synced", true);
        call.resolve(result);
    }
}
