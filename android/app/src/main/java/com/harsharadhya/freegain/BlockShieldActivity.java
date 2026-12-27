package com.harsharadhya.freegain;

import android.content.Intent;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.text.TextUtils;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.view.Window;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.TextView;

import androidx.activity.OnBackPressedCallback;
import androidx.appcompat.app.AppCompatActivity;
import androidx.core.view.WindowInsetsControllerCompat;

/**
 * Full-screen native focus shield displayed when a blocked app or short-video feed is intercepted.
 */
public class BlockShieldActivity extends AppCompatActivity {

    public static final String EXTRA_PKG = "pkg";
    public static final String EXTRA_APP_NAME = "appName";
    public static final String EXTRA_REASON = "reason";
    public static final String EXTRA_IS_FEED_ONLY = "isFeedOnly";
    public static final String EXTRA_USED_MINUTES = "usedMinutes";
    public static final String EXTRA_LIMIT_MINUTES = "limitMinutes";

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

    private String targetPkg = "";
    private String appName = "App";
    private String reason = "App Blocked";
    private boolean isFeedOnly = false;
    private int usedMinutes = 0;
    private int limitMinutes = 0;

    private final Handler handler = new Handler(Looper.getMainLooper());
    private int countdownRemaining = 0;
    private boolean countdownActive = false;
    private boolean unlockReady = false;
    private Button unlockBtn;
    private Runnable countdownRunnable;

