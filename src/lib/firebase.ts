import { initializeApp } from 'firebase/app';
import {
  browserLocalPersistence,
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  setPersistence,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import { doc, getDocFromServer, getFirestore } from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);
const configuredDbId = (firebaseConfig as { firestoreDatabaseId?: string }).firestoreDatabaseId;
export const db = getFirestore(
  app,
  configuredDbId || 'ai-studio-4ead8a4e-8ed0-4089-8387-8c27411e354e'
);
export const auth = getAuth(app);

const ACTIVE_AUTH_SESSION_KEY = 'apexnova_explicit_auth_session_v1';

// ============================================================================
// Google Workspace Client-Side OAuth (All 14 Apps — Strictly In-Memory Token)
// ============================================================================
export type WorkspaceServiceId =
  | 'drive'
  | 'sheets'
  | 'gmail'
  | 'calendar'
  | 'docs'
  | 'slides'
  | 'tasks'
  | 'chat'
  | 'forms'
  | 'keep'
  | 'meet'
  | 'contacts'
  | 'picker'
  | 'classroom';

export const WORKSPACE_SERVICE_SCOPES: Record<WorkspaceServiceId, string[]> = {
  drive: ['https://www.googleapis.com/auth/drive'],
  sheets: ['https://www.googleapis.com/auth/spreadsheets'],
  gmail: [
    'https://www.googleapis.com/auth/gmail.readonly',
    'https://www.googleapis.com/auth/gmail.compose',
    'https://www.googleapis.com/auth/gmail.send',
  ],
  calendar: ['https://www.googleapis.com/auth/calendar'],
  docs: ['https://www.googleapis.com/auth/documents'],
  slides: ['https://www.googleapis.com/auth/presentations'],
  tasks: ['https://www.googleapis.com/auth/tasks'],
  chat: [
    'https://www.googleapis.com/auth/chat.spaces.readonly',
    'https://www.googleapis.com/auth/chat.messages',
  ],
  forms: [
    'https://www.googleapis.com/auth/forms.body',
    'https://www.googleapis.com/auth/forms.responses.readonly',
  ],
  keep: ['https://www.googleapis.com/auth/keep'],
  meet: [
    'https://www.googleapis.com/auth/meetings.space.created',
    'https://www.googleapis.com/auth/meetings.space.readonly',
  ],
  contacts: ['https://www.googleapis.com/auth/contacts'],
  picker: [
    'https://www.googleapis.com/auth/drive.file',
    'https://www.googleapis.com/auth/drive.metadata.readonly',
  ],
  classroom: [
    'https://www.googleapis.com/auth/classroom.courses',
    'https://www.googleapis.com/auth/classroom.coursework.me',
    'https://www.googleapis.com/auth/classroom.announcements',
  ],
};

export const WORKSPACE_CORE_SERVICES: WorkspaceServiceId[] = [
  'drive',
  'sheets',
  'gmail',
  'calendar',
  'docs',
  'slides',
  'tasks',
  'forms',
  'meet',
  'contacts',
  'picker',
  'classroom',
];

// All 13 OAuth-supported Workspace services (Google Keep API requires enterprise domain-wide delegation)
export const WORKSPACE_ALL_14_SERVICES: WorkspaceServiceId[] = [
  'drive',
  'sheets',
  'gmail',
  'calendar',
  'docs',
  'slides',
  'tasks',
  'chat',
  'forms',
  'meet',
  'contacts',
  'picker',
  'classroom',
];

// Security invariant: Google Workspace OAuth access tokens live strictly in JS memory
// and are NEVER persisted to localStorage, sessionStorage, cookies, or Firestore.
let cachedWorkspaceAccessToken: string | null = null;
let cachedWorkspaceTokenIssuedAt = 0;
let cachedWorkspaceGrantedServices = new Set<WorkspaceServiceId>();

export function getWorkspaceAccessToken(): string | null {
  // Google OAuth access tokens typically expire in ~3600s; treat >55min as expired.
  if (
    cachedWorkspaceAccessToken &&
    Date.now() - cachedWorkspaceTokenIssuedAt > 55 * 60 * 1000
  ) {
    cachedWorkspaceAccessToken = null;
    cachedWorkspaceTokenIssuedAt = 0;
    return null;
  }
  return cachedWorkspaceAccessToken;
}

export function getConnectedWorkspaceServices(): WorkspaceServiceId[] {
  return Array.from(cachedWorkspaceGrantedServices);
}

export function clearWorkspaceAccessToken(): void {
  cachedWorkspaceAccessToken = null;
  cachedWorkspaceTokenIssuedAt = 0;
  cachedWorkspaceGrantedServices = new Set<WorkspaceServiceId>();
}

onAuthStateChanged(auth, (currentUser) => {
  if (!currentUser) {
    clearWorkspaceAccessToken();
  }
});

let freshVisitGuardPromise: Promise<void> | null = null;

/**
 * Ensures brand-new visitors are NOT silently auto-logged-in before choosing
 * Guest Mode or Log In. Once a user explicitly logs in, their session is remembered
 * across reloads and app reopens until they explicitly click Log Out.
 */
