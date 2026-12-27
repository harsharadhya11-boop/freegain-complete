package com.harsharadhya.freegain;

import android.app.usage.UsageEvents;
import android.app.usage.UsageStats;
import android.app.usage.UsageStatsManager;
import android.content.Context;
import android.content.SharedPreferences;
import android.os.Build;
import android.text.TextUtils;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.Calendar;
import java.util.Collections;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Iterator;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

/**
 * Thread-safe SharedPreferences-backed store for Freegain's native app & feed blocker.
 */
public final class RegainBlockStore {

    private static final String PREFS_NAME = "regain_blocker_prefs";
    private static final String KEY_MASTER_ENABLED = "master_enabled";
    private static final String KEY_STRICT_MODE = "strict_mode";
    private static final String KEY_FOCUS_TIMER_ACTIVE = "focus_timer_active";
    private static final String KEY_FOCUS_ENDS_AT_MS = "focus_ends_at_ms";
    private static final String KEY_APPS_JSON = "apps_json";
    private static final String KEY_TEMP_UNLOCKS_JSON = "temp_unlocks_json";
    private static final String KEY_BLOCKED_COUNT = "blocked_count";
    private static final String KEY_WIDGET_TODAY_FOCUS_MINUTES = "widget_today_focus_minutes";
    private static final String KEY_WIDGET_DAILY_GOAL_MINUTES = "widget_daily_goal_minutes";
    private static final String KEY_WIDGET_STREAK_DAYS = "widget_streak_days";
    private static final String KEY_WIDGET_IS_TIMER_RUNNING = "widget_is_timer_running";
    private static final String KEY_WIDGET_ACTIVE_LABEL = "widget_active_label";

    private static final Object LOCK = new Object();

    public static final String OWN_PACKAGE = "com.harsharadhya.freegain";
    public static final String TIKTOK_ALT_PACKAGE = "com.ss.android.ugc.trill";

    private static final Set<String> IGNORED_PACKAGES;
    public static final Map<String, String> APP_PACKAGE_MAP;

    static {
        Set<String> ignored = new HashSet<>();
        ignored.add(OWN_PACKAGE);
        // Core Android System & Input
        ignored.add("com.android.systemui");
        ignored.add("com.android.settings");
        ignored.add("com.android.phone");
        ignored.add("com.android.server.telecom");
        ignored.add("com.android.incallui");
        ignored.add("com.android.dialer");
        ignored.add("com.android.contacts");
        ignored.add("com.android.mms");
        ignored.add("com.android.camera");
        ignored.add("com.android.camera2");
        ignored.add("com.android.emergency");
        ignored.add("com.android.vending");
        ignored.add("com.android.packageinstaller");
        ignored.add("com.android.permissioncontroller");
        ignored.add("com.google.android.gms");
        ignored.add("com.google.android.gsf");
        ignored.add("com.google.android.dialer");
        ignored.add("com.google.android.contacts");
        ignored.add("com.google.android.apps.messaging");
        ignored.add("com.google.android.permissioncontroller");
        ignored.add("com.google.android.packageinstaller");
        ignored.add("com.google.android.inputmethod.latin");
        ignored.add("com.samsung.android.honeyboard");
        ignored.add("com.swiftkey.languageprovider");
        ignored.add("com.touchtype.swiftkey");
        // Common Launchers
        ignored.add("com.google.android.apps.nexuslauncher");
        ignored.add("com.sec.android.app.launcher");
        ignored.add("com.miui.home");
        ignored.add("com.oppo.launcher");
        ignored.add("com.oneplus.launcher");
        ignored.add("com.vivo.launcher");
        ignored.add("com.coloros.launcher");
        ignored.add("com.huawei.android.launcher");
        // UPI, Payments, Wallets & Gov ID Apps (NEVER block, scan, overlay, or silence)
        ignored.add("com.google.android.apps.nbu.paisa.user"); // Google Pay (India)
        ignored.add("com.google.android.apps.walletnfcrel");   // Google Wallet
        ignored.add("com.phonepe.app");                        // PhonePe
        ignored.add("net.one97.paytm");                        // Paytm
        ignored.add("in.org.npci.upiapp");                     // BHIM UPI
        ignored.add("in.amazon.mShop.android.shopping");       // Amazon / Amazon Pay
        ignored.add("com.dreamplug.androidapp");               // CRED
        ignored.add("com.bharatpe.app");                       // BharatPe
        ignored.add("com.mobikwik_new");                       // MobiKwik
        ignored.add("com.freecharge.android");                 // Freecharge
        ignored.add("com.samsung.android.spay");               // Samsung Pay
        ignored.add("com.samsung.android.spaymini");           // Samsung Pay Mini
        ignored.add("com.paypal.android.p2pmobile");           // PayPal
        ignored.add("com.digilocker.android");                 // DigiLocker
        ignored.add("in.gov.umang.negd.g2c");                  // UMANG
        ignored.add("com.sbi.lotusintouch");                   // SBI YONO
        ignored.add("com.sbi.SBIFreedomPlus");                 // SBI YONO Lite
        ignored.add("com.snapwork.hdfc");                      // HDFC MobileBanking
        ignored.add("com.csam.icici.bank.imobile");            // ICICI iMobile
        ignored.add("com.axis.mobile");                        // Axis Mobile
        ignored.add("com.msf.kbank.mobile");                   // Kotak 811
        ignored.add("com.Version1");                           // PNB One
        ignored.add("com.bankofbaroda.mconnect");              // bob World
        ignored.add("com.canarabank.mobility");                // Canara ai1
        ignored.add("com.infrasoft.uboi");                     // Vyom (Union Bank)
        ignored.add("com.idfcfirstbank.optimus");              // IDFC First Bank
        ignored.add("com.fss.indus");                          // IndusMobile
        ignored.add("com.yesbank.mobile");                     // YES Mobile
        ignored.add("com.razorpay.payments.app");              // Razorpay
        IGNORED_PACKAGES = Collections.unmodifiableSet(ignored);

        Map<String, String> pkgMap = new HashMap<>();
        pkgMap.put("instagram", "com.instagram.android");
        pkgMap.put("youtube", "com.google.android.youtube");
        pkgMap.put("snapchat", "com.snapchat.android");
        pkgMap.put("reddit", "com.reddit.frontpage");
        pkgMap.put("x", "com.twitter.android");
        pkgMap.put("twitter", "com.twitter.android");
        pkgMap.put("facebook", "com.facebook.katana");
        pkgMap.put("netflix", "com.netflix.mediaclient");
        APP_PACKAGE_MAP = Collections.unmodifiableMap(pkgMap);
    }

