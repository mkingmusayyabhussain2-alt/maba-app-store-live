import { NextResponse } from "next/server";

// Visitor ka mulk sirf language auto-detect ke liye — koi tracking,
// koi storage nahi. Vercel ka x-vercel-ip-country header.
export async function GET(req: Request) {
  const raw = req.headers.get("x-vercel-ip-country");
  const country =
    raw && /^[A-Za-z]{2}$/.test(raw) ? raw.toUpperCase() : null;
  return NextResponse.json(
    { country },
    { headers: { "Cache-Control": "no-store" } },
  );
}