export function ensureFreshVisitSignedOut(): Promise<void> {
  if (!freshVisitGuardPromise) {
    freshVisitGuardPromise = (async () => {
      try {
        await setPersistence(auth, browserLocalPersistence);
      } catch {
        // Persistence may fall back gracefully inside restricted webviews
      }
      const hasActiveSession =
        typeof window !== 'undefined' &&
        (() => {
          try {
            return (
              window.localStorage.getItem(ACTIVE_AUTH_SESSION_KEY) === '1' ||
              window.sessionStorage.getItem(ACTIVE_AUTH_SESSION_KEY) === '1'
            );
          } catch {
            return false;
          }
        })();

      if (!hasActiveSession) {
        try {
          if (typeof auth.authStateReady === 'function') {
            await auth.authStateReady();
          }
          if (auth.currentUser) {
            await signOut(auth);
          }
        } catch {
          // Non-fatal: continue cleanly in logged-out guest state
        }
      }
    })();
  }
  return freshVisitGuardPromise;
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

testConnection();

const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export async function signInWithGoogle() {
  try {
    await setPersistence(auth, browserLocalPersistence);
  } catch {
    // Continue with default persistence if restricted by browser privacy mode
  }
  const cred = await signInWithPopup(auth, googleProvider);
  try {
    window.localStorage.setItem(ACTIVE_AUTH_SESSION_KEY, '1');
    window.sessionStorage.setItem(ACTIVE_AUTH_SESSION_KEY, '1');
  } catch {
    // Ignore storage quota / privacy mode errors
  }
  return cred;
}

/**
 * Client-side Google Workspace OAuth via Firebase Auth popup (no server redirect flows).
 * Requests incremental or multi-app Workspace scopes and keeps the OAuth access token strictly in memory.
 */
export async function connectGoogleWorkspace(
  services: WorkspaceServiceId[] = WORKSPACE_CORE_SERVICES
): Promise<{
  accessToken: string;
  email: string | null;
  displayName: string | null;
  connectedServices: WorkspaceServiceId[];
}> {
  try {
    await setPersistence(auth, browserLocalPersistence);
  } catch {
    // Continue with default persistence if restricted
  }

  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({
    prompt: 'consent select_account',
    include_granted_scopes: 'true',
  });

  const uniqueScopes = new Set<string>();
  for (const svc of services) {
    for (const scope of WORKSPACE_SERVICE_SCOPES[svc] || []) {
      uniqueScopes.add(scope);
    }
  }
  uniqueScopes.forEach((scope) => provider.addScope(scope));

  const result = await signInWithPopup(auth, provider);
  const oauthCred = GoogleAuthProvider.credentialFromResult(result);
  const accessToken = oauthCred?.accessToken || '';
  if (!accessToken) {
    throw new Error(
      'Google sign-in completed without returning a Workspace access token. Please allow permissions in the Google consent prompt and try again.'
    );
  }

  cachedWorkspaceAccessToken = accessToken;
  cachedWorkspaceTokenIssuedAt = Date.now();
  for (const svc of services) {
    cachedWorkspaceGrantedServices.add(svc);
  }

  try {
    window.localStorage.setItem(ACTIVE_AUTH_SESSION_KEY, '1');
    window.sessionStorage.setItem(ACTIVE_AUTH_SESSION_KEY, '1');
  } catch {
    // Ignore storage quota / privacy mode errors
  }

  return {
    accessToken,
    email: result.user.email,
    displayName: result.user.displayName,
    connectedServices: Array.from(cachedWorkspaceGrantedServices),
  };
}

export async function signOutUser() {
  clearWorkspaceAccessToken();
  try {
    window.localStorage.removeItem(ACTIVE_AUTH_SESSION_KEY);
    window.sessionStorage.removeItem(ACTIVE_AUTH_SESSION_KEY);
  } catch {
    // Ignore storage errors
  }
  return signOut(auth);
}

export function formatFirebaseAuthError(err: unknown): { message: string; suggestNewTab: boolean } {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code ?? '')
      : '';
  const rawMsg = err instanceof Error ? err.message : String(err);

  if (code === 'auth/popup-blocked' || rawMsg.includes('popup-blocked')) {
    return {
      message:
        'Your browser blocked the ApexNova AI sign-in window inside this preview frame. Click "Open in Full Tab" below or allow popups for this site.',
      suggestNewTab: true,
    };
  }
  if (
    code === 'auth/popup-closed-by-user' ||
    code === 'auth/cancelled-popup-request' ||
    rawMsg.includes('popup-closed-by-user')
  ) {
    return {
      message:
        'The ApexNova AI sign-in window closed before finishing. Try again, or open the app in a full browser tab if your browser blocks popups inside embedded previews.',
      suggestNewTab: true,
    };
  }
  if (code === 'auth/unauthorized-domain' || rawMsg.includes('unauthorized-domain')) {
    const host = typeof window !== 'undefined' ? window.location.hostname : 'this domain';
    return {
      message: `ApexNova AI Sign-In is not authorized yet for "${host}". Add this domain under Authentication → Settings → Authorized domains.`,
      suggestNewTab: false,
    };
  }
  if (
    code === 'auth/operation-not-supported-in-this-environment' ||
    rawMsg.includes('operation-not-supported')
  ) {
    return {
      message:
        'Embedded browser cookies/storage are restricted here. Open the app in a full browser tab to continue with ApexNova AI.',
      suggestNewTab: true,
    };
  }
  return {
    message: rawMsg || 'Sign-in could not be completed. Please try again.',
    suggestNewTab: true,
  };
}