    private RegainBlockStore() {
        // Utility class
    }

    public static final class AppRule {
        public final String id;
        public final String name;
        public final String packageName;
        public final boolean enabled;
        public final boolean blockedNow;
        public final String category;
        public final int dailyLimitMinutes;
        public final boolean blockFeedOnly;
        public final String feedLabel;

        public AppRule(
            String id,
            String name,
            String packageName,
            boolean enabled,
            boolean blockedNow,
            String category,
            int dailyLimitMinutes,
            boolean blockFeedOnly,
            String feedLabel
        ) {
            this.id = id;
            this.name = name;
            this.packageName = packageName;
            this.enabled = enabled;
            this.blockedNow = blockedNow;
            this.category = category;
            this.dailyLimitMinutes = dailyLimitMinutes;
            this.blockFeedOnly = blockFeedOnly;
            this.feedLabel = feedLabel;
        }
    }

    public static final class BlockDecision {
        public final boolean shouldBlock;
        public final boolean isFeedOnly;
        public final String label;
        public final String reason;
        public final int usedMinutes;
        public final int limitMinutes;

        public BlockDecision(
            boolean shouldBlock,
            boolean isFeedOnly,
            String label,
            String reason,
            int usedMinutes,
            int limitMinutes
        ) {
            this.shouldBlock = shouldBlock;
            this.isFeedOnly = isFeedOnly;
            this.label = label;
            this.reason = reason;
            this.usedMinutes = usedMinutes;
            this.limitMinutes = limitMinutes;
        }

        public static BlockDecision allow() {
            return new BlockDecision(false, false, "", "", 0, 0);
        }
    }

    private static SharedPreferences prefs(Context ctx) {
        return ctx.getApplicationContext().getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
    }

    public static boolean isIgnoredPackage(String packageName) {
        if (TextUtils.isEmpty(packageName)) {
            return true;
        }
        if (IGNORED_PACKAGES.contains(packageName)) {
            return true;
        }
        String lower = packageName.toLowerCase(Locale.US);
        // Protect core Android system services, permissions, telephony, and installers
        if (lower.startsWith("com.android.providers.")
            || lower.startsWith("com.android.server.")
            || lower.startsWith("com.android.systemui")
            || lower.startsWith("com.android.launcher")
            || lower.startsWith("com.google.android.gms.")
            || lower.startsWith("com.google.android.permissioncontroller")
            || lower.startsWith("com.android.permissioncontroller")
            || lower.startsWith("com.google.android.packageinstaller")
            || lower.startsWith("com.android.packageinstaller")) {
            return true;
        }
        return isPaymentOrBankingPackage(lower);
    }

