package com.harsharadhya.freegain;

import android.accessibilityservice.AccessibilityService;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.PixelFormat;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.provider.Settings;
import android.text.TextUtils;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.view.WindowManager;
import android.view.accessibility.AccessibilityEvent;
import android.view.accessibility.AccessibilityNodeInfo;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.TextView;

import java.util.ArrayDeque;
import java.util.Deque;
import java.util.Locale;

/**
 * AccessibilityService that enforces Regain's full-app blocks and short-video feed blocks
 * (Instagram Reels, YouTube Shorts, Snapchat Spotlight, Facebook Reels, TikTok) using a
 * WindowManager TYPE_APPLICATION_OVERLAY shield to bypass Android 10-16 BAL restrictions.
 */
public class RegainAccessibilityService extends AccessibilityService {

    private static final long BLOCK_COOLDOWN_MS = 1400L;
    private static final long FEED_SCAN_THROTTLE_MS = 400L;
    private static final int MAX_TRAVERSAL_DEPTH = 14;
    private static final int MAX_TRAVERSAL_NODES = 180;
    private static final int UNLOCK_COUNTDOWN_SECONDS = 5;

    private static final int COLOR_BG = Color.parseColor("#0B0F14");
    private static final int COLOR_CARD = Color.parseColor("#131A22");
    private static final int COLOR_CARD_BORDER = Color.parseColor("#24303C");
    private static final int COLOR_EMERALD = Color.parseColor("#2ED47A");
    private static final int COLOR_EMERALD_SOFT = Color.parseColor("#1A2ED47A");
    private static final int COLOR_EMERALD_DARK_TEXT = Color.parseColor("#07140D");
    private static final int COLOR_AMBER = Color.parseColor("#F59E0B");
    private static final int COLOR_AMBER_SOFT = Color.parseColor("#24F59E0B");
    private static final int COLOR_TEXT_PRIMARY = Color.parseColor("#F3F7FA");
    private static final int COLOR_TEXT_SECONDARY = Color.parseColor("#9BA8B5");
    private static final int COLOR_SECONDARY_BTN_BG = Color.parseColor("#1B242E");

    private static volatile boolean sServiceRunning = false;
    private static volatile RegainAccessibilityService sInstance = null;

    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    private final java.util.Map<String, Long> lastFeedScanByPkg = new java.util.HashMap<>();
    private WindowManager windowManager;
    private View activeOverlayView;
    private Runnable activeCountdownRunnable;

    private long lastBlockTimeMs = 0L;
    private String lastBlockedPkg = "";

    public static boolean isServiceRunning() {
        return sServiceRunning;
    }

    public static RegainAccessibilityService getInstance() {
        return sInstance;
    }

    private static final class NodeEntry {
        final AccessibilityNodeInfo node;
        final int depth;

        NodeEntry(AccessibilityNodeInfo node, int depth) {
            this.node = node;
            this.depth = depth;
        }
    }

    @Override
    protected void onServiceConnected() {
        super.onServiceConnected();
        sServiceRunning = true;
        sInstance = this;
        windowManager = (WindowManager) getSystemService(WINDOW_SERVICE);
    }

    @Override
    public boolean onUnbind(Intent intent) {
        sServiceRunning = false;
        sInstance = null;
        dismissOverlayOnMain();
        return super.onUnbind(intent);
    }

    @Override
    public void onDestroy() {
        sServiceRunning = false;
        sInstance = null;
        dismissOverlayOnMain();
        super.onDestroy();
    }

