package ai.apexnova.app;

import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Handler;
import android.os.Looper;

import androidx.annotation.NonNull;
import androidx.annotation.Nullable;

import com.android.billingclient.api.AcknowledgePurchaseParams;
import com.android.billingclient.api.BillingClient;
import com.android.billingclient.api.BillingClientStateListener;
import com.android.billingclient.api.BillingFlowParams;
import com.android.billingclient.api.BillingResult;
import com.android.billingclient.api.ConsumeParams;
import com.android.billingclient.api.PendingPurchasesParams;
import com.android.billingclient.api.ProductDetails;
import com.android.billingclient.api.Purchase;
import com.android.billingclient.api.PurchasesUpdatedListener;
import com.android.billingclient.api.QueryProductDetailsParams;
import com.android.billingclient.api.QueryPurchasesParams;

import org.json.JSONArray;
import org.json.JSONObject;

import java.lang.ref.WeakReference;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Google Play Billing Library v7.1.1 Manager for APEXNOVA AI (ai.apexnova.app).
 *
 * Compliant with Google Play Payments Policy:
 * - Queries SUBS (subscriptions) and INAPP (one-time permanent unlocks, passes, consumable credit packs)
 * - Launches native Google Play purchase sheets with base-plan / free-trial offer tokens
 * - Supports subscription upgrades/downgrades via SubscriptionUpdateParams (WITH_TIME_PRORATION)
 * - Binds obfuscatedAccountId (SHA-256 Firebase UID) for fraud prevention & account attribution
 * - Acknowledges subscriptions and non-consumable one-time unlocks promptly (within 3-day SLA)
 * - Consumes repeatable credit packs cleanly via consumeAsync
 * - Auto-syncs pending & restored purchases in onResume() and recovers from ITEM_ALREADY_OWNED
 */
public class PlayBillingManager implements PurchasesUpdatedListener {

    public interface BillingEventEmitter {
        void emitEvent(String eventJson);
    }

    private static final List<String> SUBSCRIPTION_PRODUCT_IDS = Arrays.asList(
            "apexnova_starter_sub",
            "apexnova_plus_sub",
            "apexnova_pro_sub",
            "apexnova_ultra_sub",
            "apexnova_sovereign_sub",
            "apexnova_founder_annual"
    );

    private static final List<String> INAPP_PRODUCT_IDS = Arrays.asList(
            "apexnova_studio_pro_unlock",
            "apexnova_pass_7d",
            "apexnova_credits_pack"
    );

    private static final Set<String> CONSUMABLE_PRODUCT_IDS = new HashSet<>(
            Collections.singletonList("apexnova_credits_pack")
    );

    private static final class PendingPurchaseRequest {
        final WeakReference<Activity> activityRef;
        final String productId;
        final String billingCycle;
        final String obfuscatedAccountId;

        PendingPurchaseRequest(Activity activity, String productId, @Nullable String billingCycle, @Nullable String obfuscatedAccountId) {
            this.activityRef = new WeakReference<>(activity);
            this.productId = productId;
            this.billingCycle = billingCycle;
            this.obfuscatedAccountId = obfuscatedAccountId;
        }
    }

    private final Context appContext;
    private final BillingEventEmitter emitter;
    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    private final Map<String, ProductDetails> productCache = new ConcurrentHashMap<>();
    private final Map<String, JSONArray> cachedCatalogByType = new ConcurrentHashMap<>();

    private BillingClient billingClient;
    private boolean isConnected = false;
    private boolean isConnecting = false;
    private int reconnectAttempts = 0;

    @Nullable
    private PendingPurchaseRequest pendingPurchaseRequest = null;

    @Nullable
    private volatile String activeSubscriptionToken = null;
    @Nullable
    private volatile String activeSubscriptionProductId = null;

    public PlayBillingManager(@NonNull Context context, @NonNull BillingEventEmitter emitter) {
        this.appContext = context.getApplicationContext();
        this.emitter = emitter;
        initBillingClient();
    }

