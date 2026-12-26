import { NextResponse } from 'next/server';
import { getSql, firstRow, singleRow } from '@/lib/db';
import { deleteBlobByUrl, uploadBlobFile } from '@/lib/storage';
import { getSessionEmail, denyIfBanned, isAccountApproved } from '@/lib/auth';
import { toSafeProfile } from '@/lib/types';
import { err, serverError } from '@/lib/http';

export const dynamic = 'force-dynamic';

const ALLOWED_IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'];

function sanitizeFileName(name: string): string {
  return name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 80) || 'photo';
}

/** POST /api/auth/photo — FormData field `photo` (image only). Requires session. */
export async function POST(req: Request) {
  try {
    const email = await getSessionEmail();
    if (!email) return err('Login karen.', 401);
    const banMsg = await denyIfBanned(email);
    if (banMsg) return err(banMsg, 403);
    if (!(await isAccountApproved(email))) {
      return err('Aap ka account abhi review mein hai. Approve hone ke baad photo laga sakenge.', 403);
    }

    const form = await req.formData().catch(() => null);
    const photo = form?.get('photo');
    if (!photo || !(photo instanceof File) || photo.size === 0) {
      return err('Photo select karen.', 400);
    }
    // Android picker kabhi type khaali deta hai — extension se pehchano.
    const extType: Record<string, string> = {
      png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg',
      webp: 'image/webp', gif: 'image/gif',
    };
    const nameExt = sanitizeFileName(photo.name).split('.').pop()?.toLowerCase() || '';
    const photoType = ALLOWED_IMAGE_TYPES.includes(photo.type)
      ? photo.type
      : extType[nameExt];
    if (!photoType) {
      return err('Sirf PNG, JPG, WEBP ya GIF photo allowed hai.', 400);
    }
    if (photo.size > 4 * 1024 * 1024) {
      return err('Photo bohat bari hai — chhoti photo select karo.', 400);
    }

    const sql = getSql();
    const profileRows = await sql`
      SELECT avatar_url FROM profiles WHERE email = ${email} LIMIT 1
    `;
    const oldUrl =
      (firstRow(profileRows) as { avatar_url: string | null } | null)?.avatar_url ?? null;

    const ext = extType[nameExt] ? nameExt : 'jpg';
    const path = `avatars/${email}/${Date.now()}.${ext}`;
    let avatarUrl: string;
    try {
      ({ url: avatarUrl } = await uploadBlobFile(
        path,
        Buffer.from(await photo.arrayBuffer()),
        photoType,
      ));
    } catch (e) {
      console.error('[photo] avatar upload failed:', e);
      return err('Photo upload nahi ho saki. Dobara koshish karen.', 500);
    }

    let data: Record<string, unknown>;
    try {
      const rows = await sql`
        UPDATE profiles SET avatar_url = ${avatarUrl}
        WHERE email = ${email} RETURNING *
      `;
      data = singleRow(rows) as Record<string, unknown>;
    } catch (e) {
      // Roll back the orphaned file if the profile update failed.
      await deleteBlobByUrl(avatarUrl);
      throw e;
    }

    // Delete the previous avatar file, if any (best-effort).
    // Legacy (Supabase) URLs are left alone — deleteBlobByUrl only removes Blob files.
    if (oldUrl && oldUrl !== avatarUrl) {
      await deleteBlobByUrl(oldUrl);
    }

    return NextResponse.json({ ok: true, avatar_url: avatarUrl, account: toSafeProfile(data) });
  } catch (e) {
    if (e instanceof Error && e.message.startsWith('Missing environment variable')) {
      return err('Server ki setting mukammal nahi. Owner se rabta karen.', 500);
    }
    return serverError(e);
  }
}

/** DELETE /api/auth/photo — removes the file and clears avatar_url. Requires session. */
export async function DELETE() {
  try {
    const email = await getSessionEmail();
    if (!email) return err('Login karen.', 401);
    const photoBanMsg = await denyIfBanned(email);
    if (photoBanMsg) return err(photoBanMsg, 403);
    if (!(await isAccountApproved(email))) {
      return err('Aap ka account abhi review mein hai.', 403);
    }

    const sql = getSql();
    const profileRows = await sql`
      SELECT avatar_url FROM profiles WHERE email = ${email} LIMIT 1
    `;
    const oldUrl =
      (firstRow(profileRows) as { avatar_url: string | null } | null)?.avatar_url ?? null;

    if (oldUrl) {
      await deleteBlobByUrl(oldUrl);
    }
    await sql`
      UPDATE profiles SET avatar_url = NULL WHERE email = ${email}
    `;

    return NextResponse.json({ ok: true });
  } catch (e) {
    if (e instanceof Error && e.message.startsWith('Missing environment variable')) {
      return err('Server ki setting mukammal nahi. Owner se rabta karen.', 500);
    }
    return serverError(e);
  }
}
