/**
 * Username + password ki checking — signup, purana-account migration,
 * password reset aur set-credentials, sab yahin se guzarte hain.
 * Username unique (case-insensitive), reserved naam band, password
 * kam se kam 8 characters. Hash hamesha bcrypt (lib/auth.ts).
 */
import { isUsernameTaken } from './auth';
import {
  isReservedUsername,
  isValidPassword,
  isValidUsername,
  normalizeUsername,
} from './types';

export type CredentialsCheck =
  | { ok: true; username: string }
  | { ok: false; status: number; error: string; code: string };

export async function checkUsernamePassword(
  rawUsername: string,
  password: string,
  excludeEmail?: string,
): Promise<CredentialsCheck> {
  if (!rawUsername || !isValidUsername(rawUsername)) {
    return {
      ok: false,
      status: 400,
      error:
        'Username 3-20 characters ka ho — sirf letters, numbers, underscore aur dot.',
      code: 'username_invalid',
    };
  }
  const username = normalizeUsername(rawUsername);
  if (isReservedUsername(username)) {
    return {
      ok: false,
      status: 400,
      error: 'Ye username istemal nahi ho sakta. Koi aur chuno.',
      code: 'username_reserved',
    };
  }
  if (!isValidPassword(password)) {
    return {
      ok: false,
      status: 400,
      error: 'Password kam se kam 8 characters ka ho.',
      code: 'password_too_short',
    };
  }
  if (await isUsernameTaken(username, excludeEmail)) {
    return {
      ok: false,
      status: 409,
      error: 'Ye username pehle se liya gaya hai. Koi aur chuno.',
      code: 'username_taken',
    };
  }
  return { ok: true, username };
}
