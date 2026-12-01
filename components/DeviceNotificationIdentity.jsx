"use client";

import { useEffect } from "react";
import useAuth from "@/hooks/useAuth";
import api from "@/lib/api";
import { deviceSubscription, setDeviceNotificationOwner } from "@/lib/deviceNotifications";

export default function DeviceNotificationIdentity() {
  const { user, checking } = useAuth();
  useEffect(() => {
    if (checking) return;
    let canceled = false;
    async function sync() {
      if (!user || user._impersonating) {
        await setDeviceNotificationOwner(null);
        return;
      }
      const subscription = await deviceSubscription();
      if (!subscription || canceled) return;
      // Clear the previous account before checking server ownership.
      await setDeviceNotificationOwner(null);
      const { data } = await api.post("/notifications/push/status", { endpoint: subscription.endpoint });
      if (!canceled && data.subscribed) await setDeviceNotificationOwner(user.id);
    }
    void sync().catch(() => {});
    return () => { canceled = true; };
  }, [user?.id, user?._impersonating, checking]);
  return null;
}
