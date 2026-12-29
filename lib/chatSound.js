// The short sound for a new message. Made in the browser (no file to load) and
// played once per message, even with Speexify open in several tabs.
const MUTED = "spx-chat-muted";
const LAST = "spx-chat-last-sound";
let context = null;

export function chatSoundOn() {
  try { return localStorage.getItem(MUTED) !== "1"; } catch { return true; }
}

export function setChatSound(on) {
  try { localStorage.setItem(MUTED, on ? "0" : "1"); } catch { /* stays on until the page closes */ }
}

export function playChatSound(messageId) {
  if (!chatSoundOn()) return;
  try {
    if (messageId && Number(localStorage.getItem(LAST) || 0) >= messageId) return;
    if (messageId) localStorage.setItem(LAST, String(messageId));
  } catch { /* another tab may play it too */ }
  try {
    context ||= new (window.AudioContext || window.webkitAudioContext)();
    // Browsers allow sound only after the page has been clicked once.
    void context.resume?.().then(() => {
      const start = context.currentTime;
      for (const [offset, frequency] of [[0, 660], [0.11, 880]]) {
        const tone = context.createOscillator();
        const volume = context.createGain();
        tone.type = "sine";
        tone.frequency.value = frequency;
        volume.gain.setValueAtTime(0, start + offset);
        volume.gain.linearRampToValueAtTime(0.12, start + offset + 0.015);
        volume.gain.exponentialRampToValueAtTime(0.0001, start + offset + 0.28);
        tone.connect(volume).connect(context.destination);
        tone.start(start + offset);
        tone.stop(start + offset + 0.3);
      }
    }).catch(() => {});
  } catch { /* no sound on this browser */ }
}
