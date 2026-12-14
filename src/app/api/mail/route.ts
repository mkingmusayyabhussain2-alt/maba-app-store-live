import { NextResponse } from 'next/server';
import { getSql, firstRow } from '@/lib/db';
import { getSessionEmail } from '@/lib/auth';
import { err, serverError } from '@/lib/http';

export const dynamic = 'force-dynamic';

/** MABA Mail — apna inbox system. ID: username@maba.id */
async function ensureTable() {
  const sql = getSql();
  await sql`CREATE TABLE IF NOT EXISTS maba_mail (
    id BIGSERIAL PRIMARY KEY,
    from_username TEXT NOT NULL,
    to_username TEXT NOT NULL,
    subject TEXT NOT NULL DEFAULT '',
    body TEXT NOT NULL,
    is_read BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`;
  return sql;
}

async function myUsername(email: string) {
  const sql = getSql();
  const row = firstRow(await sql`SELECT username FROM profiles WHERE email = ${email}`);
  return (row?.username as string) || null;
}

export async function GET() {
  try {
    const email = await getSessionEmail();
    if (!email) return err('Pehle login karo.', 401);
    const me = await myUsername(email);
    if (!me) return err('Username set nahi hai.', 400);
    const sql = await ensureTable();
    const inbox = await sql`SELECT id, from_username, subject, body, is_read, created_at FROM maba_mail WHERE lower(to_username) = lower(${me}) ORDER BY created_at DESC LIMIT 50`;
    const sent = await sql`SELECT id, to_username, subject, body, created_at FROM maba_mail WHERE lower(from_username) = lower(${me}) ORDER BY created_at DESC LIMIT 50`;
    return NextResponse.json({ ok: true, mabaId: `${me}@maba.id`, inbox, sent });
  } catch (e) { return serverError(e); }
}

export async function POST(req: Request) {
  try {
    const email = await getSessionEmail();
    if (!email) return err('Pehle login karo.', 401);
    const me = await myUsername(email);
    if (!me) return err('Username set nahi hai.', 400);
    const body = (await req.json().catch(() => null)) as { to?: unknown; subject?: unknown; body?: unknown } | null;
    let to = typeof body?.to === 'string' ? body.to.trim() : '';
    to = to.replace(/@maba\.id$/i, '');
    const subject = typeof body?.subject === 'string' ? body.subject.trim().slice(0, 120) : '';
    const text = typeof body?.body === 'string' ? body.body.trim().slice(0, 2000) : '';
    if (!to || !text) return err('Kis ko bhejna hai aur paigham likho.', 400);
    const sql = await ensureTable();
    const target = firstRow(await sql`SELECT username FROM profiles WHERE lower(username) = lower(${to})`);
    if (!target) return err('Ye MABA ID nahi mili.', 404);
    await sql`INSERT INTO maba_mail (from_username, to_username, subject, body) VALUES (${me}, ${target.username as string}, ${subject}, ${text})`;
    return NextResponse.json({ ok: true });
  } catch (e) { return serverError(e); }
}