    private TextView titleView;
    private TextView reasonPillView;
    private TextView usageView;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        configureSystemBars();
        readExtras(getIntent());
        buildUi();
        updateUiText();

        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                goHomeAndFinish();
            }
        });
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        resetCountdown();
        readExtras(intent);
        updateUiText();
    }

    @Override
    protected void onDestroy() {
        cancelCountdown();
        super.onDestroy();
    }

    private void configureSystemBars() {
        Window window = getWindow();
        if (window != null) {
            window.getDecorView().setBackgroundColor(COLOR_BG);
            if (Build.VERSION.SDK_INT < Build.VERSION_CODES.VANILLA_ICE_CREAM) {
                window.setStatusBarColor(COLOR_BG);
                window.setNavigationBarColor(COLOR_BG);
            }
            WindowInsetsControllerCompat controller =
                new WindowInsetsControllerCompat(window, window.getDecorView());
            controller.setAppearanceLightStatusBars(false);
            controller.setAppearanceLightNavigationBars(false);
        }
    }

    private void readExtras(Intent intent) {
        if (intent == null) {
            return;
        }
        String pkg = intent.getStringExtra(EXTRA_PKG);
        targetPkg = pkg != null ? pkg : "";

        String name = intent.getStringExtra(EXTRA_APP_NAME);
        appName = !TextUtils.isEmpty(name) ? name : "App";

        String r = intent.getStringExtra(EXTRA_REASON);
        reason = !TextUtils.isEmpty(r) ? r : "App Blocked";

        isFeedOnly = intent.getBooleanExtra(EXTRA_IS_FEED_ONLY, false);
        usedMinutes = intent.getIntExtra(EXTRA_USED_MINUTES, 0);
        limitMinutes = intent.getIntExtra(EXTRA_LIMIT_MINUTES, 0);
    }

    private void buildUi() {
        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(COLOR_BG);
        int outerPad = dp(24);
        root.setPadding(outerPad, dp(32), outerPad, dp(32));

        LinearLayout card = new LinearLayout(this);
        card.setOrientation(LinearLayout.VERTICAL);
        card.setGravity(Gravity.CENTER_HORIZONTAL);
        card.setPadding(dp(24), dp(32), dp(24), dp(28));
        GradientDrawable cardBg = new GradientDrawable();
        cardBg.setColor(COLOR_CARD);
        cardBg.setCornerRadius(dp(28));
        cardBg.setStroke(dp(1), COLOR_CARD_BORDER);
        card.setBackground(cardBg);

        // App icon with emerald-ringed frame
        FrameLayout iconFrame = new FrameLayout(this);
        int frameSize = dp(84);
        LinearLayout.LayoutParams frameLp = new LinearLayout.LayoutParams(frameSize, frameSize);
        frameLp.bottomMargin = dp(22);
        iconFrame.setLayoutParams(frameLp);
        GradientDrawable iconBg = new GradientDrawable();
        iconBg.setShape(GradientDrawable.OVAL);
        iconBg.setColor(COLOR_EMERALD_SOFT);
        iconBg.setStroke(dp(2), COLOR_EMERALD);
        iconFrame.setBackground(iconBg);

        ImageView iconView = new ImageView(this);
        iconView.setImageResource(R.mipmap.ic_launcher);
        iconView.setScaleType(ImageView.ScaleType.CENTER_CROP);
        FrameLayout.LayoutParams iconLp = new FrameLayout.LayoutParams(dp(56), dp(56));
        iconLp.gravity = Gravity.CENTER;
        iconView.setLayoutParams(iconLp);
        iconFrame.addView(iconView);
        card.addView(iconFrame);

        // Reason pill
        reasonPillView = new TextView(this);
        reasonPillView.setTextSize(TypedValue.COMPLEX_UNIT_SP, 12);
        reasonPillView.setTypeface(Typeface.DEFAULT_BOLD);
        reasonPillView.setPadding(dp(14), dp(6), dp(14), dp(6));
        reasonPillView.setGravity(Gravity.CENTER);
        LinearLayout.LayoutParams pillLp = new LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.WRAP_CONTENT,
            LinearLayout.LayoutParams.WRAP_CONTENT
        );
        pillLp.bottomMargin = dp(16);
        reasonPillView.setLayoutParams(pillLp);
        card.addView(reasonPillView);

        // Title
        titleView = new TextView(this);
        titleView.setTextColor(COLOR_TEXT_PRIMARY);
        titleView.setTextSize(TypedValue.COMPLEX_UNIT_SP, 25);
        titleView.setTypeface(Typeface.DEFAULT_BOLD);
        titleView.setGravity(Gravity.CENTER);
        titleView.setLineSpacing(dp(2), 1.0f);
        LinearLayout.LayoutParams titleLp = new LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT,
            LinearLayout.LayoutParams.WRAP_CONTENT
        );
        titleLp.bottomMargin = dp(10);
        titleView.setLayoutParams(titleLp);
        card.addView(titleView);

        // Usage summary
        usageView = new TextView(this);
        usageView.setTextColor(COLOR_EMERALD);
        usageView.setTextSize(TypedValue.COMPLEX_UNIT_SP, 14);
        usageView.setTypeface(Typeface.DEFAULT_BOLD);
        usageView.setGravity(Gravity.CENTER);
        LinearLayout.LayoutParams usageLp = new LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT,
            LinearLayout.LayoutParams.WRAP_CONTENT
        );
        usageLp.bottomMargin = dp(14);
        usageView.setLayoutParams(usageLp);
        card.addView(usageView);

        // Motivational message (Custom / AI quote based on app category)
        TextView msgView = new TextView(this);
        RegainBlockStore.AppRule quoteRule = RegainBlockStore.findRuleForPackage(this, targetPkg);
        String quoteCat = (quoteRule != null && !TextUtils.isEmpty(quoteRule.category))
            ? quoteRule.category
            : "default";
        msgView.setText("\u201C" + RegainBlockStore.getShieldQuoteForCategory(this, quoteCat) + "\u201D");
        msgView.setTextColor(COLOR_TEXT_SECONDARY);
        msgView.setTextSize(TypedValue.COMPLEX_UNIT_SP, 15);
        msgView.setGravity(Gravity.CENTER);
        msgView.setLineSpacing(dp(3), 1.05f);
        LinearLayout.LayoutParams msgLp = new LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT,
            LinearLayout.LayoutParams.WRAP_CONTENT
        );
        msgLp.bottomMargin = dp(28);
        msgView.setLayoutParams(msgLp);
        card.addView(msgView);

        // Primary button: Back to Focus
        Button backBtn = new Button(this);
        backBtn.setText("Back to Focus");
        backBtn.setAllCaps(false);
        backBtn.setTextColor(COLOR_EMERALD_DARK_TEXT);
        backBtn.setTextSize(TypedValue.COMPLEX_UNIT_SP, 16);
        backBtn.setTypeface(Typeface.DEFAULT_BOLD);
        backBtn.setStateListAnimator(null);
        GradientDrawable primaryBg = new GradientDrawable();
        primaryBg.setColor(COLOR_EMERALD);
        primaryBg.setCornerRadius(dp(16));
        backBtn.setBackground(primaryBg);
        LinearLayout.LayoutParams backLp = new LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT,
            dp(54)
        );
        backLp.bottomMargin = dp(12);
        backBtn.setLayoutParams(backLp);
        backBtn.setOnClickListener(v -> returnToRegain());
        card.addView(backBtn);

        // Secondary button: Need 5 min?
        unlockBtn = new Button(this);
        unlockBtn.setText("Need 5 min?");
        unlockBtn.setAllCaps(false);
        unlockBtn.setTextColor(COLOR_TEXT_SECONDARY);
        unlockBtn.setTextSize(TypedValue.COMPLEX_UNIT_SP, 15);
        unlockBtn.setTypeface(Typeface.DEFAULT_BOLD);
        unlockBtn.setStateListAnimator(null);
        GradientDrawable secondaryBg = new GradientDrawable();
        secondaryBg.setColor(COLOR_SECONDARY_BTN_BG);
        secondaryBg.setCornerRadius(dp(16));
        secondaryBg.setStroke(dp(1), COLOR_CARD_BORDER);
        unlockBtn.setBackground(secondaryBg);
        LinearLayout.LayoutParams unlockLp = new LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT,
            dp(50)
        );
        unlockBtn.setLayoutParams(unlockLp);
        unlockBtn.setOnClickListener(v -> handleUnlockButtonClick());
        card.addView(unlockBtn);

        FrameLayout.LayoutParams cardLp = new FrameLayout.LayoutParams(
            FrameLayout.LayoutParams.MATCH_PARENT,
            FrameLayout.LayoutParams.WRAP_CONTENT
        );
        cardLp.gravity = Gravity.CENTER;
        root.addView(card, cardLp);

        setContentView(root);
    }

    private void updateUiText() {
        if (isFeedOnly && reason.toLowerCase().contains("blocked")) {
            titleView.setText(reason);
        } else if (isFeedOnly) {
            titleView.setText(appName + " feed is blocked");
        } else {
            titleView.setText(appName + " is blocked");
        }

        GradientDrawable pillBg = new GradientDrawable();
        pillBg.setCornerRadius(dp(999));
        boolean useAmber = reason.toLowerCase().contains("limit")
            || reason.toLowerCase().contains("reel")
            || reason.toLowerCase().contains("short")
            || reason.toLowerCase().contains("spotlight");
        if (useAmber) {
            pillBg.setColor(COLOR_AMBER_SOFT);
            pillBg.setStroke(dp(1), COLOR_AMBER);
            reasonPillView.setTextColor(COLOR_AMBER);
        } else {
            pillBg.setColor(COLOR_EMERALD_SOFT);
            pillBg.setStroke(dp(1), COLOR_EMERALD);
            reasonPillView.setTextColor(COLOR_EMERALD);
        }
        reasonPillView.setBackground(pillBg);
        reasonPillView.setText(reason.toUpperCase());

        if (limitMinutes > 0 && usedMinutes >= 0) {
            usageView.setText(usedMinutes + "m / " + limitMinutes + "m today");
            usageView.setVisibility(View.VISIBLE);
        } else if (usedMinutes > 0) {
            usageView.setText(usedMinutes + "m used today");
            usageView.setVisibility(View.VISIBLE);
        } else {
            usageView.setVisibility(View.GONE);
        }

        boolean strictLocked = RegainBlockStore.isStrictMode(this)
            && RegainBlockStore.isFocusTimerActive(this);
        if (unlockBtn != null) {
            unlockBtn.setVisibility(strictLocked ? View.GONE : View.VISIBLE);
            unlockBtn.setEnabled(!strictLocked);
        }
    }

    private void handleUnlockButtonClick() {
        if (RegainBlockStore.isStrictMode(this) && RegainBlockStore.isFocusTimerActive(this)) {
            return;
        }
        if (unlockReady) {
            if (!TextUtils.isEmpty(targetPkg)) {
                RegainBlockStore.grantTemporaryUnlock(this, targetPkg, 5);
            }
            finish();
            return;
        }
        if (countdownActive) {
            return;
        }
        startCountdown();
    }

    private void startCountdown() {
        countdownActive = true;
        countdownRemaining = 5;
        unlockBtn.setEnabled(false);
        unlockBtn.setTextColor(COLOR_AMBER);
        unlockBtn.setText("Wait " + countdownRemaining + "s...");

        countdownRunnable = new Runnable() {
            @Override
            public void run() {
                countdownRemaining--;
                if (countdownRemaining > 0) {
                    unlockBtn.setText("Wait " + countdownRemaining + "s...");
                    handler.postDelayed(this, 1000L);
                } else {
                    countdownActive = false;
                    unlockReady = true;
                    unlockBtn.setEnabled(true);
                    unlockBtn.setTextColor(COLOR_EMERALD);
                    unlockBtn.setText("Grant 5 min");
                }
            }
        };
        handler.postDelayed(countdownRunnable, 1000L);
    }

    private void resetCountdown() {
        cancelCountdown();
        countdownActive = false;
        unlockReady = false;
        if (unlockBtn != null) {
            unlockBtn.setEnabled(true);
            unlockBtn.setTextColor(COLOR_TEXT_SECONDARY);
            unlockBtn.setText("Need 5 min?");
        }
    }

    private void cancelCountdown() {
        if (countdownRunnable != null) {
            handler.removeCallbacks(countdownRunnable);
            countdownRunnable = null;
        }
    }

    private void returnToRegain() {
        Intent mainIntent = new Intent(this, MainActivity.class);
        mainIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        startActivity(mainIntent);
        finish();
    }

    private void goHomeAndFinish() {
        Intent homeIntent = new Intent(Intent.ACTION_MAIN);
        homeIntent.addCategory(Intent.CATEGORY_HOME);
        homeIntent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        startActivity(homeIntent);
        finish();
    }

    private int dp(int value) {
        return Math.round(
            TypedValue.applyDimension(
                TypedValue.COMPLEX_UNIT_DIP,
                value,
                getResources().getDisplayMetrics()
            )
        );
    }
}
