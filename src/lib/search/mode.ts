/** Contains first — default everyday mode. */
export const SEARCH_MODES = ["contains", "strict", "fuzzy"] as const;

export type SearchMode = (typeof SEARCH_MODES)[number];

/** Vocabulary bank — includes exact-match Strict. */
export const VOCAB_SEARCH_MODES = SEARCH_MODES;

export const DEFAULT_SEARCH_MODE: SearchMode = "contains";
export const SEARCH_MODE_STORAGE_KEY = "notoria.search.mode";

export function isSearchMode(value: unknown): value is SearchMode {
  return (
    value === "strict" || value === "contains" || value === "fuzzy"
  );
}

/** Similarity threshold for pg_trgm / client fuzzy — tighter for short queries. */
export function fuzzyThresholdForQuery(normalized: string): number {
  const len = normalized.length;
  if (len <= 2) return 0.55;
  if (len <= 4) return 0.4;
  if (len <= 7) return 0.32;
  return 0.28;
}

/** Max Levenshtein distance allowed for client-side fuzzy matching. */
export function fuzzyMaxDistance(normalized: string): number {
  const len = normalized.length;
  if (len <= 2) return 0;
  if (len <= 4) return 1;
  if (len <= 7) return 2;
  return 3;
}

export function readStoredSearchMode(
  key: string = SEARCH_MODE_STORAGE_KEY,
  allowed: readonly SearchMode[] = SEARCH_MODES,
): SearchMode {
  if (typeof window === "undefined") return DEFAULT_SEARCH_MODE;
  try {
    const raw = window.localStorage.getItem(key);
    if (isSearchMode(raw) && allowed.includes(raw)) return raw;
    return DEFAULT_SEARCH_MODE;
  } catch {
    return DEFAULT_SEARCH_MODE;
  }
}

export function writeStoredSearchMode(
  mode: SearchMode,
  key: string = SEARCH_MODE_STORAGE_KEY,
) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, mode);
  } catch {
    // ignore quota / private mode
  }
}