    private void initBillingClient() {
        PendingPurchasesParams pendingParams = PendingPurchasesParams.newBuilder()
                .enableOneTimeProducts()
                .enablePrepaidPlans()
                .build();

        billingClient = BillingClient.newBuilder(appContext)
                .setListener(this)
                .enablePendingPurchases(pendingParams)
                .build();

        startConnection();
    }

    public boolean isReady() {
        return billingClient != null && billingClient.isReady() && isConnected;
    }

    public void onResume() {
        if (!isReady()) {
            startConnection();
        } else {
            // Re-query active purchases to catch pending/external/ask-to-buy approvals
            restorePurchases(false);
        }
    }

    public void startConnection() {
        if (billingClient == null || billingClient.isReady() || isConnecting) return;
        isConnecting = true;
        billingClient.startConnection(new BillingClientStateListener() {
            @Override
            public void onBillingSetupFinished(@NonNull BillingResult billingResult) {
                isConnecting = false;
                if (billingResult.getResponseCode() == BillingClient.BillingResponseCode.OK) {
                    isConnected = true;
                    reconnectAttempts = 0;
                    queryAllProducts();
                    restorePurchases(false);

                    PendingPurchaseRequest pending = pendingPurchaseRequest;
                    pendingPurchaseRequest = null;
                    if (pending != null) {
                        Activity act = pending.activityRef.get();
                        if (act != null && !act.isFinishing()) {
                            mainHandler.post(() -> launchPurchase(
                                    act,
                                    pending.productId,
                                    pending.billingCycle,
                                    pending.obfuscatedAccountId
                            ));
                        }
                    }
                } else {
                    isConnected = false;
                    pendingPurchaseRequest = null;
                    emitSimpleEvent("billing_unavailable", billingResult.getDebugMessage());
                }
            }

            @Override
            public void onBillingServiceDisconnected() {
                isConnecting = false;
                isConnected = false;
                scheduleReconnect();
            }
        });
    }

    private void scheduleReconnect() {
        if (reconnectAttempts >= 4) return;
        reconnectAttempts++;
        long delayMs = (long) Math.min(12000, 1000 * Math.pow(2, reconnectAttempts));
        mainHandler.postDelayed(this::startConnection, delayMs);
    }

    public void queryAllProducts() {
        // Immediately replay any already-cached Play Store prices so the WebView updates with zero delay
        emitCachedCatalogSnapshot();
        if (!isReady()) {
            startConnection();
            return;
        }
        queryProductsByType(SUBSCRIPTION_PRODUCT_IDS, BillingClient.ProductType.SUBS);
        queryProductsByType(INAPP_PRODUCT_IDS, BillingClient.ProductType.INAPP);
    }

    @NonNull
    public String getCachedCatalogJson() {
        JSONArray combined = new JSONArray();
        for (JSONArray arr : cachedCatalogByType.values()) {
            for (int i = 0; i < arr.length(); i++) {
                Object item = arr.opt(i);
                if (item != null) combined.put(item);
            }
        }
        return combined.toString();
    }

    private void emitCachedCatalogSnapshot() {
        for (Map.Entry<String, JSONArray> entry : cachedCatalogByType.entrySet()) {
            if (entry.getValue() != null && entry.getValue().length() > 0) {
                emitCatalogPayload(entry.getKey(), entry.getValue());
            }
        }
    }

    private void emitCatalogPayload(String productType, JSONArray catalogJson) {
        try {
            JSONObject payload = new JSONObject();
            payload.put("type", "catalog_loaded");
            payload.put("productType", productType);
            payload.put("products", catalogJson);
            emitter.emitEvent(payload.toString());
        } catch (Exception ignored) {
            // Ignore JSON emit errors
        }
    }