    @Override
    public void onAccessibilityEvent(AccessibilityEvent event) {
        if (event == null) {
            return;
        }
        CharSequence pkgSeq = event.getPackageName();
        if (pkgSeq == null) {
            return;
        }
        String pkg = pkgSeq.toString();
        if (RegainBlockStore.isIgnoredPackage(pkg)) {
            // Never let a Freegain overlay linger over Google Pay, banking, UPI, or Android system UI
            if (activeOverlayView != null && !RegainBlockStore.OWN_PACKAGE.equals(pkg)) {
                dismissOverlayOnMain();
            }
            return;
        }

        long now = System.currentTimeMillis();

        // 0. Always-on Adult Content Blocker (works even when Focus Timer is OFF!)
        if (RegainBlockStore.isAdultFilterEnabled(this) && isBrowserPackage(pkg)) {
            if (!isDebounced(pkg, now) && isAdultScanAllowed(pkg, now)) {
                if (isAdultContentVisible()) {
                    markBlocked(pkg, now);
                    RegainBlockStore.incrementAdultBlockedCount(this);
                    showShieldOverlay(
                        pkg,
                        "Adult Content",
                        "Adult Content Blocked · Always-On",
                        false,
                        0,
                        0
                    );
                    closeBlockedApp(pkg, false);
                    return;
                }
            }
        }

        // Strictly do NOT block any app or feed when Focus Timer is OFF
        if (!RegainBlockStore.isFocusTimerActive(this)) {
            return;
        }

        // 1. Check full-app blocking rules
        RegainBlockStore.BlockDecision decision = RegainBlockStore.shouldBlockApp(this, pkg);
        if (decision.shouldBlock) {
            if (isDebounced(pkg, now)) {
                return;
            }
            markBlocked(pkg, now);
            RegainBlockStore.incrementBlockedCount(this);
            showShieldOverlay(
                pkg,
                decision.label,
                decision.reason,
                false,
                decision.usedMinutes,
                decision.limitMinutes
            );
            closeBlockedApp(pkg, false);
            return;
        }

        // 2. Check feed-only Reels / Shorts / Spotlight / TikTok blocking
        if (RegainBlockStore.isTemporarilyUnlocked(this, pkg)) {
            return;
        }
        RegainBlockStore.AppRule rule = RegainBlockStore.findRuleForPackage(this, pkg);
        if (rule == null || !rule.blockFeedOnly) {
            return;
        }
        if (isDebounced(pkg, now)) {
            return;
        }

        boolean alwaysFeed = isAlwaysFeedApp(pkg);
        if (!alwaysFeed && event.getEventType() == AccessibilityEvent.TYPE_WINDOW_CONTENT_CHANGED) {
            Long lastScan = lastFeedScanByPkg.get(pkg);
            if (lastScan != null && (now - lastScan) < FEED_SCAN_THROTTLE_MS) {
                return;
            }
            lastFeedScanByPkg.put(pkg, now);
        }
        boolean feedDetected = alwaysFeed || isShortVideoFeedVisible(pkg);
        if (!feedDetected) {
            return;
        }

        markBlocked(pkg, now);
        RegainBlockStore.incrementBlockedCount(this);
        closeBlockedApp(pkg, !alwaysFeed);

        String feedLabel = !TextUtils.isEmpty(rule.feedLabel)
            ? rule.feedLabel
            : (rule.name + " Feed");
        int usedMinutes = RegainBlockStore.getUsageTodayMinutes(this, pkg);

        showShieldOverlay(
            pkg,
            !TextUtils.isEmpty(rule.name) ? rule.name : pkg,
            feedLabel + " is blocked",
            true,
            usedMinutes,
            Math.max(0, rule.dailyLimitMinutes)
        );
    }

    @Override
    public void onInterrupt() {
        // Nothing to release
    }

    /**
     * Immediately exits the blocked app (HOME for full-app/TikTok blocks, BACK for in-app feeds).
     * Schedules a short follow-up HOME check so slow app launch animations can't bounce back.
     */
    private void closeBlockedApp(final String pkg, final boolean backOnly) {
        if (backOnly) {
            performGlobalAction(GLOBAL_ACTION_BACK);
            return;
        }
        performGlobalAction(GLOBAL_ACTION_HOME);
        mainHandler.postDelayed(new Runnable() {
            @Override
            public void run() {
                try {
                    AccessibilityNodeInfo root = getRootInActiveWindow();
                    if (root != null) {
                        CharSequence activePkg = root.getPackageName();
                        safeRecycle(root);
                        if (activePkg != null && pkg.equals(activePkg.toString())) {
                            performGlobalAction(GLOBAL_ACTION_HOME);
                        }
                    }
                } catch (Exception ignored) {
                    // Safe fallback
                }
            }
        }, 260L);
    }

