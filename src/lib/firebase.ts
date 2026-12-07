import { initializeApp } from 'firebase/app';
import {
  browserLocalPersistence,
  getAuth,
  GoogleAuthProvider,
  setPersistence,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import { doc, getDocFromServer, getFirestore } from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);

const ACTIVE_AUTH_SESSION_KEY = 'apexnova_explicit_auth_session_v1';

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

export async function signOutUser() {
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