    public static boolean isPaymentOrBankingPackage(String lowerPkg) {
        if (TextUtils.isEmpty(lowerPkg)) {
            return false;
        }
        String[] protectedKeywords = new String[] {
            "paisa", "gpay", "phonepe", "paytm", "bhim", "bharatpe", "mobikwik",
            "freecharge", "npci", ".upi", "upiapp", "razorpay", "paypal", "payzapp",
            ".bank", "bank.", "netbanking", "mobilebanking", "imobile", "yono",
            "hdfc", "icici", "axis.mobile", "kotak", "kbank", "canarabank",
            "unionbank", "idfc", "indusind", "yesbank", "bobworld", "mconnect",
            "wallet", "digilocker", "uidai", "aadhaar", "zerodha", "groww",
            "upstox", "angelone", "fi.money", "jupiter.money", "niyo"
        };
        for (String kw : protectedKeywords) {
            if (lowerPkg.contains(kw)) {
                return true;
            }
        }
        return false;
    }

    public static String resolvePackageName(String idOrName, String explicitPackage) {
        if (!TextUtils.isEmpty(explicitPackage)) {
            return explicitPackage.trim();
        }
        if (TextUtils.isEmpty(idOrName)) {
            return "";
        }
        String trimmed = idOrName.trim();
        String key = trimmed.toLowerCase(Locale.US);
        String mapped = APP_PACKAGE_MAP.get(key);
        if (mapped != null) {
            return mapped;
        }
        if (trimmed.contains(".") && !trimmed.contains(" ")) {
            return trimmed;
        }
        return "";
    }

    public static void saveConfig(
        Context ctx,
        boolean masterEnabled,
        boolean strictMode,
        boolean focusTimerActive,
        long focusEndsAtMs,
        JSONArray apps
    ) {
        synchronized (LOCK) {
            SharedPreferences.Editor editor = prefs(ctx).edit();
            editor.putBoolean(KEY_MASTER_ENABLED, masterEnabled);
            editor.putBoolean(KEY_STRICT_MODE, strictMode);
            editor.putBoolean(KEY_FOCUS_TIMER_ACTIVE, focusTimerActive);
            editor.putLong(KEY_FOCUS_ENDS_AT_MS, focusEndsAtMs);
            if (apps != null) {
                editor.putString(KEY_APPS_JSON, apps.toString());
            }
            editor.apply();
        }
    }

    public static boolean isMasterEnabled(Context ctx) {
        synchronized (LOCK) {
            return prefs(ctx).getBoolean(KEY_MASTER_ENABLED, false);
        }
    }

    public static boolean isStrictMode(Context ctx) {
        synchronized (LOCK) {
            return prefs(ctx).getBoolean(KEY_STRICT_MODE, false);
        }
    }

    public static boolean isFocusTimerActive(Context ctx) {
        synchronized (LOCK) {
            SharedPreferences p = prefs(ctx);
            boolean active = p.getBoolean(KEY_FOCUS_TIMER_ACTIVE, false);
            if (!active) {
                return false;
            }
            long endsAtMs = p.getLong(KEY_FOCUS_ENDS_AT_MS, 0L);
            if (endsAtMs <= 0L) {
                return true;
            }
            return System.currentTimeMillis() < endsAtMs;
        }
    }

    public static List<AppRule> getApps(Context ctx) {
        String raw;
        synchronized (LOCK) {
            raw = prefs(ctx).getString(KEY_APPS_JSON, "[]");
        }
        List<AppRule> list = new ArrayList<>();
        if (TextUtils.isEmpty(raw)) {
            return list;
        }
        try {
            JSONArray array = new JSONArray(raw);
            for (int i = 0; i < array.length(); i++) {
                JSONObject obj = array.optJSONObject(i);
                if (obj == null) {
                    continue;
                }
                String id = obj.optString("id", "");
                String name = obj.optString("name", id);
                String packageName = resolvePackageName(
                    !TextUtils.isEmpty(id) ? id : name,
                    obj.optString("packageName", "")
                );
                if (TextUtils.isEmpty(packageName)) {
                    packageName = resolvePackageName(name, "");
                }
                boolean enabled = obj.optBoolean("enabled", false);
                boolean blockedNow = obj.optBoolean("blockedNow", enabled);
                String category = obj.optString("category", "distracted");
                if (TextUtils.isEmpty(category)) {
                    category = "distracted";
                }
                int dailyLimitMinutes = obj.optInt("dailyLimitMinutes", 0);
                boolean blockFeedOnly = obj.optBoolean("blockFeedOnly", false);
                String feedLabel = obj.optString("feedLabel", "");
                if (TextUtils.isEmpty(feedLabel) && !TextUtils.isEmpty(name)) {
                    feedLabel = defaultFeedLabel(packageName, name);
                }
                list.add(new AppRule(id, name, packageName, enabled, blockedNow, category, dailyLimitMinutes, blockFeedOnly, feedLabel));
            }
        } catch (JSONException ignored) {
            // Return whatever was parsed safely
        }
        return list;
    }

