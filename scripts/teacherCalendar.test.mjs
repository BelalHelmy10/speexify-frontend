import { test } from "node:test";
import assert from "node:assert/strict";
import { bounds, makeWeek, move, startOfWeek, time } from "../lib/teacherCalendar.mjs";

const date = "2026-12-27";
const hours = [{ id: 1, userId: 1, start: date + " 09:00", end: date + " 12:00" }];
const schedule = (events) => makeWeek({ date, teachers: [{ id: 1 }, { id: 2 }], hours, events });
test("Sunday weeks and Cairo labels work across New Year", () => {
  assert.equal(startOfWeek("2027-01-01"), date);
  assert.equal(move(date, 7), "2027-01-03");
  assert.equal(time(48), "24:00");
});
test("a session blocks each overlapping half hour without altering working hours", () => {
  const [day] = schedule([
    { id: "s1", teacherId: 1, kind: "trial", start: date + " 09:15", end: date + " 09:45" },
    { id: "s2", teacherId: 1, kind: "class", start: date + " 10:30", end: date + " 11:30" },
  ]);
  assert.equal(day.free, 2);
  assert.deepEqual(
    day.columns[0].runs.map((r) => r.kind),
    ["off", "trial", "open", "class", "open", "off"],
  );
  assert.equal(day.columns[0].cells[18].open.id, 1);
  assert.equal(day.counts[18].open, 0);
  assert.equal(day.counts[20].open, 1);
  assert.equal(schedule([])[0].free, 6);
});
test("unassigned and overlapping reservations remain visible without subtracting twice", () => {
  const [day] = schedule(
    [1, 1, null].map((teacherId, i) => ({
      id: "b" + i,
      teacherId,
      kind: "trial",
      start: date + " 09:00",
      end: date + " 09:30",
    })),
  );
  assert.equal(day.unassigned.length, 1);
  assert.equal(day.columns[0].cells[18].bookings.length, 2);
  assert.deepEqual(day.counts[18], { open: 0, trials: 3 });
  assert.equal(day.free, 5);
});
test("a late session and its buffer extend both adjacent days", () => {
  const days = schedule([
    { id: "s1", kind: "trial", teacherId: 1, start: date + " 23:30", end: "2026-12-28 00:30" },
    { id: "buf", kind: "buffer", teacherId: 1, start: "2026-12-28 00:30", end: "2026-12-28 00:40" },
  ]);
  assert.deepEqual(bounds(days), { start: 0, end: 48 });
  assert.equal(days[1].columns[0].cells[0].kind, "trial");
  assert.equal(days[1].columns[0].cells[1].kind, "buffer");
  assert.equal(days[2].trials.length, 0);
});
