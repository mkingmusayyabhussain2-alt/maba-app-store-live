import { NextResponse } from 'next/server';
import { getServiceClient } from '@/lib/supabase';

export const dynamic = 'force-dynamic';

/**
 * TEMPORARY one-time export route for the Supabase → Neon migration.
 * GET /api/admin/export?table=<name> with header x-export-key: <token>.
 * - No ?table: returns row counts per table + storage file lists (no rows).
 * - ?table=<one of the 7 tables>: returns all rows of that table (paged).
 * DELETE THIS FILE (and redeploy) as soon as the export is done.
 */
const EXPORT_KEY = '949cc064e3b833fab08b61d86ddb1302';
const TABLES = [
  'profiles',
  'verification_codes',
  'burned_emails',
  'apps',
  'sessions',
  'login_attempts',
  'appeals',
] as const;
const BUCKETS = ['apks', 'icons', 'avatars'] as const;

async function listAll(
  db: ReturnType<typeof getServiceClient>,
  bucket: string,
  prefix = '',
): Promise<string[]> {
  const { data, error } = await db.storage.from(bucket).list(prefix, { limit: 1000 });
  if (error || !data) return [];
  const out: string[] = [];
  for (const item of data) {
    const path = prefix ? `${prefix}/${item.name}` : item.name;
    if (item.id === null) {
      // Folder — recurse one more level.
      out.push(...(await listAll(db, bucket, path)));
    } else {
      out.push(path);
    }
  }
  return out;
}

export async function GET(req: Request) {
  if (req.headers.get('x-export-key') !== EXPORT_KEY) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }
  const db = getServiceClient();
  const table = new URL(req.url).searchParams.get('table');

  if (table && (TABLES as readonly string[]).includes(table)) {
    const rows: unknown[] = [];
    let from = 0;
    for (;;) {
      const { data, error } = await db
        .from(table)
        .select('*')
        .range(from, from + 999);
      if (error) {
        return NextResponse.json({ error: error.message, table }, { status: 500 });
      }
      rows.push(...(data ?? []));
      if (!data || data.length < 1000) break;
      from += 1000;
    }
    return NextResponse.json({ table, count: rows.length, rows });
  }

  const counts: Record<string, number> = {};
  for (const t of TABLES) {
    const { count } = await db.from(t).select('*', { count: 'exact', head: true });
    counts[t] = count ?? 0;
  }
  const storage: Record<string, string[]> = {};
  for (const b of BUCKETS) {
    storage[b] = await listAll(db, b);
  }
  return NextResponse.json({ counts, storage });
}