    public void triggerTestOverlay(String pkg, String appName, String reason, boolean isFeedOnly) {
        String safePkg = !TextUtils.isEmpty(pkg) ? pkg : "com.instagram.android";
        String safeName = !TextUtils.isEmpty(appName) ? appName : "Instagram";
        String safeReason = !TextUtils.isEmpty(reason) ? reason : "Focus Session Active";
        int used = RegainBlockStore.getUsageTodayMinutes(this, safePkg);
        showShieldOverlay(safePkg, safeName, safeReason, isFeedOnly, used, 0);
    }

    private void showShieldOverlay(
        final String pkg,
        final String appName,
        final String reason,
        final boolean isFeedOnly,
        final int usedMinutes,
        final int limitMinutes
    ) {
        boolean canDraw = Build.VERSION.SDK_INT < Build.VERSION_CODES.M || Settings.canDrawOverlays(this);
        if (!canDraw) {
            launchShield(pkg, appName, reason, isFeedOnly, usedMinutes, limitMinutes);
            return;
        }

        mainHandler.post(new Runnable() {
            @Override
            public void run() {
                try {
                    if (windowManager == null) {
                        windowManager = (WindowManager) getSystemService(WINDOW_SERVICE);
                    }
                    if (windowManager == null) {
                        launchShield(pkg, appName, reason, isFeedOnly, usedMinutes, limitMinutes);
                        return;
                    }

                    removeOverlayImmediate();

                    View overlayView = buildOverlayView(pkg, appName, reason, isFeedOnly, usedMinutes, limitMinutes);
                    int layoutType = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                        ? WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
                        : getLegacyOverlayType();

                    WindowManager.LayoutParams params = new WindowManager.LayoutParams(
                        WindowManager.LayoutParams.MATCH_PARENT,
                        WindowManager.LayoutParams.MATCH_PARENT,
                        layoutType,
                        WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,
                        PixelFormat.TRANSLUCENT
                    );
                    params.gravity = Gravity.CENTER;

                    windowManager.addView(overlayView, params);
                    activeOverlayView = overlayView;
                } catch (Exception ignored) {
                    removeOverlayImmediate();
                    launchShield(pkg, appName, reason, isFeedOnly, usedMinutes, limitMinutes);
                }
            }
        });
    }

    @SuppressWarnings("deprecation")
    private int getLegacyOverlayType() {
        return WindowManager.LayoutParams.TYPE_PHONE;
    }

    private void dismissOverlayOnMain() {
        if (Looper.myLooper() == Looper.getMainLooper()) {
            removeOverlayImmediate();
        } else {
            mainHandler.post(new Runnable() {
                @Override
                public void run() {
                    removeOverlayImmediate();
                }
            });
        }
    }

    private void cancelCountdown() {
        if (activeCountdownRunnable != null) {
            mainHandler.removeCallbacks(activeCountdownRunnable);
            activeCountdownRunnable = null;
        }
    }

    private void removeOverlayImmediate() {
        cancelCountdown();
        if (activeOverlayView != null && windowManager != null) {
            try {
                windowManager.removeView(activeOverlayView);
            } catch (Exception ignored) {
                // View may already be detached
            }
        }
        activeOverlayView = null;
    }

