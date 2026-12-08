// Apps like TikTok, Instagram and Facebook open links in their own built-in
// browser. Google refuses to sign people in there ("disallowed_useragent"), so
// pages with a Google button need to know when they are inside one.

const APP_TOKENS =
  /FBAN|FBAV|FB_IAB|FB4A|FBIOS|Instagram|BytedanceWebview|musical_ly|trill_|TikTok|Snapchat|LinkedInApp|Line\/|MicroMessenger|Twitter/i;

export function detectInAppBrowser(userAgent = "") {
  const ua = String(userAgent);
  const android = /Android/i.test(ua);
  const ios = /iPhone|iPad|iPod/i.test(ua);
  const inApp =
    APP_TOKENS.test(ua) ||
    // Any other Android app's web view marks itself with "; wv)".
    (android && /;\s*wv\)/i.test(ua)) ||
    // iOS web views leave out the "Safari/" token that real browsers send.
    (ios && !/Safari\//i.test(ua));
  return { inApp, android, ios };
}

// Android only: a link that asks the system to open the page in Chrome, and
// falls back to the same page if Chrome is not installed.
export function androidBrowserIntent(href) {
  const url = new URL(href);
  const fallback = encodeURIComponent(url.href);
  return `intent://${url.host}${url.pathname}${url.search}#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=${fallback};end`;
}
