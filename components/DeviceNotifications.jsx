"use client";

import { useEffect, useState } from "react";
import api from "@/lib/api";
import { deviceSubscription, disableDeviceNotifications, enableDeviceNotifications, needsHomeScreenInstall, setDeviceNotificationOwner, supportsDeviceNotifications } from "@/lib/deviceNotifications";

const COPY = {
  en: {
    title: "Notifications on this device", description: "Get session reminders even when Speexify is not open.",
    enable: "Enable on this device", disable: "Disable on this device", test: "Send test notification", busy: "Please wait…",
    active: "This device is enabled.", inactive: "Notifications are not enabled on this device.",
    blocked: "Notifications are blocked. Allow them in your browser or device settings, then try again.",
    install: "On iPhone or iPad, add Speexify to your Home Screen from the browser’s Share menu. Open it from that icon, then enable notifications here.",
    unsupported: "This browser does not support device notifications. Your email and website reminders are still available.",
    unavailable: "Device notifications are being set up. Your email and website reminders are still available.",
    testSent: "Test notification sent. Check this device’s notifications.", error: "Could not update device notifications. Please try again.",
    paused: "Device reminders are paused in your preferences above. Enable them and save to receive reminders.",
  },
  ar: {
    title: "الإشعارات على هذا الجهاز", description: "استقبل تذكيرات الحصص حتى لو لم يكن موقع Speexify مفتوحًا.",
    enable: "تفعيل على هذا الجهاز", disable: "إيقاف على هذا الجهاز", test: "إرسال إشعار تجريبي", busy: "يرجى الانتظار…",
    active: "الإشعارات مفعّلة على هذا الجهاز.", inactive: "الإشعارات غير مفعّلة على هذا الجهاز.",
    blocked: "الإشعارات محظورة. اسمح بها من إعدادات المتصفح أو الجهاز، ثم حاول مرة أخرى.",
    install: "على آيفون أو آيباد، أضف Speexify إلى الشاشة الرئيسية من قائمة المشاركة في المتصفح. افتحه من الأيقونة الجديدة ثم فعّل الإشعارات هنا.",
    unsupported: "هذا المتصفح لا يدعم إشعارات الجهاز. تظل تذكيرات البريد الإلكتروني والموقع متاحة.",
    unavailable: "يجري تجهيز إشعارات الجهاز. تظل تذكيرات البريد الإلكتروني والموقع متاحة.",
    testSent: "تم إرسال الإشعار التجريبي. تحقق من إشعارات جهازك.", error: "تعذر تحديث إشعارات الجهاز. حاول مرة أخرى.",
    paused: "تذكيرات الجهاز متوقفة في تفضيلاتك أعلاه. فعّلها واحفظ التفضيلات لاستقبال التذكيرات.",
  },
};

export default function DeviceNotifications({ userId, locale = "en", remindersEnabled = true, impersonating = false }) {
  const copy = COPY[locale] || COPY.en;
  const [status, setStatus] = useState("loading");
  const [config, setConfig] = useState(null);
  const [enabled, setEnabled] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  useEffect(() => {
    let canceled = false;
    async function load() {
      if (needsHomeScreenInstall()) { setStatus("install"); return; }
      if (!supportsDeviceNotifications()) { setStatus("unsupported"); return; }
      const { data } = await api.get("/notifications/push/config");
      if (canceled) return;
      setConfig(data);
      if (!data.enabled) { setStatus("unavailable"); return; }
      const subscription = await deviceSubscription();
      if (subscription) {
        const result = await api.post("/notifications/push/status", { endpoint: subscription.endpoint });
        if (!canceled) setEnabled(result.data.subscribed && Notification.permission === "granted");
      }
      if (!canceled) setStatus(Notification.permission === "denied" ? "blocked" : "ready");
    }
    if (!impersonating) void load().catch(() => { if (!canceled) { setStatus("error"); setError(copy.error); } });
    return () => { canceled = true; };
  }, [userId, impersonating]);

  async function act(action) {
    setBusy(true); setMessage(""); setError("");
    try {
      if (action === "enable") {
        const granted = await enableDeviceNotifications(config.publicKey, userId);
        setEnabled(granted);
        if (!granted) setStatus(Notification.permission === "denied" ? "blocked" : "ready");
      } else if (action === "disable") {
        await disableDeviceNotifications(); setEnabled(false);
      } else {
        const subscription = await deviceSubscription();
        if (!subscription) { setEnabled(false); return; }
        await setDeviceNotificationOwner(userId);
        await api.post("/notifications/push/test", { endpoint: subscription.endpoint });
        setMessage(copy.testSent);
      }
    } catch (err) {
      setError(locale === "ar" ? copy.error : err?.response?.data?.error || copy.error);
    } finally { setBusy(false); }
  }

  if (impersonating) return null;
  return (
    <div className="settings-inline-panel" aria-busy={busy}>
      <strong>{copy.title}</strong>
      <p>{copy.description}</p>
      <p role="status">{["install", "unsupported", "unavailable", "blocked"].includes(status) ? copy[status] : status === "loading" ? copy.busy : enabled ? copy.active : copy.inactive}</p>
      {!remindersEnabled && enabled && <p>{copy.paused}</p>}
      {status === "ready" && <div className="settings-actions">
        <button type="button" className="settings-btn settings-btn--primary" disabled={busy} onClick={() => act(enabled ? "disable" : "enable")}>{busy ? copy.busy : enabled ? copy.disable : copy.enable}</button>
        {enabled && <button type="button" className="settings-btn settings-btn--secondary" disabled={busy} onClick={() => act("test")}>{copy.test}</button>}
      </div>}
      {message && <p role="status">{message}</p>}
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
