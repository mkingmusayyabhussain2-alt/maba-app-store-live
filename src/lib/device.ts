/**
 * Server-side device id validation (track pings ke liye).
 * Sirf sahi shakal wala UUID qabool hai — lambi/ajeeb values ignore
 * ho jati hain taake hisaab spam se kharab na ho.
 */

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function cleanDeviceId(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (trimmed.length !== 36 || !UUID_RE.test(trimmed)) return null;
  return trimmed.toLowerCase();
}
