/**
 * Anonymous device id — sirf ginati ke liye.
 *
 * Har browser/app-install ke liye localStorage mein aik random UUID
 * banta hai ('maba-device-id'). Ye kisi shakhs, account ya phone se
 * link nahi hota — owner ko sirf ye pata chalta hai ke kitne alag
 * devices store par active hain aur downloads kis device se hue.
 * Koi naam/email/IP kahin nahi jata.
 */

const KEY = "maba-device-id";
const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Maujooda device id lo, na ho to bana kar save karo. Fail ho to null. */
export function getOrCreateDeviceId(): string | null {
  try {
    const existing = window.localStorage.getItem(KEY);
    if (existing && UUID_RE.test(existing)) return existing;
    const id =
      typeof crypto !== "undefined" && "randomUUID" in crypto
        ? crypto.randomUUID()
        : null;
    if (!id) return null;
    window.localStorage.setItem(KEY, id);
    return id;
  } catch {
    return null;
  }
}
