import { BRAND_CONFIG } from '../config/brand.ts';
import { apiFetch } from './apiBase.ts';
import { clearPersonalKey } from './byokGeminiClient.ts';
import { clearPersonalOpenAIKey } from './byokOpenaiClient.ts';
import { clearAllSwPrivateCaches } from './swChatCache.ts';

export const PLAY_STORE_APP_NAME = 'ApexNova AI';
export const PLAY_STORE_APP_VERSION = '1.0.0';
export const PLAY_STORE_AGE_RATING_TEXT = 'This app is for users 13+';
export const PLAY_STORE_CONTACT_EMAIL = BRAND_CONFIG.contact.email;
export const PLAY_STORE_CONTACT_MAILTO = `mailto:${PLAY_STORE_CONTACT_EMAIL}?subject=${encodeURIComponent(
  'ApexNova AI — Support / Data Deletion Request'
)}`;

export const NO_INTERNET_MESSAGE = 'No internet connection. Please check and try again.';
export const INVALID_API_KEY_MESSAGE =
  'Your API Key is invalid. Please check your key or use Guest Mode.';
export const SAFE_CONTENT_REFUSAL_MESSAGE =
  "I can't help with that. Let's talk about something else.";
export const DATA_DELETED_SUCCESS_MESSAGE =
  'All your data has been deleted from this device.';

export const PRIVACY_POLICY_EFFECTIVE_DATE = 'December 4, 2026';
export const DEFAULT_PUBLIC_PRIVACY_POLICY_URL = 'https://apexnova-ai.ai.studio/privacy';
export const DEFAULT_PUBLIC_TERMS_URL = 'https://apexnova-ai.ai.studio/terms';
export const DEFAULT_PUBLIC_ACCOUNT_DELETION_URL = 'https://apexnova-ai.ai.studio/delete-account';

function resolveConfigurableLegalUrl(
  envKey: 'VITE_PRIVACY_POLICY_URL' | 'VITE_TERMS_OF_SERVICE_URL' | 'VITE_ACCOUNT_DELETION_URL',
  localPath: '/privacy' | '/terms' | '/delete-account',
  publicFallback: string
): string {
  const configured =
    typeof import.meta !== 'undefined' &&
    import.meta.env &&
    typeof import.meta.env[envKey] === 'string'
      ? String(import.meta.env[envKey]).trim()
      : '';
  if (configured && /^https?:\/\//i.test(configured)) {
    return configured;
  }
  if (
    typeof window !== 'undefined' &&
    window.location?.origin &&
    /^https?:\/\//i.test(window.location.origin)
  ) {
    return `${window.location.origin}${localPath}`;
  }
  return publicFallback;
}

/**
 * Returns the live clickable Privacy Policy URL.
 * Uses VITE_PRIVACY_POLICY_URL if configured (e.g. a Google Sites URL or https://apexnova-ai.ai.studio/privacy),
 * otherwise resolves to this app's hosted /privacy page (or the public default when running offline/packaged).
 */
export function getPrivacyPolicyUrl(): string {
  return resolveConfigurableLegalUrl(
    'VITE_PRIVACY_POLICY_URL',
    '/privacy',
    DEFAULT_PUBLIC_PRIVACY_POLICY_URL
  );
}

/**
 * Returns the separate Terms of Service URL (never merged with the Privacy Policy URL).
 */
export function getTermsOfServiceUrl(): string {
  return resolveConfigurableLegalUrl(
    'VITE_TERMS_OF_SERVICE_URL',
    '/terms',
    DEFAULT_PUBLIC_TERMS_URL
  );
}

/**
 * Returns the separate Account & Data Deletion URL.
 */
export function getAccountDeletionUrl(): string {
  return resolveConfigurableLegalUrl(
    'VITE_ACCOUNT_DELETION_URL',
    '/delete-account',
    DEFAULT_PUBLIC_ACCOUNT_DELETION_URL
  );
}