    private View buildOverlayView(
        final String pkg,
        final String appName,
        final String reason,
        final boolean isFeedOnly,
        final int usedMinutes,
        final int limitMinutes
    ) {
        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(COLOR_BG);
        root.setClickable(true);
        root.setFocusable(true);
        root.setFocusableInTouchMode(true);

        LinearLayout card = new LinearLayout(this);
        card.setOrientation(LinearLayout.VERTICAL);
        card.setGravity(Gravity.CENTER_HORIZONTAL);
        int cardPadH = dp(24);
        int cardPadV = dp(28);
        card.setPadding(cardPadH, cardPadV, cardPadH, cardPadV);

        GradientDrawable cardBg = new GradientDrawable();
        cardBg.setColor(COLOR_CARD);
        cardBg.setCornerRadius(dp(24));
        cardBg.setStroke(dp(1), COLOR_CARD_BORDER);
        card.setBackground(cardBg);

        // Emerald ring with Regain launcher icon
        FrameLayout iconRing = new FrameLayout(this);
        GradientDrawable ringBg = new GradientDrawable();
        ringBg.setShape(GradientDrawable.OVAL);
        ringBg.setColor(COLOR_EMERALD_SOFT);
        ringBg.setStroke(dp(2), COLOR_EMERALD);
        iconRing.setBackground(ringBg);

        ImageView iconView = new ImageView(this);
        iconView.setImageResource(R.mipmap.ic_launcher);
        iconView.setScaleType(ImageView.ScaleType.FIT_CENTER);
        FrameLayout.LayoutParams iconLp = new FrameLayout.LayoutParams(dp(48), dp(48));
        iconLp.gravity = Gravity.CENTER;
        iconRing.addView(iconView, iconLp);

        LinearLayout.LayoutParams ringLp = new LinearLayout.LayoutParams(dp(80), dp(80));
        ringLp.bottomMargin = dp(18);
        card.addView(iconRing, ringLp);

        // Reason pill
        TextView reasonPill = new TextView(this);
        reasonPill.setText(reason);
        reasonPill.setTextSize(TypedValue.COMPLEX_UNIT_SP, 12);
        reasonPill.setTypeface(Typeface.DEFAULT_BOLD);
        boolean isWarning = reason != null && reason.toLowerCase(Locale.US).contains("limit");
        reasonPill.setTextColor(isWarning ? COLOR_AMBER : COLOR_EMERALD);
        GradientDrawable pillBg = new GradientDrawable();
        pillBg.setColor(isWarning ? COLOR_AMBER_SOFT : COLOR_EMERALD_SOFT);
        pillBg.setCornerRadius(dp(999));
        reasonPill.setBackground(pillBg);
        reasonPill.setPadding(dp(14), dp(6), dp(14), dp(6));

        LinearLayout.LayoutParams pillLp = new LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.WRAP_CONTENT,
            LinearLayout.LayoutParams.WRAP_CONTENT
        );
        pillLp.bottomMargin = dp(14);
        card.addView(reasonPill, pillLp);

        // Title
        TextView titleView = new TextView(this);
        String safeName = !TextUtils.isEmpty(appName) ? appName : pkg;
        String titleText = isFeedOnly && !TextUtils.isEmpty(reason) ? reason : (safeName + " is blocked");
        titleView.setText(titleText);
        titleView.setTextColor(COLOR_TEXT_PRIMARY);
        titleView.setTextSize(TypedValue.COMPLEX_UNIT_SP, 24);
        titleView.setTypeface(Typeface.DEFAULT_BOLD);
        titleView.setGravity(Gravity.CENTER);

