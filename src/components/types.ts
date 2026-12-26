export type AppItem = {
  id: string;
  name: string;
  developer: string;
  version: string;
  category: string;
  description: string;
  icon_url: string | null;
  apk_size: number | null;
  downloads: number;
  /** Android package name, optional (migration 0007) — hisaab ping ke liye. */
  package_name: string | null;
  /** Public screenshot URLs (3 per app, migration 0006). */
  screenshots: string[];
  created_at: string;
};

export type Account = {
  email: string;
  name: string | null;
  place: string | null;
  purpose: string | null;
  language: string | null;
  avatar_url: string | null;
  /** Account review status: 'pending' | 'approved' | 'rejected' | 'banned' (migrations 0002 + 0003). */
  status: string | null;
  review_note: string | null;
  /** Ban (migration 0003): kab ban hua + kab tak (null = permanent ban). */
  banned_at: string | null;
  ban_until: string | null;
  /** Username/password login (migration 0004). */
  username: string | null;
  has_password: boolean;
};

export type MeResponse = {
  account: Account | null;
  bannedEmail: string | null;
};

/** Ban appeal ki haalat — GET /api/auth/appeal-status ka jawab. */
export type AppealInfo = {
  id: string;
  status: string;
  message: string;
  created_at: string;
  decided_at: string | null;
  decided_note: string | null;
};

export type AppealStatusResponse = {
  banned: {
    ban_until: string | null;
    review_note: string | null;
    banned_at: string | null;
    auto_banned?: boolean;
  } | null;
  appeal: AppealInfo | null;
};

/** POST /api/auth/complete-profile ka jawab: status batata hai account chala ya review mein gaya. */
export type CompleteProfileResponse = {
  ok: boolean;
  status?: "pending" | "approved" | "rejected" | "banned";
  account?: Account | null;
};

export type ReleaseItem = {
  id: string;
  name: string;
  developer: string;
  version: string;
  category: string;
  description: string;
  icon_url: string | null;
  /** Blob pathname (ya full URL) — admin review mein APK try karne ke liye. */
  apk_url: string | null;
  apk_size: number | null;
  package_name: string | null;
  status: string;
  submitter_email: string;
  proof_email: string;
  proof_phone: string;
  /** Reject ki wajah (agar reject hui ho). */
  rejection_note: string | null;
  /** Screenshots (3 per app, migration 0006). */
  screenshots: string[];
  /** Update row ho to woh LIVE app jisay ye replace karegi. */
  replaces_id: string | null;
  replaces_name: string | null;
  replaces_version: string | null;
  /** Band karne ki wajah (status 'disabled' par) + kul downloads. */
  disabled_note: string | null;
  downloads: number;
  created_at: string;
};

/**
 * Developer ki apni app — GET /api/apps/mine ka jawab. Proof contact
 * details kabhi nahi aati; status / rejection_note / replaces info aati hai
 * taake developer ko apni apps ki haalat nazar aaye.
 */
export type MyAppItem = {
  id: string;
  name: string;
  developer: string;
  version: string;
  category: string;
  description: string;
  icon_url: string | null;
  screenshots: string[];
  apk_size: number | null;
  downloads: number;
  status: string;
  rejection_note: string | null;
  /** Band karne ki wajah (migration 0007) — status 'disabled' par dikhti hai. */
  disabled_note: string | null;
  /** Android package name, optional (migration 0007). */
  package_name: string | null;
  replaces_id: string | null;
  replaces_name: string | null;
  replaces_version: string | null;
  created_at: string;
};

/** Owner ke liye account review — GET /api/admin/accounts ka jawab. */
export type AdminAccountItem = {
  id: string;
  email: string;
  username: string | null;
  name: string | null;
  place: string | null;
  purpose: string | null;
  status: string;
  review_note: string | null;
  reviewed_at: string | null;
  created_at: string;
  banned_at: string | null;
  ban_until: string | null;
  auto_banned: boolean;
  failed_login_count: number;
};

export const CATEGORIES = [
  "Sab",
  "Games",
  "Apps",
  "Video",
  "Music",
  "Tools",
  "Education",
] as const;

/** Backend stores machine values; the UI shows Roman Urdu labels. */
export const PURPOSES = [
  { value: "download", label: "Sirf Download" },
  { value: "upload", label: "Sirf Upload" },
  { value: "both", label: "Dono" },
] as const;

export function purposeLabel(value: string | null | undefined): string {
  return (
    PURPOSES.find((p) => p.value === value)?.label ?? value ?? "—"
  );
}

export const LANGUAGES = [
  "Roman Urdu",
  "Urdu",
  "English",
  "Punjabi",
  "Sindhi",
  "Pashto",
  "Balochi",
  "Hindi",
  "Arabic",
  "Turkish",
  "Persian",
  "French",
  "German",
  "Spanish",
  "Italian",
  "Portuguese",
  "Russian",
  "Chinese",
  "Japanese",
  "Korean",
  "Bengali",
  "Tamil",
  "Telugu",
  "Malay",
  "Indonesian",
  "Thai",
  "Vietnamese",
  "Dutch",
  "Swedish",
] as const;

export function formatSize(bytes: number | null | undefined): string {
  if (bytes === null || bytes === undefined || Number.isNaN(bytes)) return "—";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024)
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

export function formatDownloads(n: number | null | undefined): string {
  if (n === null || n === undefined || Number.isNaN(n)) return "0";
  return n.toLocaleString("en-US");
}

export function formatDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export function initialsOf(name: string | null | undefined, email?: string): string {
  const src = (name ?? "").trim() || (email ?? "").trim();
  if (!src) return "M";
  const parts = src.split(/\s+/);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return src.slice(0, 2).toUpperCase();
}

/** Read a Roman-Urdu error message from an API response, if any. */
export async function apiErrorMessage(
  res: Response,
  fallback: string,
): Promise<string> {
  try {
    const data: unknown = await res.json();
    if (data && typeof data === "object") {
      const d = data as Record<string, unknown>;
      for (const key of ["message", "error", "detail"]) {
        if (typeof d[key] === "string" && (d[key] as string).trim())
          return d[key] as string;
      }
    }
  } catch {
    // Response had no JSON body — use the fallback.
  }
  return fallback;
}

export async function apiJson<T>(res: Response, fallback: string): Promise<T> {
  if (!res.ok) throw new Error(await apiErrorMessage(res, fallback));
  return (await res.json()) as T;
}
