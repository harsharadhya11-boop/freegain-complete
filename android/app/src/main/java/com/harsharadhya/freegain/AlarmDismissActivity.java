package com.harsharadhya.freegain;

import android.app.KeyguardManager;
import android.content.Context;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Build;
import android.os.Bundle;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.Window;
import android.view.WindowManager;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.SeekBar;
import android.widget.TextView;
import androidx.appcompat.app.AppCompatActivity;

/**
 * Full-screen lock-screen alarm screen requiring the user to SWIPE RIGHT
 * to turn off the ringing focus/break alarm.
 */
public class AlarmDismissActivity extends AppCompatActivity {
    private static final int SWIPE_THRESHOLD = 82;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        configureLockScreenWake();

        String title = getIntent() != null ? getIntent().getStringExtra("title") : null;
        String body = getIntent() != null ? getIntent().getStringExtra("body") : null;
        if (title == null || title.trim().isEmpty()) {
            title = "Time's Up!";
        }
        if (body == null || body.trim().isEmpty()) {
            body = "Swipe right to stop the alarm and continue with Freegain.";
        }

        int bg = Color.parseColor("#0B0F14");
        int cardColor = Color.parseColor("#131A22");
        int border = Color.parseColor("#24303C");
        int emerald = Color.parseColor("#22C55E");
        int emeraldSoft = Color.parseColor("#2222C55E");
        int textPrimary = Color.parseColor("#F8FAFC");
        int textMuted = Color.parseColor("#94A3B8");

        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(bg);
        root.setPadding(dp(24), dp(36), dp(24), dp(36));

        LinearLayout card = new LinearLayout(this);
        card.setOrientation(LinearLayout.VERTICAL);
        card.setGravity(Gravity.CENTER_HORIZONTAL);
        card.setPadding(dp(24), dp(36), dp(24), dp(32));
        GradientDrawable cardBg = new GradientDrawable();
        cardBg.setColor(cardColor);
        cardBg.setCornerRadius(dp(28));
        cardBg.setStroke(dp(1), border);
        card.setBackground(cardBg);

        // Glowing alarm icon ring
        FrameLayout ring = new FrameLayout(this);
        GradientDrawable ringBg = new GradientDrawable();
        ringBg.setShape(GradientDrawable.OVAL);
        ringBg.setColor(emeraldSoft);
        ringBg.setStroke(dp(2), emerald);
        ring.setBackground(ringBg);
        ImageView icon = new ImageView(this);
        icon.setImageResource(R.mipmap.ic_launcher);
        FrameLayout.LayoutParams iconLp = new FrameLayout.LayoutParams(dp(56), dp(56));
        iconLp.gravity = Gravity.CENTER;
        ring.addView(icon, iconLp);
        LinearLayout.LayoutParams ringLp = new LinearLayout.LayoutParams(dp(92), dp(92));
        ringLp.bottomMargin = dp(20);
        card.addView(ring, ringLp);

