/**
 * Shared row types for the MABA App Store backend.
 * These mirror the tables created in supabase/migrations/0001_init.sql
 * (now also in .neon/01_schema.sql for Neon).
 * Keep them in sync with the migration if the schema changes.
 */

export type Purpose = 'download' | 'upload' | 'both';
export type AppStatus = 'pending' | 'approved' | 'rejected' | 'disabled';
/**
 * 'disabled' (migration 0007): band ki hui live app — public se gayab,
 * Meri Apps mein "Band hai" badge + disabled_note. Sirf owner enable
 * kar sakta hai (wapas 'approved').
 */

/**
 * Account review status (migration 0002_account_review.sql + 0003_account_ban.sql).
 * - 'pending': naya account, owner ki approval ka wait kar raha hai.
 *   Aise account ko session nahi milta — login, release aur photo band hain.
 * - 'approved': account chal raha hai (purane accounts backfill se approved).
 * - 'rejected': owner ne reject kar diya — dobara code nahi milega.
 * - 'banned': owner ne account ban kar diya — login, release, photo aur
 *   profile update sab band hain; us ki apps public store se gayab ho jati
 *   hain. Ban ki muddat khatam hote hi account khud-bakhud 'approved' ho
 *   jata hai (ban_until null = permanent ban, kabhi khatam nahi hota).
 * Owner email (OWNER_EMAIL) ko review ki zaroorat nahi — hamesha approved.
 */
export type AccountStatus = 'pending' | 'approved' | 'rejected' | 'banned';

export interface Profile {
  id: string;
  email: string;
  name: string | null;
  place: string | null;
  purpose: Purpose | null;
  language: string | null;
  avatar_url: string | null;
  created_at: string;
  retired_at: string | null;
  status: AccountStatus;
  review_note: string | null;
  reviewed_at: string | null;
  /** Ban (migration 0003): kab ban hua + kab tak (null = permanent ban). */
  banned_at: string | null;
  ban_until: string | null;
  /** Username/password login (migration 0004): username lowercase store hota hai. */
  username: string | null;
  /**
   * Password ke liye client ko sirf ye pata hota hai ke password set hai ya
   * nahi — hash kabhi client ko nahi bheja jata (toSafeProfile use karen).
   */
  has_password: boolean;
}

/**
 * DB row se client-safe profile: password_hash (aur koi bhi future
 * sensitive column) yahan drop ho jata hai. Jo route bhi profile client ko
 * bhejta hai, use hamesha is se guzarna chahiye.
 */
export function toSafeProfile(
  row: Record<string, unknown> | null | undefined,
): Profile | null {
  if (!row || typeof row !== 'object') return null;
  return {
    id: String(row.id ?? ''),
    email: String(row.email ?? ''),
    name: (row.name as string | null) ?? null,
    place: (row.place as string | null) ?? null,
    purpose: (row.purpose as Purpose | null) ?? null,
    language: (row.language as string | null) ?? null,
    avatar_url: (row.avatar_url as string | null) ?? null,
    created_at: String(row.created_at ?? ''),
    retired_at: (row.retired_at as string | null) ?? null,
    status: (row.status as AccountStatus) ?? 'pending',
    review_note: (row.review_note as string | null) ?? null,
    reviewed_at: (row.reviewed_at as string | null) ?? null,
    banned_at: (row.banned_at as string | null) ?? null,
    ban_until: (row.ban_until as string | null) ?? null,
    username: (row.username as string | null) ?? null,
    has_password: Boolean(row.password_hash),
  };
}

/** Ban ki appeal (migration 0004, `appeals` table). */
export type AppealStatus = 'pending' | 'approved' | 'rejected';

export interface Appeal {
  id: string;
  email: string;
  message: string;
  status: AppealStatus;
  created_at: string;
  decided_at: string | null;
  decided_note: string | null;
  /** Appeal ke waqt ka snapshot (migration 0011). */
  username?: string | null;
  ban_reason?: string | null;
}

