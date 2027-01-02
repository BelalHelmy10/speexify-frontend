// Words, filters and small sums for the learner profiles (/admin/learners).
// The codes match the backend's src/services/learnerProfile.js.

export const OUTCOMES = {
  attended: { label: "Attended", one: "Attended" },
  missed: { label: "Missed", one: "Missed" },
  excused: { label: "Excused", one: "Absent, excused" },
  cancelled: { label: "Cancelled", one: "Cancelled" },
  upcoming: { label: "Coming up", one: "Coming up" },
  unconfirmed: { label: "Not closed yet", one: "Not closed yet" },
};

export const STAGES = {
  learning: "Learning now",
  quiet: "Gone quiet",
  finished: "Sessions finished",
  trial_booked: "Free session booked",
  trial_done: "Had a free session",
  signed_up: "Signed up only",
  off: "Account off",
};

export const NOTE_KINDS = [["note", "Note"], ["call", "Call"], ["win", "Good news"], ["concern", "Concern"]];
export const noteKind = (kind) => NOTE_KINDS.find(([id]) => id === kind)?.[1] || "Note";

export const ABOUT_FIELDS = [
  ["goal", "Why they’re learning", "A promotion, moving abroad, an exam…"],
  ["focus", "Working on", "Speaking in meetings, past tenses…"],
  ["job", "Job or studies", "Accountant at a bank, 2nd-year medicine…"],
  ["interests", "Likes talking about", "Football, travel, their children…"],
  ["goodToKnow", "Good to know", "Shy at first. Prefers evenings. Camera off."],
  ["livesIn", "Lives in", "Cairo, Riyadh…"],
  ["foundUs", "Found us through", "Instagram, a friend…"],
];

const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
export const sessionsText = (n) => plural(n, "session");

// ── Dates ────────────────────────────────────────────────────────────────

const DAY_MS = 86400000;
const midnight = (value) => { const d = new Date(value); d.setHours(0, 0, 0, 0); return d.getTime(); };
export const daysFrom = (value, now = Date.now()) => Math.round((midnight(value) - midnight(now)) / DAY_MS);

export function dayText(value, now = Date.now()) {
  if (!value) return "";
  const sameYear = new Date(value).getFullYear() === new Date(now).getFullYear();
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", ...(sameYear ? {} : { year: "numeric" }) }).format(new Date(value));
}
export const timeText = (value, timeZone) =>
  new Intl.DateTimeFormat("en-GB", { hour: "numeric", minute: "2-digit", hour12: true, ...(timeZone ? { timeZone } : {}) }).format(new Date(value)).toUpperCase();
export const weekdayText = (value) => new Intl.DateTimeFormat("en-GB", { weekday: "short" }).format(new Date(value));
export const fullDay = (value) => new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric" }).format(new Date(value));

/** "today", "tomorrow", "in 4 days", "3 days ago", "12 Mar". */
export function whenText(value, now = Date.now()) {
  if (!value) return "";
  const n = daysFrom(value, now);
  if (n === 0) return "today";
  if (n === 1) return "tomorrow";
  if (n === -1) return "yesterday";
  if (n > 1 && n <= 14) return `in ${n} days`;
  if (n < -1 && n >= -30) return `${-n} days ago`;
  return dayText(value, now);
}

export function hoursText(minutes) {
  const hours = minutes / 60;
  return hours >= 10 || Number.isInteger(hours) ? String(Math.round(hours)) : hours.toFixed(1);
}

export function moneyText(cents, currency = "EGP") {
  try {
    return new Intl.NumberFormat("en-EG", { style: "currency", currency, currencyDisplay: "code", maximumFractionDigits: cents % 100 ? 2 : 0 }).format(cents / 100).replace(/\u00a0/g, " ");
  } catch {
    return `${currency} ${(cents / 100).toFixed(2)}`;
  }
}

// ── What needs attention ─────────────────────────────────────────────────

