export function sessionActivityFromClick(target, origin) {
  const element = target?.closest?.("[data-session-leave], [data-session-join], a[href]");
  if (!element || element.closest("[data-session-activity-ignore]")) return null;
  const leaveId = element.getAttribute("data-session-leave");
  if (leaveId && /^[1-9]\d*$/.test(leaveId)) return { sessionId: Number(leaveId), action: "leave" };
  const explicitId = element.getAttribute("data-session-join");
  if (explicitId && /^[1-9]\d*$/.test(explicitId)) return { sessionId: Number(explicitId), action: "join" };
  try {
    const url = new URL(element.getAttribute("href"), origin);
    const match = url.origin === origin && url.pathname.match(/^\/(?:ar\/)?classroom\/([1-9]\d*)\/?$/);
    return match ? { sessionId: Number(match[1]), action: "join" } : null;
  } catch { return null; }
}
