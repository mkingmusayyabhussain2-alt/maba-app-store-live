/**
 * Wishlist + Recently Viewed — sirf is phone/browser mein (localStorage).
 * Koi account ya server nahi chahiye; WebView app mein bhi kaam karta hai.
 */

const WISHLIST_KEY = "maba-wishlist";
const RECENT_KEY = "maba-recently-viewed";
const RECENT_MAX = 10;
const SEARCH_HISTORY_KEY = "maba-search-history";
const SEARCH_HISTORY_MAX = 8;
const DOWNLOADS_KEY = "maba-download-history";
const DOWNLOADS_MAX = 20;

export type DownloadHistoryEntry = {
  package: string;
  name: string;
  time: number;
};

function readList(key: string): string[] {
  try {
    if (typeof window === "undefined") return [];
    const raw = window.localStorage.getItem(key);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((p): p is string => typeof p === "string");
  } catch {
    return [];
  }
}

function writeList(key: string, list: string[]): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(list));
  } catch {
    // Storage bhara ho ya blocked ho to khamoshi se chhoro.
  }
}

function notify(event: string): void {
  try {
    window.dispatchEvent(new CustomEvent(event));
  } catch {
    // ignore
  }
}

/** --- Wishlist (package names) --- */

export function getWishlist(): string[] {
  return readList(WISHLIST_KEY);
}

export function isWishlisted(pkg: string): boolean {
  return getWishlist().includes(pkg);
}

/** Wishlist mein add ya hatao; naya state (saved? true/false) deta hai. */
export function toggleWishlist(pkg: string): boolean {
  const list = getWishlist();
  const i = list.indexOf(pkg);
  let saved: boolean;
  if (i >= 0) {
    list.splice(i, 1);
    saved = false;
  } else {
    list.unshift(pkg);
    saved = true;
  }
  writeList(WISHLIST_KEY, list);
  notify("maba:wishlist-changed");
  return saved;
}

/** --- Recently Viewed (package names, nayi pehle, zyada se zyada 10) --- */

export function getRecentlyViewed(): string[] {
  return readList(RECENT_KEY);
}

export function pushRecentlyViewed(pkg: string): void {
  const list = getRecentlyViewed().filter((p) => p !== pkg);
  list.unshift(pkg);
  writeList(RECENT_KEY, list.slice(0, RECENT_MAX));
  notify("maba:recent-changed");
}

/** --- Search History (aakhri 8 searches, nayi pehle) --- */

export function getSearchHistory(): string[] {
  return readList(SEARCH_HISTORY_KEY);
}

export function pushSearchHistory(query: string): void {
  const q = query.trim();
  if (!q) return;
  const list = getSearchHistory().filter(
    (s) => s.toLowerCase() !== q.toLowerCase(),
  );
  list.unshift(q);
  writeList(SEARCH_HISTORY_KEY, list.slice(0, SEARCH_HISTORY_MAX));
  notify("maba:search-history-changed");
}

export function clearSearchHistory(): void {
  writeList(SEARCH_HISTORY_KEY, []);
  notify("maba:search-history-changed");
}

/** --- Download History (Install dabaya — package, naam, waqt) --- */

function readDownloads(): DownloadHistoryEntry[] {
  try {
    if (typeof window === "undefined") return [];
    const raw = window.localStorage.getItem(DOWNLOADS_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (e): e is DownloadHistoryEntry =>
        !!e &&
        typeof e === "object" &&
        typeof (e as DownloadHistoryEntry).package === "string" &&
        typeof (e as DownloadHistoryEntry).name === "string" &&
        typeof (e as DownloadHistoryEntry).time === "number",
    );
  } catch {
    return [];
  }
}

export function getDownloadHistory(): DownloadHistoryEntry[] {
  return readDownloads();
}

export function pushDownloadHistory(pkg: string, name: string): void {
  const list = readDownloads().filter((e) => e.package !== pkg);
  list.unshift({ package: pkg, name, time: Date.now() });
  try {
    window.localStorage.setItem(
      DOWNLOADS_KEY,
      JSON.stringify(list.slice(0, DOWNLOADS_MAX)),
    );
  } catch {
    // Storage bhara ho ya blocked ho to khamoshi se chhoro.
  }
  notify("maba:downloads-changed");
}
