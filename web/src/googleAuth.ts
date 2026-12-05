import { getApp, getApps, initializeApp } from "firebase/app";
import {
  GoogleAuthProvider,
  User,
  getAuth,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
} from "firebase/auth";
import firebaseConfig from "../firebase-applet-config.json";

export const SCOPES = [
  "https://www.googleapis.com/auth/userinfo.email",
  "https://www.googleapis.com/auth/userinfo.profile",
];

const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
const auth = getAuth(app);

const provider = new GoogleAuthProvider();
for (const scope of SCOPES) {
  provider.addScope(scope);
}
provider.setCustomParameters({ prompt: "select_account" });

// Keep access token strictly in memory (never in localStorage or sessionStorage)
let isSigningIn = false;
let cachedAccessToken: string | null = null;

export interface GoogleAuthProfile {
  user: User;
  accessToken: string | null;
  firstName: string;
  lastName: string;
  email: string;
  avatarUrl: string | null;
}

export const initGoogleAuth = (
  onAuthSuccess?: (user: User, token: string) => void,
  onAuthFailure?: () => void
) => {
  return onAuthStateChanged(auth, (user: User | null) => {
    if (user) {
      if (cachedAccessToken) {
        onAuthSuccess?.(user, cachedAccessToken);
      } else if (!isSigningIn) {
        cachedAccessToken = null;
        onAuthFailure?.();
      }
    } else {
      cachedAccessToken = null;
      onAuthFailure?.();
    }
  });
};

function splitDisplayName(displayName: string | null | undefined): {
  firstName: string;
  lastName: string;
} {
  const cleaned = (displayName ?? "").trim();
  if (!cleaned) return { firstName: "", lastName: "" };
  const idx = cleaned.indexOf(" ");
  if (idx === -1) return { firstName: cleaned, lastName: "" };
  return {
    firstName: cleaned.slice(0, idx).trim(),
    lastName: cleaned.slice(idx + 1).trim(),
  };
}

export const signInWithGoogle = async (): Promise<GoogleAuthProfile> => {
  try {
    isSigningIn = true;
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    const accessToken = credential?.accessToken ?? null;
    cachedAccessToken = accessToken;

    let { firstName, lastName } = splitDisplayName(result.user.displayName);
    let email = result.user.email ?? "";
    let avatarUrl = result.user.photoURL ?? null;

    if (accessToken) {
      try {
        const res = await fetch(
          "https://www.googleapis.com/oauth2/v3/userinfo",
          {
            headers: { Authorization: `Bearer ${accessToken}` },
          }
        );
        if (res.ok) {
          const info = (await res.json()) as {
            given_name?: string;
            family_name?: string;
            name?: string;
            email?: string;
            picture?: string;
          };
          if (info.given_name) {
            firstName = info.given_name.trim();
            lastName = (info.family_name ?? "").trim();
          } else if (info.name && !firstName) {
            const split = splitDisplayName(info.name);
            firstName = split.firstName;
            lastName = split.lastName;
          }
          if (info.email) email = info.email;
          if (info.picture) avatarUrl = info.picture;
        }
      } catch {
        // Fallback to Firebase Auth user profile fields
      }
    }

    if (!firstName) {
      firstName = email ? email.split("@")[0] : "User";
    }

    return {
      user: result.user,
      accessToken,
      firstName,
      lastName,
      email,
      avatarUrl,
    };
  } finally {
    isSigningIn = false;
  }
};

export const getGoogleAccessToken = (): string | null => cachedAccessToken;

export const signOutGoogle = async (): Promise<void> => {
  cachedAccessToken = null;
  try {
    await signOut(auth);
  } catch {
    // Ignore sign-out errors if user was signed in locally
  }
};