    private JSONObject serializeProductDetails(@NonNull ProductDetails details) throws Exception {
        JSONObject item = new JSONObject();
        item.put("productId", details.getProductId());
        item.put("productType", details.getProductType());
        item.put("title", details.getTitle());
        item.put("description", details.getDescription());
        item.put("consumable", CONSUMABLE_PRODUCT_IDS.contains(details.getProductId()));

        if (BillingClient.ProductType.SUBS.equals(details.getProductType())
                && details.getSubscriptionOfferDetails() != null) {
            JSONArray offers = new JSONArray();
            for (ProductDetails.SubscriptionOfferDetails offer : details.getSubscriptionOfferDetails()) {
                JSONObject o = new JSONObject();
                o.put("basePlanId", offer.getBasePlanId());
                o.put("offerId", offer.getOfferId() != null ? offer.getOfferId() : "");
                o.put("offerToken", offer.getOfferToken());
                List<ProductDetails.PricingPhase> phases = offer.getPricingPhases().getPricingPhaseList();
                if (!phases.isEmpty()) {
                    ProductDetails.PricingPhase firstPhase = phases.get(0);
                    ProductDetails.PricingPhase lastPhase = phases.get(phases.size() - 1);
                    o.put("formattedPrice", lastPhase.getFormattedPrice());
                    o.put("currencyCode", lastPhase.getPriceCurrencyCode());
                    o.put("billingPeriod", lastPhase.getBillingPeriod());
                    if (firstPhase.getPriceAmountMicros() == 0 && phases.size() > 1) {
                        o.put("hasFreeTrial", true);
                        o.put("trialPeriod", firstPhase.getBillingPeriod());
                    }
                }
                offers.put(o);
            }
            item.put("offers", offers);
        } else if (details.getOneTimePurchaseOfferDetails() != null) {
            item.put("formattedPrice", details.getOneTimePurchaseOfferDetails().getFormattedPrice());
            item.put("currencyCode", details.getOneTimePurchaseOfferDetails().getPriceCurrencyCode());
        }
        return item;
    }

    private void queryProductsByType(List<String> ids, String productType) {
        List<QueryProductDetailsParams.Product> productList = new ArrayList<>();
        for (String id : ids) {
            productList.add(QueryProductDetailsParams.Product.newBuilder()
                    .setProductId(id)
                    .setProductType(productType)
                    .build());
        }

        QueryProductDetailsParams params = QueryProductDetailsParams.newBuilder()
                .setProductList(productList)
                .build();

        billingClient.queryProductDetailsAsync(params, (billingResult, productDetailsList) -> {
            if (billingResult.getResponseCode() != BillingClient.BillingResponseCode.OK || productDetailsList == null) {
                return;
            }
            JSONArray catalogJson = new JSONArray();
            for (ProductDetails details : productDetailsList) {
                productCache.put(details.getProductId(), details);
                try {
                    catalogJson.put(serializeProductDetails(details));
                } catch (Exception ignored) {
                    // Skip malformed item safely
                }
            }
            cachedCatalogByType.put(productType, catalogJson);
            emitCatalogPayload(productType, catalogJson);
        });
    }

    public void launchPurchase(@NonNull Activity activity, @NonNull String productId, @Nullable String billingCycle) {
        launchPurchase(activity, productId, billingCycle, null);
    }

    public void launchPurchase(
            @NonNull Activity activity,
            @NonNull String productId,
            @Nullable String billingCycle,
            @Nullable String obfuscatedAccountId
    ) {
        if (!isReady()) {
            pendingPurchaseRequest = new PendingPurchaseRequest(activity, productId, billingCycle, obfuscatedAccountId);
            startConnection();
            emitSimpleEvent("purchase_connecting", "Connecting to Google Play Billing…");
            return;
        }

        ProductDetails details = productCache.get(productId);
        if (details != null) {
            launchBillingFlowWithDetails(activity, details, billingCycle, obfuscatedAccountId);
            return;
        }

        // On-demand fetch of the requested SKU before launching Google Play sheet
        String inferredType = INAPP_PRODUCT_IDS.contains(productId)
                ? BillingClient.ProductType.INAPP
                : BillingClient.ProductType.SUBS;
        QueryProductDetailsParams singleParams = QueryProductDetailsParams.newBuilder()
                .setProductList(Collections.singletonList(
                        QueryProductDetailsParams.Product.newBuilder()
                                .setProductId(productId)
                                .setProductType(inferredType)
                                .build()
                ))
                .build();

        billingClient.queryProductDetailsAsync(singleParams, (result, list) -> {
            if (result.getResponseCode() == BillingClient.BillingResponseCode.OK
                    && list != null
                    && !list.isEmpty()) {
                ProductDetails fetched = list.get(0);
                productCache.put(fetched.getProductId(), fetched);
                mainHandler.post(() -> {
                    if (!activity.isFinishing()) {
                        launchBillingFlowWithDetails(activity, fetched, billingCycle, obfuscatedAccountId);
                    }
                });
            } else {
                emitSimpleEvent(
                        "purchase_error",
                        "Product \"" + productId + "\" is not active yet in Google Play Console. Publish this SKU under Monetize -> Products / Subscriptions."
                );
            }
        });
    }

