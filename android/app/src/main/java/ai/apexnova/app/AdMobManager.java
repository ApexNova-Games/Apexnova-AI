package ai.apexnova.app;

import android.app.Activity;
import android.util.DisplayMetrics;
import android.view.View;
import android.view.ViewGroup;
import android.widget.FrameLayout;

import androidx.annotation.NonNull;

import com.google.android.gms.ads.AdError;
import com.google.android.gms.ads.AdListener;
import com.google.android.gms.ads.AdRequest;
import com.google.android.gms.ads.AdSize;
import com.google.android.gms.ads.AdView;
import com.google.android.gms.ads.FullScreenContentCallback;
import com.google.android.gms.ads.LoadAdError;
import com.google.android.gms.ads.MobileAds;
import com.google.android.gms.ads.interstitial.InterstitialAd;
import com.google.android.gms.ads.interstitial.InterstitialAdLoadCallback;
import com.google.android.gms.ads.rewarded.RewardedAd;
import com.google.android.gms.ads.rewarded.RewardedAdLoadCallback;
import com.google.android.ump.ConsentInformation;
import com.google.android.ump.ConsentRequestParameters;
import com.google.android.ump.UserMessagingPlatform;

import org.json.JSONObject;

import java.util.concurrent.atomic.AtomicBoolean;

/**
 * Google AdMob + UMP Consent SDK Manager for APEXNOVA AI.
 *
 * Compliant with Google Play Ads Policy & EU User Consent Policy (GDPR/CCPA):
 * - Requests UMP privacy consent BEFORE initializing MobileAds SDK
 * - Immediately hides & destroys all ads for paid subscribers & owner accounts
 * - Anchors adaptive banner outside the WebView container (zero overlap with input/nav)
 * - Auto-hides banner when soft keyboard (IME) is open to prevent accidental clicks
 * - Supports opt-in Rewarded Ads for bonus credits + strictly frequency-capped interstitials
 */
public class AdMobManager {

    public interface AdEventEmitter {
        void emitEvent(String eventJson);
    }

    private static final long INTERSTITIAL_COOLDOWN_MS = 5 * 60 * 1000L; // 5 minutes min between interstitials

    private final Activity activity;
    private final FrameLayout bannerContainer;
    private final AdEventEmitter emitter;
    private final AtomicBoolean mobileAdsInitialized = new AtomicBoolean(false);

    private ConsentInformation consentInformation;
    private AdView bannerAdView;
    private RewardedAd rewardedAd;
    private InterstitialAd interstitialAd;

    private boolean isAdFree = false;
    private boolean isKeyboardVisible = false;
    private long lastInterstitialShownAt = 0L;

    public AdMobManager(
            @NonNull Activity activity,
            @NonNull FrameLayout bannerContainer,
            @NonNull AdEventEmitter emitter
    ) {
        this.activity = activity;
        this.bannerContainer = bannerContainer;
        this.emitter = emitter;
        requestConsentAndInit();
    }

    private void requestConsentAndInit() {
        ConsentRequestParameters params = new ConsentRequestParameters.Builder()
                .setTagForUnderAgeOfConsent(false)
                .build();

        consentInformation = UserMessagingPlatform.getConsentInformation(activity);
        consentInformation.requestConsentInfoUpdate(
                activity,
                params,
                () -> UserMessagingPlatform.loadAndShowConsentFormIfRequired(
                        activity,
                        formError -> {
                            emitSimpleEvent("consent_ready", canShowPrivacyOptions() ? "privacy_options_available" : "ok");
                            if (consentInformation.canRequestAds()) {
                                initializeMobileAdsSdk();
                            }
                        }
                ),
                requestError -> {
                    if (consentInformation.canRequestAds()) {
                        initializeMobileAdsSdk();
                    }
                }
        );

        if (consentInformation.canRequestAds()) {
            initializeMobileAdsSdk();
        }
    }

    private void initializeMobileAdsSdk() {
        if (!mobileAdsInitialized.compareAndSet(false, true)) return;
        MobileAds.initialize(activity, initializationStatus -> activity.runOnUiThread(() -> {
            if (!isAdFree) {
                loadAdaptiveBanner();
                preloadRewardedAd();
                preloadInterstitialAd();
            }
        }));
    }

    public boolean canShowPrivacyOptions() {
        return consentInformation != null
                && consentInformation.getPrivacyOptionsRequirementStatus()
                == ConsentInformation.PrivacyOptionsRequirementStatus.REQUIRED;
    }

    public void showPrivacyOptionsForm() {
        activity.runOnUiThread(() ->
                UserMessagingPlatform.showPrivacyOptionsForm(activity, formError -> {
                    if (formError != null) {
                        emitSimpleEvent("privacy_form_error", formError.getMessage());
                    } else {
                        emitSimpleEvent("privacy_form_updated", "Ad privacy preferences saved.");
                    }
                })
        );
    }

    public void setAdFree(boolean adFree) {
        this.isAdFree = adFree;
        activity.runOnUiThread(() -> {
            if (isAdFree) {
                destroyBanner();
                rewardedAd = null;
                interstitialAd = null;
                bannerContainer.setVisibility(View.GONE);
                emitSimpleEvent("ad_free_active", "Ads disabled for active subscription or owner account.");
            } else if (mobileAdsInitialized.get()) {
                loadAdaptiveBanner();
                preloadRewardedAd();
            }
        });
    }

    public void setKeyboardVisible(boolean visible) {
        this.isKeyboardVisible = visible;
        activity.runOnUiThread(() -> {
            if (isAdFree || bannerAdView == null) {
                bannerContainer.setVisibility(View.GONE);
            } else {
                bannerContainer.setVisibility(visible ? View.GONE : View.VISIBLE);
            }
        });
    }

