import {
  ChatMessage,
  CoachMemoryCategory,
  CoachMemoryImportance,
  CoachRagMemory,
  Language,
  ProofVerificationResult,
} from "../types";
import { getAccessToken, getTokenEmail } from "../supabaseAuth";

// Auth keys must stay unscoped so the browser can find the signed-in session.
const AUTH_STORAGE_KEYS = new Set([
  "ma3ak_api_token",
  "ma3ak_refresh_token",
  "ma3ak_google_profile",
]);

/** Prefix for all per-user browser data. Every account gets its own keys. */
export function getAccountStoragePrefix(): string {
  const token = getAccessToken();
  const email = token ? getTokenEmail(token) : "";
  return email ? `ma3ak_acct_${email}_` : "ma3ak_acct_guest_";
}

export function accountScopedKey(key: string): string {
  if (AUTH_STORAGE_KEYS.has(key) || key.startsWith("ma3ak_acct_")) return key;
  return getAccountStoragePrefix() + key;
}

export const APP_STATE_STORAGE_KEY = "ma3ak_app_state_v1";
export const VERIFIED_PROOFS_CACHE_KEY = "ma3ak_verified_proofs_v1";
export const SUBMITTED_PROOF_HASHES_KEY = "ma3ak_submitted_proof_hashes_v1";
export const COACH_MEMORY_STORAGE_KEY = "ma3ak_coach_memory_v1";
export const COACH_RAG_MEMORY_KEY = "ma3ak_coach_rag_memories_v1";
export const COACH_SHORT_SUMMARY_KEY = "ma3ak_coach_short_summary_v1";

function isQuotaExceededError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const domErr = err as { name?: string; code?: number };
  return (
    domErr.name === "QuotaExceededError" ||
    domErr.name === "NS_ERROR_DOM_QUOTA_REACHED" ||
    domErr.code === 22 ||
    domErr.code === 1014
  );
}

function hasLocalStorage(): boolean {
  try {
    return typeof window !== "undefined" && typeof window.localStorage !== "undefined";
  } catch {
    return false;
  }
}

export function evictOldThumbnailsFromStorage(): void {
  if (!hasLocalStorage()) return;
  try {
    window.localStorage.removeItem(accountScopedKey(VERIFIED_PROOFS_CACHE_KEY));
    window.localStorage.removeItem(accountScopedKey(SUBMITTED_PROOF_HASHES_KEY));
  } catch {
    // Ignore cache eviction errors
  }

  try {
    const rawState = window.localStorage.getItem(accountScopedKey(APP_STATE_STORAGE_KEY));
    if (!rawState) return;
    const parsed = JSON.parse(rawState) as Record<string, unknown>;
    if (!parsed || typeof parsed !== "object") return;

    let modified = false;
    if (Array.isArray(parsed.habitProofs)) {
      parsed.habitProofs = parsed.habitProofs.map((item) => {
        if (item && typeof item === "object" && "imageDataUrl" in item) {
          const copy = { ...(item as Record<string, unknown>) };
          if (copy.imageDataUrl) {
            delete copy.imageDataUrl;
            modified = true;
          }
          return copy;
        }
        return item;
      });
    }

    if (Array.isArray(parsed.notifications) && parsed.notifications.length > 15) {
      parsed.notifications = parsed.notifications.slice(0, 15);
      modified = true;
    }

    if (Array.isArray(parsed.messages) && parsed.messages.length > 60) {
      parsed.messages = parsed.messages.slice(-60);
      modified = true;
    }

    if (modified) {
      window.localStorage.setItem(accountScopedKey(APP_STATE_STORAGE_KEY), JSON.stringify(parsed));
    }
  } catch {
    // Never throw from storage cleanup
  }
}

export const safeStorage = {
  getString(key: string, fallback = ""): string {
    if (!hasLocalStorage()) return fallback;
    try {
      const scoped = accountScopedKey(key);
      const value = window.localStorage.getItem(scoped);
      return typeof value === "string" ? value : fallback;
    } catch {
      return fallback;
    }
  },

  setString(key: string, value: string): boolean {
    if (!hasLocalStorage()) return false;
    try {
      window.localStorage.setItem(accountScopedKey(key), value);
      return true;
    } catch (err) {
      if (isQuotaExceededError(err)) {
        evictOldThumbnailsFromStorage();
        try {
          window.localStorage.setItem(accountScopedKey(key), value);
          return true;
        } catch {
          return false;
        }
      }
      return false;
    }
  },

  removeItem(key: string): void {
    if (!hasLocalStorage()) return;
    try {
      window.localStorage.removeItem(accountScopedKey(key));
    } catch {
      // Ignore storage removal errors
    }
  },

  getJSON<T>(
    key: string,
    fallback: T,
    validate?: (parsed: unknown) => parsed is T
  ): T {
    if (!hasLocalStorage()) return fallback;
    try {
      const raw = window.localStorage.getItem(accountScopedKey(key));
      if (!raw) return fallback;
      const parsed = JSON.parse(raw) as unknown;
      if (validate && !validate(parsed)) {
        return fallback;
      }
      return parsed as T;
    } catch {
      return fallback;
    }
  },

  setJSON<T>(key: string, value: T): boolean {
    try {
      const serialized = JSON.stringify(value);
      return safeStorage.setString(key, serialized);
    } catch {
      return false;
    }
  },
};