    private void launchBillingFlowWithDetails(
            @NonNull Activity activity,
            @NonNull ProductDetails details,
            @Nullable String billingCycle,
            @Nullable String obfuscatedAccountId
    ) {
        BillingFlowParams.ProductDetailsParams.Builder productParamsBuilder =
                BillingFlowParams.ProductDetailsParams.newBuilder().setProductDetails(details);

        boolean isSub = BillingClient.ProductType.SUBS.equals(details.getProductType());
        if (isSub) {
            String selectedOfferToken = pickOfferToken(details, billingCycle);
            if (selectedOfferToken == null || selectedOfferToken.isEmpty()) {
                emitSimpleEvent("purchase_error", "No active subscription offer found on Google Play for " + details.getProductId());
                return;
            }
            productParamsBuilder.setOfferToken(selectedOfferToken);
        }

        BillingFlowParams.Builder flowBuilder = BillingFlowParams.newBuilder()
                .setProductDetailsParamsList(Collections.singletonList(productParamsBuilder.build()));

        // Bind a hashed obfuscated account ID (no raw PII) for Google Play fraud protection & account reconciliation
        String hashedAccount = hashAccountId(obfuscatedAccountId);
        if (hashedAccount != null) {
            flowBuilder.setObfuscatedAccountId(hashedAccount);
        }

        // Seamless subscription upgrade/downgrade when user already holds a different active subscription
        if (isSub
                && activeSubscriptionToken != null
                && !activeSubscriptionToken.isEmpty()
                && activeSubscriptionProductId != null
                && !activeSubscriptionProductId.equals(details.getProductId())) {
            BillingFlowParams.SubscriptionUpdateParams updateParams =
                    BillingFlowParams.SubscriptionUpdateParams.newBuilder()
                            .setOldPurchaseToken(activeSubscriptionToken)
                            .setSubscriptionReplacementMode(
                                    BillingFlowParams.SubscriptionUpdateParams.ReplacementMode.WITH_TIME_PRORATION
                            )
                            .build();
            flowBuilder.setSubscriptionUpdateParams(updateParams);
        }

        BillingResult launchResult = billingClient.launchBillingFlow(activity, flowBuilder.build());
        int responseCode = launchResult.getResponseCode();
        if (responseCode == BillingClient.BillingResponseCode.ITEM_ALREADY_OWNED) {
            restorePurchases(true);
            emitSimpleEvent("restore_complete", "You already own this item on Google Play — syncing your unlock now.");
        } else if (responseCode != BillingClient.BillingResponseCode.OK) {
            emitSimpleEvent("purchase_error", "Unable to open Google Play checkout: " + launchResult.getDebugMessage());
        }
    }

