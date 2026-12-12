import { NextResponse } from 'next/server';
import { getSql, firstRow, singleRow, isUniqueViolation } from '@/lib/db';
import {
  assertEmailUsable,
  clearVerifyCookie,
  createSession,
  denyIfBanned,
  getCredentialsState,
  getProfileReview,
  getVerifiedEmail,
  hashPassword,
  isOwnerEmail,
  setSessionCookie,
} from '@/lib/auth';
import { checkUsernamePassword } from '@/lib/credentials';
import { PURPOSES, toSafeProfile, type Purpose } from '@/lib/types';
import { err, serverError } from '@/lib/http';

export const dynamic = 'force-dynamic';

/**
 * POST /api/auth/complete-profile
 *   { name, place, purpose, language, username, password }
 * Requires the `maba_verify` cookie (email aik baar OTP se verify hua).
 *
 * Owner ka naya rule: OTP sirf aik baar — account banane ya purane
 * account par username/password set karne ke liye. Us ke baad login
 * SIRF username + password se hota hai, OTP/email se kabhi nahi.
 *
 * - NAYA email: username+password ke saath profile banta hai, status
 *   'pending' (owner approve kare ga) — session nahi. Owner email
 *   'approved' + session.
 * - PURANA profile baghair username/password: yahin username+password
 *   set hota hai (migration). Approved ho to session, pending ho to
 *   pending notice (session nahi).
 * - PURANA profile username/password ke saath: 409 use_password —
 *   OTP se session kabhi nahi milta.
 */
export async function POST(req: Request) {
  try {
    const email = await getVerifiedEmail();
    if (!email) {
      return err('Pehle email verify karen. Code dobara mangwayen.', 401);
    }

    const body = (await req.json().catch(() => null)) as {
      name?: unknown;
      place?: unknown;
      purpose?: unknown;
      language?: unknown;
      username?: unknown;
      password?: unknown;
    } | null;
    const name = typeof body?.name === 'string' ? body.name.trim() : '';
    const place = typeof body?.place === 'string' ? body.place.trim() : '';
    const purpose = typeof body?.purpose === 'string' ? body.purpose.trim() : '';
    const language =
      typeof body?.language === 'string' && body.language.trim()
        ? body.language.trim().slice(0, 50)
        : 'Roman Urdu';
    const rawUsername = typeof body?.username === 'string' ? body.username.trim() : '';
    const password = typeof body?.password === 'string' ? body.password : '';

    const sql = getSql();
    const owner = isOwnerEmail(email);
    const existing = await getProfileReview(email);

    // ---- Purana profile ----
    if (existing) {
      if (existing.retired_at) {
        return err('Is email par dobara account nahi ban sakta.', 403);
      }
      if (existing.status === 'rejected' && !owner) {
        return err('Aap ka account reject kar diya gaya hai. Dobara account nahi ban sakta.', 403);
      }
      if (existing.status === 'banned' && !owner) {
        const banMsg = await denyIfBanned(email);
        if (banMsg) return err(banMsg, 403);
      }

      const creds = await getCredentialsState(email);
      if (creds.hasCredentials) {
        // OTP se login band hai — username/password hi chalega.
        return err(
          'Is email par username aur password set hai. OTP se login nahi hoga — apne username aur password se login karo.',
          409,
          { code: 'use_password' },
        );
      }

      // Migration: purane account par username+password set karo.
      const check = await checkUsernamePassword(rawUsername, password, email);
      if (!check.ok) return err(check.error, check.status, { code: check.code });
      const passwordHash = await hashPassword(password);
      let account: Record<string, unknown> | null;
      try {
        const rows = await sql`
          UPDATE profiles
          SET username = ${check.username},
              password_hash = ${passwordHash},
              name = COALESCE(NULLIF(${name.slice(0, 100)}, ''), name),
              place = COALESCE(NULLIF(${place.slice(0, 100)}, ''), place),
              purpose = COALESCE(${PURPOSES.includes(purpose as Purpose) ? purpose : null}::text, purpose),
              language = ${language}
          WHERE email = ${email}
          RETURNING *
        `;
        account = firstRow(rows) as Record<string, unknown> | null;
      } catch (e) {
        if (isUniqueViolation(e)) {
          return err('Ye username pehle se liya gaya hai. Koi aur chuno.', 409, {
            code: 'username_taken',
          });
        }
        throw e;
      }

      if (existing.status === 'pending' && !owner) {
        const res = NextResponse.json({
          ok: true,
          status: 'pending',
          account: toSafeProfile(account),
        });
        clearVerifyCookie(res);
        return res;
      }
      const token = await createSession(email);
      const res = NextResponse.json({
        ok: true,
        status: 'approved',
        account: toSafeProfile(account),
      });
      setSessionCookie(res, token);
      clearVerifyCookie(res);
      return res;
    }

    // ---- Naya account ----
    if (!name) return err('Apna naam likhen.', 400);
    if (!PURPOSES.includes(purpose as Purpose)) {
      return err('Purpose theek nahi hai.', 400);
    }
    const unusable = await assertEmailUsable(email);
    if (unusable) return err(unusable, 403);

    const check = await checkUsernamePassword(rawUsername, password, email);
    if (!check.ok) return err(check.error, check.status, { code: check.code });
    const passwordHash = await hashPassword(password);

    let data: Record<string, unknown> | null;
    try {
      const insertedRows = await sql`
        INSERT INTO profiles (email, name, place, purpose, language, status, username, password_hash)
        VALUES (${email}, ${name.slice(0, 100)}, ${place.slice(0, 100) || null}, ${purpose}, ${language}, ${owner ? 'approved' : 'pending'}, ${check.username}, ${passwordHash})
        RETURNING *
      `;
      data = singleRow(insertedRows) as Record<string, unknown>;
    } catch (e) {
      if (isUniqueViolation(e)) {
        // Email race ya username race — dono ka saaf jawab.
        const creds = await getCredentialsState(email);
        if (creds.exists) {
          return err('Is email par dobara account nahi ban sakta.', 403);
        }
        return err('Ye username pehle se liya gaya hai. Koi aur chuno.', 409, {
          code: 'username_taken',
        });
      }
      throw e;
    }

    if (!owner) {
      const res = NextResponse.json({
        ok: true,
        status: 'pending',
        account: toSafeProfile(data),
      });
      clearVerifyCookie(res);
      return res;
    }

    const token = await createSession(email);
    const res = NextResponse.json({
      ok: true,
      status: 'approved',
      account: toSafeProfile(data),
    });
    setSessionCookie(res, token);
    clearVerifyCookie(res);
    return res;
  } catch (e) {
    if (e instanceof Error && e.message.startsWith('Missing environment variable')) {
      return err('Server ki setting mukammal nahi. Owner se rabta karen.', 500);
    }
    return serverError(e);
  }
}
