package com.harsharadhya.freegain;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/**
 * Dedicated exported receiver that only listens for BOOT_COMPLETED and reschedules
 * any unexpired persisted phase alarm from SharedPreferences.
 */
public class BootReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context context, Intent intent) {
        if (intent == null || !Intent.ACTION_BOOT_COMPLETED.equals(intent.getAction())) {
            return;
        }
        RegainAlarmReceiver.reschedulePersistedAlarm(context.getApplicationContext());
    }
}
