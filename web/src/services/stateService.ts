import { getAccessToken, refreshAccessToken } from "../supabaseAuth";

const authHeader = (): Record<string, string> => {
  const token = getAccessToken();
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

export const getAuthToken = (): string | null => getAccessToken();

export interface FetchStateResult {
  status: number;
  data: Record<string, unknown> | null;
}

/** Fetches the backend state and reports the HTTP status so callers can tell a
 * real auth failure (401) from an empty/null payload. */
export const fetchStateResult = async (): Promise<FetchStateResult> => {
  const token = getAuthToken();
  if (!token) return { status: 401, data: null };
  try {
    const res = await withRefresh(() =>
      fetch("/api/state", { headers: { ...authHeader() } })
    );
    if (!res.ok) {
      console.error("[state] fetchState failed:", res.status, await res.text().catch(() => ""));
      return { status: res.status, data: null };
    }
    const data = (await res.json()) as Record<string, unknown>;
    return { status: res.status, data: data && typeof data === "object" ? data : null };
  } catch (e) {
    console.error("[state] fetchState error:", e);
    return { status: 0, data: null };
  }
};

export const fetchState = async (): Promise<Record<string, unknown> | null> => {
  const result = await fetchStateResult();
  return result.data;
};

export const saveState = async (
  state: Record<string, unknown>,
  keepalive = false
): Promise<boolean> => {
  const token = getAuthToken();
  if (!token) {
    console.warn("[state] saveState skipped: no auth token");
    return false;
  }
  try {
    const res = await withRefresh(() =>
      fetch("/api/state", {
        method: "PUT",
        headers: { "Content-Type": "application/json", ...authHeader() },
        body: JSON.stringify(state),
        keepalive,
      })
    );
    if (!res.ok) {
      console.error("[state] saveState failed:", res.status, await res.text().catch(() => ""));
      return false;
    }
    return true;
  } catch (e) {
    console.error("[state] saveState error:", e);
    return false;
  }
};

// --- Queued saver -----------------------------------------------------------
// Edits arrive in bursts. We wait a short moment, then always send the newest
// snapshot. Only one PUT is in flight at a time. A failed save is retried
// without waiting for the next edit, so data is not lost.

const SAVE_DEBOUNCE_MS = 350;
const SAVE_RETRY_MS = 1500;

let pendingSnapshot: Record<string, unknown> | null = null;
let debounceTimer: number | null = null;
let retryTimer: number | null = null;
let saving = false;

const drainSaves = async (): Promise<void> => {
  if (saving) return;
  saving = true;
  try {
    while (pendingSnapshot) {
      const snapshot = pendingSnapshot;
      pendingSnapshot = null;
      const ok = await saveState(snapshot);
      if (!ok) {
        // Keep the newest snapshot and try again shortly.
        if (!pendingSnapshot) pendingSnapshot = snapshot;
        if (retryTimer === null) {
          retryTimer = window.setTimeout(() => {
            retryTimer = null;
            void drainSaves();
          }, SAVE_RETRY_MS);
        }
        break;
      }
      if (retryTimer !== null) {
        window.clearTimeout(retryTimer);
        retryTimer = null;
      }
    }
  } finally {
    saving = false;
  }
};

/** Schedules a save of the newest state after a short debounce. */
export const scheduleStateSave = (state: Record<string, unknown>): void => {
  pendingSnapshot = state;
  if (debounceTimer !== null) window.clearTimeout(debounceTimer);
  debounceTimer = window.setTimeout(() => {
    debounceTimer = null;
    void drainSaves();
  }, SAVE_DEBOUNCE_MS);
};

/** Sends the newest unsaved state right away (used when the tab is hidden). */
export const flushStateSave = (): void => {
  if (debounceTimer !== null) {
    window.clearTimeout(debounceTimer);
    debounceTimer = null;
  }
  if (!pendingSnapshot) return;
  const snapshot = pendingSnapshot;
  pendingSnapshot = null;
  if (!saving) {
    void saveState(snapshot, true);
  } else {
    pendingSnapshot = snapshot;
  }
};