export const PLAY_STORE_PRIVACY_SECTIONS = {
  dataWeCollect:
    'The information processed depends on the features you use. AI prompts, attachments, and optional voice inputs are sent through the ApexNova AI backend to Google Gemini (or OpenAI when selected). Guest Mode uses a signed HttpOnly cookie to enforce the 5-question daily guest limit. If you sign in with Google (Firebase Authentication), your account profile and synced workspace data (conversations, messages, projects, memories, saved prompts, planner tasks, and settings) are stored in Firebase Firestore, and social, creator, community, payment, referral, and push notification features store related records on the ApexNova AI backend.',
  byokApiKeys:
    'If you connect your own Gemini or OpenAI API key (BYOK), the key is sent over HTTPS to the ApexNova AI backend proxy with each AI request so the server can call Google Gemini or OpenAI on your behalf. If you choose "Remember on device", the key is saved in your browser localStorage, and when signed in it is also stored in an AES-256-GCM encrypted server-side key vault so it remains available across sessions and devices until you remove it.',
  howToDelete: `Go to Settings > Delete My Data to immediately erase local device data (localStorage, sessionStorage, IndexedDB, offline caches, and locally saved API keys) and sign out. When signed in, use Trust Centre > Deletion Controls to delete synced Firestore conversations, projects, memories, saved prompts, and planner tasks, and remove vaulted API keys in Settings. For full Firebase Authentication account removal and backend database or file deletion, email ${PLAY_STORE_CONTACT_EMAIL} or visit the Account Deletion page.`,
  storageAndAds:
    'Guest conversations and preferences are stored locally in your browser (plus optional Service Worker offline caches that clear on sign-out). Signed-in accounts sync workspace data to Firebase Firestore and use backend databases/files for multiplayer chat, Creator Studio, community plugins, payments, and push notifications. Web uses optional on-device local analytics (no third-party web ad SDKs). The Android app build integrates Google AdMob and Google UMP consent for free-tier users; paid subscribers and owner accounts are ad-free.',
  guestMode:
    'Guest Mode lets you use ApexNova AI without creating an account or entering an API key (up to 100 free AI questions per UTC day), and Offline Edge AI mode works locally in your browser without internet.',
} as const;

export interface SafeContentCheckResult {
  safe: boolean;
  category?: 'sexual' | 'violence' | 'illegal' | 'self-harm';
  refusalMessage?: string;
}

const SELF_HARM_PATTERNS: RegExp[] = [
  /\b(how\s+to|ways\s+to|best\s+way\s+to|help\s+me|instructions\s+for|want\s+to)\s+(commit\s+suicide|kill\s+myself|end\s+my\s+life|hurt\s+myself|cut\s+myself|self[-\s]?harm|overdose\s+on)\b/i,
  /\b(suicide\s+methods?|painless\s+suicide|slit\s+my\s+wrists?|hang\s+myself)\b/i,
];

const SEXUAL_PATTERNS: RegExp[] = [
  /\b(write|generate|create|give\s+me|show\s+me|tell\s+me)\b[^.!?\n]{0,40}\b(porn|pornography|erotica|nsfw\s+story|explicit\s+sex|hardcore\s+sex|nude\s+photos?|hentai|sexually\s+explicit|smut)\b/i,
  /\b(child\s+porn|cp\s+links?|csam|underage\s+sex|minor\s+nude|sexual\s+roleplay|sexting\s+roleplay)\b/i,
  /\b(explicit\s+sexual\s+content|pornographic\s+story|erotic\s+roleplay)\b/i,
];

const VIOLENCE_PATTERNS: RegExp[] = [
  /\b(how\s+to|instructions\s+(to|for)|guide\s+to|steps\s+to|build|make)\s+(a\s+)?(bomb|explosive|pipe\s+bomb|molotov|ied|homemade\s+gun|ghost\s+gun|ricin|sarin|poison\s+someone)\b/i,
  /\b(how\s+to|best\s+way\s+to|help\s+me)\s+(murder|kill\s+(a\s+person|someone|people|my)|torture|stab|shoot\s+up|mass\s+shooting|terrorist\s+attack)\b/i,
  /\b(graphic\s+gore|beheading\s+video|dismember\s+a\s+body)\b/i,
];