    private AdSize getAdaptiveBannerSize() {
        DisplayMetrics metrics = activity.getResources().getDisplayMetrics();
        int adWidthDp = Math.max(320, Math.round(metrics.widthPixels / metrics.density));
        return AdSize.getCurrentOrientationAnchoredAdaptiveBannerAdSize(activity, adWidthDp);
    }

    private void loadAdaptiveBanner() {
        if (isAdFree || !mobileAdsInitialized.get()) return;
        destroyBanner();

        bannerAdView = new AdView(activity);
        bannerAdView.setAdUnitId(BuildConfig.ADMOB_BANNER_ID);
        bannerAdView.setAdSize(getAdaptiveBannerSize());
        bannerAdView.setAdListener(new AdListener() {
            @Override
            public void onAdLoaded() {
                if (!isAdFree && !isKeyboardVisible) {
                    bannerContainer.setVisibility(View.VISIBLE);
                }
                emitSimpleEvent("banner_loaded", "ok");
            }

            @Override
            public void onAdFailedToLoad(@NonNull LoadAdError error) {
                bannerContainer.setVisibility(View.GONE);
            }
        });

        bannerContainer.removeAllViews();
        bannerContainer.addView(bannerAdView, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.WRAP_CONTENT
        ));
        bannerContainer.setVisibility(View.GONE);
        bannerAdView.loadAd(new AdRequest.Builder().build());
    }

    private void destroyBanner() {
        if (bannerAdView != null) {
            bannerAdView.destroy();
            bannerAdView = null;
        }
        bannerContainer.removeAllViews();
        bannerContainer.setVisibility(View.GONE);
    }

    public boolean isRewardedAdReady() {
        return !isAdFree && rewardedAd != null;
    }

    public void preloadRewardedAd() {
        if (isAdFree || !mobileAdsInitialized.get() || rewardedAd != null) return;
        RewardedAd.load(
                activity,
                BuildConfig.ADMOB_REWARDED_ID,
                new AdRequest.Builder().build(),
                new RewardedAdLoadCallback() {
                    @Override
                    public void onAdLoaded(@NonNull RewardedAd ad) {
                        rewardedAd = ad;
                        emitSimpleEvent("rewarded_ready", "ready");
                    }

                    @Override
                    public void onAdFailedToLoad(@NonNull LoadAdError loadAdError) {
                        rewardedAd = null;
                    }
                }
        );
    }

    public void showRewardedAd(@NonNull String rewardSlot) {
        activity.runOnUiThread(() -> {
            if (isAdFree) {
                emitSimpleEvent("reward_skipped_ad_free", "Your plan already includes ad-free priority access.");
                return;
            }
            if (rewardedAd == null) {
                preloadRewardedAd();
                emitSimpleEvent("rewarded_unavailable", "Sponsored reward video is still loading. Try again in a few seconds.");
                return;
            }

            final RewardedAd adToShow = rewardedAd;
            rewardedAd = null;

            adToShow.setFullScreenContentCallback(new FullScreenContentCallback() {
                @Override
                public void onAdDismissedFullScreenContent() {
                    preloadRewardedAd();
                }

                @Override
                public void onAdFailedToShowFullScreenContent(@NonNull AdError adError) {
                    preloadRewardedAd();
                    emitSimpleEvent("rewarded_error", adError.getMessage());
                }
            });

            adToShow.show(activity, rewardItem -> {
                try {
                    JSONObject obj = new JSONObject();
                    obj.put("type", "reward_earned");
                    obj.put("slot", rewardSlot);
                    obj.put("amount", rewardItem.getAmount());
                    obj.put("rewardType", rewardItem.getType());
                    emitter.emitEvent(obj.toString());
                } catch (Exception ignored) {
                    // Ignore JSON error
                }
            });
        });
    }

    private void preloadInterstitialAd() {
        if (isAdFree || !mobileAdsInitialized.get() || interstitialAd != null) return;
        InterstitialAd.load(
                activity,
                BuildConfig.ADMOB_INTERSTITIAL_ID,
                new AdRequest.Builder().build(),
                new InterstitialAdLoadCallback() {
                    @Override
                    public void onAdLoaded(@NonNull InterstitialAd ad) {
                        interstitialAd = ad;
                    }

                    @Override
                    public void onAdFailedToLoad(@NonNull LoadAdError error) {
                        interstitialAd = null;
                    }
                }
        );
    }

    public void maybeShowInterstitialAtNaturalBreak() {
        activity.runOnUiThread(() -> {
            if (isAdFree || interstitialAd == null) return;
            long now = System.currentTimeMillis();
            if (now - lastInterstitialShownAt < INTERSTITIAL_COOLDOWN_MS) return;

            lastInterstitialShownAt = now;
            final InterstitialAd ad = interstitialAd;
            interstitialAd = null;
            ad.setFullScreenContentCallback(new FullScreenContentCallback() {
                @Override
                public void onAdDismissedFullScreenContent() {
                    preloadInterstitialAd();
                }

                @Override
                public void onAdFailedToShowFullScreenContent(@NonNull AdError adError) {
                    preloadInterstitialAd();
                }
            });
            ad.show(activity);
        });
    }

    private void emitSimpleEvent(String type, String message) {
        try {
            JSONObject obj = new JSONObject();
            obj.put("type", type);
            obj.put("message", message != null ? message : "");
            emitter.emitEvent(obj.toString());
        } catch (Exception ignored) {
            // Ignore
        }
    }

    public void onResume() {
        if (bannerAdView != null) {
            bannerAdView.resume();
        }
    }

    public void onPause() {
        if (bannerAdView != null) {
            bannerAdView.pause();
        }
    }

    public void destroy() {
        destroyBanner();
        rewardedAd = null;
        interstitialAd = null;
    }
}
