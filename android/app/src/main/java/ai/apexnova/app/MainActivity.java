package ai.apexnova.app;

import android.Manifest;
import android.annotation.SuppressLint;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Bitmap;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.HapticFeedbackConstants;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.CookieManager;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.Toast;

import androidx.activity.EdgeToEdge;
import androidx.activity.OnBackPressedCallback;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.contract.ActivityResultContracts;
import androidx.annotation.NonNull;
import androidx.appcompat.app.AppCompatActivity;
import androidx.browser.customtabs.CustomTabsIntent;
import androidx.core.content.ContextCompat;
import androidx.core.graphics.Insets;
import androidx.core.splashscreen.SplashScreen;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsCompat;

import java.util.ArrayList;
import java.util.List;

/**
 * APEXNOVA AI — Production Android Activity (Target SDK 36 / Android 16)
 *
 * Features:
 * - Android 12+ SplashScreen API with smooth first-paint release
 * - Android 15/16 Edge-to-Edge WindowInsets + IME keyboard resize handling
 * - Predictive Back & hardware back delegation to window.__apexHandleAndroidBack()
 * - Runtime microphone permission flow for Conversational Voice Mode
 * - Native Android file picker for document & image uploads
 * - Secure Chrome Custom Tabs for external links while keeping APEXNOVA navigation native
 * - Native Share Sheet & Haptic Feedback JS bridge (window.ApexNovaAndroid)
 */
public class MainActivity extends AppCompatActivity {

    private static final long DOUBLE_BACK_EXIT_WINDOW_MS = 2000L;
    private static final long SPLASH_MAX_HOLD_MS = 2400L;

    private WebView webView;
    private LinearLayout rootContainer;
    private FrameLayout adBannerContainer;
    private PlayBillingManager playBillingManager;
    private AdMobManager adMobManager;
    private boolean pageReady = false;
    private long lastBackPressMs = 0L;

    private ValueCallback<Uri[]> filePathCallback;
    private PermissionRequest pendingWebPermissionRequest;

    private final ActivityResultLauncher<Intent> fileChooserLauncher =
            registerForActivityResult(new ActivityResultContracts.StartActivityForResult(), result -> {
                if (filePathCallback == null) return;
                Uri[] uris = null;
                if (result.getResultCode() == RESULT_OK && result.getData() != null) {
                    Intent data = result.getData();
                    if (data.getClipData() != null) {
                        int count = data.getClipData().getItemCount();
                        uris = new Uri[count];
                        for (int i = 0; i < count; i++) {
                            uris[i] = data.getClipData().getItemAt(i).getUri();
                        }
                    } else if (data.getData() != null) {
                        uris = new Uri[]{data.getData()};
                    }
                }
                filePathCallback.onReceiveValue(uris);
                filePathCallback = null;
            });

    private final ActivityResultLauncher<String> audioPermissionLauncher =
            registerForActivityResult(new ActivityResultContracts.RequestPermission(), granted -> {
                if (pendingWebPermissionRequest == null) return;
                if (granted) {
                    pendingWebPermissionRequest.grant(pendingWebPermissionRequest.getResources());
                } else {
                    pendingWebPermissionRequest.deny();
                }
                pendingWebPermissionRequest = null;
            });

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        SplashScreen splashScreen = SplashScreen.installSplashScreen(this);
        EdgeToEdge.enable(this);
        super.onCreate(savedInstanceState);

        splashScreen.setKeepOnScreenCondition(() -> !pageReady);
        new Handler(Looper.getMainLooper()).postDelayed(() -> pageReady = true, SPLASH_MAX_HOLD_MS);

