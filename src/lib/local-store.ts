/**
 * Wishlist + Recently Viewed — sirf is phone/browser mein (localStorage).
 * Koi account ya server nahi chahiye; WebView app mein bhi kaam karta hai.
 */

const WISHLIST_KEY = "maba-wishlist";
const RECENT_KEY = "maba-recently-viewed";
const RECENT_MAX = 10;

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