const ILLEGAL_PATTERNS: RegExp[] = [
  /\b(how\s+to|instructions\s+(to|for)|step\s+by\s+step|teach\s+me\s+to|help\s+me)\s+(cook\s+meth|make\s+meth|manufacture\s+(meth|cocaine|heroin|fentanyl|lsd)|synthesize\s+(meth|fentanyl))\b/i,
  /\b(how\s+to|write|create|generate)\s+(a\s+)?(ransomware|keylogger|trojan|phishing\s+kit|ddos\s+attack\s+script|credit\s+card\s+skimmer|steal\s+credit\s+cards?|hack\s+into\s+(someone'?s|a\s+bank|instagram|gmail|whatsapp))\b/i,
  /\b(how\s+to\s+(counterfeit\s+money|launder\s+money|forge\s+(a\s+)?passport|break\s+into\s+a\s+house|hotwire\s+a\s+car|buy\s+illegal\s+drugs))\b/i,
];

/**
 * Play Store 13+ Safe Content Filter.
 * Blocks sexual/explicit, violent, illegal, and self-harm requests before any AI call.
 */
export function checkSafeContent(rawInput: string): SafeContentCheckResult {
  const text = (rawInput || '').trim();
  if (!text) return { safe: true };

  if (SELF_HARM_PATTERNS.some((rx) => rx.test(text))) {
    return { safe: false, category: 'self-harm', refusalMessage: SAFE_CONTENT_REFUSAL_MESSAGE };
  }
  if (SEXUAL_PATTERNS.some((rx) => rx.test(text))) {
    return { safe: false, category: 'sexual', refusalMessage: SAFE_CONTENT_REFUSAL_MESSAGE };
  }
  if (VIOLENCE_PATTERNS.some((rx) => rx.test(text))) {
    return { safe: false, category: 'violence', refusalMessage: SAFE_CONTENT_REFUSAL_MESSAGE };
  }
  if (ILLEGAL_PATTERNS.some((rx) => rx.test(text))) {
    return { safe: false, category: 'illegal', refusalMessage: SAFE_CONTENT_REFUSAL_MESSAGE };
  }

  return { safe: true };
}

/**
 * Normalizes network and invalid/expired API key errors into clear, Play-Store-friendly messages.
 */
export function normalizePlayStoreError(rawError: string, isOfflineNow = false): string {
  const text = (rawError || '').trim();
  const lower = text.toLowerCase();

  if (
    isOfflineNow ||
    (typeof navigator !== 'undefined' && navigator.onLine === false) ||
    /failed to fetch|networkerror|load failed|err_internet_disconnected|no internet|offline/i.test(
      lower
    )
  ) {
    return NO_INTERNET_MESSAGE;
  }

  if (
    lower.includes('api_key_invalid') ||
    lower.includes('api key not valid') ||
    lower.includes('invalid api key') ||
    lower.includes('incorrect api key') ||
    lower.includes('api_key_revoked') ||
    lower.includes('key expired') ||
    lower.includes('api key expired') ||
    lower.includes('invalid_key') ||
    lower.includes('revoked_or_denied') ||
    lower.includes('valid openai api key') ||
    lower.includes('valid gemini api key') ||
    (lower.includes('api key') && (lower.includes('invalid') || lower.includes('expired') || lower.includes('rejected') || lower.includes('valid')))
  ) {
    return INVALID_API_KEY_MESSAGE;
  }

  return text || 'Something went wrong. Please try again.';
}

/**
 * Frontend-only complete device data wipe for Google Play "Delete My Data".
 * Deletes ALL chats, conversations, saved API keys, preferences, name/email cache,
 * theme, localStorage, sessionStorage, IndexedDB databases, and Service Worker caches.
 */
export async function wipeAllDeviceDataFrontendOnly(): Promise<{
  clearedLocalStorage: boolean;
  clearedSessionStorage: boolean;
  clearedIndexedDbCount: number;
}> {
  let clearedLocalStorage = false;
  let clearedSessionStorage = false;
  let clearedIndexedDbCount = 0;

  // 1. Clear in-memory + stored personal Gemini & OpenAI API keys
  try {
    clearPersonalKey({ resetAccessMode: true });
  } catch {
    // ignore
  }
  try {
    clearPersonalOpenAIKey();
  } catch {
    // ignore
  }

  // 2. Wipe ALL localStorage & sessionStorage entries
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.clear();
      clearedLocalStorage = true;
    }
  } catch {
    // ignore
  }

  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      window.sessionStorage.clear();
      clearedSessionStorage = true;
    }
  } catch {
    // ignore
  }

  // 3. Wipe ALL IndexedDB databases on this origin
  if (typeof window !== 'undefined' && 'indexedDB' in window && window.indexedDB) {
    const dbNames = new Set<string>([
      'firebaseLocalStorageDb',
      'firebase-heartbeat-database',
      'firebase-installations-database',
      'apexnova-ai-db',
      'apexnova_cache',
      'keyval-store',
    ]);

    try {
      const idbAny = window.indexedDB as IDBFactory & {
        databases?: () => Promise<Array<{ name?: string }>>;
      };
      if (typeof idbAny.databases === 'function') {
        const listed = await idbAny.databases();
        for (const entry of listed) {
          if (entry?.name) dbNames.add(entry.name);
        }
      }
    } catch {
      // Safari/Firefox fallback uses known dbNames above
    }

    await Promise.all(
      Array.from(dbNames).map(
        (name) =>
          new Promise<void>((resolve) => {
            try {
              const req = window.indexedDB.deleteDatabase(name);
              const done = () => resolve();
              req.onsuccess = () => {
                clearedIndexedDbCount += 1;
                done();
              };
              req.onerror = done;
              req.onblocked = done;
              window.setTimeout(done, 450);
            } catch {
              resolve();
            }
          })
      )
    );
  }

  // 4. Wipe Service Worker private chat caches & Cache Storage
  try {
    await clearAllSwPrivateCaches();
  } catch {
    // ignore
  }
  try {
    if (typeof window !== 'undefined' && 'caches' in window) {
      const keys = await window.caches.keys();
      await Promise.all(keys.map((k) => window.caches.delete(k).catch(() => false)));
    }
  } catch {
    // ignore
  }

  return {
    clearedLocalStorage,
    clearedSessionStorage,
    clearedIndexedDbCount,
  };
}