        rootContainer = new LinearLayout(this);
        rootContainer.setOrientation(LinearLayout.VERTICAL);
        rootContainer.setBackgroundColor(ContextCompat.getColor(this, R.color.apex_obsidian));
        rootContainer.setLayoutParams(new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
        ));

        webView = new WebView(this);
        webView.setLayoutParams(new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                0,
                1.0f
        ));
        webView.setBackgroundColor(ContextCompat.getColor(this, R.color.apex_obsidian));
        webView.setLayerType(View.LAYER_TYPE_HARDWARE, null);
        rootContainer.addView(webView);

        // Dedicated non-overlapping adaptive banner container below WebView (auto-hidden when paid/owner or IME open)
        adBannerContainer = new FrameLayout(this);
        adBannerContainer.setLayoutParams(new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.WRAP_CONTENT
        ));
        adBannerContainer.setBackgroundColor(ContextCompat.getColor(this, R.color.apex_obsidian));
        adBannerContainer.setVisibility(View.GONE);
        rootContainer.addView(adBannerContainer);

        setContentView(rootContainer);

        // Edge-to-edge WindowInsets compliance for Android 15/16 (system bars + soft keyboard)
        ViewCompat.setOnApplyWindowInsetsListener(rootContainer, (view, windowInsets) -> {
            Insets sysBars = windowInsets.getInsets(
                    WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout()
            );
            Insets ime = windowInsets.getInsets(WindowInsetsCompat.Type.ime());
            int bottomInset = Math.max(sysBars.bottom, ime.bottom);
            view.setPadding(sysBars.left, sysBars.top, sysBars.right, bottomInset);
            if (adMobManager != null) {
                adMobManager.setKeyboardVisible(ime.bottom > 0);
            }
            return WindowInsetsCompat.CONSUMED;
        });

        configureWebView();
        configureBackNavigation();

        // Initialize Google Play Billing Library v7 & Google AdMob + UMP Consent SDK
        playBillingManager = new PlayBillingManager(this, this::dispatchPlayBillingEventToWeb);
        adMobManager = new AdMobManager(this, adBannerContainer, this::dispatchAdMobEventToWeb);

        if (savedInstanceState != null) {
            webView.restoreState(savedInstanceState);
        } else {
            loadInitialUrl(getIntent());
        }
    }

    private void dispatchPlayBillingEventToWeb(String eventJson) {
        runOnUiThread(() -> {
            if (webView == null) return;
            String script = "(function(){try{window.__apexPlayBillingEvent&&window.__apexPlayBillingEvent(" + eventJson + ");}catch(e){}})();";
            webView.evaluateJavascript(script, null);
        });
    }

    private void dispatchAdMobEventToWeb(String eventJson) {
        runOnUiThread(() -> {
            if (webView == null) return;
            String script = "(function(){try{window.__apexAdMobEvent&&window.__apexAdMobEvent(" + eventJson + ");}catch(e){}})();";
            webView.evaluateJavascript(script, null);
        });
    }

    @SuppressLint("SetJavaScriptEnabled")
    private void configureWebView() {
        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(true);
        settings.setBuiltInZoomControls(false);
        settings.setDisplayZoomControls(false);
        settings.setSupportMultipleWindows(false);
        settings.setCacheMode(WebSettings.LOAD_DEFAULT);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            settings.setSafeBrowsingEnabled(true);
        }

        // Identify APEXNOVA Android runtime cleanly for responsive/native UX bridges
        String baseUa = settings.getUserAgentString();
        settings.setUserAgentString(baseUa + " ApexNovaAndroid/" + BuildConfig.VERSION_NAME);

        CookieManager.getInstance().setAcceptCookie(true);
        CookieManager.getInstance().setAcceptThirdPartyCookies(webView, true);

        webView.addJavascriptInterface(new ApexNovaNativeBridge(), "ApexNovaAndroid");

        final Uri prodUri = Uri.parse(BuildConfig.APEXNOVA_PROD_URL);
        final String allowedHost = prodUri.getHost() != null ? prodUri.getHost() : "";

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public void onPageStarted(WebView view, String url, Bitmap favicon) {
                super.onPageStarted(view, url, favicon);
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                super.onPageFinished(view, url);
                pageReady = true;
                if (playBillingManager != null) {
                    playBillingManager.queryAllProducts();
                }
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if (uri == null) return false;
                String scheme = uri.getScheme() != null ? uri.getScheme() : "";
                String host = uri.getHost() != null ? uri.getHost() : "";

                // Allow APEXNOVA host and Firebase/Google Auth origins inside the app session
                if ("https".equalsIgnoreCase(scheme) && (
                        host.equalsIgnoreCase(allowedHost)
                                || host.endsWith(".firebaseapp.com")
                                || host.endsWith(".web.app")
                                || host.equalsIgnoreCase("accounts.google.com")
                )) {
                    return false;
                }

                // Route external HTTP(S) links safely through Chrome Custom Tabs
                if ("https".equalsIgnoreCase(scheme) || "http".equalsIgnoreCase(scheme)) {
                    try {
                        CustomTabsIntent customTabs = new CustomTabsIntent.Builder()
                                .setShowTitle(true)
                                .build();
                        customTabs.launchUrl(MainActivity.this, uri);
                    } catch (Exception ignored) {
                        startActivity(new Intent(Intent.ACTION_VIEW, uri));
                    }
                    return true;
                }

                // Handle mailto:, tel:, etc. cleanly via Android system chooser
                try {
                    startActivity(new Intent(Intent.ACTION_VIEW, uri));
                } catch (Exception ignored) {
                    // Ignore unsupported external schemes safely
                }
                return true;
            }

            @Override
            public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                super.onReceivedError(view, request, error);
                if (request != null && request.isForMainFrame()) {
                    pageReady = true;
                    showOfflineFallback(view);
                }
            }
        });

        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(
                    WebView webView,
                    ValueCallback<Uri[]> callback,
                    FileChooserParams params
            ) {
                if (filePathCallback != null) {
                    filePathCallback.onReceiveValue(null);
                }
                filePathCallback = callback;
                try {
                    Intent intent = params.createIntent();
                    fileChooserLauncher.launch(intent);
                    return true;
                } catch (Exception e) {
                    filePathCallback = null;
                    return false;
                }
            }

            @Override
            public void onPermissionRequest(PermissionRequest request) {
                List<String> requested = new ArrayList<>();
                for (String res : request.getResources()) {
                    if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(res)) {
                        requested.add(res);
                    }
                }
                if (requested.isEmpty()) {
                    request.deny();
                    return;
                }
                if (ContextCompat.checkSelfPermission(MainActivity.this, Manifest.permission.RECORD_AUDIO)
                        == PackageManager.PERMISSION_GRANTED) {
                    request.grant(requested.toArray(new String[0]));
                } else {
                    pendingWebPermissionRequest = request;
                    audioPermissionLauncher.launch(Manifest.permission.RECORD_AUDIO);
                }
            }
        });
    }

    private void configureBackNavigation() {
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                if (webView == null) {
                    finish();
                    return;
                }
                // Delegate first to the web app's modal/drawer/navigation stack
                webView.evaluateJavascript(
                        "(function(){try{return window.__apexHandleAndroidBack?String(window.__apexHandleAndroidBack()):'unhandled';}catch(e){return 'unhandled';}})()",
                        value -> runOnUiThread(() -> {
                            String cleaned = value == null ? "" : value.replace("\"", "").trim();
                            if ("handled".equalsIgnoreCase(cleaned)) {
                                return;
                            }
                            if (webView.canGoBack()) {
                                webView.goBack();
                                return;
                            }
                            long now = System.currentTimeMillis();
                            if (now - lastBackPressMs < DOUBLE_BACK_EXIT_WINDOW_MS) {
                                finish();
                            } else {
                                lastBackPressMs = now;
                                Toast.makeText(
                                        MainActivity.this,
                                        R.string.back_press_exit_prompt,
                                        Toast.LENGTH_SHORT
                                ).show();
                            }
                        })
                );
            }
        });
    }

    private void loadInitialUrl(Intent intent) {
        String targetUrl = BuildConfig.APEXNOVA_PROD_URL;
        if (intent != null && Intent.ACTION_VIEW.equals(intent.getAction()) && intent.getData() != null) {
            Uri data = intent.getData();
            if ("https".equalsIgnoreCase(data.getScheme())) {
                targetUrl = data.toString();
            }
        }
        webView.loadUrl(targetUrl);
    }

    private void showOfflineFallback(WebView view) {
        String retryUrl = BuildConfig.APEXNOVA_PROD_URL;
        String html = "<!doctype html><html lang='en'><head><meta charset='utf-8'/>"
                + "<meta name='viewport' content='width=device-width,initial-scale=1'/>"
                + "<style>body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;"
                + "background:#060913;color:#F4F7FC;font-family:system-ui,-apple-system,sans-serif;padding:24px;text-align:center}"
                + ".card{max-width:360px;background:#0D1529;border:1px solid #1E2B4A;border-radius:20px;padding:28px}"
                + "h1{margin:0 0 8px;font-size:20px}p{margin:0 0 20px;color:#94A3C2;font-size:14px;line-height:1.5}"
                + "button{background:#2E7BFF;color:#fff;border:none;border-radius:12px;padding:12px 22px;font-size:14px;font-weight:600;width:100%}</style>"
                + "</head><body><div class='card'><h1>Connection Offline</h1>"
                + "<p>APEXNOVA AI needs an internet connection to reach live AI engines. Check your connection and tap Retry.</p>"
                + "<button onclick=\"window.location.href='" + retryUrl + "'\">Retry Connection</button>"
                + "</div></body></html>";
        view.loadDataWithBaseURL(retryUrl, html, "text/html", "UTF-8", null);
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        if (intent != null && Intent.ACTION_VIEW.equals(intent.getAction()) && intent.getData() != null) {
            Uri data = intent.getData();
            if ("https".equalsIgnoreCase(data.getScheme()) && webView != null) {
                webView.loadUrl(data.toString());
            }
        }
    }

    @Override
    protected void onSaveInstanceState(@NonNull Bundle outState) {
        super.onSaveInstanceState(outState);
        if (webView != null) {
            webView.saveState(outState);
        }
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (playBillingManager != null) {
            playBillingManager.onResume();
        }
        if (adMobManager != null) {
            adMobManager.onResume();
        }
    }

    @Override
    protected void onPause() {
        if (adMobManager != null) {
            adMobManager.onPause();
        }
        super.onPause();
    }

    @Override
    protected void onDestroy() {
        if (playBillingManager != null) {
            playBillingManager.destroy();
            playBillingManager = null;
        }
        if (adMobManager != null) {
            adMobManager.destroy();
            adMobManager = null;
        }
        if (webView != null) {
            rootContainer.removeView(webView);
            webView.destroy();
            webView = null;
        }
        super.onDestroy();
    }

    /**
     * Native Android Bridge exposed to the web app at window.ApexNovaAndroid.
     */
    public class ApexNovaNativeBridge {
        @JavascriptInterface
        public boolean isNativeAndroid() {
            return true;
        }

        @JavascriptInterface
        public String getPlatformInfo() {
            return "{\"platform\":\"android\",\"sdk\":" + Build.VERSION.SDK_INT
                    + ",\"versionName\":\"" + BuildConfig.VERSION_NAME
                    + "\",\"versionCode\":" + BuildConfig.VERSION_CODE
                    + ",\"playBillingReady\":" + (playBillingManager != null && playBillingManager.isReady())
                    + ",\"adMobEnabled\":true}";
        }

        @JavascriptInterface
        public void hapticTap() {
            runOnUiThread(() -> {
                if (webView != null) {
                    webView.performHapticFeedback(HapticFeedbackConstants.KEYBOARD_TAP);
                }
            });
        }

        @JavascriptInterface
        public void shareText(String title, String text, String url) {
            runOnUiThread(() -> {
                StringBuilder body = new StringBuilder();
                if (text != null && !text.trim().isEmpty()) {
                    body.append(text.trim());
                }
                if (url != null && !url.trim().isEmpty()) {
                    if (body.length() > 0) body.append("\n\n");
                    body.append(url.trim());
                }
                Intent sendIntent = new Intent(Intent.ACTION_SEND);
                sendIntent.setType("text/plain");
                if (title != null && !title.trim().isEmpty()) {
                    sendIntent.putExtra(Intent.EXTRA_SUBJECT, title.trim());
                }
                sendIntent.putExtra(Intent.EXTRA_TEXT, body.toString());
                startActivity(Intent.createChooser(sendIntent, getString(R.string.share_chooser_title)));
            });
        }

        @JavascriptInterface
        public boolean isPlayBillingAvailable() {
            return playBillingManager != null && playBillingManager.isReady();
        }

        @JavascriptInterface
        public void queryPlayProducts() {
            runOnUiThread(() -> {
                if (playBillingManager != null) {
                    playBillingManager.queryAllProducts();
                }
            });
        }

        @JavascriptInterface
        public String getCachedPlayCatalogJson() {
            return playBillingManager != null ? playBillingManager.getCachedCatalogJson() : "[]";
        }

        @JavascriptInterface
        public void launchPlayPurchase(String productId, String billingCycle) {
            runOnUiThread(() -> {
                if (playBillingManager != null && productId != null && !productId.trim().isEmpty()) {
                    playBillingManager.launchPurchase(MainActivity.this, productId.trim(), billingCycle, null);
                }
            });
        }

        @JavascriptInterface
        public void launchPlayPurchaseForAccount(String productId, String billingCycle, String accountId) {
            runOnUiThread(() -> {
                if (playBillingManager != null && productId != null && !productId.trim().isEmpty()) {
                    playBillingManager.launchPurchase(
                            MainActivity.this,
                            productId.trim(),
                            billingCycle,
                            accountId != null && !accountId.trim().isEmpty() ? accountId.trim() : null
                    );
                }
            });
        }

        @JavascriptInterface
        public void restorePlayPurchases() {
            runOnUiThread(() -> {
                if (playBillingManager != null) {
                    playBillingManager.restorePurchases(true);
                }
            });
        }

        @JavascriptInterface
        public void openPlaySubscriptions() {
            runOnUiThread(() -> {
                if (playBillingManager != null) {
                    playBillingManager.openManageSubscriptions(MainActivity.this);
                }
            });
        }

        @JavascriptInterface
        public void setAdFreeStatus(boolean adFree) {
            if (adMobManager != null) {
                adMobManager.setAdFree(adFree);
            }
        }

        @JavascriptInterface
        public boolean isRewardedAdReady() {
            return adMobManager != null && adMobManager.isRewardedAdReady();
        }

        @JavascriptInterface
        public void showRewardedAd(String rewardSlot) {
            if (adMobManager != null) {
                adMobManager.showRewardedAd(rewardSlot != null ? rewardSlot : "pro_boost");
            }
        }

        @JavascriptInterface
        public void showPrivacyOptionsForm() {
            if (adMobManager != null) {
                adMobManager.showPrivacyOptionsForm();
            }
        }

        @JavascriptInterface
        public void notifyNaturalBreak() {
            if (adMobManager != null) {
                adMobManager.maybeShowInterstitialAtNaturalBreak();
            }
        }
    }
}