        LinearLayout.LayoutParams titleLp = new LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT,
            LinearLayout.LayoutParams.WRAP_CONTENT
        );
        titleLp.bottomMargin = dp(8);
        card.addView(titleView, titleLp);

        // Subtitle: Custom or AI motivational quote based on app category
        RegainBlockStore.AppRule quoteRule = RegainBlockStore.findRuleForPackage(this, pkg);
        String quoteCategory = (quoteRule != null && !TextUtils.isEmpty(quoteRule.category))
            ? quoteRule.category
            : "default";
        TextView subtitleView = new TextView(this);
        subtitleView.setText("\u201C" + RegainBlockStore.getShieldQuoteForCategory(this, quoteCategory) + "\u201D");
        subtitleView.setTextColor(COLOR_TEXT_SECONDARY);
        subtitleView.setTextSize(TypedValue.COMPLEX_UNIT_SP, 15);
        subtitleView.setGravity(Gravity.CENTER);

        LinearLayout.LayoutParams subtitleLp = new LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT,
            LinearLayout.LayoutParams.WRAP_CONTENT
        );
        subtitleLp.bottomMargin = limitMinutes > 0 ? dp(10) : dp(24);
        card.addView(subtitleView, subtitleLp);

        if (limitMinutes > 0) {
            TextView usageView = new TextView(this);
            usageView.setText(String.format(Locale.US, "%dm / %dm used today", usedMinutes, limitMinutes));
            usageView.setTextColor(COLOR_TEXT_SECONDARY);
            usageView.setTextSize(TypedValue.COMPLEX_UNIT_SP, 13);
            usageView.setGravity(Gravity.CENTER);
            LinearLayout.LayoutParams usageLp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            );
            usageLp.bottomMargin = dp(24);
            card.addView(usageView, usageLp);
        }

        // Primary "Back to Focus" button
        Button backBtn = new Button(this);
        backBtn.setText("Back to Focus");
        backBtn.setAllCaps(false);
        backBtn.setTextColor(COLOR_EMERALD_DARK_TEXT);
        backBtn.setTextSize(TypedValue.COMPLEX_UNIT_SP, 16);
        backBtn.setTypeface(Typeface.DEFAULT_BOLD);
        GradientDrawable primaryBg = new GradientDrawable();
        primaryBg.setColor(COLOR_EMERALD);
        primaryBg.setCornerRadius(dp(14));
        backBtn.setBackground(primaryBg);
        backBtn.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                removeOverlayImmediate();
                openMainActivity();
            }
        });

        LinearLayout.LayoutParams primaryLp = new LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT,
            dp(52)
        );
        primaryLp.bottomMargin = dp(12);
        card.addView(backBtn, primaryLp);

        // Secondary "Need 5 min?" button with 5-second countdown (hidden in Strict Mode)
        boolean strictLocked = RegainBlockStore.isStrictMode(this)
            && RegainBlockStore.isFocusTimerActive(this);
        final Button unlockBtn = new Button(this);
        unlockBtn.setText("Need 5 min?");
        unlockBtn.setAllCaps(false);
        unlockBtn.setTextColor(COLOR_TEXT_PRIMARY);
        unlockBtn.setTextSize(TypedValue.COMPLEX_UNIT_SP, 15);
        GradientDrawable secondaryBg = new GradientDrawable();
        secondaryBg.setColor(COLOR_SECONDARY_BTN_BG);
        secondaryBg.setCornerRadius(dp(14));
        secondaryBg.setStroke(dp(1), COLOR_CARD_BORDER);
        unlockBtn.setBackground(secondaryBg);
        unlockBtn.setVisibility(strictLocked ? View.GONE : View.VISIBLE);
        unlockBtn.setEnabled(!strictLocked);

        final int[] remaining = new int[] { UNLOCK_COUNTDOWN_SECONDS };
        final boolean[] counting = new boolean[] { false };
        unlockBtn.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                if (RegainBlockStore.isStrictMode(RegainAccessibilityService.this)
                    && RegainBlockStore.isFocusTimerActive(RegainAccessibilityService.this)) {
                    return;
                }
                if (counting[0]) {
                    return;
                }
                counting[0] = true;
                remaining[0] = UNLOCK_COUNTDOWN_SECONDS;
                unlockBtn.setEnabled(false);
                unlockBtn.setText(String.format(Locale.US, "Hold on... %ds", remaining[0]));

                activeCountdownRunnable = new Runnable() {
                    @Override
                    public void run() {
                        remaining[0]--;
                        if (remaining[0] > 0) {
                            unlockBtn.setText(String.format(Locale.US, "Hold on... %ds", remaining[0]));
                            mainHandler.postDelayed(this, 1000L);
                        } else {
                            activeCountdownRunnable = null;
                            if (RegainBlockStore.isStrictMode(RegainAccessibilityService.this)
                                && RegainBlockStore.isFocusTimerActive(RegainAccessibilityService.this)) {
                                return;
                            }
                            RegainBlockStore.grantTemporaryUnlock(RegainAccessibilityService.this, pkg, 5);
                            removeOverlayImmediate();
                        }
                    }
                };
                mainHandler.postDelayed(activeCountdownRunnable, 1000L);
            }
        });

        LinearLayout.LayoutParams secondaryLp = new LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT,
            dp(48)
        );
        card.addView(unlockBtn, secondaryLp);

        FrameLayout.LayoutParams cardLp = new FrameLayout.LayoutParams(
            FrameLayout.LayoutParams.MATCH_PARENT,
            FrameLayout.LayoutParams.WRAP_CONTENT
        );
        cardLp.gravity = Gravity.CENTER;
        cardLp.leftMargin = dp(24);
        cardLp.rightMargin = dp(24);
        root.addView(card, cardLp);

        return root;
    }

    private void openMainActivity() {
        try {
            Intent intent = new Intent(this, MainActivity.class);
            intent.addFlags(
                Intent.FLAG_ACTIVITY_NEW_TASK
                    | Intent.FLAG_ACTIVITY_CLEAR_TOP
                    | Intent.FLAG_ACTIVITY_SINGLE_TOP
            );
            startActivity(intent);
        } catch (Exception ignored) {
            performGlobalAction(GLOBAL_ACTION_HOME);
        }
    }

    private int dp(int value) {
        return Math.round(TypedValue.applyDimension(
            TypedValue.COMPLEX_UNIT_DIP,
            value,
            getResources().getDisplayMetrics()
        ));
    }

    private boolean isDebounced(String pkg, long nowMs) {
        return pkg.equals(lastBlockedPkg) && (nowMs - lastBlockTimeMs) < BLOCK_COOLDOWN_MS;
    }

    private void markBlocked(String pkg, long nowMs) {
        lastBlockedPkg = pkg;
        lastBlockTimeMs = nowMs;
    }

    private boolean isAlwaysFeedApp(String pkg) {
        return "com.zhiliaoapp.musically".equals(pkg)
            || RegainBlockStore.TIKTOK_ALT_PACKAGE.equals(pkg);
    }

    private boolean isShortVideoFeedVisible(String pkg) {
        AccessibilityNodeInfo root = getRootInActiveWindow();
        if (root == null) {
            return false;
        }

        String[] idMarkers = getMarkersForPackage(pkg);
        String[] selectedDescMarkers = getSelectedContentDescMarkersForPackage(pkg);
        if (idMarkers.length == 0 && selectedDescMarkers.length == 0) {
            safeRecycle(root);
            return false;
        }

        Deque<NodeEntry> stack = new ArrayDeque<>();
        stack.push(new NodeEntry(root, 0));
        int visited = 0;

        try {
            while (!stack.isEmpty() && visited < MAX_TRAVERSAL_NODES) {
                NodeEntry current = stack.pop();
                AccessibilityNodeInfo node = current.node;
                if (node == null) {
                    continue;
                }
                visited++;

                String viewId = node.getViewIdResourceName();
                if (!TextUtils.isEmpty(viewId)) {
                    String lowerId = viewId.toLowerCase(Locale.US);
                    for (String marker : idMarkers) {
                        if (lowerId.contains(marker)) {
                            safeRecycle(node);
                            return true;
                        }
                    }
                }

                if (selectedDescMarkers.length > 0 && node.isSelected()) {
                    CharSequence descSeq = node.getContentDescription();
                    if (descSeq != null) {
                        String lowerDesc = descSeq.toString().toLowerCase(Locale.US);
                        if (!isSafeExcludedTab(lowerDesc)) {
                            for (String marker : selectedDescMarkers) {
                                if (lowerDesc.contains(marker)) {
                                    safeRecycle(node);
                                    return true;
                                }
                            }
                        }
                    }
                }

                if (current.depth < MAX_TRAVERSAL_DEPTH) {
                    int childCount = node.getChildCount();
                    for (int i = 0; i < childCount; i++) {
                        AccessibilityNodeInfo child = node.getChild(i);
                        if (child != null) {
                            stack.push(new NodeEntry(child, current.depth + 1));
                        }
                    }
                }

                safeRecycle(node);
            }
        } catch (Exception ignored) {
            // Window may have changed mid-traversal
        } finally {
            while (!stack.isEmpty()) {
                NodeEntry remaining = stack.pop();
                safeRecycle(remaining.node);
            }
        }

        return false;
    }

    private boolean isSafeExcludedTab(String lowerDesc) {
        return lowerDesc.contains("search")
            || lowerDesc.contains("direct")
            || lowerDesc.contains("message")
            || lowerDesc.contains("chat")
            || lowerDesc.contains("inbox")
            || lowerDesc.contains("notification");
    }

    private String[] getSelectedContentDescMarkersForPackage(String pkg) {
        switch (pkg) {
            case "com.instagram.android":
                return new String[] { "reels" };
            case "com.google.android.youtube":
                return new String[] { "shorts" };
            case "com.snapchat.android":
                return new String[] { "spotlight" };
            case "com.facebook.katana":
                return new String[] { "reels" };
            default:
                return new String[0];
        }
    }

    private String[] getMarkersForPackage(String pkg) {
        switch (pkg) {
            case "com.instagram.android":
                return new String[] {
                    "clips_viewer",
                    "reel_viewer",
                    "clips_swipe_refresh",
                    "clips_media_info"
                };
            case "com.google.android.youtube":
                return new String[] {
                    "reel_player",
                    "shorts_player",
                    "reel_recycler",
                    "reel_watch_fragment"
                };
            case "com.snapchat.android":
                return new String[] {
                    "spotlight_feed",
                    "spotlight"
                };
            case "com.facebook.katana":
                return new String[] {
                    "fb_shorts",
                    "reels_viewer"
                };
            default:
                return new String[0];
        }
    }

    private void safeRecycle(AccessibilityNodeInfo node) {
        if (node == null) {
            return;
        }
        try {
            node.recycle();
        } catch (Exception ignored) {
            // Node may already be recycled or managed by system
        }
    }

    private void launchShield(
        String pkg,
        String appName,
        String reason,
        boolean isFeedOnly,
        int usedMinutes,
        int limitMinutes
    ) {
        try {
            Intent intent = new Intent(this, BlockShieldActivity.class);
            intent.addFlags(
                Intent.FLAG_ACTIVITY_NEW_TASK
                    | Intent.FLAG_ACTIVITY_CLEAR_TOP
                    | Intent.FLAG_ACTIVITY_SINGLE_TOP
            );
            intent.putExtra(BlockShieldActivity.EXTRA_PKG, pkg);
            intent.putExtra(BlockShieldActivity.EXTRA_APP_NAME, appName);
            intent.putExtra(BlockShieldActivity.EXTRA_REASON, reason);
            intent.putExtra(BlockShieldActivity.EXTRA_IS_FEED_ONLY, isFeedOnly);
            intent.putExtra(BlockShieldActivity.EXTRA_USED_MINUTES, usedMinutes);
            intent.putExtra(BlockShieldActivity.EXTRA_LIMIT_MINUTES, limitMinutes);
            startActivity(intent);
        } catch (Exception ignored) {
            // Avoid crashing AccessibilityService on OEM restrictions
        }
    }

    private static final long ADULT_SCAN_THROTTLE_MS = 600L;
    private final java.util.Map<String, Long> lastAdultScanByPkg = new java.util.HashMap<>();

    private static final String[] ADULT_DOMAINS = new String[] {
        "pornhub.com", "xvideos.com", "xnxx.com", "xhamster.com", "redtube.com",
        "youporn.com", "onlyfans.com", "chaturbate.com", "stripchat.com",
        "bongacams.com", "cam4.com", "rule34.xxx", "nhentai.net", "brazzers.com",
        "spankbang.com", "eporner.com", "tube8.com", "sex.com",
        "adultfriendfinder.com", "beeg.com", "txxx.com", "tnaflix.com", "porn.com"
    };

    private boolean isBrowserPackage(String pkg) {
        if (TextUtils.isEmpty(pkg)) {
            return false;
        }
        String lower = pkg.toLowerCase(Locale.US);
        return lower.contains("chrome")
            || lower.contains("browser")
            || lower.contains("firefox")
            || lower.contains("edge")
            || lower.contains("brave")
            || lower.contains("opera")
            || lower.contains("duckduckgo")
            || lower.contains("samsung.android.app.sbrowser")
            || lower.contains("ucmobile")
            || lower.contains("vivaldi")
            || lower.contains("kiwi")
            || lower.contains("via.gp")
            || lower.contains("mi.globalbrowser");
    }

    private boolean isAdultScanAllowed(String pkg, long now) {
        Long last = lastAdultScanByPkg.get(pkg);
        if (last != null && (now - last) < ADULT_SCAN_THROTTLE_MS) {
            return false;
        }
        lastAdultScanByPkg.put(pkg, now);
        return true;
    }

    private boolean matchesAdultHost(String rawUrlOrText) {
        if (TextUtils.isEmpty(rawUrlOrText)) {
            return false;
        }
        String trimmed = rawUrlOrText.trim().toLowerCase(Locale.US);
        String candidateHost = trimmed;
        try {
            String withScheme = trimmed.contains("://") ? trimmed : ("https://" + trimmed);
            android.net.Uri uri = android.net.Uri.parse(withScheme);
            if (uri != null && !TextUtils.isEmpty(uri.getHost())) {
                candidateHost = uri.getHost().toLowerCase(Locale.US);
            }
        } catch (Exception ignored) {
            // Fall back to trimmed token extraction below
        }
        // Strip leading www. / m.
        if (candidateHost.startsWith("www.")) {
            candidateHost = candidateHost.substring(4);
        } else if (candidateHost.startsWith("m.")) {
            candidateHost = candidateHost.substring(2);
        }
        int slashIdx = candidateHost.indexOf('/');
        if (slashIdx > 0) {
            candidateHost = candidateHost.substring(0, slashIdx);
        }
        int colonIdx = candidateHost.indexOf(':');
        if (colonIdx > 0) {
            candidateHost = candidateHost.substring(0, colonIdx);
        }
        for (String domain : ADULT_DOMAINS) {
            if (candidateHost.equals(domain) || candidateHost.endsWith("." + domain)) {
                return true;
            }
        }
        return false;
    }

    private boolean isAdultContentVisible() {
        AccessibilityNodeInfo root = getRootInActiveWindow();
        if (root == null) {
            return false;
        }
        Deque<NodeEntry> stack = new ArrayDeque<>();
        stack.push(new NodeEntry(root, 0));
        int visited = 0;

        try {
            while (!stack.isEmpty() && visited < 120) {
                NodeEntry current = stack.pop();
                AccessibilityNodeInfo node = current.node;
                if (node == null) {
                    continue;
                }
                visited++;

                String viewId = node.getViewIdResourceName();
                boolean isAddressBar = false;
                if (!TextUtils.isEmpty(viewId)) {
                    String lowerId = viewId.toLowerCase(Locale.US);
                    isAddressBar = lowerId.contains("url_bar")
                        || lowerId.contains("omnibox")
                        || lowerId.contains("location_bar")
                        || lowerId.contains("address");
                }

                if (isAddressBar) {
                    CharSequence textSeq = node.getText();
                    if (textSeq != null && matchesAdultHost(textSeq.toString())) {
                        safeRecycle(node);
                        return true;
                    }
                }

                if (current.depth < 10) {
                    int childCount = node.getChildCount();
                    for (int i = 0; i < childCount; i++) {
                        AccessibilityNodeInfo child = node.getChild(i);
                        if (child != null) {
                            stack.push(new NodeEntry(child, current.depth + 1));
                        }
                    }
                }
                safeRecycle(node);
            }
        } catch (Exception ignored) {
            // Safe traversal fallback
        } finally {
            while (!stack.isEmpty()) {
                safeRecycle(stack.pop().node);
            }
        }
        return false;
    }
}
