import { NextResponse } from "next/server";
import { goTarget, openedByPerson } from "@/lib/goLink.mjs";

const API = (process.env.BACKEND_API_BASE || process.env.NEXT_PUBLIC_API_URL || "http://localhost:5050").replace(/\/+$/, "").replace(/\/api$/, "");
// Someone is waiting to get into their lesson.
const WAIT_MS = 4000;

export async function GET(request, { params }) {
  const { token } = await params;
  const { searchParams } = new URL(request.url);
  const target = await goTarget({
    token,
    code: searchParams.get("m"),
    ask: async () => {
      const query = new URLSearchParams({ s: searchParams.get("s") || "", click: openedByPerson(request.method, request.headers) ? "1" : "0" });
      const response = await fetch(`${API}/api/lesson-links/${encodeURIComponent(token)}?${query}`, {
        // Who is signed in here, so an admin trying the link isn't counted.
        headers: { accept: "application/json", cookie: request.headers.get("cookie") || "" },
        cache: "no-store",
        signal: AbortSignal.timeout(WAIT_MS),
      });
      return { status: response.status, body: await response.json().catch(() => null) };
    },
  });
  const response = NextResponse.redirect(new URL(target, request.url), 302);
  response.headers.set("Cache-Control", "no-store");
  response.headers.set("Referrer-Policy", "no-referrer");
  response.headers.set("X-Robots-Tag", "noindex");
  return response;
}
