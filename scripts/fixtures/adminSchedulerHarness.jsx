import { useState } from "react";
import { createRoot } from "react-dom/client";
import AdminCreateSessionSection from "../../app/admin/components/AdminCreateSessionSection.jsx";

const learner = { id: 10, name: "Fatma Elsysy", email: "fatma@example.test", role: "learner", timezone: "Africa/Cairo" };
const teacher = { id: 7, name: "Belal Helmy", email: "teacher@example.test", role: "teacher", timezone: "Africa/Cairo" };
function Harness() {
  const [meetMode, setMeetMode] = useState("everyone");
  window.setMeetMode = setMeetMode;
  const [form, setForm] = useState({ type: "ONE_ON_ONE", userId: "10", learnerIds: [], teacherIds: [], teacherId: "7", capacity: "", title: "Speaking practice", date: "2027-01-04", startTime: "12:00", endTime: "13:00", duration: "60", meetingMode: "built_in", meetingUrl: "", notes: "", allowNoCredit: false, allowNoCreditReason: "" });
  const preview = {
    canCreate: form.allowNoCredit,
    blockers: form.allowNoCredit ? [] : ["One or more learners do not have enough credits."],
    warnings: ["No active availability slot covers this time."],
    schedule: { type: "ONE_ON_ONE", startAt: "2027-01-04T10:00:00Z", endAt: "2027-01-04T11:00:00Z" },
    availability: { status: "unavailable", label: "Outside availability", message: "No active availability slot covers this time.", matchingSlots: [] },
    conflicts: { teacher: [], learners: [] },
    credit: { requiresOverride: true, learners: [{ userId: 10, name: learner.name, remaining: 0, afterBooking: 0, hasCredit: false }] },
    notifications: { meetingMode: "Google Meet link, made when you create the class", recipients: [{ userId: 10, role: "learner", name: learner.name }, { userId: 7, role: "teacher", name: teacher.name }] },
    timezones: { teacher: "Africa/Cairo", learners: [{ timezone: "Africa/Cairo" }] },
  };
  return <main className="adm-admin-modern">
    <AdminCreateSessionSection form={form} teachers={[teacher]} users={[learner]} normType={value => value} onCreateChange={({ target }) => setForm(current => ({ ...current, [target.name]: target.type === "checkbox" ? target.checked : target.value }))} createSession={event => event.preventDefault()} creatingSession={false} sessionPreview={preview} adminTimezone="America/Los_Angeles" setForm={setForm} setShowBulkScheduler={() => {}} meetMode={meetMode} />
  </main>;
}
createRoot(document.getElementById("root")).render(<Harness />);