/** A signal from the server as a sentence, and the tab that shows more. */
export function attentionText(signal, now = Date.now()) {
  const { code, count, left, at, lastAt } = signal;
  switch (code) {
    case "missed_in_a_row": return { tone: "bad", title: `Missed the last ${count} sessions`, text: "A short call usually finds out why.", tab: "sessions" };
    case "sessions_over": return { tone: "bad", title: "No sessions left", text: "Nothing booked. A good time to talk about the next package.", tab: "payments" };
    case "nothing_booked": return { tone: "bad", title: "Nothing booked", text: `${sessionsText(left)} left${lastAt ? `. The last one was ${whenText(lastAt, now)}` : ", and none taken yet"}.`, tab: "sessions" };
    case "sessions_low": return { tone: "soon", title: left === 1 ? "1 session left" : `${left} of a session left`, text: "Their package is almost finished.", tab: "payments" };
    case "package_expiring": return { tone: "soon", title: `Package ends ${whenText(at, now)}`, text: `${sessionsText(left)} would be lost.`, tab: "payments" };
    case "payment_overdue": return { tone: "bad", title: "Payment overdue", text: `${moneyText(signal.amountCents, signal.currency)} is past its date.`, tab: "payments" };
    case "low_rating": return { tone: "bad", title: `Gave a session ${plural(signal.stars, "star")}`, text: `The session on ${dayText(at, now)}.`, tab: "sessions" };
    case "absence_to_review": return { tone: "soon", title: `${plural(count, "absence")} to review`, text: "The coach marked them absent.", href: "/admin/absences" };
    case "homework_to_review": return { tone: "soon", title: `${plural(count, "homework", "homeworks")} waiting for the coach`, text: "Handed in, not reviewed yet.", tab: "learning" };
    case "homework_late": return { tone: "soon", title: `${plural(count, "homework", "homeworks")} late`, text: "Past the date and not handed in.", tab: "learning" };
    case "feedback_missing": return { tone: "soon", title: `Feedback missing for ${sessionsText(count)}`, text: "The coach hasn’t written it yet.", tab: "sessions" };
    case "no_report": return { tone: "soon", title: "No level report yet", text: "They’ve had a session, but nobody has written their level.", tab: "learning" };
    case "support_open": return { tone: "soon", title: `${plural(count, "support question")} open`, text: "See the Account tab.", tab: "account" };
    case "no_phone": return { tone: "soon", title: "No phone number", text: "You can only reach them by email.", tab: "account" };
    case "birthday": return { tone: "good", title: signal.inDays === 0 ? "Birthday today" : signal.inDays === 1 ? "Birthday tomorrow" : `Birthday in ${signal.inDays} days`, text: "A nice reason to write." };
    default: return null;
  }
}

// ── Sessions ─────────────────────────────────────────────────────────────

/** "Cancelled by the learner, 3 hours before. It still counted." */
export function cancellationText(c) {
  if (!c) return "";
  const who = c.by === "learner" ? "By the learner" : c.by === "coach" ? `By the coach${c.byName ? `, ${c.byName}` : ""}` : c.by === "team" ? `By the team${c.byName ? ` (${c.byName})` : ""}` : "";
  const h = c.hoursBefore;
  const notice = h === null ? "" : h < 0 ? "after its time" : h < 1 ? "less than an hour before" : h < 48 ? `${plural(Math.round(h), "hour")} before` : `${Math.round(h / 24)} days before`;
  const credit = c.counted === true ? "It still used a session." : c.counted === false ? "They got the session back." : "";
  const first = [who, notice].filter(Boolean).join(", ");
  const text = first ? `${first[0].toUpperCase()}${first.slice(1)}. ${credit}` : credit;
  return text.trim();
}

/** The days and hour they usually come: "Usually Sun and Tue, around 7 PM". */
export function usualTime(sessions) {
  const came = sessions.filter((s) => s.outcome === "attended").slice(0, 20);
  if (came.length < 4) return "";
  const count = (list) => [...list.reduce((m, v) => m.set(v, (m.get(v) || 0) + 1), new Map())].sort((a, b) => b[1] - a[1]);
  const days = count(came.map((s) => weekdayText(s.startAt))).filter(([, n]) => n / came.length >= 0.25).slice(0, 3).map(([d]) => d);
  const [hour, times] = count(came.map((s) => new Date(s.startAt).getHours()))[0];
  const around = times / came.length >= 0.4 ? `around ${((hour + 11) % 12) + 1} ${hour < 12 ? "AM" : "PM"}` : "";
  const on = days.length > 1 ? `${days.slice(0, -1).join(", ")} and ${days.at(-1)}` : days[0] || "";
  return on || around ? `Usually ${[on, around].filter(Boolean).join(", ")}` : "";
}

// ── Their story ──────────────────────────────────────────────────────────

const MILESTONES = [10, 25, 50, 100, 150, 200, 300];

const STORY_WORDS = {
  joined: "Joined Speexify", free: "Free session", first: "First session of the course", win: "Good news",
  milestone: (n) => `${n} sessions attended`, sessions: sessionsText, online: ", paid online", coach: (name) => `With ${name}`,
  level: (band) => `Level ${band}`, up: (band) => `Up from ${band}`, was: (band) => `Was ${band}`, report: (name) => `Report by ${name}`,
};

