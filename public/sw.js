/* Device notifications only. Never cache authenticated pages or API responses. */
function ownerValue(write, value) {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open("speexify-device-notifications", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("identity");
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const db = request.result;
      const transaction = db.transaction("identity", write ? "readwrite" : "readonly");
      const store = transaction.objectStore("identity");
      const operation = write ? store.put(value, "userId") : store.get("userId");
      transaction.oncomplete = () => { db.close(); resolve(write ? value : operation.result || null); };
      transaction.onerror = () => { db.close(); reject(transaction.error); };
      transaction.onabort = () => { db.close(); reject(transaction.error); };
    };
  });
}

self.addEventListener("install", (event) => { event.waitUntil(self.skipWaiting()); });
self.addEventListener("activate", (event) => { event.waitUntil(self.clients.claim()); });
self.addEventListener("message", (event) => {
  if (event.data?.type !== "SPEEXIFY_PUSH_OWNER") return;
  event.waitUntil((async () => {
    try {
      const userId = Number.isInteger(event.data.userId) && event.data.userId > 0 ? event.data.userId : null;
      await ownerValue(true, userId);
      const notifications = await self.registration.getNotifications();
      notifications.filter((notification) => notification.data?.userId !== userId).forEach((notification) => notification.close());
      event.ports[0]?.postMessage({ ok: true });
    } catch { event.ports[0]?.postMessage({ ok: false }); }
  })());
});

function safeNotificationUrl(value) {
  try {
    const url = new URL(value || "/dashboard", self.location.origin);
    if (url.origin === self.location.origin) return url.href;
  } catch { /* use the dashboard */ }
  return `${self.location.origin}/dashboard`;
}

self.addEventListener("push", (event) => {
  event.waitUntil((async () => {
    let payload;
    try { payload = event.data?.json(); } catch { return; }
    if (!payload || !payload.userId || payload.userId !== await ownerValue(false)) return;
    const expiry = Date.parse(payload.expiresAt);
    if (!Number.isFinite(expiry) || expiry <= Date.now()) return;
    await self.registration.showNotification(payload.title || "Speexify", {
      body: payload.body || "", icon: "/icon-192x192.png", tag: payload.tag,
      lang: payload.locale || "en", dir: payload.locale === "ar" ? "rtl" : "ltr",
      data: { url: safeNotificationUrl(payload.url), userId: payload.userId },
    });
  })());
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil((async () => {
    if (event.notification.data?.userId !== await ownerValue(false)) return;
    const url = safeNotificationUrl(event.notification.data?.url);
    const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    const existing = windows.find((client) => new URL(client.url).origin === self.location.origin);
    if (existing) {
      const navigated = await existing.navigate(url);
      await (navigated || existing).focus();
    } else { await self.clients.openWindow(url); }
  })());
});
