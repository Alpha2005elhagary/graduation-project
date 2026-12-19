import { TOKEN_KEY, refreshAccessToken } from "../supabaseAuth";

const authHeader = (): Record<string, string> => {
  const token = sessionStorage.getItem(TOKEN_KEY);
  return token ? { Authorization: `Bearer ${token}` } : {};
};

const withRefresh = async (fn: () => Promise<Response>): Promise<Response> => {
  let res = await fn();
  if (res.status === 401) {
    const newToken = await refreshAccessToken();
    if (newToken) res = await fn();
  }
  return res;
};

export const getAuthToken = (): string | null =>
  sessionStorage.getItem(TOKEN_KEY);

export const fetchState = async (): Promise<Record<string, unknown> | null> => {
  const token = getAuthToken();
  if (!token) return null;
  try {
    const res = await withRefresh(() =>
      fetch("/api/state", { headers: { ...authHeader() } })
    );
    if (!res.ok) return null;
    const data = (await res.json()) as Record<string, unknown>;
    return data && typeof data === "object" ? data : null;
  } catch {
    return null;
  }
};

export const saveState = async (state: Record<string, unknown>): Promise<void> => {
  const token = getAuthToken();
  if (!token) return;
  try {
    await withRefresh(() =>
      fetch("/api/state", {
        method: "PUT",
        headers: { "Content-Type": "application/json", ...authHeader() },
        body: JSON.stringify(state),
      })
    );
  } catch {
    // Best-effort sync; local cache remains.
  }
};