export function getTodayProofDateKey(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(
    2,
    "0"
  )}-${String(now.getDate()).padStart(2, "0")}`;
}

export function normalizeProofCacheKey(habitKey: string): string {
  return habitKey.trim().toLowerCase();
}

interface DailyVerifiedProofCache {
  dateKey: string;
  items: Record<string, ProofVerificationResult>;
}

function readDailyVerifiedProofCache(): DailyVerifiedProofCache {
  const today = getTodayProofDateKey();
  const fallback: DailyVerifiedProofCache = { dateKey: today, items: {} };
  const parsed = safeStorage.getJSON<Partial<DailyVerifiedProofCache>>(
    VERIFIED_PROOFS_CACHE_KEY,
    fallback
  );
  if (
    parsed.dateKey !== today ||
    !parsed.items ||
    typeof parsed.items !== "object"
  ) {
    safeStorage.removeItem(VERIFIED_PROOFS_CACHE_KEY);
    return fallback;
  }
  return { dateKey: today, items: parsed.items };
}

export function getCachedVerifiedProofForToday(
  habitKey: string
): ProofVerificationResult | null {
  const normalized = normalizeProofCacheKey(habitKey);
  if (!normalized) return null;
  const cache = readDailyVerifiedProofCache();
  const entry = cache.items[normalized];
  if (!entry) return null;
  const score = entry.matchScore ?? entry.confidence ?? 0;
  return entry.verified === true && score >= 80 ? entry : null;
}

export function saveCachedVerifiedProofForToday(
  habitKey: string,
  result: ProofVerificationResult
): void {
  const score = result.matchScore ?? result.confidence ?? 0;
  if (result.verified !== true || score < 80) return;
  const normalized = normalizeProofCacheKey(habitKey);
  if (!normalized) return;
  const cache = readDailyVerifiedProofCache();
  cache.items[normalized] = result;
  safeStorage.setJSON(VERIFIED_PROOFS_CACHE_KEY, cache);
}

export function clearCachedVerifiedProofForToday(habitKey: string): void {
  const normalized = normalizeProofCacheKey(habitKey);
  if (!normalized) return;
  const cache = readDailyVerifiedProofCache();
  if (normalized in cache.items) {
    delete cache.items[normalized];
    safeStorage.setJSON(VERIFIED_PROOFS_CACHE_KEY, cache);
  }
}

export function computeImageHash(base64Image: string): string {
  const clean = base64Image.replace(/^data:[^;]+;base64,/, "").trim();
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < clean.length; i++) {
    const c = clean.charCodeAt(i);
    h1 ^= c;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= c + ((i & 255) << 1);
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return `${(h1 >>> 0).toString(16)}-${(h2 >>> 0).toString(16)}-${clean.length}`;
}

interface DailySubmittedHashesCache {
  dateKey: string;
  items: Record<string, string[]>;
}

function readSubmittedProofHashes(): DailySubmittedHashesCache {
  const today = getTodayProofDateKey();
  const fallback: DailySubmittedHashesCache = { dateKey: today, items: {} };
  const parsed = safeStorage.getJSON<Partial<DailySubmittedHashesCache>>(
    SUBMITTED_PROOF_HASHES_KEY,
    fallback
  );
  if (
    parsed.dateKey !== today ||
    !parsed.items ||
    typeof parsed.items !== "object"
  ) {
    safeStorage.removeItem(SUBMITTED_PROOF_HASHES_KEY);
    return fallback;
  }
  return { dateKey: today, items: parsed.items };
}

export function hasSubmittedProofImageForHabit(
  habitKey: string,
  imageHash: string
): boolean {
  const normalized = normalizeProofCacheKey(habitKey);
  if (!normalized || !imageHash) return false;
  const cache = readSubmittedProofHashes();
  const list = cache.items[normalized];
  return Array.isArray(list) && list.includes(imageHash);
}

export function recordSubmittedProofImageForHabit(
  habitKey: string,
  imageHash: string
): void {
  const normalized = normalizeProofCacheKey(habitKey);
  if (!normalized || !imageHash) return;
  const cache = readSubmittedProofHashes();
  const prev = Array.isArray(cache.items[normalized])
    ? cache.items[normalized]
    : [];
  if (!prev.includes(imageHash)) {
    cache.items[normalized] = [...prev.slice(-24), imageHash];
    safeStorage.setJSON(SUBMITTED_PROOF_HASHES_KEY, cache);
  }
}

export function readCoachMemoryFacts(): string[] {
  const parsed = safeStorage.getJSON<unknown[]>(COACH_MEMORY_STORAGE_KEY, [], Array.isArray);
  return parsed
    .filter((item): item is string => typeof item === "string" && item.trim().length > 0)
    .slice(-12);
}

export function saveCoachMemoryFacts(facts: string[]): void {
  const sanitized = facts
    .filter((item): item is string => typeof item === "string" && item.trim().length > 0)
    .slice(-12);
  safeStorage.setJSON(COACH_MEMORY_STORAGE_KEY, sanitized);
}

export function readCoachRagMemories(): CoachRagMemory[] {
  const parsed = safeStorage.getJSON<unknown[]>(COACH_RAG_MEMORY_KEY, [], Array.isArray);
  return parsed
    .filter(
      (m): m is CoachRagMemory =>
        Boolean(m) &&
        typeof m === "object" &&
        typeof (m as CoachRagMemory).fact === "string" &&
        (m as CoachRagMemory).fact.trim().length > 0
    )
    .slice(-40);
}

export function saveCoachRagMemory(
  fact: string,
  category: CoachMemoryCategory = "preference",
  importance: CoachMemoryImportance = "medium"
): CoachRagMemory[] {
  const cleanedFact = fact.trim();
  if (!cleanedFact) return readCoachRagMemories();

  const existing = readCoachRagMemories();
  const deduped = existing.filter(
    (m) => m.fact.toLowerCase() !== cleanedFact.toLowerCase()
  );
  const entry: CoachRagMemory = {
    id: `rag-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    fact: cleanedFact,
    category,
    importance,
    createdAt: new Date().toISOString(),
  };
  const next = [...deduped, entry].slice(-40);
  safeStorage.setJSON(COACH_RAG_MEMORY_KEY, next);
  return next;
}

