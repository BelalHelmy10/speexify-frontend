import api from "./api";

export function supportsDeviceNotifications() {
  return typeof window !== "undefined" && window.isSecureContext
    && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
}

export function needsHomeScreenInstall() {
  if (typeof window === "undefined") return false;
  const ios = /iPad|iPhone|iPod/.test(navigator.userAgent)
    || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  return ios && !window.matchMedia("(display-mode: standalone)").matches && !navigator.standalone;
}

export async function deviceSubscription() {
  if (!supportsDeviceNotifications()) return null;
  const registration = await navigator.serviceWorker.getRegistration("/");
  return registration ? registration.pushManager.getSubscription() : null;
}

export async function setDeviceNotificationOwner(userId) {
  if (!("serviceWorker" in navigator)) return;
  const registration = await navigator.serviceWorker.getRegistration("/");
  const worker = registration?.active;
  if (!worker) return;
  await new Promise((resolve, reject) => {
    const channel = new MessageChannel();
    const timeout = setTimeout(() => { channel.port1.close(); reject(new Error("Could not update this device. Please try again.")); }, 5000);
    channel.port1.onmessage = (event) => {
      clearTimeout(timeout);
      channel.port1.close();
      if (event.data?.ok) resolve();
      else reject(new Error("Could not update this device. Please try again."));
    };
    worker.postMessage({ type: "SPEEXIFY_PUSH_OWNER", userId: userId || null }, [channel.port2]);
  });
}

function applicationKey(value) {
  const padded = value + "=".repeat((4 - value.length % 4) % 4);
  return Uint8Array.from(atob(padded.replace(/-/g, "+").replace(/_/g, "/")), (char) => char.charCodeAt(0));
}

export async function enableDeviceNotifications(publicKey, userId) {
  // Called directly from the Enable button, preserving the browser user gesture.
  const permission = await Notification.requestPermission();
  if (permission !== "granted") return false;
  await navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" });
  const registration = await navigator.serviceWorker.ready;
  let subscription = await registration.pushManager.getSubscription();
  if (!subscription) subscription = await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: applicationKey(publicKey) });
  await api.post("/notifications/push/subscriptions", subscription.toJSON());
  await setDeviceNotificationOwner(userId);
  return true;
}

export async function disableDeviceNotifications() {
  await setDeviceNotificationOwner(null);
  const subscription = await deviceSubscription();
  if (subscription) {
    await api.delete("/notifications/push/subscriptions", { data: { endpoint: subscription.endpoint }, timeout: 5000 });
    await subscription.unsubscribe();
  }
}

export async function detachDeviceOnLogout() {
  // The local owner gate also prevents notifications leaking on shared devices
  // if a network outage stops the server unsubscribe request.
  try { await disableDeviceNotifications(); } catch { /* logging out must remain possible */ }
}
