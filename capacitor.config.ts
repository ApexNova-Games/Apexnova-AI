// Capacitor-compatible configuration for ApexNova AI Android & iOS builds
// Application ID: ai.apexnova.app | Target Android 16 (API 36)
const config = {
  appId: 'ai.apexnova.app',
  appName: 'ApexNova AI',
  webDir: 'dist',
  bundledWebRuntime: false,
  server: {
    androidScheme: 'https',
    cleartext: false,
    // Point to your live HTTPS production backend for streaming AI APIs & Firebase Auth
    url: process.env.APEXNOVA_PROD_URL || 'https://ais-pre-gbz5pxxxfoln6xgvcwqecq-459748518784.asia-northeast1.run.app',
    allowNavigation: [
      'ais-pre-gbz5pxxxfoln6xgvcwqecq-459748518784.asia-northeast1.run.app',
      '*.firebaseapp.com',
      'accounts.google.com',
    ],
  },
  android: {
    backgroundColor: '#060913',
    allowMixedContent: false,
    captureInput: true,
    webContentsDebuggingEnabled: false,
  },
  ios: {
    scheme: 'ApexNova AI',
    backgroundColor: '#060913',
    contentInset: 'automatic',
    allowsLinkPreview: false,
    scrollEnabled: true,
    limitsNavigationsToAppBoundDomains: false,
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 1200,
      launchAutoHide: true,
      backgroundColor: '#060913',
      androidScaleType: 'CENTER_CROP',
      splashFullScreen: true,
      splashImmersive: false,
    },
  },
};

export default config;
