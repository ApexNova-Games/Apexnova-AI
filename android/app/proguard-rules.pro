# APEXNOVA AI Release ProGuard / R8 Rules
-keepattributes *Annotation*
-keepattributes JavascriptInterface

# Preserve JavaScript <-> Android native bridge methods
-keepclassmembers class ai.apexnova.app.MainActivity$ApexNovaNativeBridge {
    @android.webkit.JavascriptInterface <methods>;
}

# Strip verbose debug logs in production release builds
-assumenosideeffects class android.util.Log {
    public static int d(...);
    public static int v(...);
}
