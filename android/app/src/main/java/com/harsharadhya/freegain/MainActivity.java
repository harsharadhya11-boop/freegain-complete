package com.harsharadhya.freegain;

import android.content.Intent;
import android.graphics.Color;
import android.os.Build;
import android.os.Bundle;
import android.view.Window;

import androidx.core.view.WindowInsetsControllerCompat;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(RegainPermissionsPlugin.class);
        super.onCreate(savedInstanceState);

        Window window = getWindow();
        if (window != null) {
            int darkBg = Color.parseColor("#0B0F14");
            window.getDecorView().setBackgroundColor(darkBg);
            if (Build.VERSION.SDK_INT < Build.VERSION_CODES.VANILLA_ICE_CREAM) {
                window.setStatusBarColor(darkBg);
                window.setNavigationBarColor(darkBg);
            }
            WindowInsetsControllerCompat controller =
                new WindowInsetsControllerCompat(window, window.getDecorView());
            controller.setAppearanceLightStatusBars(false);
            controller.setAppearanceLightNavigationBars(false);
        }

        handleWidgetDeepLink(getIntent());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        handleWidgetDeepLink(intent);
    }

    private void handleWidgetDeepLink(Intent intent) {
        if (intent == null) {
            return;
        }
        final String openTab = intent.getStringExtra(RegainWidgetProvider.EXTRA_OPEN_TAB);
        if ("ai".equals(openTab) && bridge != null && bridge.getWebView() != null) {
            intent.removeExtra(RegainWidgetProvider.EXTRA_OPEN_TAB);
            bridge.getWebView().postDelayed(new Runnable() {
                @Override
                public void run() {
                    if (bridge != null && bridge.getWebView() != null) {
                        bridge.getWebView().evaluateJavascript(
                            "window.dispatchEvent(new CustomEvent('regain:open-ai-tab'));",
                            null
                        );
                    }
                }
            }, 350L);
        }
    }
}
