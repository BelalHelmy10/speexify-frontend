"use client";

// Asks once, inside Messages, to turn on this device's notifications: without
// them a message is only seen the next time Speexify is open.
import { useEffect, useState } from "react";
import { BellRing } from "lucide-react";
import api from "@/lib/api";
import { chatCopy } from "@/lib/chat";
import { enableDeviceNotifications, supportsDeviceNotifications } from "@/lib/deviceNotifications";

const ASK_AGAIN_MS = 14 * 86400_000;
const key = (userId) => `spx-chat-alerts-later:${userId}`;

export default function DeviceAlertsPrompt({ userId, locale }) {
  const t = chatCopy(locale);
  const [publicKey, setPublicKey] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!supportsDeviceNotifications() || Notification.permission !== "default") return undefined;
    try {
      if (Date.now() - Number(localStorage.getItem(key(userId)) || 0) < ASK_AGAIN_MS) return undefined;
    } catch { /* ask */ }
    let canceled = false;
    api.get("/notifications/push/config")
      .then(({ data }) => { if (!canceled && data?.enabled) setPublicKey(data.publicKey); })
      .catch(() => { /* not offered now */ });
    return () => { canceled = true; };
  }, [userId]);

  if (!publicKey) return null;

  const later = () => {
    try { localStorage.setItem(key(userId), String(Date.now())); } catch { /* asked again next time */ }
    setPublicKey(null);
  };
  const turnOn = async () => {
    setBusy(true);
    setError("");
    try {
      await enableDeviceNotifications(publicKey, userId);
      later(); // Said yes, or said no to the browser: either way, done here.
    } catch {
      setError(t.alertsFailed);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="spx-chat-alerts">
      <BellRing size={18} aria-hidden="true" />
      <div>
        <strong>{t.alertsTitle}</strong>
        <p>{error || t.alertsBody}</p>
        <button type="button" className="is-primary" onClick={turnOn} disabled={busy}>{t.alertsOn}</button>
        <button type="button" onClick={later} disabled={busy}>{t.alertsLater}</button>
      </div>
    </div>
  );
}