    private static String defaultFeedLabel(String packageName, String appName) {
        if ("com.instagram.android".equals(packageName)) {
            return "Instagram Reels";
        }
        if ("com.google.android.youtube".equals(packageName)) {
            return "YouTube Shorts";
        }
        if ("com.snapchat.android".equals(packageName)) {
            return "Snapchat Spotlight";
        }
        if ("com.facebook.katana".equals(packageName)) {
            return "Facebook Reels";
        }
        if ("com.zhiliaoapp.musically".equals(packageName) || TIKTOK_ALT_PACKAGE.equals(packageName)) {
            return "TikTok Feed";
        }
        return appName + " Feed";
    }

    public static int getSyncedAppsCount(Context ctx) {
        return getApps(ctx).size();
    }

    public static AppRule findRuleForPackage(Context ctx, String packageName) {
        if (TextUtils.isEmpty(packageName)) {
            return null;
        }
        List<AppRule> rules = getApps(ctx);
        for (AppRule rule : rules) {
            if (packageName.equals(rule.packageName) || packageName.equals(rule.id)) {
                return rule;
            }
            if (TIKTOK_ALT_PACKAGE.equals(packageName)
                && "com.zhiliaoapp.musically".equals(rule.packageName)) {
                return rule;
            }
        }
        return null;
    }

    public static boolean hasAnyActiveRule(Context ctx) {
        List<AppRule> rules = getApps(ctx);
        for (AppRule rule : rules) {
            if (rule.blockedNow || rule.dailyLimitMinutes > 0 || rule.blockFeedOnly) {
                return true;
            }
        }
        return false;
    }

    public static void grantTemporaryUnlock(Context ctx, String packageName, int minutes) {
        if (TextUtils.isEmpty(packageName) || minutes <= 0) {
            return;
        }
        if (isStrictMode(ctx) && isFocusTimerActive(ctx)) {
            return;
        }
        long expireAtMs = System.currentTimeMillis() + (minutes * 60_000L);
        synchronized (LOCK) {
            SharedPreferences p = prefs(ctx);
            JSONObject map = parseUnlocksLocked(p);
            try {
                map.put(packageName, expireAtMs);
                pruneExpiredLocked(map, System.currentTimeMillis());
            } catch (JSONException ignored) {
                return;
            }
            p.edit().putString(KEY_TEMP_UNLOCKS_JSON, map.toString()).apply();
        }
    }

    public static boolean isTemporarilyUnlocked(Context ctx, String packageName) {
        if (TextUtils.isEmpty(packageName)) {
            return false;
        }
        long now = System.currentTimeMillis();
        synchronized (LOCK) {
            SharedPreferences p = prefs(ctx);
            JSONObject map = parseUnlocksLocked(p);
            long until = map.optLong(packageName, 0L);
            if (until > now) {
                return true;
            }
            if (until > 0L) {
                map.remove(packageName);
                pruneExpiredLocked(map, now);
                p.edit().putString(KEY_TEMP_UNLOCKS_JSON, map.toString()).apply();
            }
            return false;
        }
    }

    private static JSONObject parseUnlocksLocked(SharedPreferences p) {
        String raw = p.getString(KEY_TEMP_UNLOCKS_JSON, "{}");
        if (TextUtils.isEmpty(raw)) {
            return new JSONObject();
        }
        try {
            return new JSONObject(raw);
        } catch (JSONException ignored) {
            return new JSONObject();
        }
    }

    private static void pruneExpiredLocked(JSONObject map, long now) {
        List<String> expired = new ArrayList<>();
        Iterator<String> keys = map.keys();
        while (keys.hasNext()) {
            String key = keys.next();
            if (map.optLong(key, 0L) <= now) {
                expired.add(key);
            }
        }
        for (String key : expired) {
            map.remove(key);
        }
    }

    public static int incrementBlockedCount(Context ctx) {
        synchronized (LOCK) {
            SharedPreferences p = prefs(ctx);
            int next = p.getInt(KEY_BLOCKED_COUNT, 0) + 1;
            p.edit().putInt(KEY_BLOCKED_COUNT, next).apply();
            return next;
        }
    }

    public static int getBlockedCount(Context ctx) {
        synchronized (LOCK) {
            return prefs(ctx).getInt(KEY_BLOCKED_COUNT, 0);
        }
    }

