import { readSlowConnectionMode } from "./classroomSlowConnection.mjs";

let tap;
export function markClassroomJoin(id) {
  tap = { id: String(id), at: Date.now() };
}

export function takeClassroomJoin(id) {
  const now = Date.now();
  const at = tap && tap.id === String(id) && now - tap.at < 60000 ? tap.at : now;
  tap = undefined;
  return at;
}

// Jitsi's iframe API controls receive quality. The optional monitor in our
// own Jitsi host adds measured congestion and a matching sender ceiling.
export function watchClassroomMedia({ jitsi, domain, report, started, onQuality, env = window }) {
  const origin = new URL("https://" + domain).origin;
  const frame = () => jitsi.getIFrame?.()?.contentWindow;
  const network = env.navigator?.connection;
  let slow = readSlowConnectionMode();
  let height = 720, lastHeight = 720, firstAudio = false, firstVideo = false;
  let lastReport = 0, freezes = 0, route, lastSample = 0;
  let watchdog;
  function apply() {
    const target = Math.min(height, slow ? 360 : 720);
    if (target === lastHeight) return;
    // Keep one small incoming picture when suspending outgoing video.
    jitsi.executeCommand?.("setVideoQuality", target || 180);
    lastHeight = target;
    onQuality(height);
  }
  function configure() {
    slow = readSlowConnectionMode();
    frame()?.postMessage({ type: "speexify-quality", slow }, origin);
    apply();
  }
  function receive(event) {
    if (event.origin !== origin || !event.source || event.source !== frame()) return;
    const data = event.data;
    if (data?.type !== "speexify-media" || ![0, 180, 360, 720].includes(data.height)) return;
    if (!["p2p", "bridge"].includes(data.route)) return;
    const now = Date.now();
    if (now - lastSample < 250) return;
    lastSample = now;
    const details = { route: data.route, elapsedMs: now - started };
    if (data.audio === true && !firstAudio) { firstAudio = true; report("first_audio", details); }
    if (data.video === true && !firstVideo) { firstVideo = true; report("first_video", details); }
    freezes += Number.isFinite(data.freezeMs) ? Math.max(0, data.freezeMs) : 0;
    if (now - lastReport >= 20000 || height !== data.height || data.route !== route) {
      const metrics = { route: data.route, height: data.height, freezeMs: freezes };
      for (const key of ["participants", "rttMs", "uploadKbps", "jitterBufferMs", "lossPermille", "concealPermille"]) {
        if (Number.isFinite(data[key])) metrics[key] = data[key];
      }
      for (const key of ["audioMuted", "videoMuted"]) {
        if (typeof data[key] === "boolean") metrics[key] = data[key];
      }
      report("media_sample", metrics);
      lastReport = now;
      freezes = 0;
      route = data.route;
    }
    height = data.height;
    apply();
    env.clearTimeout(watchdog);
    watchdog = env.setTimeout(() => { height = 720; apply(); }, 15000);
  }
  env.addEventListener("message", receive);
  env.addEventListener("speexify-slow-mode", configure);
  network?.addEventListener?.("change", configure);
  configure();
  return () => {
    env.clearTimeout(watchdog);
    env.removeEventListener("message", receive);
    env.removeEventListener("speexify-slow-mode", configure);
    network?.removeEventListener?.("change", configure);
  };
}
