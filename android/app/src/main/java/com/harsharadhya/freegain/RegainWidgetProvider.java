package com.harsharadhya.freegain;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.widget.RemoteViews;

/**
 * Home-screen AppWidget showing daily focus progress, streak, AI Lab status,
 * and quick launch buttons for Focus Timer and Regain AI.
 */
public class RegainWidgetProvider extends AppWidgetProvider {

    public static final String EXTRA_OPEN_TAB = "openTab";

    @Override
    public void onUpdate(Context context, AppWidgetManager appWidgetManager, int[] appWidgetIds) {
        if (appWidgetIds == null) {
            return;
        }
        for (int appWidgetId : appWidgetIds) {
            updateAppWidget(context, appWidgetManager, appWidgetId);
        }
    }

    public static void updateAllWidgets(Context ctx) {
        if (ctx == null) {
            return;
        }
        Context appCtx = ctx.getApplicationContext();
        AppWidgetManager manager = AppWidgetManager.getInstance(appCtx);
        if (manager == null) {
            return;
        }
        ComponentName component = new ComponentName(appCtx, RegainWidgetProvider.class);
        int[] widgetIds = manager.getAppWidgetIds(component);
        if (widgetIds == null || widgetIds.length == 0) {
            return;
        }
        for (int appWidgetId : widgetIds) {
            updateAppWidget(appCtx, manager, appWidgetId);
        }
    }

    private static String formatTokens(int tokens) {
        if (tokens >= 1000) {
            return String.format(java.util.Locale.US, "%.1fk", tokens / 1000.0);
        }
        return String.valueOf(tokens);
    }

    private static void updateAppWidget(Context ctx, AppWidgetManager appWidgetManager, int appWidgetId) {
        int todayFocusMinutes = Math.max(0, RegainBlockStore.getWidgetTodayFocusMinutes(ctx));
        int dailyGoalMinutes = Math.max(1, RegainBlockStore.getWidgetDailyGoalMinutes(ctx));
        int streakDays = Math.max(0, RegainBlockStore.getWidgetStreakDays(ctx));
        boolean isTimerRunning = RegainBlockStore.isWidgetTimerRunning(ctx);
        int aiKeysCount = Math.max(0, RegainBlockStore.getWidgetAiKeysCount(ctx));
        int aiTokensToday = Math.max(0, RegainBlockStore.getWidgetAiTokensToday(ctx));

        int progress = (int) Math.min(100L, Math.round((todayFocusMinutes * 100.0) / dailyGoalMinutes));
        String focusText = todayFocusMinutes + "m / " + dailyGoalMinutes + "m";
        String streakText = streakDays + "d";
        String statusText = isTimerRunning ? "Focusing" : "Ready";
        String buttonText = isTimerRunning ? "Open Timer" : "Start Focus";
        String aiText = "AI Lab · " + aiKeysCount + (aiKeysCount == 1 ? " key" : " keys")
            + " · " + formatTokens(aiTokensToday) + " tok";

        RemoteViews views = new RemoteViews(ctx.getPackageName(), R.layout.widget_regain);
        views.setTextViewText(R.id.widget_focus_text, focusText);
        views.setTextViewText(R.id.widget_streak_text, streakText);
        views.setTextViewText(R.id.widget_status, statusText);
        views.setTextViewText(R.id.widget_start_btn, buttonText);
        views.setTextViewText(R.id.widget_ai_text, aiText);
        views.setProgressBar(R.id.widget_progress, 100, progress, false);

        Intent focusIntent = new Intent(ctx, MainActivity.class);
        focusIntent.addFlags(
            Intent.FLAG_ACTIVITY_NEW_TASK
                | Intent.FLAG_ACTIVITY_CLEAR_TOP
                | Intent.FLAG_ACTIVITY_SINGLE_TOP
        );
        PendingIntent focusPending = PendingIntent.getActivity(
            ctx,
            0,
            focusIntent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        Intent aiIntent = new Intent(ctx, MainActivity.class);
        aiIntent.putExtra(EXTRA_OPEN_TAB, "ai");
        aiIntent.addFlags(
            Intent.FLAG_ACTIVITY_NEW_TASK
                | Intent.FLAG_ACTIVITY_CLEAR_TOP
                | Intent.FLAG_ACTIVITY_SINGLE_TOP
        );
        PendingIntent aiPending = PendingIntent.getActivity(
            ctx,
            1,
            aiIntent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        views.setOnClickPendingIntent(R.id.widget_root, focusPending);
        views.setOnClickPendingIntent(R.id.widget_start_btn, focusPending);
        views.setOnClickPendingIntent(R.id.widget_ai_text, aiPending);
        views.setOnClickPendingIntent(R.id.widget_ai_btn, aiPending);

        appWidgetManager.updateAppWidget(appWidgetId, views);
    }
}