    private static final String KEY_WIDGET_AI_KEYS_COUNT = "widget_ai_keys_count";
    private static final String KEY_WIDGET_AI_TOKENS_TODAY = "widget_ai_tokens_today";

    public static void saveWidgetState(
        Context ctx,
        int todayFocusMinutes,
        int dailyGoalMinutes,
        int streakDays,
        boolean isTimerRunning,
        String activeLabel
    ) {
        saveWidgetState(ctx, todayFocusMinutes, dailyGoalMinutes, streakDays, isTimerRunning, activeLabel, -1, -1);
    }

    public static void saveWidgetState(
        Context ctx,
        int todayFocusMinutes,
        int dailyGoalMinutes,
        int streakDays,
        boolean isTimerRunning,
        String activeLabel,
        int aiKeysCount,
        int aiTokensToday
    ) {
        synchronized (LOCK) {
            SharedPreferences.Editor editor = prefs(ctx).edit()
                .putInt(KEY_WIDGET_TODAY_FOCUS_MINUTES, Math.max(0, todayFocusMinutes))
                .putInt(KEY_WIDGET_DAILY_GOAL_MINUTES, Math.max(1, dailyGoalMinutes))
                .putInt(KEY_WIDGET_STREAK_DAYS, Math.max(0, streakDays))
                .putBoolean(KEY_WIDGET_IS_TIMER_RUNNING, isTimerRunning)
                .putString(KEY_WIDGET_ACTIVE_LABEL, activeLabel != null ? activeLabel : "");
            if (aiKeysCount >= 0) {
                editor.putInt(KEY_WIDGET_AI_KEYS_COUNT, aiKeysCount);
            }
            if (aiTokensToday >= 0) {
                editor.putInt(KEY_WIDGET_AI_TOKENS_TODAY, aiTokensToday);
            }
            editor.apply();
        }
    }

    public static int getWidgetTodayFocusMinutes(Context ctx) {
        synchronized (LOCK) {
            return prefs(ctx).getInt(KEY_WIDGET_TODAY_FOCUS_MINUTES, 0);
        }
    }

    public static int getWidgetDailyGoalMinutes(Context ctx) {
        synchronized (LOCK) {
            return prefs(ctx).getInt(KEY_WIDGET_DAILY_GOAL_MINUTES, 120);
        }
    }

    public static int getWidgetStreakDays(Context ctx) {
        synchronized (LOCK) {
            return prefs(ctx).getInt(KEY_WIDGET_STREAK_DAYS, 0);
        }
    }

    public static boolean isWidgetTimerRunning(Context ctx) {
        synchronized (LOCK) {
            return prefs(ctx).getBoolean(KEY_WIDGET_IS_TIMER_RUNNING, false);
        }
    }

    public static String getWidgetActiveLabel(Context ctx) {
        synchronized (LOCK) {
            return prefs(ctx).getString(KEY_WIDGET_ACTIVE_LABEL, "");
        }
    }

    public static int getWidgetAiKeysCount(Context ctx) {
        synchronized (LOCK) {
            return prefs(ctx).getInt(KEY_WIDGET_AI_KEYS_COUNT, 0);
        }
    }

    public static int getWidgetAiTokensToday(Context ctx) {
        synchronized (LOCK) {
            return prefs(ctx).getInt(KEY_WIDGET_AI_TOKENS_TODAY, 0);
        }
    }

    private static final String KEY_NOTIF_BLOCK_ENABLED = "notif_block_enabled";
    private static final String KEY_NOTIF_BLOCKED_COUNT = "notif_blocked_count";
    private static final String KEY_NOTIF_OTP_ALLOWED_COUNT = "notif_otp_allowed_count";

    public static void setNotifBlockEnabled(Context ctx, boolean enabled) {
        synchronized (LOCK) {
            prefs(ctx).edit().putBoolean(KEY_NOTIF_BLOCK_ENABLED, enabled).apply();
        }
    }

    public static boolean isNotifBlockEnabled(Context ctx) {
        synchronized (LOCK) {
            return prefs(ctx).getBoolean(KEY_NOTIF_BLOCK_ENABLED, true);
        }
    }

    public static int incrementNotifBlockedCount(Context ctx) {
        synchronized (LOCK) {
            SharedPreferences p = prefs(ctx);
            int next = p.getInt(KEY_NOTIF_BLOCKED_COUNT, 0) + 1;
            p.edit().putInt(KEY_NOTIF_BLOCKED_COUNT, next).apply();
            return next;
        }
    }

    public static int getNotifBlockedCount(Context ctx) {
        synchronized (LOCK) {
            return prefs(ctx).getInt(KEY_NOTIF_BLOCKED_COUNT, 0);
        }
    }

