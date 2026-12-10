import type { CapacitorConfig } from '@capacitor/cli';

/**
 * Glaura mobile shell.
 *
 * The web app uses Next.js route handlers and the Firebase Admin SDK, so it
 * cannot be statically exported. The native app therefore loads the deployed
 * Glaura site (server.url) and keeps a small bundled offline page as fallback.
 *
 * Build-time overrides (used by GitHub Actions and the admin panel):
 *   CAPACITOR_SERVER_URL  – deployed site URL, e.g. https://glaura.eu
 *   CAPACITOR_APP_ID      – bundle identifier, e.g. com.glaura.app
 *   CAPACITOR_APP_NAME    – display name, e.g. Glaura
 *   CAPACITOR_DEBUG       – "true" enables WebView inspection in debug builds
 */
const appId = process.env.CAPACITOR_APP_ID || 'com.glaura.app';
const appName = process.env.CAPACITOR_APP_NAME || 'Glaura';
const serverUrl = process.env.CAPACITOR_SERVER_URL || 'https://glaura.eu';

let serverHostname = '';
try {
  serverHostname = new URL(serverUrl).hostname;
} catch {
  serverHostname = '';
}

const allowNavigation = Array.from(
  new Set([
    'glaura.eu',
    '*.glaura.eu',
    '*.firebaseapp.com',
    '*.googleapis.com',
    'accounts.google.com',
    '*.paypal.com',
    '*.stripe.com',
    'checkout.stripe.com',
    '*.revolut.com',
    '*.mapbox.com',
    '*.ibb.co',
    ...(serverHostname ? [serverHostname] : []),
  ])
);

const config: CapacitorConfig = {
  appId,
  appName,
  webDir: 'mobile/www',
  backgroundColor: '#0F0A1F',
  server: {
    url: serverUrl,
    cleartext: serverUrl.startsWith('http://'),
    androidScheme: 'https',
    iosScheme: 'capacitor',
    // Keep checkout / auth / map redirects inside the WebView.
    allowNavigation,
    // Local page shown by the native WebView when the remote site is offline.
    errorPath: 'index.html',
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 1500,
      launchAutoHide: true,
      backgroundColor: '#0F0A1F',
      androidSplashResourceName: 'splash',
      androidScaleType: 'CENTER_CROP',
      showSpinner: false,
      splashFullScreen: true,
      splashImmersive: false,
    },
    StatusBar: {
      style: 'DARK',
      backgroundColor: '#0F0A1F',
      overlaysWebView: false,
    },
    Keyboard: {
      resize: 'body',
      style: 'DARK',
      resizeOnFullScreen: true,
    },
  },
  android: {
    allowMixedContent: false,
    captureInput: true,
    webContentsDebuggingEnabled: process.env.CAPACITOR_DEBUG === 'true',
  },
  ios: {
    contentInset: 'always',
    limitsNavigationsToAppBoundDomains: false,
    scheme: 'Glaura',
  },
};

export default config;
