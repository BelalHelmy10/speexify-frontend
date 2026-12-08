import test from "node:test";
import assert from "node:assert/strict";
import { androidBrowserIntent, detectInAppBrowser } from "../lib/inAppBrowser.mjs";

const UA = {
  tiktokAndroid: "Mozilla/5.0 (Linux; Android 13; SM-A536E Build/TP1A.220624.014; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/120.0.6099.230 Mobile Safari/537.36 trill_330604 JsSdk/1.0 NetType/WIFI Channel/googleplay AppName/musical_ly app_version/33.6.4 BytedanceWebview/d8a21c6",
  tiktokIos: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 musical_ly_34.1.0 JsSdk/2.0 NetType/WIFI Channel/App Store ByteLocale/en Region/EG",
  facebookIos: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 [FBAN/FBIOS;FBAV/470.0.0.0;FBBV/1;FBDV/iPhone14,5;FBMD/iPhone;FBSN/iOS;FBSV/17.5;FBSS/3;FBID/phone;FBLC/en_US;FBOP/5]",
  facebookAndroid: "Mozilla/5.0 (Linux; Android 14; Pixel 7 Build/AP2A.240805.005; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/128.0.6613.127 Mobile Safari/537.36 [FB_IAB/FB4A;FBAV/479.0.0.45.75;]",
  instagramIos: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 340.0.0.0 (iPhone14,5; iOS 17_5; en_US)",
  safariIos: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1",
  chromeIos: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0.6778.73 Mobile/15E148 Safari/604.1",
  chromeAndroid: "Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36",
  samsungAndroid: "Mozilla/5.0 (Linux; Android 14; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/26.0 Chrome/122.0.0.0 Mobile Safari/537.36",
  chromeDesktop: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
};

test("app browsers are detected", () => {
  for (const key of ["tiktokAndroid", "tiktokIos", "facebookIos", "facebookAndroid", "instagramIos"]) {
    assert.equal(detectInAppBrowser(UA[key]).inApp, true, key);
  }
  assert.equal(detectInAppBrowser(UA.tiktokAndroid).android, true);
  assert.equal(detectInAppBrowser(UA.instagramIos).ios, true);
});

test("real browsers are left alone", () => {
  for (const key of ["safariIos", "chromeIos", "chromeAndroid", "samsungAndroid", "chromeDesktop"]) {
    assert.equal(detectInAppBrowser(UA[key]).inApp, false, key);
  }
  assert.equal(detectInAppBrowser("").inApp, false);
});

test("android intent opens the same page in Chrome", () => {
  const intent = androidBrowserIntent("https://www.speexify.com/ar/trial-booking?utm_source=tiktok");
  assert.equal(
    intent,
    "intent://www.speexify.com/ar/trial-booking?utm_source=tiktok#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=https%3A%2F%2Fwww.speexify.com%2Far%2Ftrial-booking%3Futm_source%3Dtiktok;end",
  );
});
