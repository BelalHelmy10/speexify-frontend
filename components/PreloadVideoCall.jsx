"use client";

import { useEffect } from "react";
import { JITSI_DOMAIN } from "@/lib/jitsiConfig";
import { preloadVideoCall } from "@/lib/videoCallAssets.mjs";

/**
 * Downloads the video call's large files in the background. `whenIdle` waits
 * until the page itself has finished loading.
 */
export default function PreloadVideoCall({ whenIdle = false }) {
  useEffect(() => {
    const start = () => void preloadVideoCall({ domain: JITSI_DOMAIN, environment: window });
    if (!whenIdle) {
      start();
      return undefined;
    }
    const timer = window.setTimeout(start, 3000);
    return () => window.clearTimeout(timer);
  }, [whenIdle]);
  return null;
}
