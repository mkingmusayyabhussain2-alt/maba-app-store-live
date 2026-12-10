import { NextResponse } from 'next/server';
import { getSql, firstRow, toNumber } from '@/lib/db';
import { isSubmitterActivelyBanned } from '@/lib/auth';
import {
  availabilityKeyForApp,
  getVisitorCountry,
  isAllowedInCountry,
} from '@/lib/availability';
import { toPublicApp, type AppRow } from '@/lib/types';
import { err, serverError } from '@/lib/http';

export const dynamic = 'force-dynamic';

/** Neon HTTP driver bigint columns ko string bhi de sakta hai — number mein badlo. */
function normalizeAppRow(row: AppRow): AppRow {
  return {
    ...row,
    apk_size: toNumber(row.apk_size),
    downloads: toNumber(row.downloads) ?? 0,
    screenshots: row.screenshots,
  };
}

/** GET /api/apps/[id] — app detail. Only APPROVED apps are visible (404 otherwise). A banned submitter's app is also hidden (404). Visitor ke mulk mein na chalne wali app bhi 404 (chhupti hai, jaisa aaj hota hai). */
export async function GET(
  req: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await ctx.params;
    const sql = getSql();
    const rows = await sql`
      SELECT * FROM apps
      WHERE id = ${id} AND status = 'approved'
      LIMIT 1
    `;
    const data = firstRow(rows as AppRow[]);
    if (!data) return err('App nahi mili.', 404);
    const appRow = normalizeAppRow(data);
    if (await isSubmitterActivelyBanned(appRow.submitter_email)) {
      return err('App nahi mili.', 404);
    }
    if (
      !(await isAllowedInCountry(
        availabilityKeyForApp(appRow),
        getVisitorCountry(req),
      ))
    ) {
      return err('App nahi mili.', 404);
    }
    return NextResponse.json({ app: toPublicApp(appRow) });
  } catch (e) {
    if (e instanceof Error && e.message.startsWith('Missing environment variable')) {
      return err('Server ki setting mukammal nahi. Owner se rabta karen.', 500);
    }
    return serverError(e);
  }
}
