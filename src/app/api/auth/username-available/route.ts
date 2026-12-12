import { NextResponse } from 'next/server';
import { isUsernameTaken } from '@/lib/auth';
import {
  isReservedUsername,
  isValidUsername,
  normalizeUsername,
} from '@/lib/types';
import { serverError } from '@/lib/http';

export const dynamic = 'force-dynamic';

/**
 * GET /api/auth/username-available?username=ali_123
 * Signup form mein live check ke liye. Jawab: { available, reason? }
 * reason: 'invalid' | 'reserved' | 'taken'. Koi personal data nahi jata.
 */
export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    const raw = (url.searchParams.get('username') ?? '').trim();
    if (!raw || !isValidUsername(raw)) {
      return NextResponse.json({ available: false, reason: 'invalid' });
    }
    const username = normalizeUsername(raw);
    if (isReservedUsername(username)) {
      return NextResponse.json({ available: false, reason: 'reserved' });
    }
    if (await isUsernameTaken(username)) {
      return NextResponse.json({ available: false, reason: 'taken' });
    }
    return NextResponse.json({ available: true, username });
  } catch (e) {
    return serverError(e);
  }
}
