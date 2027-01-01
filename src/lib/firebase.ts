import { initializeApp, getApps } from 'firebase/app';
import {
  getAuth,
  signInWithPopup,
  GoogleAuthProvider,
  onAuthStateChanged,
  type User,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

const app = getApps().length ? getApps()[0] : initializeApp(firebaseConfig);
const auth = getAuth(app);

export const GMAIL_SCOPES = ['https://www.googleapis.com/auth/gmail.compose'];

const provider = new GoogleAuthProvider();
for (const scope of GMAIL_SCOPES) {
  provider.addScope(scope);
}
provider.setCustomParameters({
  prompt: 'select_account',
});

// In-memory only access token cache (never stored in localStorage/sessionStorage)
let isSigningIn = false;
let cachedAccessToken: string | null = null;

export const initAuth = (
  onAuthState?: (user: User | null, hasGmailAccess: boolean) => void
) => {
  return onAuthStateChanged(auth, (user: User | null) => {
    if (user) {
      if (isSigningIn) return;
      onAuthState?.(user, Boolean(cachedAccessToken));
    } else {
      cachedAccessToken = null;
      onAuthState?.(null, false);
    }
  });
};

export const googleSignIn = async (options?: {
  forceConsent?: boolean;
}): Promise<{
  user: User;
  accessToken: string;
}> => {
  try {
    isSigningIn = true;
    const activeProvider = options?.forceConsent ? new GoogleAuthProvider() : provider;
    if (options?.forceConsent) {
      for (const scope of GMAIL_SCOPES) {
        activeProvider.addScope(scope);
      }
      activeProvider.setCustomParameters({
        prompt: 'select_account consent',
      });
    }
    const result = await signInWithPopup(auth, activeProvider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('Google সাইন ইন সম্পন্ন হয়েছে, কিন্তু Gmail অনুমতি পাওয়া যায়নি।');
    }
    cachedAccessToken = credential.accessToken;
    return { user: result.user, accessToken: cachedAccessToken };
  } catch (err: any) {
    if (err?.code === 'auth/unauthorized-domain') {
      const host = typeof window !== 'undefined' ? window.location.hostname : 'this domain';
      throw new Error(
        `ডোমেইনটি (${host}) Firebase Auth-এ অনুমোদিত নয়। Firebase Console → Authentication → Settings → Authorized domains-এ "${host}" যোগ করুন।`
      );
    }
    if (err?.code === 'auth/popup-closed-by-user') {
      throw new Error('সাইন ইন উইন্ডোটি বন্ধ করা হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন।');
    }
    throw err;
  } finally {
    isSigningIn = false;
  }
};

export const getAccessToken = (): string | null => {
  return cachedAccessToken;
};

export const getIdToken = async (forceRefresh = false): Promise<string | null> => {
  const user = auth.currentUser;
  if (!user) return null;
  return user.getIdToken(forceRefresh);
};

export const authFetch = async (
  input: RequestInfo | URL,
  init: RequestInit = {}
): Promise<Response> => {
  const idToken = await getIdToken();
  const headers = new Headers(init.headers || {});
  if (idToken) {
    headers.set('Authorization', `Bearer ${idToken}`);
  }
  return fetch(input, { ...init, headers });
};

export const fetchProtectedBlobUrl = async (url: string): Promise<string> => {
  const res = await authFetch(url);
  if (!res.ok) {
    throw new Error(`ফাইলটি লোড করা যায়নি (HTTP ${res.status})।`);
  }
  const blob = await res.blob();
  return URL.createObjectURL(blob);
};

export const downloadProtectedFile = async (
  url: string,
  filename: string
): Promise<void> => {
  const blobUrl = await fetchProtectedBlobUrl(url);
  const link = document.createElement('a');
  link.href = blobUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(blobUrl), 1500);
};

export const logoutGoogle = async (): Promise<void> => {
  await auth.signOut();
  cachedAccessToken = null;
};

export { auth };