        // Pill badge
        TextView badge = new TextView(this);
        badge.setText("FREEGAIN ALARM");
        badge.setTextColor(emerald);
        badge.setTextSize(TypedValue.COMPLEX_UNIT_SP, 11);
        badge.setTypeface(Typeface.DEFAULT_BOLD);
        badge.setPadding(dp(14), dp(5), dp(14), dp(5));
        GradientDrawable badgeBg = new GradientDrawable();
        badgeBg.setColor(emeraldSoft);
        badgeBg.setCornerRadius(dp(999));
        badge.setBackground(badgeBg);
        LinearLayout.LayoutParams badgeLp = new LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.WRAP_CONTENT,
            LinearLayout.LayoutParams.WRAP_CONTENT
        );
        badgeLp.bottomMargin = dp(14);
        card.addView(badge, badgeLp);

        // Title
        TextView titleView = new TextView(this);
        titleView.setText(title);
        titleView.setTextColor(textPrimary);
        titleView.setTextSize(TypedValue.COMPLEX_UNIT_SP, 25);
        titleView.setTypeface(Typeface.DEFAULT_BOLD);
        titleView.setGravity(Gravity.CENTER);
        LinearLayout.LayoutParams titleLp = new LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT,
            LinearLayout.LayoutParams.WRAP_CONTENT
        );
        titleLp.bottomMargin = dp(10);
        card.addView(titleView, titleLp);

        // Body
        TextView bodyView = new TextView(this);
        bodyView.setText(body);
        bodyView.setTextColor(textMuted);
        bodyView.setTextSize(TypedValue.COMPLEX_UNIT_SP, 15);
        bodyView.setGravity(Gravity.CENTER);
        LinearLayout.LayoutParams bodyLp = new LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT,
            LinearLayout.LayoutParams.WRAP_CONTENT
        );
        bodyLp.bottomMargin = dp(32);
        card.addView(bodyView, bodyLp);

        // Swipe Right Track container
        FrameLayout trackWrap = new FrameLayout(this);
        GradientDrawable trackBg = new GradientDrawable();
        trackBg.setColor(Color.parseColor("#18222E"));
        trackBg.setCornerRadius(dp(999));
        trackBg.setStroke(dp(1), emerald);
        trackWrap.setBackground(trackBg);
        trackWrap.setPadding(dp(8), dp(8), dp(8), dp(8));

        final TextView hint = new TextView(this);
        hint.setText("Swipe right to turn off  →");
        hint.setTextColor(Color.parseColor("#CBD5E1"));
        hint.setTextSize(TypedValue.COMPLEX_UNIT_SP, 14);
        hint.setTypeface(Typeface.DEFAULT_BOLD);
        hint.setGravity(Gravity.CENTER);
        FrameLayout.LayoutParams hintLp = new FrameLayout.LayoutParams(
            FrameLayout.LayoutParams.MATCH_PARENT,
            dp(48)
        );
        hintLp.gravity = Gravity.CENTER;
        trackWrap.addView(hint, hintLp);

        final SeekBar slider = new SeekBar(this);
        slider.setMax(100);
        slider.setProgress(0);
        slider.setSplitTrack(false);

        GradientDrawable thumb = new GradientDrawable();
        thumb.setShape(GradientDrawable.OVAL);
        thumb.setColor(emerald);
        thumb.setSize(dp(48), dp(48));
        slider.setThumb(thumb);
        slider.getProgressDrawable().setAlpha(0);

        slider.setOnSeekBarChangeListener(new SeekBar.OnSeekBarChangeListener() {
            @Override
            public void onProgressChanged(SeekBar seekBar, int progress, boolean fromUser) {
                hint.setAlpha(Math.max(0f, 1f - (progress / 75f)));
            }

            @Override
            public void onStartTrackingTouch(SeekBar seekBar) {
                // Interactive drag started
            }

            @Override
            public void onStopTrackingTouch(SeekBar seekBar) {
                if (seekBar.getProgress() >= SWIPE_THRESHOLD) {
                    RegainAlarmReceiver.stopAlarmSound(AlarmDismissActivity.this);
                    Intent openMain = new Intent(AlarmDismissActivity.this, MainActivity.class);
                    openMain.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
                    startActivity(openMain);
                    finish();
                } else {
                    seekBar.setProgress(0);
                    hint.setAlpha(1f);
                }
            }
        });

        FrameLayout.LayoutParams sliderLp = new FrameLayout.LayoutParams(
            FrameLayout.LayoutParams.MATCH_PARENT,
            dp(48)
        );
        sliderLp.gravity = Gravity.CENTER;
        trackWrap.addView(slider, sliderLp);

        LinearLayout.LayoutParams trackLp = new LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT,
            LinearLayout.LayoutParams.WRAP_CONTENT
        );
        card.addView(trackWrap, trackLp);

        FrameLayout.LayoutParams cardLp = new FrameLayout.LayoutParams(
            FrameLayout.LayoutParams.MATCH_PARENT,
            FrameLayout.LayoutParams.WRAP_CONTENT
        );
        cardLp.gravity = Gravity.CENTER;
        root.addView(card, cardLp);
        setContentView(root);
    }

    private void configureLockScreenWake() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
            setShowWhenLocked(true);
            setTurnScreenOn(true);
            KeyguardManager km = (KeyguardManager) getSystemService(Context.KEYGUARD_SERVICE);
            if (km != null) {
                km.requestDismissKeyguard(this, null);
            }
        }
        Window window = getWindow();
        if (window != null) {
            window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        }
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
