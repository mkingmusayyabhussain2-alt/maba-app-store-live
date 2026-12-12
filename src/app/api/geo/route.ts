import { NextResponse } from "next/server";

// Visitor ka mulk sirf language auto-detect ke liye — koi tracking,
// koi storage nahi. Vercel ka x-vercel-ip-country header.
// Download site (alag origin) bhi yehi endpoint use karti hai,
// is liye sirf usi origin ko CORS ijazat hai.
const DOWNLOAD_ORIGIN = "https://maba-app-store-download.vercel.app";

function corsHeaders(req: Request): Record<string, string> {
  return req.headers.get("origin") === DOWNLOAD_ORIGIN
    ? {
        "Access-Control-Allow-Origin": DOWNLOAD_ORIGIN,
        "Access-Control-Allow-Methods": "GET, OPTIONS",
        Vary: "Origin",
      }
    : {};
}

export async function GET(req: Request) {
  const raw = req.headers.get("x-vercel-ip-country");
  const country =
    raw && /^[A-Za-z]{2}$/.test(raw) ? raw.toUpperCase() : null;
  return NextResponse.json(
    { country },
    { headers: { "Cache-Control": "no-store", ...corsHeaders(req) } },
  );
}

export async function OPTIONS(req: Request) {
  return new NextResponse(null, { status: 204, headers: corsHeaders(req) });
}