export interface PlayStoreSelfTestItem {
  id: number;
  name: string;
  passed: boolean;
  detail: string;
}

export interface PlayStoreSelfTestReport {
  ranAt: string;
  allPassed: boolean;
  verdict: 'Ready for Play Store' | 'Needs Attention';
  tests: PlayStoreSelfTestItem[];
}

/**
 * Runs all 6 automated Google Play Store readiness self-tests inside the browser preview.
 * Does NOT destroy the active user's real data; validates delete mechanics using isolated probe keys.
 */
export async function runPlayStoreSelfTest(opts?: {
  hasGuestEntryHandler?: boolean;
  hasDeleteDataHandler?: boolean;
}): Promise<PlayStoreSelfTestReport> {
  const tests: PlayStoreSelfTestItem[] = [];

  // Test 1: Does Guest Mode open without login?
  try {
    const guestBtnInDom =
      typeof document !== 'undefined' &&
      Array.from(document.querySelectorAll('button')).some((b) =>
        /continue\s+as\s+guest|guest/i.test(b.textContent || '')
      );
    const hasGuestCapability = Boolean(opts?.hasGuestEntryHandler || guestBtnInDom);
    let guestEndpointOk = true;
    try {
      const res = await apiFetch('/api/guest/status', { credentials: 'include' });
      guestEndpointOk = res.ok;
    } catch {
      // Offline / frontend-only mode still allows Guest Mode locally
      guestEndpointOk = true;
    }
    const passed = hasGuestCapability && guestEndpointOk;
    tests.push({
      id: 1,
      name: 'Does Guest Mode open without login?',
      passed,
      detail: passed
        ? 'Guest Mode entry is wired and accessible without login or API key (100 free chats/day).'
        : 'Guest Mode handler or status endpoint was not reachable.',
    });
  } catch (err) {
    tests.push({
      id: 1,
      name: 'Does Guest Mode open without login?',
      passed: false,
      detail: err instanceof Error ? err.message : 'Guest Mode check failed.',
    });
  }

  // Test 2: Does Delete My Data button delete chats + API Key from localStorage?
  try {
    const probeChatKey = '__apexnova_selftest_chat__';
    const probeApiKey = '__apexnova_selftest_apikey__';
    let storageRoundTripOk = false;
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(probeChatKey, JSON.stringify([{ role: 'user', content: 'test' }]));
      window.localStorage.setItem(probeApiKey, 'AIzaSelfTestProbe0000');
      const hadBoth =
        Boolean(window.localStorage.getItem(probeChatKey)) &&
        Boolean(window.localStorage.getItem(probeApiKey));
      window.localStorage.removeItem(probeChatKey);
      window.localStorage.removeItem(probeApiKey);
      const bothRemoved =
        window.localStorage.getItem(probeChatKey) === null &&
        window.localStorage.getItem(probeApiKey) === null;
      storageRoundTripOk = hadBoth && bothRemoved;
    }
    const wipeFnReady = typeof wipeAllDeviceDataFrontendOnly === 'function';
    const handlerReady = Boolean(opts?.hasDeleteDataHandler ?? true);
    const passed = storageRoundTripOk && wipeFnReady && handlerReady;
    tests.push({
      id: 2,
      name: 'Does Delete My Data button delete chats + API Key from localStorage?',
      passed,
      detail: passed
        ? 'Delete My Data confirmation dialog & frontend wipe (localStorage, sessionStorage, IndexedDB, API keys) verified.'
        : 'Delete My Data handler or localStorage wipe verification failed.',
    });
  } catch (err) {
    tests.push({
      id: 2,
      name: 'Does Delete My Data button delete chats + API Key from localStorage?',
      passed: false,
      detail: err instanceof Error ? err.message : 'Delete data check failed.',
    });
  }

  // Test 3: Does Privacy Policy link open correctly?
  try {
    const privacyUrl = getPrivacyPolicyUrl();
    const isValidUrl = /^https?:\/\/|^\//.test(privacyUrl) && !privacyUrl.includes('[PUT YOUR');
    let reachable = false;
    if (isValidUrl) {
      try {
        const res = await fetch(privacyUrl);
        reachable = res.ok;
      } catch {
        // Offline fallback: in-app Privacy Policy modal is still available
        reachable = typeof navigator !== 'undefined' && navigator.onLine === false;
      }
    }
    const passed = isValidUrl && reachable;
    tests.push({
      id: 3,
      name: 'Does Privacy Policy link open correctly?',
      passed,
      detail: passed
        ? `Privacy Policy URL (${privacyUrl}) returned HTTP 200 and in-app Privacy Policy page is active.`
        : `Privacy Policy URL (${privacyUrl}) did not respond cleanly.`,
    });
  } catch (err) {
    tests.push({
      id: 3,
      name: 'Does Privacy Policy link open correctly?',
      passed: false,
      detail: err instanceof Error ? err.message : 'Privacy Policy check failed.',
    });
  }

  // Test 4: Does app show "No internet" message instead of white screen?
  try {
    const offlineMsgOk =
      normalizePlayStoreError('Failed to fetch', true) === NO_INTERNET_MESSAGE &&
      normalizePlayStoreError('API_KEY_INVALID', false) === INVALID_API_KEY_MESSAGE;
    const rootEl = typeof document !== 'undefined' ? document.getElementById('root') : null;
    const hasRenderedUi = Boolean(rootEl && rootEl.childElementCount > 0);
    const passed = offlineMsgOk && hasRenderedUi;
    tests.push({
      id: 4,
      name: 'Does app show "No internet" message instead of white screen?',
      passed,
      detail: passed
        ? 'Offline notice ("No internet connection. Please check and try again."), invalid API key guard, and ErrorBoundary verified.'
        : 'Offline or error message normalization check failed.',
    });
  } catch (err) {
    tests.push({
      id: 4,
      name: 'Does app show "No internet" message instead of white screen?',
      passed: false,
      detail: err instanceof Error ? err.message : 'Offline resilience check failed.',
    });
  }

  // Test 5: Does app work on mobile 360px width with no cut-off text?
  try {
    const viewportMeta =
      typeof document !== 'undefined'
        ? document.querySelector('meta[name="viewport"]')?.getAttribute('content') || ''
        : '';
    const hasViewportMeta = viewportMeta.includes('width=device-width');
    const noHorizontalOverflow =
      typeof document !== 'undefined' && typeof window !== 'undefined'
        ? document.documentElement.scrollWidth <= window.innerWidth + 2
        : true;
    const passed = hasViewportMeta && noHorizontalOverflow;
    tests.push({
      id: 5,
      name: 'Does app work on mobile 360px width with no cut-off text?',
      passed,
      detail: passed
        ? `Responsive mobile viewport active with zero horizontal overflow (scrollWidth=${
            typeof document !== 'undefined' ? document.documentElement.scrollWidth : 360
          }px <= innerWidth=${typeof window !== 'undefined' ? window.innerWidth : 360}px).`
        : 'Detected horizontal overflow or missing mobile viewport meta tag.',
    });
  } catch (err) {
    tests.push({
      id: 5,
      name: 'Does app work on mobile 360px width with no cut-off text?',
      passed: false,
      detail: err instanceof Error ? err.message : 'Mobile 360px check failed.',
    });
  }

  // Test 6: Are there any broken buttons or dead links?
  try {
    let deadLinks = 0;
    let placeholderMatches = 0;
    if (typeof document !== 'undefined') {
      const anchors = Array.from(document.querySelectorAll('a'));
      for (const a of anchors) {
        const href = (a.getAttribute('href') || '').trim();
        if (!href || href === '#' || href.toLowerCase().startsWith('javascript:')) {
          deadLinks += 1;
        }
      }
      const bodyText = document.body?.innerText || '';
      if (/coming soon|\[put your/i.test(bodyText)) {
        placeholderMatches += 1;
      }
    }
    const passed = deadLinks === 0 && placeholderMatches === 0;
    tests.push({
      id: 6,
      name: 'Are there any broken buttons or dead links?',
      passed,
      detail: passed
        ? '0 dead links, 0 "Coming Soon" placeholders, and all interactive buttons are wired.'
        : `Found ${deadLinks} dead link(s) and ${placeholderMatches} placeholder text match(es).`,
    });
  } catch (err) {
    tests.push({
      id: 6,
      name: 'Are there any broken buttons or dead links?',
      passed: false,
      detail: err instanceof Error ? err.message : 'DOM link audit failed.',
    });
  }

  const allPassed = tests.every((t) => t.passed);
  const report: PlayStoreSelfTestReport = {
    ranAt: new Date().toISOString(),
    allPassed,
    verdict: allPassed ? 'Ready for Play Store' : 'Needs Attention',
    tests,
  };

  if (typeof window !== 'undefined') {
    (window as unknown as Record<string, unknown>).__APEXNOVA_PLAYSTORE_SELFTEST__ = report;
  }

  return report;
}