    public static int incrementOtpAllowedCount(Context ctx) {
        synchronized (LOCK) {
            SharedPreferences p = prefs(ctx);
            int next = p.getInt(KEY_NOTIF_OTP_ALLOWED_COUNT, 0) + 1;
            p.edit().putInt(KEY_NOTIF_OTP_ALLOWED_COUNT, next).apply();
            return next;
        }
    }

    public static int getOtpAllowedCount(Context ctx) {
        synchronized (LOCK) {
            return prefs(ctx).getInt(KEY_NOTIF_OTP_ALLOWED_COUNT, 0);
        }
    }

    private static final String KEY_ADULT_FILTER_ENABLED = "adult_filter_enabled";
    private static final String KEY_ADULT_BLOCKED_COUNT = "adult_blocked_count";

    public static void setAdultFilterEnabled(Context ctx, boolean enabled) {
        synchronized (LOCK) {
            prefs(ctx).edit().putBoolean(KEY_ADULT_FILTER_ENABLED, enabled).apply();
        }
    }

    public static boolean isAdultFilterEnabled(Context ctx) {
        synchronized (LOCK) {
            return prefs(ctx).getBoolean(KEY_ADULT_FILTER_ENABLED, false);
        }
    }

    public static int incrementAdultBlockedCount(Context ctx) {
        synchronized (LOCK) {
            SharedPreferences p = prefs(ctx);
            int next = p.getInt(KEY_ADULT_BLOCKED_COUNT, 0) + 1;
            p.edit().putInt(KEY_ADULT_BLOCKED_COUNT, next).apply();
            return next;
        }
    }

    public static int getAdultBlockedCount(Context ctx) {
        synchronized (LOCK) {
            return prefs(ctx).getInt(KEY_ADULT_BLOCKED_COUNT, 0);
        }
    }

    private static final String KEY_ALARM_RINGTONE_URI = "alarm_ringtone_uri";
    private static final String KEY_ALARM_RINGTONE_NAME = "alarm_ringtone_name";
    private static final String KEY_SHIELD_QUOTES_JSON = "shield_quotes_json";

    public static void saveAlarmRingtone(Context ctx, String uri, String name) {
        synchronized (LOCK) {
            SharedPreferences.Editor editor = prefs(ctx).edit();
            if (TextUtils.isEmpty(uri)) {
                editor.remove(KEY_ALARM_RINGTONE_URI).remove(KEY_ALARM_RINGTONE_NAME);
            } else {
                editor.putString(KEY_ALARM_RINGTONE_URI, uri)
                    .putString(KEY_ALARM_RINGTONE_NAME, !TextUtils.isEmpty(name) ? name : "Custom Ringtone");
            }
            editor.apply();
        }
    }

    public static String getAlarmRingtoneUri(Context ctx) {
        synchronized (LOCK) {
            return prefs(ctx).getString(KEY_ALARM_RINGTONE_URI, "");
        }
    }

    public static String getAlarmRingtoneName(Context ctx) {
        synchronized (LOCK) {
            return prefs(ctx).getString(KEY_ALARM_RINGTONE_NAME, "System Default Alarm");
        }
    }

    public static void saveShieldQuotesJson(Context ctx, String json) {
        synchronized (LOCK) {
            prefs(ctx).edit().putString(KEY_SHIELD_QUOTES_JSON, json != null ? json : "{}").apply();
        }
    }

    public static String getShieldQuoteForCategory(Context ctx, String category) {
        String key = !TextUtils.isEmpty(category) ? category.toLowerCase(Locale.US) : "default";
        String raw;
        synchronized (LOCK) {
            raw = prefs(ctx).getString(KEY_SHIELD_QUOTES_JSON, "{}");
        }
        try {
            JSONObject obj = new JSONObject(raw);
            JSONArray arr = obj.optJSONArray(key);
            if (arr == null || arr.length() == 0) {
                arr = obj.optJSONArray("default");
            }
            if (arr != null && arr.length() > 0) {
                int idx = (int) (Math.abs(System.currentTimeMillis() / 1000L) % arr.length());
                String picked = arr.optString(idx, "").trim();
                if (!TextUtils.isEmpty(picked)) {
                    return picked;
                }
            }
        } catch (Exception ignored) {
            // Fall through to default quote
        }
        if ("distracted".equals(key)) {
            return "Don't trade your future goals for 5 minutes of scrolling.";
        }
        return "Stay focused — protect your streak and finish what you started.";
    }