export function clearCoachRagMemories(): void {
  safeStorage.removeItem(COACH_RAG_MEMORY_KEY);
}

export function retrieveRelevantRagMemories(
  queryText: string,
  limit = 6
): CoachRagMemory[] {
  const memories = readCoachRagMemories();
  if (memories.length === 0) return [];

  const tokens = new Set(
    queryText
      .toLowerCase()
      .split(/[\s,.;:!?؟،()\-_/]+/)
      .filter((tok) => tok.length >= 2)
  );

  const importanceWeight: Record<CoachMemoryImportance, number> = {
    high: 3,
    medium: 2,
    low: 1,
  };

  return [...memories]
    .map((mem, idx) => {
      const lowerFact = mem.fact.toLowerCase();
      let overlap = 0;
      tokens.forEach((tok) => {
        if (lowerFact.includes(tok)) overlap += 2;
      });
      const recencyScore = idx / Math.max(1, memories.length);
      const score =
        overlap + (importanceWeight[mem.importance] ?? 2) + recencyScore;
      return { mem, score };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((item) => item.mem);
}

export function readShortTermSummary(): string {
  return safeStorage.getString(COACH_SHORT_SUMMARY_KEY, "").trim();
}

export function updateShortTermSummary(
  messages: ChatMessage[],
  lang: Language
): string {
  if (messages.length <= 10) {
    return readShortTermSummary();
  }
  const older = messages.slice(0, -10).slice(-8);
  const snippets = older
    .map((m) => {
      const prefix = m.role === "user" ? (lang === "ar" ? "المستخدم" : "User") : "Coach";
      const clean = m.content.replace(/\s+/g, " ").trim().slice(0, 75);
      return clean ? `${prefix}: ${clean}` : "";
    })
    .filter(Boolean);

  const summary = snippets.join(" | ").slice(0, 550);
  if (summary) {
    safeStorage.setString(COACH_SHORT_SUMMARY_KEY, summary);
  }
  return summary;
}

export function clearShortTermSummary(): void {
  safeStorage.removeItem(COACH_SHORT_SUMMARY_KEY);
}
