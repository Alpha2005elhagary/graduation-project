/**
 * Supabase Auth (Google OAuth) for the web build.
 *
 * The app is served by the .NET host at /app/, so the OAuth redirect comes back
 * to that URL with the session in the URL fragment. We keep the access token for
 * the tab and use it as the Bearer token for /api/* calls.
 */

export const SUPABASE_URL = "https://xsmurdfakyfxaztkohua.supabase.co";
const APP_PATH = "/app/";

export const TOKEN_KEY = "ma3ak_api_token";
// The access token lives one hour. The refresh token keeps the session open
// after that, so a user does not get signed out in the middle of the day.
const REFRESH_KEY = "ma3ak_refresh_token";
const PROFILE_KEY = "ma3ak_google_profile";
const OAUTH_ERROR_KEY = "ma3ak_oauth_error";

export interface GoogleProfile {
  firstName: string;
  lastName: string;
  email: string;
  avatarUrl: string | null;
}

interface JwtClaims {
  email?: string;
  user_metadata?: {
    full_name?: string;
    name?: string;
    given_name?: string;
    family_name?: string;
    avatar_url?: string;
    picture?: string;
  };
}

export const startGoogleSignIn = () => {
  const redirectTo = `${window.location.origin}${APP_PATH}`;
  window.location.assign(
    `${SUPABASE_URL}/auth/v1/authorize?provider=google&redirect_to=${encodeURIComponent(
      redirectTo
    )}`
  );
};

const decodeJwt = (token: string): JwtClaims => {
  try {
    const payload = token.split(".")[1] ?? "";
    const normalized = payload.replace(/-/g, "+").replace(/_/g, "/");
    return JSON.parse(decodeURIComponent(escape(atob(normalized)))) as JwtClaims;
  } catch {
    return {};
  }
};

/**
 * Email of the account that owns a token. The app keeps local data per
 * account with it, so one user never sees another user's copy.
 */
export const getTokenEmail = (token: string): string =>
  (decodeJwt(token).email ?? "").trim().toLowerCase();

const toProfile = (claims: JwtClaims): GoogleProfile => {
  const meta = claims.user_metadata ?? {};
  const fullName = (meta.full_name ?? meta.name ?? "").trim();
  const parts = fullName.split(/\s+/).filter(Boolean);
  return {
    firstName: (meta.given_name ?? parts[0] ?? "").trim(),
    lastName: (meta.family_name ?? parts.slice(1).join(" ")).trim(),
    email: claims.email ?? "",
    avatarUrl: meta.avatar_url ?? meta.picture ?? null,
  };
};

const clearUrlSession = () => {
  if (window.location.hash || window.location.search) {
    window.history.replaceState(null, "", window.location.pathname);
  }
};

/**
 * Reads the token Supabase put in the URL after the Google redirect, stores it
 * for this tab and returns it together with the Google profile.
 */
export const consumeOAuthRedirect = (): {
  token: string;
  profile: GoogleProfile;
} | null => {
  const hash = new URLSearchParams(window.location.hash.replace(/^#/, ""));
  const search = new URLSearchParams(window.location.search);

  const oauthError =
    hash.get("error_description") ||
    search.get("error_description") ||
    search.get("error");
  if (oauthError) {
    sessionStorage.setItem(OAUTH_ERROR_KEY, oauthError);
    clearUrlSession();
    return null;
  }

  const token = hash.get("access_token");
  if (!token) return null;

  const profile = toProfile(decodeJwt(token));
  sessionStorage.setItem(TOKEN_KEY, token);
  storeRefreshToken(hash.get("refresh_token"));
  sessionStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
  clearUrlSession();
  return { token, profile };
};

export const storeRefreshToken = (refreshToken: string | null | undefined) => {
  try {
    if (refreshToken) {
      localStorage.setItem(REFRESH_KEY, refreshToken);
    }
  } catch {
    // Ignore storage errors
  }
};

/**
 * Asks the server for a new access token. Returns null when the session is
 * really over, so the app can show the sign-in screen again.
 */
export const refreshAccessToken = async (): Promise<string | null> => {
  let refreshToken: string | null = null;
  try {
    refreshToken = localStorage.getItem(REFRESH_KEY);
  } catch {
    return null;
  }
  if (!refreshToken) return null;

  try {
    const res = await fetch("/api/auth/refresh", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refreshToken }),
    });
    if (!res.ok) return null;

    const data = (await res.json()) as {
      accessToken?: string;
      refreshToken?: string;
    };
    if (!data.accessToken) return null;

    sessionStorage.setItem(TOKEN_KEY, data.accessToken);
    storeRefreshToken(data.refreshToken ?? refreshToken);
    return data.accessToken;
  } catch {
    return null;
  }
};

export const getStoredProfile = (): GoogleProfile | null => {
  try {
    const raw = sessionStorage.getItem(PROFILE_KEY);
    return raw ? (JSON.parse(raw) as GoogleProfile) : null;
  } catch {
    return null;
  }
};

export const takeOAuthError = (): string | null => {
  const error = sessionStorage.getItem(OAUTH_ERROR_KEY);
  if (error) sessionStorage.removeItem(OAUTH_ERROR_KEY);
  return error;
};

export const signOutSupabase = async () => {
  const token = sessionStorage.getItem(TOKEN_KEY);
  sessionStorage.removeItem(TOKEN_KEY);
  sessionStorage.removeItem(PROFILE_KEY);
  try {
    localStorage.removeItem(REFRESH_KEY);
  } catch {
    // Ignore storage errors
  }
  if (!token) return;
  try {
    await fetch(`${SUPABASE_URL}/auth/v1/logout`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
    });
  } catch {
    // Local sign-out is enough if the network call fails.
  }
};
