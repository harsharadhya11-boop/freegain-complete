# Keep Capacitor plugin bridge annotations and plugin methods
-keepattributes *Annotation*,Signature,InnerClasses,EnclosingMethod
-keep class com.getcapacitor.** { *; }
-keep @com.getcapacitor.annotation.CapacitorPlugin class * { *; }
-keepclassmembers class * extends com.getcapacitor.Plugin {
    @com.getcapacitor.PluginMethod public void *(com.getcapacitor.PluginCall);
}

# Keep Freegain native plugin and Android components
-keep class com.harsharadhya.freegain.RegainPermissionsPlugin { *; }
-keep class com.harsharadhya.freegain.MainActivity { *; }
-keep class com.harsharadhya.freegain.BlockShieldActivity { *; }
-keep class com.harsharadhya.freegain.AlarmDismissActivity { *; }
-keep class com.harsharadhya.freegain.RegainAccessibilityService { *; }
-keep class com.harsharadhya.freegain.RegainNotificationBlockerService { *; }
-keep class com.harsharadhya.freegain.RegainAlarmReceiver { *; }
-keep class com.harsharadhya.freegain.RegainAlarmService { *; }
-keep class com.harsharadhya.freegain.BootReceiver { *; }
-keep class com.harsharadhya.freegain.RegainWidgetProvider { *; }

# Keep WebView JS interface methods
-keepclassmembers class * {
    @android.webkit.JavascriptInterface <methods>;
}

# Preserve line numbers for crash diagnostics
-keepattributes SourceFile,LineNumberTable