    @Nullable
    private String hashAccountId(@Nullable String rawUid) {
        if (rawUid == null || rawUid.trim().isEmpty()) return null;
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            byte[] digest = md.digest(("apexnova:" + rawUid.trim()).getBytes(StandardCharsets.UTF_8));
            StringBuilder hex = new StringBuilder(64);
            for (byte b : digest) {
                hex.append(String.format("%02x", b));
            }
            // Google Play allows max 64 characters for obfuscatedAccountId
            return hex.substring(0, Math.min(64, hex.length()));
        } catch (Exception e) {
            return null;
        }
    }

    @Nullable
    private String pickOfferToken(ProductDetails details, @Nullable String billingCycle) {
        List<ProductDetails.SubscriptionOfferDetails> offers = details.getSubscriptionOfferDetails();
        if (offers == null || offers.isEmpty()) return null;

        String target = billingCycle != null ? billingCycle.toLowerCase() : "monthly";
        // Prefer offers matching base plan cycle (e.g. yearly / annual / monthly) with free-trial offerId first
        String fallbackMatch = null;
        for (ProductDetails.SubscriptionOfferDetails offer : offers) {
            String basePlan = offer.getBasePlanId() != null ? offer.getBasePlanId().toLowerCase() : "";
            boolean matchesCycle = ("yearly".equals(target) && (basePlan.contains("year") || basePlan.contains("annual")))
                    || ("monthly".equals(target) && basePlan.contains("month"));
            if (matchesCycle) {
                if (offer.getOfferId() != null && !offer.getOfferId().isEmpty()) {
                    return offer.getOfferToken();
                }
                if (fallbackMatch == null) {
                    fallbackMatch = offer.getOfferToken();
                }
            }
        }
        return fallbackMatch != null ? fallbackMatch : offers.get(0).getOfferToken();
    }

    @Override
    public void onPurchasesUpdated(@NonNull BillingResult billingResult, @Nullable List<Purchase> purchases) {
        int code = billingResult.getResponseCode();
        if (code == BillingClient.BillingResponseCode.OK && purchases != null) {
            for (Purchase purchase : purchases) {
                handlePurchase(purchase, false);
            }
        } else if (code == BillingClient.BillingResponseCode.USER_CANCELED) {
            emitSimpleEvent("purchase_cancelled", "Google Play checkout was cancelled.");
        } else if (code == BillingClient.BillingResponseCode.ITEM_ALREADY_OWNED) {
            restorePurchases(true);
            emitSimpleEvent("restore_complete", "You already own this item on Google Play — restoring your entitlement.");
        } else if (code == BillingClient.BillingResponseCode.SERVICE_DISCONNECTED) {
            isConnected = false;
            startConnection();
            emitSimpleEvent("purchase_error", "Reconnecting to Google Play Billing. Please tap Buy again.");
        } else {
            emitSimpleEvent("purchase_error", "Google Play Billing error (" + code + "): " + billingResult.getDebugMessage());
        }
    }

    private void handlePurchase(@NonNull Purchase purchase, boolean isRestore) {
        if (purchase.getPurchaseState() == Purchase.PurchaseState.PENDING) {
            emitSimpleEvent("purchase_pending", "Your Google Play payment is pending confirmation. Your unlock will activate automatically once Play confirms.");
            return;
        }
        if (purchase.getPurchaseState() != Purchase.PurchaseState.PURCHASED) {
            return;
        }

        List<String> products = purchase.getProducts();
        String primaryProductId = products.isEmpty() ? "" : products.get(0);
        boolean isConsumable = CONSUMABLE_PRODUCT_IDS.contains(primaryProductId);
        String purchaseType = INAPP_PRODUCT_IDS.contains(primaryProductId) ? "inapp" : "subs";

        if ("subs".equals(purchaseType)) {
            activeSubscriptionToken = purchase.getPurchaseToken();
            activeSubscriptionProductId = primaryProductId;
        }

        // Emit purchase payload to web app for authenticated server-side verification via /api/play/billing/verify
        try {
            JSONObject payload = new JSONObject();
            payload.put("type", isRestore ? "purchase_restored" : "purchase_completed");
            payload.put("productId", primaryProductId);
            payload.put("purchaseType", purchaseType);
            payload.put("purchaseToken", purchase.getPurchaseToken());
            payload.put("orderId", purchase.getOrderId() != null ? purchase.getOrderId() : "");
            payload.put("purchaseTime", purchase.getPurchaseTime());
            payload.put("acknowledged", purchase.isAcknowledged());
            payload.put("autoRenewing", purchase.isAutoRenewing());
            emitter.emitEvent(payload.toString());
        } catch (Exception ignored) {
            // Ignore JSON build error
        }

        if (isConsumable) {
            ConsumeParams consumeParams = ConsumeParams.newBuilder()
                    .setPurchaseToken(purchase.getPurchaseToken())
                    .build();
            billingClient.consumeAsync(consumeParams, (result, token) -> {
                if (result.getResponseCode() == BillingClient.BillingResponseCode.OK) {
                    emitProductLifecycleEvent("purchase_consumed", primaryProductId, purchase.getOrderId());
                }
            });
        } else if (!purchase.isAcknowledged()) {
            AcknowledgePurchaseParams ackParams = AcknowledgePurchaseParams.newBuilder()
                    .setPurchaseToken(purchase.getPurchaseToken())
                    .build();
            billingClient.acknowledgePurchase(ackParams, result -> {
                if (result.getResponseCode() == BillingClient.BillingResponseCode.OK) {
                    emitProductLifecycleEvent("purchase_acknowledged", primaryProductId, purchase.getOrderId());
                }
            });
        }
    }

    private void emitProductLifecycleEvent(String type, String productId, @Nullable String orderId) {
        try {
            JSONObject obj = new JSONObject();
            obj.put("type", type);
            obj.put("productId", productId);
            obj.put("orderId", orderId != null ? orderId : "");
            emitter.emitEvent(obj.toString());
        } catch (Exception ignored) {
            // Ignore JSON build error
        }
    }

    public void restorePurchases(boolean notifyIfEmpty) {
        if (!isReady()) {
            startConnection();
            if (notifyIfEmpty) {
                emitSimpleEvent("restore_complete", "Connected to Google Play. Tap Restore again if needed.");
            }
            return;
        }

        final int[] foundCount = {0};

        billingClient.queryPurchasesAsync(
                QueryPurchasesParams.newBuilder().setProductType(BillingClient.ProductType.SUBS).build(),
                (subsResult, subsPurchases) -> {
                    if (subsResult.getResponseCode() == BillingClient.BillingResponseCode.OK && subsPurchases != null) {
                        if (subsPurchases.isEmpty()) {
                            activeSubscriptionToken = null;
                            activeSubscriptionProductId = null;
                        }
                        for (Purchase p : subsPurchases) {
                            foundCount[0]++;
                            handlePurchase(p, true);
                        }
                    }

                    billingClient.queryPurchasesAsync(
                            QueryPurchasesParams.newBuilder().setProductType(BillingClient.ProductType.INAPP).build(),
                            (inappResult, inappPurchases) -> {
                                if (inappResult.getResponseCode() == BillingClient.BillingResponseCode.OK && inappPurchases != null) {
                                    for (Purchase p : inappPurchases) {
                                        foundCount[0]++;
                                        handlePurchase(p, true);
                                    }
                                }
                                if (notifyIfEmpty) {
                                    emitSimpleEvent(
                                            "restore_complete",
                                            foundCount[0] > 0
                                                    ? "Restored " + foundCount[0] + " active Google Play purchase(s)."
                                                    : "No active Google Play purchases found on this Google account."
                                    );
                                }
                            }
                    );
                }
        );
    }

    public void openManageSubscriptions(@NonNull Activity activity) {
        Uri uri = Uri.parse("https://play.google.com/store/account/subscriptions?package=" + activity.getPackageName());
        Intent intent = new Intent(Intent.ACTION_VIEW, uri);
        try {
            activity.startActivity(intent);
        } catch (Exception ignored) {
            // Ignore if Play Store app is unavailable
        }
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

    public void destroy() {
        pendingPurchaseRequest = null;
        if (billingClient != null) {
            billingClient.endConnection();
            billingClient = null;
            isConnected = false;
            isConnecting = false;
        }
    }
}