export interface AppRow {
  id: string;
  name: string;
  developer: string | null;
  version: string | null;
  category: string | null;
  description: string | null;
  icon_url: string | null;
  apk_url: string | null;
  apk_size: number | null;
  downloads: number;
  status: AppStatus;
  submitter_email: string | null;
  proof_email: string | null;
  proof_phone: string | null;
  rejection_note: string | null;
  /** Band karne ki wajah (migration 0007) — sirf owner/developer ko dikhti hai, public kabhi nahi. */
  disabled_note: string | null;
  /** Android package name, optional (migration 0007) — country control / block ki key. */
  package_name: string | null;
  /** Public Blob URLs — har app ke liye exactly 3 (migration 0006, jsonb). */
  screenshots: string[] | null;
  /** Update row ho to woh LIVE app jisay approve hote hi replace karegi (migration 0006). */
  replaces_id: string | null;
  created_at: string;
}

/** jsonb column kabhi array, kabhi JSON string, kabhi null aa sakta hai — hamesha string[] banao. */
export function toStringArray(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value.filter((v): v is string => typeof v === 'string');
  }
  if (typeof value === 'string') {
    try {
      const parsed: unknown = JSON.parse(value);
      if (Array.isArray(parsed)) {
        return parsed.filter((v): v is string => typeof v === 'string');
      }
    } catch {
      return [];
    }
  }
  return [];
}

/** Public shape of an app — never leaks proof/submitter contact details. */
export type PublicApp = Omit<
  AppRow,
  'submitter_email' | 'proof_email' | 'proof_phone' | 'rejection_note' | 'disabled_note' | 'replaces_id'
>;

export function toPublicApp(row: AppRow): PublicApp {
  // Strip private fields by omitting them (no unused locals).
  const pub: PublicApp = {
    id: row.id,
    name: row.name,
    developer: row.developer,
    version: row.version,
    category: row.category,
    description: row.description,
    icon_url: row.icon_url,
    apk_url: row.apk_url,
    apk_size: row.apk_size,
    downloads: row.downloads,
    status: row.status,
    package_name: row.package_name ?? null,
    screenshots: toStringArray(row.screenshots),
    created_at: row.created_at,
  };
  return pub;
}

export const PURPOSES: Purpose[] = ['download', 'upload', 'both'];

export function isValidEmail(email: string): boolean {
  // Pragmatic check: one @, non-empty local + domain with a dot. Good enough
  // for a verification-code flow (the code itself proves ownership).
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email);
}

/**
 * Username: 3-20 chars, letters/numbers/underscore/dot. Dot/underscore
 * shuru ya aakhir mein nahi, aur lagataar do dots bhi nahi — taake
 * username saaf aur pehchanne mein asaan rahe.
 */
export function isValidUsername(username: string): boolean {
  const u = username.trim();
  if (!/^[a-zA-Z0-9_.]{3,20}$/.test(u)) return false;
  if (/^[._]/.test(u) || /[._]$/.test(u)) return false;
  if (u.includes('..')) return false;
  return true;
}

/** Reserved usernames — koi user ye nahi le sakta (dhoka rokne ke liye). */
export const RESERVED_USERNAMES = new Set([
  'admin',
  'administrator',
  'maba',
  'maba.tech',
  'maba_tech',
  'mabatech',
  'maba_app_store',
  'mabaappstore',
  'owner',
  'support',
  'official',
  'system',
  'moderator',
  'mod',
  'staff',
  'team',
  'help',
  'root',
  'superadmin',
  'store',
  'appstore',
  'playstore',
  'google',
  'security',
  'verify',
  'verified',
]);

export function isReservedUsername(username: string): boolean {
  return RESERVED_USERNAMES.has(normalizeUsername(username));
}

/** Password kam se kam 8 characters (zyada se zyada 128). */
export const MIN_PASSWORD_LENGTH = 8;
export function isValidPassword(password: string): boolean {
  return password.length >= MIN_PASSWORD_LENGTH && password.length <= 128;
}

/**
 * Username hamesha lowercase store/likha jata hai — is se login lookup
 * exact match hoti hai aur `lower(username)` unique index ke saath do
 * spellings kabhi nahi banti. Pehle isValidUsername se check karen.
 */
export function normalizeUsername(username: string): string {
  return username.trim().toLowerCase();
}

/** Lowercase + trim so the same address can never register twice with different casing. */
export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}
