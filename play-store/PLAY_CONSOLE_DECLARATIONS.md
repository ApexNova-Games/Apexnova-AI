# Google Play Console Declarations & Compliance Guide — APEXNOVA AI

This checklist maps every required Google Play Console declaration to live, verified endpoints and native Android 16 (API 36) configurations in this repository.

---

## 1. Android 16 (API 36) Technical Policy Verification
| Policy Requirement (2026) | Implementation in Repository | Status |
|---|---|---|
| Target SDK 36 (Android 16) | `/android/app/build.gradle` (`compileSdk 36`, `targetSdk 36`) | Implemented |
| Edge-to-Edge WindowInsets | `/android/app/src/main/java/ai/apexnova/app/MainActivity.java` (`EdgeToEdge.enable(this)` + `WindowInsetsCompat`) | Implemented |
| Predictive Back Gestures | `AndroidManifest.xml` (`android:enableOnBackInvokedCallback="true"`) + `OnBackPressedCallback` -> `window.__apexHandleAndroidBack()` | Implemented |
| 16 KB Memory Page Size Alignment | `/android/app/build.gradle` (`packaging { jniLibs { useLegacyPackaging = false } }`) | Implemented |
| Large-Screen & Foldable Support | `AndroidManifest.xml` (`android:resizeableActivity="true"`, optional touchscreen/mic features) | Implemented |
| Android 12+ SplashScreen API | `styles.xml` (`Theme.ApexNova.Splash`) + `SplashScreen.installSplashScreen(this)` | Implemented |
| HTTPS-Only Network Security | `/android/app/src/main/res/xml/network_security_config.xml` (`cleartextTrafficPermitted="false"`) | Implemented |
| Signed Android App Bundle (`.aab`) | `/scripts/build-android-release.sh` + gitignored `android/keystore.properties` | Requires local JDK 17 + Android SDK 36 + owner keystore |

---

## 2. Mandatory Public URLs (Live in `server.ts`)
Replace `<PRODUCTION_ORIGIN>` with your deployed HTTPS origin (currently `https://ais-pre-gbz5pxxxfoln6xgvcwqecq-459748518784.asia-northeast1.run.app` or your custom HTTPS domain):
- **Privacy Policy URL**: `<PRODUCTION_ORIGIN>/privacy`
- **Account & Data Deletion URL**: `<PRODUCTION_ORIGIN>/delete-account`
- **Digital Asset Links URL**: `<PRODUCTION_ORIGIN>/.well-known/assetlinks.json`
- **Web App Manifest URL**: `<PRODUCTION_ORIGIN>/manifest.webmanifest`

> **Action Required After First Play Console Upload**:
> Copy your **Play App Signing SHA-256 certificate fingerprint** from *Google Play Console → Setup → App integrity* and paste it into `/public/.well-known/assetlinks.json` (replacing `REPLACE_WITH_YOUR_PLAY_APP_SIGNING_SHA256_FINGERPRINT`) so Android App Links verify automatically.

---

## 3. Data Safety Form Answers (Exact Mapping)
- **Does your app collect or share any required user data types?** **Yes** (only when user signs in or submits prompts).
- **Is all user data encrypted in transit?** **Yes** (strict HTTPS / TLS enforced via `network_security_config.xml`).
- **Do you provide a way for users to request data deletion?** **Yes** — instant in-app wipe (*Profile → Play Store & Privacy → Delete Account & Data*) AND public web URL `/delete-account`.
- **Data Types Collected**:
  1. **Personal info (Name, Email address, User IDs)**: *Optional* — collected only when signing in via Firebase Auth to sync workspaces across devices. Not shared with third parties; not used for advertising.
  2. **Messages / Prompts & Files uploaded by user**: Processed securely via server-side API routes (`/api/ai/*`) to generate requested AI outputs. Never sold or used for third-party ad profiling.
  3. **Audio (Voice/Sound recordings)**: *Optional* — captured only when the user explicitly taps Voice Mode or Microphone Dictation.
  4. **On-device analytics (Discover personalization)**: Stored strictly in local device storage (`localStorage`), opt-outable anytime in *Profile*, never transmitted to third-party analytics or ad networks.
- **Advertising / Data Brokers**: **None**. Zero third-party ad SDKs.

---

## 4. AI-Generated Content Policy Declaration
Google Play requires apps offering generative AI features to include in-app reporting/flagging and safety protections:
- **In-App Flagging**: Every AI response in APEXNOVA AI includes a 1-tap **Report / Flag** control beneath the message, allowing users to report inaccurate, offensive, harmful, or privacy-concerning outputs.
- **Prompt & Output Safeguards**: Server-side routes sanitize inputs, enforce HTTPS transport, strip API keys from client bundles, and surface clear uncertainty/source-verification notices.

---

## 5. Content Rating (IARC) & Target Audience
- **Recommended Target Audience**: **13+ (Teen / General Productivity)** — Do **NOT** select under-13 children's audience unless you add dedicated parental-consent gating and COPPA-specific child profiles.
- **IARC Questionnaire Notes**:
  - Category: Utility / Productivity / AI Assistant
  - Violence / Sexual Content / Gambling: None
  - User-Generated / AI-Generated Content with in-app reporting: Yes (report mechanism implemented)
  - Digital Purchases: Declare truthfully based on whether Play Billing subscriptions are enabled in your Play Store release build.

---

## 6. Permissions Declaration
Only minimal permissions are declared in `/android/app/src/main/AndroidManifest.xml`:
- `android.permission.INTERNET` — Required to connect to APEXNOVA AI backend endpoints.
- `android.permission.ACCESS_NETWORK_STATE` — Required to detect offline mode and switch smoothly to cached chat history.
- `android.permission.RECORD_AUDIO` — Optional runtime permission requested strictly when the user activates Conversational Voice Mode or voice dictation (`android.hardware.microphone` marked `required="false"`).

---

## 7. App Access Instructions for Google Play Reviewers
Provide this note in *Play Console → Policy → App content → App access*:
> "APEXNOVA AI can be explored immediately in Guest Mode without creating an account—tap 'Try as Guest' or open the home chat composer directly to test Genius Chat, FactCheck Research, Discover Hub, GameForge Studio, Creator Lab, and Command Center. Optional Google Sign-In is available via Firebase Authentication for cross-device workspace sync. Microphone access is optional and only prompted when tapping Voice Mode."

---

## 8. Google Play Billing Policy Reminder
If you offer paid digital subscriptions inside the Android app distributed via Google Play Store, Google Play's Payments Policy requires integrating the **Google Play Billing Library** for in-app digital subscription purchases on Android. Keep paid checkout disabled or routed exclusively through Google Play Billing in the Play Store track until Play Billing products are configured in Play Console.
