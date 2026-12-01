// app/api/video-assets/route.js
//
// The addresses of the video call's large files, including the version the
// video server uses now, so pages can download them before a lesson.
import { NextResponse } from "next/server";
import { JITSI_DOMAIN } from "@/lib/jitsiConfig";
import { findVideoAssets } from "@/lib/videoCallAssets.mjs";

// Not prerendered: if the video server was unreachable during a build, that
// failure would be served until the next one.
export const dynamic = "force-dynamic";

const KEEP_MS = 10 * 60 * 1000;
let saved = { urls: [], at: 0 };

export async function GET() {
  if (!saved.urls.length || Date.now() - saved.at > KEEP_MS) {
    try {
      const response = await fetch(`https://${JITSI_DOMAIN}/`, {
        cache: "no-store",
        redirect: "error",
        signal: AbortSignal.timeout(4000),
      });
      const urls = response.ok ? findVideoAssets(await response.text(), JITSI_DOMAIN) : [];
      if (urls.length) saved = { urls, at: Date.now() };
    } catch {
      // Keep the last good answer: after an update, the call simply downloads
      // the new files itself.
    }
  }
  return NextResponse.json(
    { urls: saved.urls },
    {
      headers: {
        "Cache-Control": saved.urls.length
          ? "public, max-age=300, s-maxage=600, stale-while-revalidate=3600"
          : "no-store",
      },
    }
  );
}
