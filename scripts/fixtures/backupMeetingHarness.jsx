// Plan B outside the classroom: the alert, the coach's button and the
// missing-link reminder, on a plain page with a stand-in live stream.
import { createRoot } from "react-dom/client";
import BackupMeetingAlert from "../../components/backup/BackupMeetingAlert.jsx";
import BackupMoveButton from "../../components/backup/BackupMoveButton.jsx";
import BackupLinkReminder from "../../components/backup/BackupLinkReminder.jsx";

window.testState = { saved: [] };
window.streams = [];
window.EventSource = class {
  constructor() { this.listeners = {}; window.streams.push(this); }
  addEventListener(name, callback) { (this.listeners[name] ||= []).push(callback); }
  close() {}
};
window.receiveNotice = (notification) => {
  for (const stream of window.streams) {
    for (const callback of stream.listeners.notification || []) callback({ data: JSON.stringify({ kind: "created", notification }) });
  }
};

const params = new URLSearchParams(location.search);
const locale = params.get("locale") || "en";
document.documentElement.dir = locale === "ar" ? "rtl" : "ltr";
createRoot(document.getElementById("root")).render(
  <main style={{ padding: 16, display: "grid", gap: 16 }}>
    <BackupMeetingAlert user={{ id: 20 }} />
    <BackupLinkReminder locale={locale} />
    <div data-test="coach"><BackupMoveButton sessionId={42} locale={locale} /></div>
    <div data-test="group"><BackupMoveButton sessionId={43} locale={locale} isLearner asksCoach /></div>
  </main>
);
