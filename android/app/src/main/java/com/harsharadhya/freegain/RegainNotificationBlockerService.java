package com.harsharadhya.freegain;

import android.app.Notification;
import android.os.Bundle;
import android.service.notification.NotificationListenerService;
import android.service.notification.StatusBarNotification;
import android.text.TextUtils;

import java.util.Locale;
import java.util.regex.Pattern;

/**
 * Dismisses distracting notifications while Focus Mode is ON, while ALWAYS allowing
 * OTP / verification code notifications, incoming calls, alarms, and Regain's own alerts.
 */
public class RegainNotificationBlockerService extends NotificationListenerService {

    private static final Pattern OTP_CODE_PATTERN = Pattern.compile("\\b\\d{4,8}\\b");

    private static final String[] STRONG_OTP_PHRASES = new String[] {
        "one-time password",
        "one time password",
        "verification code",
        "security code",
        "login code",
        "auth code",
        "authentication code",
        "your otp",
        "otp is",
        "is your otp",
        "do not share this otp",
        "do not share this code",
        "never share this code",
        "use verification code",
        "2fa code"
    };

    private static final String[] OTP_KEYWORDS = new String[] {
        "otp",
        "passcode",
        "2fa",
        "mfa",
        "verification",
        "verify",
        "one-time",
        "one time",
        "valid for",
        "expires in",
        "do not share",
        "secret code"
    };

    @Override
    public void onNotificationPosted(StatusBarNotification sbn) {
        if (sbn == null) {
            return;
        }
        if (!RegainBlockStore.isFocusTimerActive(this)) {
            return;
        }
        if (!RegainBlockStore.isNotifBlockEnabled(this)) {
            return;
        }

        String pkg = sbn.getPackageName();
        if (TextUtils.isEmpty(pkg) || RegainBlockStore.isIgnoredPackage(pkg)) {
            return;
        }

        Notification notif = sbn.getNotification();
        if (notif == null) {
            return;
        }

        // Never block ongoing system/media notifications, calls, alarms, or critical system alerts
        if ((notif.flags & Notification.FLAG_ONGOING_EVENT) != 0) {
            return;
        }
        String cat = notif.category;
        if (Notification.CATEGORY_CALL.equals(cat)
            || Notification.CATEGORY_ALARM.equals(cat)
            || Notification.CATEGORY_SYSTEM.equals(cat)
            || Notification.CATEGORY_ERROR.equals(cat)
            || Notification.CATEGORY_SERVICE.equals(cat)
            || Notification.CATEGORY_EVENT.equals(cat)
            || Notification.CATEGORY_REMINDER.equals(cat)
            || Notification.CATEGORY_STATUS.equals(cat)
            || Notification.CATEGORY_TRANSPORT.equals(cat)
            || Notification.CATEGORY_NAVIGATION.equals(cat)) {
            return;
        }

        if (isOtpNotification(notif)) {
            RegainBlockStore.incrementOtpAllowedCount(this);
            return;
        }

        // Only silence notifications from apps that are blocked/distracting in RegainBlockStore
        RegainBlockStore.AppRule rule = RegainBlockStore.findRuleForPackage(this, pkg);
        boolean isBlockedOrDistracting = rule != null && (
            rule.blockedNow
                || rule.blockFeedOnly
                || "distracted".equalsIgnoreCase(rule.category)
        );
        if (!isBlockedOrDistracting) {
            return;
        }

        try {
            cancelNotification(sbn.getKey());
            RegainBlockStore.incrementNotifBlockedCount(this);
        } catch (Exception ignored) {
            // Listener may be disconnecting or notification already dismissed
        }
    }

    private boolean isOtpNotification(Notification notif) {
        Bundle extras = notif.extras;
        if (extras == null) {
            return false;
        }

        StringBuilder sb = new StringBuilder();
        appendExtra(sb, extras.getCharSequence(Notification.EXTRA_TITLE));
        appendExtra(sb, extras.getCharSequence(Notification.EXTRA_TEXT));
        appendExtra(sb, extras.getCharSequence(Notification.EXTRA_BIG_TEXT));
        appendExtra(sb, extras.getCharSequence(Notification.EXTRA_SUB_TEXT));
        appendExtra(sb, extras.getCharSequence(Notification.EXTRA_INFO_TEXT));

        CharSequence[] lines = extras.getCharSequenceArray(Notification.EXTRA_TEXT_LINES);
        if (lines != null) {
            for (CharSequence line : lines) {
                appendExtra(sb, line);
            }
        }

        String lower = sb.toString().toLowerCase(Locale.US);
        if (TextUtils.isEmpty(lower)) {
            return false;
        }

        for (String phrase : STRONG_OTP_PHRASES) {
            if (lower.contains(phrase)) {
                return true;
            }
        }

        boolean hasCodeDigits = OTP_CODE_PATTERN.matcher(lower).find();
        if (!hasCodeDigits) {
            return false;
        }

        for (String kw : OTP_KEYWORDS) {
            if (lower.contains(kw)) {
                return true;
            }
        }
        return false;
    }

    private void appendExtra(StringBuilder sb, CharSequence cs) {
        if (cs != null && cs.length() > 0) {
            sb.append(cs).append(' ');
        }
    }
}
