// lib/videoCallAssets.mjs
//
// Downloads the video call's two large files (about 2.2 MB) before a lesson.
// The first time someone joins, nothing can start until they arrive. In the
// three slowest of 30 test joins, the main one alone took about 5-19 s. Files
// loaded on speexify.com are reused by the call on meet.speexify.com, because
// both are the same site. Browsers may then keep them for a year.

const FILES = ["lib-jitsi-meet.min.js", "app.bundle.min.js"];

function videoOrigin(domain) {
  const url = new URL(`https://${String(domain || "").trim()}`);
  if (url.username || url.password || url.pathname !== "/" || url.search || url.hash) {
    throw new Error("Invalid video domain");
  }
  return url.origin;
}

/**
 * The versioned file addresses in the video server's own page. The address,
 * version included, must match exactly, or the call downloads them again.
 * Empty unless both are found.
 */
export function findVideoAssets(html, domain) {
  const origin = videoOrigin(domain);
  const urls = FILES.map((file) => {
    const match = new RegExp(`src="(libs/${file.replace(/\./g, "\\.")}\\?v=[\\w.-]{1,40})"`).exec(String(html));
    return match ? `${origin}/${match[1]}` : null;
  });
  return urls.every(Boolean) ? urls : [];
}

/** Only these two files, from this video server. */
export function isVideoAsset(url, domain) {
  try {
    const parsed = new URL(url);
    return parsed.origin === videoOrigin(domain)
      && FILES.some((file) => parsed.pathname === `/libs/${file}`)
      && /^\?v=[\w.-]{1,40}$/.test(parsed.search);
  } catch {
    return false;
  }
}

let started = false;

/**
 * Starts the downloads once per page visit, in the background. Never throws,
 * and does nothing when the person has asked their browser to save data.
 */
export async function preloadVideoCall({ domain, environment = globalThis } = {}) {
  if (started || environment.navigator?.connection?.saveData) return false;
  started = true;
  try {
    const response = await environment.fetch("/api/video-assets");
    if (!response.ok) throw new Error(`status ${response.status}`);
    const { urls } = await response.json();
    const safe = (Array.isArray(urls) ? urls : []).filter((url) => isVideoAsset(url, domain));
    if (!safe.length) throw new Error("no files");

    const link = environment.document.createElement("link");
    const canPrefetch = Boolean(link.relList?.supports?.("prefetch"));
    for (const href of safe) {
      if (canPrefetch) {
        const prefetch = environment.document.createElement("link");
        prefetch.rel = "prefetch";
        prefetch.as = "script";
        prefetch.href = href;
        environment.document.head.appendChild(prefetch);
      } else {
        // Safari. The body must be read for the file to be kept.
        void environment.fetch(href, { mode: "no-cors", credentials: "include", priority: "low" })
          .then((file) => file.blob())
          .catch(() => {});
      }
    }
    return true;
  } catch {
    // The call still downloads them itself. Allow another try on this page.
    started = false;
    return false;
  }
}

/** For tests. */
export function resetVideoCallPreload() {
  started = false;
}
