"use client";

// One tap from the Speexify classroom to Google Meet. The server decides what
// a tap does: a coach moves the lesson, a one-to-one learner moves their own,
// and a learner in a group only tells the coach.
import { useCallback, useEffect, useRef, useState } from "react";
import api from "@/lib/api";
import { safeMeetUrl } from "./backupCopy";

/**
 * The new tab is opened in the tap itself, or the browser blocks it, and is
 * pointed at the meeting once the server has answered.
 */
export function openPendingTab() {
  try {
    const tab = window.open("", "_blank");
    if (tab) tab.opener = null;
    return tab;
  } catch {
    return null;
  }
}

const IDLE = { status: "idle", url: "", blocked: false, error: "" };

/**
 * status: idle → busy → moved (url, blocked) | requested | needs_link | failed.
 * error is a key of backupCopy. onMoved gets the server's answer once the lesson is on Google Meet.
 */
export default function useBackupMove({ sessionId, onMoved }) {
  const [state, setState] = useState(IDLE);
  const busy = useRef(false);
  const mounted = useRef(true);
  const moved = useRef(onMoved);
  moved.current = onMoved;

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  const update = useCallback((next) => {
    if (mounted.current) setState({ ...IDLE, ...next });
  }, []);

  const move = useCallback(async ({ url, opensMeet = true } = {}) => {
    if (busy.current) return null;
    busy.current = true;
    const tab = opensMeet ? openPendingTab() : null;
    update({ status: "busy" });
    try {
      const { data } = await api.post(`/sessions/${sessionId}/backup-meeting`, url ? { url } : {});
      const meetUrl = data?.active ? safeMeetUrl(data.url) : "";
      if (!meetUrl) {
        tab?.close();
        update({ status: "requested" });
        return data;
      }
      if (tab) tab.location.href = meetUrl;
      update({ status: "moved", url: meetUrl, blocked: !tab });
      moved.current?.(data);
      return data;
    } catch (err) {
      tab?.close();
      const reply = err?.response?.data;
      if (reply?.code === "NO_BACKUP_LINK") update({ status: "needs_link" });
      // A pasted link that isn't a meeting keeps the box open and says so.
      else if (url && err?.response?.status === 400) update({ status: "needs_link", error: "badLink" });
      else update({ status: url ? "needs_link" : "failed", error: "failed" });
      return null;
    } finally {
      busy.current = false;
    }
  }, [sessionId, update]);

  return { ...state, busy: state.status === "busy", move };
}
