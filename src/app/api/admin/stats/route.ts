import { NextResponse } from 'next/server';
import { getSql, toNumber } from '@/lib/db';
import { getSessionEmail, isOwnerEmail } from '@/lib/auth';
import { err, serverError } from '@/lib/http';

export const dynamic = 'force-dynamic';

/**
 * GET /api/admin/stats — owner only.
 * "Downloads ka hisaab": download_events se ginati.
 * - totals: har source ('download-site' / 'store-install') ke liye
 *   aaj (Pakistan time), pichhle 7 din, pichhle 30 din aur kul.
 * - topPackages: pichhle 30 din mein store ke andar sab se zyada
 *   download hone wali 10 apps.
 * - daily: pichhle 14 din ki rozana ginati (aaj samait, PKT).
 *
 * Din ki hadd Asia/Karachi se hai taake "aaj" owner ke din se mile.
 */

type SourceTotals = {
  today: number;
  last7: number;
  last30: number;
  all: number;
};

const EMPTY: SourceTotals = { today: 0, last7: 0, last30: 0, all: 0 };

export async function GET() {
  try {
    const email = await getSessionEmail();
    if (!email) return err('Login karen.', 401);
    if (!isOwnerEmail(email)) {
      return err('Ye page sirf owner ke liye hai.', 403);
    }

    const sql = getSql();

    const totalsRows = await sql`
      SELECT
        source,
        count(*) AS all_count,
        count(*) FILTER (WHERE created_at >= b.today_start) AS today_count,
        count(*) FILTER (
          WHERE created_at >= b.today_start - interval '6 days'
        ) AS last7_count,
        count(*) FILTER (
          WHERE created_at >= b.today_start - interval '29 days'
        ) AS last30_count
      FROM download_events,
        (
          SELECT
            ((now() AT TIME ZONE 'Asia/Karachi')::date)::timestamp
              AT TIME ZONE 'Asia/Karachi' AS today_start
        ) b
      GROUP BY source, b.today_start
    `;

    const topRows = await sql`
      SELECT package, count(*) AS count
      FROM download_events,
        (
          SELECT
            ((now() AT TIME ZONE 'Asia/Karachi')::date)::timestamp
              AT TIME ZONE 'Asia/Karachi' AS today_start
        ) b
      WHERE source = 'store-install'
        AND package IS NOT NULL
        AND created_at >= b.today_start - interval '29 days'
      GROUP BY package
      ORDER BY count DESC, package ASC
      LIMIT 10
    `;

    const dailyRows = await sql`
      WITH days AS (
        SELECT generate_series(
          (now() AT TIME ZONE 'Asia/Karachi')::date - 13,
          (now() AT TIME ZONE 'Asia/Karachi')::date,
          interval '1 day'
        )::date AS day
      )
      SELECT
        to_char(d.day, 'YYYY-MM-DD') AS date,
        count(e.id) FILTER (WHERE e.source = 'download-site')
          AS download_site,
        count(e.id) FILTER (WHERE e.source = 'store-install')
          AS store_install
      FROM days d
      LEFT JOIN download_events e
        ON (e.created_at AT TIME ZONE 'Asia/Karachi')::date = d.day
      GROUP BY d.day
      ORDER BY d.day ASC
    `;

    const totals: Record<string, SourceTotals> = {
      'download-site': { ...EMPTY },
      'store-install': { ...EMPTY },
    };
    for (const row of totalsRows as Record<string, unknown>[]) {
      const source = String(row.source ?? '');
      if (!(source in totals)) continue;
      totals[source] = {
        today: toNumber(row.today_count) ?? 0,
        last7: toNumber(row.last7_count) ?? 0,
        last30: toNumber(row.last30_count) ?? 0,
        all: toNumber(row.all_count) ?? 0,
      };
    }

    return NextResponse.json({
      totals,
      topPackages: (topRows as Record<string, unknown>[]).map((row) => ({
        package: String(row.package ?? ''),
        count: toNumber(row.count) ?? 0,
      })),
      daily: (dailyRows as Record<string, unknown>[]).map((row) => {
        const downloadSite = toNumber(row.download_site) ?? 0;
        const storeInstall = toNumber(row.store_install) ?? 0;
        return {
          date: String(row.date ?? ''),
          downloadSite,
          storeInstall,
          total: downloadSite + storeInstall,
        };
      }),
    });
  } catch (e) {
    if (e instanceof Error && e.message.startsWith('Missing environment variable')) {
      return err('Server ki setting mukammal nahi. Owner se rabta karen.', 500);
    }
    return serverError(e);
  }
}