/** The moments worth remembering, newest first. Other languages pass their words. */
export function buildStory({ learner, sessions, reports, courses = [], notes = [] }, w = STORY_WORDS) {
  const events = [{ at: learner.createdAt, kind: "joined", title: w.joined }];
  const attended = sessions.filter((s) => s.outcome === "attended").sort((a, b) => new Date(a.startAt) - new Date(b.startAt));
  const free = attended.find((s) => s.isTrial);
  if (free) events.push({ at: free.startAt, kind: "session", title: w.free, text: free.coach?.name ? w.coach(free.coach.name) : "" });
  const first = attended.find((s) => !s.isTrial);
  if (first) events.push({ at: first.startAt, kind: "session", title: w.first, text: first.coach?.name ? w.coach(first.coach.name) : "" });
  for (const n of MILESTONES) if (attended[n - 1]) events.push({ at: attended[n - 1].startAt, kind: "milestone", title: w.milestone(n) });
  for (const c of courses) events.push({ at: c.assignedAt, kind: "package", title: c.title, text: `${w.sessions(c.sessions.total)}${c.paidOnline ? w.online : ""}` });
  const published = reports.filter((r) => r.publishedAt && r.status !== "draft").sort((a, b) => new Date(a.publishedAt) - new Date(b.publishedAt));
  published.forEach((r, i) => {
    const before = published[i - 1]?.band;
    const moved = before && before !== r.band ? (BANDS.indexOf(r.band) > BANDS.indexOf(before) ? w.up : w.was)(before) : "";
    events.push({ at: r.publishedAt, kind: "level", title: w.level(r.band), text: moved || (r.author ? w.report(r.author) : "") });
  });
  for (const n of notes) if (n.kind === "win") events.push({ at: n.createdAt, kind: "win", title: w.win, text: n.body });
  return events.sort((a, b) => new Date(b.at) - new Date(a.at));
}

export const BANDS = ["A0", "A1.1", "A1.2", "A2.1", "A2.2", "B1.1", "B1.2", "B2.1", "B2.2", "C1.1", "C1.2", "C2.1", "C2.2"];

/** Form answers as readable lines: skips empty ones, splits "camelCase" keys. */
export function answerLines(answers) {
  const show = (v) => (Array.isArray(v) ? v.map(show).filter(Boolean).join(", ") : v && typeof v === "object" ? Object.entries(v).map(([k, x]) => [k, show(x)]).filter(([, x]) => x).map(([k, x]) => `${k}: ${x}`).join(", ") : v === true ? "Yes" : v === false ? "No" : String(v ?? "").trim());
  return Object.entries(answers || {})
    .map(([key, value]) => {
      const words = key.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/[_-]+/g, " ").toLowerCase();
      return [words[0]?.toUpperCase() + words.slice(1), show(value)];
    })
    .filter(([, value]) => value);
}

// ── The list ─────────────────────────────────────────────────────────────

export const LIST_FILTERS = [
  ["all", "All", () => true],
  ["attention", "Needs attention", (l) => l.attention.length > 0],
  ["learning", "Learning now", (l) => l.stage === "learning"],
  ["quiet", "Gone quiet", (l) => l.stage === "quiet"],
  ["finished", "Sessions finished", (l) => l.stage === "finished"],
  ["free", "Free session", (l) => l.stage === "trial_booked" || l.stage === "trial_done"],
  ["signed_up", "Signed up only", (l) => l.stage === "signed_up"],
  ["off", "Account off", (l) => l.stage === "off"],
];

const latin = (text) => text.replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x660));
export function matchesLearner(learner, query) {
  const text = latin(query).trim().toLowerCase();
  if (!text) return true;
  if ([learner.name, learner.email, learner.level, learner.coach?.name, ...learner.tags].some((v) => v?.toLowerCase().includes(text))) return true;
  if (/[^\d\s+()-]/.test(text)) return false;
  const digits = text.replace(/\D/g, "").replace(/^0+/, "");
  return digits.length > 1 && latin(learner.phone || "").replace(/\D/g, "").includes(digits);
}

const time = (value) => (value ? new Date(value).getTime() : 0);
// Compares instead of subtracting, so two "none" values are equal.
const ascending = (a, b) => (a === b ? 0 : a < b ? -1 : 1);
const nameOf = (l) => (l.name || l.email || "").trim();
export const SORTS = [
  ["recent", "Latest session", (a, b) => time(b.lastAt) - time(a.lastAt) || b.id - a.id],
  ["next", "Next session", (a, b) => ascending(time(a.nextAt) || Infinity, time(b.nextAt) || Infinity) || b.id - a.id],
  ["name", "Name", (a, b) => nameOf(a).localeCompare(nameOf(b))],
  ["attended", "Most sessions", (a, b) => b.attended - a.attended || b.id - a.id],
  ["missed", "Most missed", (a, b) => b.missed - a.missed || b.id - a.id],
  ["left", "Fewest sessions left", (a, b) => ascending(a.hadPackage ? a.sessionsLeft : Infinity, b.hadPackage ? b.sessionsLeft : Infinity) || b.id - a.id],
  ["new", "Newest account", (a, b) => b.id - a.id],
];
