export function move(date, days) {
  const d = new Date(date);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
export const startOfWeek = (date) => move(date, -new Date(date).getUTCDay());
export const time = (t) => String(Math.floor(t / 2)).padStart(2, "0") + ":" + (t % 2 ? "30" : "00");
export const range = (a, b) => time(a) + " – " + time(b);
const minutes = (value) => Number(value.slice(11, 13)) * 60 + Number(value.slice(14, 16));

function onDay(rows, date) {
  return rows
    .filter((r) => r.start < date + " 24:00" && r.end > date + " 00:00")
    .map((r) => {
      const start = r.start < date ? 0 : minutes(r.start);
      const end = r.end > date + " 24:00" ? 1440 : minutes(r.end);
      return { ...r, from: start, to: end > start ? end : Math.min(1440, start + 60) };
    })
    .sort((a, b) => a.from - b.from);
}

// A partial booking blocks that half hour. Preserve exact times for detail,
// including two short trials falling into the same half-hour cell.
function plan(teacher, hours, events) {
  const slots = hours.filter((r) => r.userId === teacher.id);
  const busy = events.filter((r) => r.teacherId === teacher.id);
  const cells = Array.from({ length: 48 }, (_, k) => {
    const from = k * 30,
      to = from + 30;
    const overlaps = busy.filter((e) => e.from < to && e.to > from);
    const bookings = overlaps.some((e) => e.kind !== "buffer")
      ? overlaps.filter((e) => e.kind !== "buffer")
      : overlaps;
    const block =
      bookings.find((e) => e.kind === "trial") || bookings.find((e) => e.kind === "class") || bookings[0];
    const open = slots.find((s) => s.from <= from && s.to >= to);
    const kind = block?.kind || (open ? "open" : "off");
    return {
      kind,
      open,
      bookings,
      key: bookings.length ? bookings.map((e) => e.id).join(",") : open?.id || "off",
    };
  });
  const runs = [];
  for (let a = 0, b; a < 48; a = b) {
    b = a + 1;
    while (b < 48 && cells[b].key === cells[a].key) b++;
    runs.push({ ...cells[a], a, b });
  }
  return { teacher, slots, cells, runs, free: cells.filter((c) => c.kind === "open").length };
}

export function makeWeek(data) {
  return Array.from({ length: 7 }, (_, i) => {
    const date = move(data.date, i);
    const hours = onDay(data.hours, date),
      events = onDay(data.events, date);
    const trials = events.filter((e) => e.kind === "trial");
    const columns = data.teachers.map((t) => plan(t, hours, events));
    const counts = Array.from({ length: 48 }, (_, a) => ({
      open: columns.filter((t) => t.cells[a].kind === "open").length,
      trials: trials.filter((e) => e.from < (a + 1) * 30 && e.to > a * 30).length,
    }));
    return {
      date,
      columns,
      trials,
      events,
      counts,
      free: columns.reduce((sum, c) => sum + c.free, 0),
      unassigned: trials.filter((t) => !t.teacherId),
    };
  });
}
// The same week for one teacher only, so totals and trials are theirs alone.
export function personWeek(days, id) {
  return days.flatMap((d) => {
    const column = d.columns.find((c) => c.teacher.id === id);
    if (!column) return [];
    const events = d.events.filter((e) => e.teacherId === id);
    const trials = events.filter((e) => e.kind === "trial");
    const counts = column.cells.map((cell) => ({
      open: Number(cell.kind === "open"),
      trials: Number(cell.kind === "trial"),
    }));
    return [{ ...d, columns: [column], events, trials, counts, free: column.free, unassigned: [] }];
  });
}
export function bounds(days) {
  let start = 18,
    end = 34;
  for (const d of days)
    d.counts.forEach(({ trials }, k) => {
      if (trials || d.columns.some((c) => c.cells[k].kind !== "off")) {
        start = Math.min(start, k - (k % 2));
        end = Math.max(end, k + 2 - (k % 2));
      }
    });
  return { start, end };
}
