import { NextResponse } from "next/server";

// The other /api requests are passed straight to the backend by the rewrite in
// next.config.mjs, but that leaves out Vercel's country header. This one
// request needs it: the backend picks the visitor's prices from it, and signs
// the country into the token that checkout uses.
const apiBase = (
  process.env.BACKEND_API_BASE ||
  process.env.NEXT_PUBLIC_API_URL ||
  "http://localhost:5050"
).replace(/\/+$/, "").replace(/\/api$/, "");

const TIMEOUT_MS = 14_000;

export async function GET(req) {
  const headers = {
    Accept: "application/json",
    // "XX" means unknown, so the backend never uses this server's own country.
    "x-vercel-ip-country": req.headers.get("x-vercel-ip-country") || "XX",
  };
  const forwardedFor = req.headers.get("x-forwarded-for");
  if (forwardedFor) headers["x-vercel-forwarded-for"] = forwardedFor;

  try {
    const response = await fetch(`${apiBase}/api/pricing/catalog`, {
      headers,
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    return NextResponse.json(await response.json(), {
      status: response.status,
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch {
    return NextResponse.json(
      { code: "PRICING_UNAVAILABLE", message: "Prices are temporarily unavailable. Please try again." },
      { status: 503, headers: { "Cache-Control": "private, no-store" } },
    );
  }
}
