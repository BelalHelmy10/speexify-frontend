// Camera and microphone access for the classroom.
//
// Browsers refuse the camera or microphone for different reasons, and most
// of them refuse silently: no question appears and pressing the button again
// changes nothing. This file asks for the devices, works out *why* a device
// can't be used, and knows which browser and device this is, so the fix-it
// guide can show the exact steps that solve it.
//
// Causes:
//   blocked      the site is set to "Block" in this browser
//   dismissed    the browser's question was closed without an answer
//   system       the phone or computer settings block the browser itself
//   in_use       another app or tab is using the device
//   missing      there is no such device
//   inapp        another app's built-in browser (Instagram, TikTok…)
//   unsupported  this browser can't use cameras at all
//   unknown      anything else

import { detectInAppBrowser } from "./inAppBrowser.mjs";

export const MEDIA_CAUSES = Object.freeze([
  "blocked",
  "dismissed",
  "system",
  "in_use",
  "missing",
  "inapp",
  "unsupported",
  "unknown",
]);

// The browser can change these by itself once the person allows access.
export const PERMISSION_CAUSES = Object.freeze(["blocked", "dismissed", "system"]);

const IN_APP_NAMES = [
  [/Instagram/i, "Instagram"],
  [/FBAN|FBAV|FB_IAB|FB4A|FBIOS/i, "Facebook"],
  [/BytedanceWebview|musical_ly|trill_|TikTok/i, "TikTok"],
  [/Snapchat/i, "Snapchat"],
  [/LinkedInApp/i, "LinkedIn"],
  [/MicroMessenger/i, "WeChat"],
  [/Line\//i, "LINE"],
  [/Twitter/i, "X"],
];

const BROWSER_NAMES = {
  chrome: "Chrome",
  edge: "Edge",
  samsung: "Samsung Internet",
  opera: "Opera",
  firefox: "Firefox",
  safari: "Safari",
  other: "Browser",
};

/**
 * Which browser and device this is. `label` is short and English, for the
 * admin page and the guide ("Chrome · Android", "Instagram · iPhone").
 */
export function describeEnvironment(userAgent = "", { maxTouchPoints = 0 } = {}) {
  const ua = String(userAgent || "");
  const found = detectInAppBrowser(ua);
  // iPads ask for the desktop site and call themselves a Mac.
  const ipadAsMac = /Macintosh/i.test(ua) && Number(maxTouchPoints) > 1;
  const ios = found.ios || ipadAsMac;
  const os = found.android
    ? "android"
    : ios
      ? "ios"
      : /Windows/i.test(ua)
        ? "windows"
        : /CrOS/i.test(ua)
          ? "chromeos"
          : /Mac OS X|Macintosh/i.test(ua)
            ? "mac"
            : /Linux/i.test(ua)
              ? "linux"
              : "other";
  const browser = /Edg(e|A|iOS)?\//i.test(ua)
    ? "edge"
    : /SamsungBrowser/i.test(ua)
      ? "samsung"
      : /OPR\/|Opera|OPT\//i.test(ua)
        ? "opera"
        : /Firefox|FxiOS/i.test(ua)
          ? "firefox"
          : /CriOS|Chrome|Chromium/i.test(ua)
            ? "chrome"
            : /Safari/i.test(ua)
              ? "safari"
              : "other";
  const inApp = found.inApp && !ipadAsMac;
  const appName = inApp ? IN_APP_NAMES.find(([pattern]) => pattern.test(ua))?.[1] || "App" : "";
  const osName = {
    android: "Android",
    ios: /iPad/i.test(ua) || ipadAsMac ? "iPad" : "iPhone",
    windows: "Windows",
    mac: "Mac",
    chromeos: "Chromebook",
    linux: "Linux",
    other: "",
  }[os];
  const browserName = inApp ? `${appName} app` : BROWSER_NAMES[browser];
  return {
    os,
    browser,
    inApp,
    browserName,
    mobile: os === "android" || os === "ios",
    label: [browserName, osName].filter(Boolean).join(" · "),
  };
}

/** The current browser and device, or a neutral answer on the server. */
export function currentEnvironment() {
  if (typeof navigator === "undefined") return describeEnvironment("");
  return describeEnvironment(navigator.userAgent, { maxTouchPoints: navigator.maxTouchPoints });
}

/** Why getUserMedia refused, from the error it threw. */
export function causeFromError(error) {
  const name = String(error?.name || "");
  const message = String(error?.message || "");
  if (name === "NotAllowedError" || name === "PermissionDeniedError" || name === "SecurityError") {
    // Chrome says "Permission denied by system" when macOS, Windows or
    // Android blocks the browser, and "Permission dismissed" when the
    // question was closed.
    if (/system/i.test(message)) return "system";
    if (/dismiss/i.test(message)) return "dismissed";
    return "blocked";
  }
  if (name === "NotFoundError" || name === "DevicesNotFoundError") return "missing";
  if (name === "NotReadableError" || name === "TrackStartError" || name === "AbortError") return "in_use";
  if (name === "NotSupportedError" || name === "TypeError") return "unsupported";
  return "unknown";
}

/** Why the video call (Jitsi) could not start a device, from its error type. */
export function causeFromJitsiError(type) {
  switch (String(type || "")) {
    case "gum.permission_denied":
      return "blocked";
    case "gum.not_found":
      return "missing";
    // Jitsi reports a busy or broken device as a general error.
    case "gum.general":
      return "in_use";
    // The browser's question stayed open until Jitsi gave up.
    case "gum.timeout":
      return "dismissed";
    default:
      return "unknown";
  }
}

/**
 * Sharpen a cause with what the page can see for itself: the browser's
 * permission setting for the site, and whether such a device exists.
 *  - "denied" in the browser means the site is blocked, whatever the error.
 *  - Refused although the site is allowed: the phone or computer blocks it.
 *  - Refused while the browser would still ask: the question was closed.
 */
export function refineCause(cause, { permission = "unknown", hasDevice = null, inApp = false } = {}) {
  if (inApp && ["blocked", "dismissed", "system", "unsupported", "unknown"].includes(cause)) return "inapp";
  if (permission === "denied") return "blocked";
  if (cause === "blocked" && permission === "granted") return "system";
  if (cause === "blocked" && permission === "prompt") return "dismissed";
  // Device lists are only complete once access is allowed.
  if (permission === "granted" && hasDevice === false) return "missing";
  return MEDIA_CAUSES.includes(cause) ? cause : "unknown";
}

const PERMISSION_NAMES = { audio: "microphone", video: "camera" };

/** The browser's setting for this site: "granted", "denied", "prompt" or "unknown". */
export async function readPermission(kind, nav = globalThis.navigator) {
  try {
    const status = await nav?.permissions?.query?.({ name: PERMISSION_NAMES[kind] });
    return status?.state || "unknown";
  } catch {
    // Older Firefox and some webviews can't be asked.
    return "unknown";
  }
}

/**
 * Calls `onGranted` once the person allows the device in the browser, so a
 * fixed setting takes effect without pressing anything. Returns a stop
 * function. Browsers that can't report changes simply never call it.
 */
export function watchPermission(kind, onGranted, nav = globalThis.navigator) {
  let status = null;
  let stopped = false;
  const onChange = () => {
    if (!stopped && status?.state === "granted") onGranted();
  };
  Promise.resolve()
    .then(() => nav?.permissions?.query?.({ name: PERMISSION_NAMES[kind] }))
    .then((found) => {
      if (stopped || !found) return;
      status = found;
      status.addEventListener?.("change", onChange);
    })
    .catch(() => { });
  return () => {
    stopped = true;
    status?.removeEventListener?.("change", onChange);
  };
}

/** Whether the device has a camera (video) or microphone (audio); null if unknown. */
export async function hasMediaDevice(kind, nav = globalThis.navigator) {
  try {
    const devices = await nav?.mediaDevices?.enumerateDevices?.();
    if (!Array.isArray(devices)) return null;
    return devices.some((device) => device.kind === (kind === "video" ? "videoinput" : "audioinput"));
  } catch {
    return null;
  }
}

/** The best guess at why a device can't be used, with the page's own checks. */
export async function diagnoseMedia(kind, cause, { nav = globalThis.navigator, environment } = {}) {
  const env = environment || describeEnvironment(nav?.userAgent || "", { maxTouchPoints: nav?.maxTouchPoints });
  if (!nav?.mediaDevices?.getUserMedia) return env.inApp ? "inapp" : "unsupported";
  const [permission, hasDevice] = await Promise.all([readPermission(kind, nav), hasMediaDevice(kind, nav)]);
  return refineCause(cause, { permission, hasDevice, inApp: env.inApp });
}

export const VIDEO_CONSTRAINTS = Object.freeze({
  facingMode: "user",
  width: { ideal: 1280 },
  height: { ideal: 720 },
});

function stopStream(stream) {
  for (const track of stream?.getTracks?.() || []) {
    try {
      track.stop();
    } catch {
      // Already stopped.
    }
  }
}

/**
 * Ask for the camera and microphone. Asked together first, so the browser
 * shows one question. If that fails each is asked on its own, so one broken
 * or busy device never costs the other one.
 *
 * Resolves to { stream, audio, video }, where audio and video are
 * { ok: true } or { ok: false, cause, errorName } (null when not asked).
 */
export async function openCameraAndMic({ audio = true, video = true } = {}, { nav = globalThis.navigator, environment } = {}) {
  const env = environment || describeEnvironment(nav?.userAgent || "", { maxTouchPoints: nav?.maxTouchPoints });
  const result = { stream: null, audio: null, video: null };
  const kinds = [audio && "audio", video && "video"].filter(Boolean);
  if (!kinds.length) return result;

  if (!nav?.mediaDevices?.getUserMedia) {
    const cause = env.inApp ? "inapp" : "unsupported";
    for (const kind of kinds) result[kind] = { ok: false, cause, errorName: "NotSupported" };
    return result;
  }

  const constraintsFor = (wanted) => ({
    audio: wanted.includes("audio"),
    video: wanted.includes("video") ? { ...VIDEO_CONSTRAINTS } : false,
  });
  const failed = async (kind, error) => ({
    ok: false,
    cause: await diagnoseMedia(kind, causeFromError(error), { nav, environment: env }),
    errorName: String(error?.name || "Error").slice(0, 60),
  });

  try {
    result.stream = await nav.mediaDevices.getUserMedia(constraintsFor(kinds));
    for (const kind of kinds) result[kind] = { ok: true };
    return result;
  } catch (error) {
    // A question closed without an answer: don't ask twice more.
    if (kinds.length === 1 || causeFromError(error) === "dismissed") {
      for (const kind of kinds) result[kind] = await failed(kind, error);
      return result;
    }
  }

  const tracks = [];
  for (const kind of kinds) {
    try {
      const stream = await nav.mediaDevices.getUserMedia(constraintsFor([kind]));
      tracks.push(...stream.getTracks());
      result[kind] = { ok: true };
    } catch (error) {
      result[kind] = await failed(kind, error);
    }
  }
  if (tracks.length) {
    const Stream = globalThis.MediaStream;
    result.stream = typeof Stream === "function" ? new Stream(tracks) : { getTracks: () => tracks };
  }
  return result;
}

/**
 * Check that one device can be opened right now, and let it go at once so
 * the video call can take it. Resolves to { ok: true } or { ok: false, cause }.
 */
export async function probeMedia(kind, options = {}) {
  const found = await openCameraAndMic({ audio: kind === "audio", video: kind === "video" }, options);
  stopStream(found.stream);
  return found[kind] || { ok: false, cause: "unknown" };
}

export { stopStream };

/**
 * The fix-it steps for one cause on this browser and device: copy keys in
 * locales/<lang>/classroom.json, plus the buttons the guide offers.
 *   retry   ask again (the page asks the browser once more)
 *   reload  reload the page (Safari and Firefox only ask again after one,
 *           so there it comes first; the first action is the main button)
 *   chrome  open this page in Chrome (Android in-app browsers)
 *   copy    copy the page link to paste into a real browser
 *   app     get the Speexify app (iPhone)
 */
export function fixStepsFor(cause, env, kind = "both") {
  const { os, browser, inApp } = env || {};
  const desktop = !["android", "ios"].includes(os);
  switch (cause) {
    case "blocked":
      if (os === "ios") {
        return browser === "safari"
          ? { steps: ["cr_fix_ios_reload_ask", "cr_fix_ios_safari_settings", "cr_fix_ios_safari_site"], actions: ["reload", "retry"] }
          : { steps: ["cr_fix_ios_reload_ask", "cr_fix_ios_app_settings"], actions: ["reload", "retry"] };
      }
      if (os === "android") {
        return { steps: ["cr_fix_android_site_icon", "cr_fix_android_site_allow", "cr_fix_try_again"], actions: ["retry"] };
      }
      if (browser === "firefox") {
        return { steps: ["cr_fix_firefox_icon", "cr_fix_firefox_clear", "cr_fix_reload_allow"], actions: ["reload", "retry"] };
      }
      if (browser === "safari") {
        return { steps: ["cr_fix_mac_safari_menu", "cr_fix_mac_safari_allow", "cr_fix_reload_page"], actions: ["reload", "retry"] };
      }
      return { steps: ["cr_fix_desktop_site_icon", "cr_fix_desktop_site_allow", "cr_fix_try_again"], actions: ["retry", "reload"] };

    case "dismissed":
      return os === "ios" || browser === "safari" || browser === "firefox"
        ? { steps: ["cr_fix_reload_allow"], actions: ["reload", "retry"] }
        : { steps: ["cr_fix_dismissed_retry", "cr_fix_choose_allow"], actions: ["retry"] };

    case "system":
      if (os === "mac") return { steps: ["cr_fix_mac_privacy", "cr_fix_mac_privacy_allow", "cr_fix_mac_restart"], actions: ["retry"] };
      if (os === "windows") return { steps: ["cr_fix_windows_privacy", "cr_fix_windows_allow", "cr_fix_windows_mic"], actions: ["retry"] };
      if (os === "android") return { steps: ["cr_fix_android_app_settings", "cr_fix_android_app_allow", "cr_fix_android_quick"], actions: ["retry"] };
      if (os === "ios") {
        return browser === "safari"
          ? { steps: ["cr_fix_ios_safari_settings", "cr_fix_reload_page"], actions: ["reload", "retry"] }
          : { steps: ["cr_fix_ios_app_settings", "cr_fix_reload_page"], actions: ["reload", "retry"] };
      }
      return { steps: ["cr_fix_system_generic", "cr_fix_try_again"], actions: ["retry"] };

    case "in_use":
      return {
        steps: [desktop ? "cr_fix_in_use_apps" : "cr_fix_in_use_calls", "cr_fix_in_use_tabs", "cr_fix_try_again"],
        actions: ["retry"],
      };

    case "missing":
      return kind === "audio"
        ? { steps: ["cr_fix_missing_mic", "cr_fix_try_again"], actions: ["retry"] }
        : { steps: ["cr_fix_missing_camera", "cr_fix_try_again"], actions: ["retry"] };

    case "inapp":
      if (os === "android") return { steps: ["cr_fix_inapp_why", "cr_fix_inapp_android"], actions: ["chrome", "copy"] };
      if (os === "ios") return { steps: ["cr_fix_inapp_why", "cr_fix_inapp_ios", "cr_fix_inapp_app"], actions: ["copy", "app"] };
      return { steps: ["cr_fix_inapp_why", "cr_fix_open_other_browser"], actions: ["copy"] };

    case "unsupported":
      return {
        steps: ["cr_fix_unsupported", "cr_fix_open_other_browser"],
        actions: os === "ios" ? ["copy", "app"] : ["copy"],
      };

    default:
      return { steps: ["cr_fix_try_again", "cr_fix_reload_if_not"], actions: inApp ? ["retry", "copy"] : ["retry", "reload"] };
  }
}

/**
 * Problems grouped by cause, so camera and microphone blocked the same way
 * get one guide. Input: { audio: cause|null, video: cause|null }.
 */
export function groupProblems(problems = {}) {
  const groups = [];
  for (const kind of ["video", "audio"]) {
    const cause = problems[kind];
    if (!cause) continue;
    const group = groups.find((item) => item.cause === cause);
    if (group) group.kind = "both";
    else groups.push({ cause, kind });
  }
  return groups;
}

export const SPEEXIFY_IOS_APP_URL = "https://apps.apple.com/app/id6847171356";
