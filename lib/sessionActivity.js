import api, { ensureCsrfToken } from "@/lib/api";
export { sessionActivityFromClick } from "./sessionActivityTarget.mjs";

const STORAGE_KEY = "speexify.session-activity.pending.v1";
const MAX_AGE = 24 * 60 * 60 * 1000;
let memoryQueue = [];

function readQueue() {
  try {
    const value = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
    const items = Array.isArray(value) ? value : [];
    return [...new Map([...items, ...memoryQueue].map(item => [item.eventId, item])).values()].filter(item => Date.now() - Date.parse(item.occurredAt) < MAX_AGE).slice(-200);
  } catch { return memoryQueue; }
}
function writeQueue(queue) {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(queue)); memoryQueue = []; } catch { memoryQueue = queue; }
}

export async function flushSessionActivity(userId) {
  const events = readQueue().filter(item => item.userId === userId);
  if (!events.length) return;
  const token = await ensureCsrfToken();
  if (!token) return;
  await Promise.all(events.map(async event => {
    try {
      const send = csrf => fetch(`${api.defaults.baseURL}/sessions/${event.sessionId}/activity`, {
        method: "POST", credentials: "include", keepalive: true,
        headers: { "Content-Type": "application/json", "csrf-token": csrf },
        body: JSON.stringify({ eventId: event.eventId, action: event.action, occurredAt: event.occurredAt }),
      });
      let response = await send(token);
      if (response.status === 403) {
        const refreshed = await ensureCsrfToken(true);
        if (refreshed) response = await send(refreshed);
      }
      if (response.ok || (response.status >= 400 && response.status < 500 && response.status !== 429 && response.status !== 401)) {
        writeQueue(readQueue().filter(item => item.eventId !== event.eventId));
      }
    } catch { /* Retry when the site is next opened or reconnects. */ }
  }));
}

export function queueSessionActivity(userId, action) {
  if (!userId || !action) return;
  const event = {
    ...action, userId, occurredAt: new Date().toISOString(),
    eventId: globalThis.crypto?.randomUUID?.() || `activity-${Date.now()}-${Math.random().toString(36).slice(2)}`,
  };
  writeQueue([...readQueue(), event].slice(-200));
  void flushSessionActivity(userId);
}