    private static boolean isForegroundEvent(int eventType) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            return eventType == UsageEvents.Event.ACTIVITY_RESUMED;
        }
        return eventType == UsageEvents.Event.MOVE_TO_FOREGROUND;
    }

    private static boolean isBackgroundEvent(int eventType) {
        if (eventType == 16 /* UsageEvents.Event.SCREEN_NON_INTERACTIVE */
            || eventType == 17 /* UsageEvents.Event.KEYGUARD_SHOWN */
            || eventType == 26 /* UsageEvents.Event.DEVICE_SHUTDOWN */) {
            return true;
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            return eventType == UsageEvents.Event.ACTIVITY_PAUSED
                || eventType == UsageEvents.Event.ACTIVITY_STOPPED;
        }
        return eventType == UsageEvents.Event.MOVE_TO_BACKGROUND;
    }

    private static Map<String, Long> computeUsageFromEvents(
        UsageStatsManager usm,
        long startOfDay,
        long now,
        Set<String> trackedFilter
    ) {
        Map<String, Long> totalMsByPkg = new HashMap<>();
        try {
            UsageEvents events = usm.queryEvents(startOfDay, now);
            if (events == null) {
                return totalMsByPkg;
            }
            UsageEvents.Event event = new UsageEvents.Event();
            String activePkg = null;
            long activeStartMs = 0L;

            while (events.hasNextEvent()) {
                events.getNextEvent(event);
                String pkg = event.getPackageName();
                if (TextUtils.isEmpty(pkg)) {
                    continue;
                }
                long ts = event.getTimeStamp();
                if (ts < startOfDay) {
                    continue;
                }
                int type = event.getEventType();

                boolean isGlobalEnd = (type == 16 /* SCREEN_NON_INTERACTIVE */
                    || type == 17 /* KEYGUARD_SHOWN */
                    || type == 26 /* DEVICE_SHUTDOWN */);
                if (isGlobalEnd) {
                    if (activePkg != null) {
                        if (trackedFilter == null || trackedFilter.contains(activePkg)) {
                            long prev = totalMsByPkg.containsKey(activePkg) ? totalMsByPkg.get(activePkg) : 0L;
                            totalMsByPkg.put(activePkg, prev + Math.max(0L, ts - activeStartMs));
                        }
                        activePkg = null;
                        activeStartMs = 0L;
                    }
                } else if (isForegroundEvent(type)) {
                    if (activePkg != null && !activePkg.equals(pkg)) {
                        if (trackedFilter == null || trackedFilter.contains(activePkg)) {
                            long prev = totalMsByPkg.containsKey(activePkg) ? totalMsByPkg.get(activePkg) : 0L;
                            totalMsByPkg.put(activePkg, prev + Math.max(0L, ts - activeStartMs));
                        }
                    }
                    if (activePkg == null || !activePkg.equals(pkg)) {
                        activePkg = pkg;
                        activeStartMs = ts;
                    }
                } else if (isBackgroundEvent(type)) {
                    if (pkg.equals(activePkg)) {
                        if (trackedFilter == null || trackedFilter.contains(pkg)) {
                            long prev = totalMsByPkg.containsKey(pkg) ? totalMsByPkg.get(pkg) : 0L;
                            totalMsByPkg.put(pkg, prev + Math.max(0L, ts - activeStartMs));
                        }
                        activePkg = null;
                        activeStartMs = 0L;
                    }
                }
            }

            if (activePkg != null && (trackedFilter == null || trackedFilter.contains(activePkg))) {
                long prev = totalMsByPkg.containsKey(activePkg) ? totalMsByPkg.get(activePkg) : 0L;
                totalMsByPkg.put(activePkg, prev + Math.max(0L, now - activeStartMs));
            }
        } catch (Exception ignored) {
            // Permission may not be granted yet or OEM restricted events
        }
        return totalMsByPkg;
    }

    public static int getUsageTodayMinutes(Context ctx, String packageName) {
        if (TextUtils.isEmpty(packageName)) {
            return 0;
        }
        try {
            UsageStatsManager usm =
                (UsageStatsManager) ctx.getApplicationContext().getSystemService(Context.USAGE_STATS_SERVICE);
            if (usm == null) {
                return 0;
            }
            long now = System.currentTimeMillis();
            long startOfDay = getStartOfDayMs(now);

            Set<String> single = Collections.singleton(packageName);
            Map<String, Long> eventTotals = computeUsageFromEvents(usm, startOfDay, now, single);
            Long eventMs = eventTotals.get(packageName);
            if (eventMs != null && eventMs > 0L) {
                return (int) (eventMs / 60_000L);
            }

            List<UsageStats> stats = usm.queryUsageStats(UsageStatsManager.INTERVAL_DAILY, startOfDay, now);
            if (stats == null || stats.isEmpty()) {
                return 0;
            }
            long bestMs = 0L;
            for (UsageStats stat : stats) {
                if (stat == null || !packageName.equals(stat.getPackageName())) {
                    continue;
                }
                if (stat.getLastTimeUsed() >= startOfDay || stat.getLastTimeStamp() >= startOfDay) {
                    long fgMs = stat.getTotalTimeInForeground();
                    if (fgMs > bestMs) {
                        bestMs = fgMs;
                    }
                }
            }
            return (int) (bestMs / 60_000L);
        } catch (Exception ignored) {
            return 0;
        }
    }

    public static Map<String, Integer> getAllUsageTodayMinutes(Context ctx) {
        Map<String, Integer> result = new HashMap<>();
        Set<String> tracked = new HashSet<>(APP_PACKAGE_MAP.values());
        tracked.add(TIKTOK_ALT_PACKAGE);
        for (AppRule rule : getApps(ctx)) {
            if (!TextUtils.isEmpty(rule.packageName)) {
                tracked.add(rule.packageName);
            }
        }

        try {
            UsageStatsManager usm =
                (UsageStatsManager) ctx.getApplicationContext().getSystemService(Context.USAGE_STATS_SERVICE);
            if (usm == null) {
                return result;
            }
            long now = System.currentTimeMillis();
            long startOfDay = getStartOfDayMs(now);

            Map<String, Long> bestMsByPkg = computeUsageFromEvents(usm, startOfDay, now, tracked);

            if (bestMsByPkg.isEmpty()) {
                List<UsageStats> stats = usm.queryUsageStats(UsageStatsManager.INTERVAL_DAILY, startOfDay, now);
                if (stats != null && !stats.isEmpty()) {
                    for (UsageStats stat : stats) {
                        if (stat == null) {
                            continue;
                        }
                        String pkg = stat.getPackageName();
                        if (!tracked.contains(pkg)) {
                            continue;
                        }
                        if (stat.getLastTimeUsed() >= startOfDay || stat.getLastTimeStamp() >= startOfDay) {
                            long fgMs = stat.getTotalTimeInForeground();
                            Long prev = bestMsByPkg.get(pkg);
                            if (prev == null || fgMs > prev) {
                                bestMsByPkg.put(pkg, fgMs);
                            }
                        }
                    }
                }
            }

            for (Map.Entry<String, Long> entry : bestMsByPkg.entrySet()) {
                result.put(entry.getKey(), (int) (entry.getValue() / 60_000L));
            }
        } catch (Exception ignored) {
            // Permission may not be granted yet
        }
        return result;
    }

    private static long getStartOfDayMs(long nowMs) {
        Calendar cal = Calendar.getInstance();
        cal.setTimeInMillis(nowMs);
        cal.set(Calendar.HOUR_OF_DAY, 0);
        cal.set(Calendar.MINUTE, 0);
        cal.set(Calendar.SECOND, 0);
        cal.set(Calendar.MILLISECOND, 0);
        return cal.getTimeInMillis();
    }

    public static BlockDecision shouldBlockApp(Context ctx, String packageName) {
        if (isIgnoredPackage(packageName)) {
            return BlockDecision.allow();
        }
        // Strictly do NOT block any app when Focus Timer is OFF
        if (!isFocusTimerActive(ctx)) {
            return BlockDecision.allow();
        }
        if (isTemporarilyUnlocked(ctx, packageName)) {
            return BlockDecision.allow();
        }
        AppRule rule = findRuleForPackage(ctx, packageName);
        if (rule == null) {
            return BlockDecision.allow();
        }

        int usedMinutes = getUsageTodayMinutes(ctx, packageName);
        String label = !TextUtils.isEmpty(rule.name) ? rule.name : packageName;

        // 1. Immediate hard block
        if (rule.blockedNow) {
            return new BlockDecision(
                true,
                false,
                label,
                "Blocked by Freegain",
                usedMinutes,
                Math.max(0, rule.dailyLimitMinutes)
            );
        }

        // 2. Daily Limit reached
        if (rule.dailyLimitMinutes > 0 && usedMinutes >= rule.dailyLimitMinutes) {
            return new BlockDecision(
                true,
                false,
                label,
                "Daily Limit Reached",
                usedMinutes,
                rule.dailyLimitMinutes
            );
        }

        // 3. Active Focus Session (full-app block only when NOT configured as feed-only)
        if (isFocusTimerActive(ctx)
            && "distracted".equalsIgnoreCase(rule.category)
            && !rule.blockFeedOnly) {
            return new BlockDecision(
                true,
                false,
                label,
                "Focus Session Active",
                usedMinutes,
                Math.max(0, rule.dailyLimitMinutes)
            );
        }

        // 4. Allow full app so onAccessibilityEvent can enforce feed-only Reels/Shorts blocking
        return BlockDecision.allow();
    }
}
