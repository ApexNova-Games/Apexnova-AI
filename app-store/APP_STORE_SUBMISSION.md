# APEXNOVA AI — Apple App Store (iOS) Submission Guide

## App Identifiers & Metadata
- **App Name**: APEXNOVA AI — Intelligence Beyond Limits
- **Bundle ID**: `ai.apexnova.app`
- **Primary Category**: Productivity
- **Secondary Category**: Utilities / Education
- **Minimum iOS Deployment Target**: iOS 15.0+
- **Privacy Policy URL**: `https://<your-live-domain>/privacy`
- **Support / Account Deletion URL**: `https://<your-live-domain>/delete-account`

## Required `Info.plist` Usage Descriptions
Add these keys inside `ios/App/App/Info.plist` after running `bash scripts/build-ios-release.sh` on macOS:

```xml
<key>NSMicrophoneUsageDescription</key>
<string>APEXNOVA AI uses your microphone for real-time voice conversations and voice-to-text prompts.</string>
<key>NSCameraUsageDescription</key>
<string>APEXNOVA AI uses your camera so you can capture photos and documents for AI analysis.</string>
<key>NSPhotoLibraryUsageDescription</key>
<string>APEXNOVA AI accesses your photo library when you choose images to attach to a conversation or Creative Lab project.</string>
<key>NSPhotoLibraryAddUsageDescription</key>
<string>APEXNOVA AI saves generated artwork, charts, and exported files to your photo library when you tap Save.</string>
```

## Sign in with Apple & Account Deletion Compliance
- **Account Deletion (Guideline 5.1.1(v))**: Already built into the app under **Settings → Account & Data Deletion** and hosted at `/delete-account`.
- **Sign in with Apple (Guideline 4.8)**: If you keep Google Sign-In enabled in the iOS binary, enable the **Sign in with Apple** capability in Xcode + Firebase Auth so App Review approves third-party social login without rejection.
- **In-App Purchases (Guideline 3.1.1)**: Digital subscriptions/unlocks on iOS must use Apple StoreKit (or keep the iOS build 100% free with no external payment links). Configure matching product IDs in App Store Connect if selling subscriptions on iOS.

## App Privacy Nutrition Labels
- **Contact Info**: Email Address, Name (linked to user identity, used for Account Authentication & App Functionality; NOT used for tracking).
- **User Content**: Prompts, messages, and uploaded files (used for App Functionality; NOT sold or used for cross-app tracking).
- **Diagnostics**: Anonymous performance/crash metrics (not linked to identity).
- **Tracking**: None (no IDFA / ATT tracking prompt required).

## Build & Upload Steps (macOS + Xcode 16+)
1. Deploy your live backend server (see `PUBLISH_EVERYWHERE.md`).
2. Run:
   ```bash
   APEXNOVA_PROD_URL="https://<your-live-domain>" bash scripts/build-ios-release.sh
   npx cap open ios
   ```
3. In Xcode, set your **Development Team**, confirm Bundle ID `ai.apexnova.app`, add the `Info.plist` descriptions above, and confirm `ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-1024.png` (1024×1024 opaque RGB Neon Robot icon, zero alpha) is assigned to `AppIcon`.
4. Choose **Product → Archive → Distribute App → App Store Connect** and submit via TestFlight / App Review.
