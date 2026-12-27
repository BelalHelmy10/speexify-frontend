// Words, dates and messages for the Follow-ups admin page (/admin/follow-ups).
// The reasons and kinds match the backend's src/services/followUps.js.

export const REASONS = [
  ["price", "Price"],
  ["time", "No time right now"],
  ["later", "Wants to start later"],
  ["ask", "Asking family or work"],
  ["compare", "Comparing options"],
  ["unsure", "Not sure it’s right"],
  ["silent", "Stopped replying"],
  ["other", "Something else"],
];
export const INTEREST = [
  [3, "Very interested"],
  [2, "Interested"],
  [1, "Maybe"],
];
export const UPDATE_KINDS = [
  ["talked", "Talked"],
  ["message", "Sent a message"],
  ["no_reply", "No reply"],
  ["started", "Started the course"],
  ["not_interested", "Not interested anymore"],
];
const OTHER_KINDS = [
  ["added", "Added"],
  ["free_session", "Free session"],
  ["reopened", "Put back in the list"],
];
const labelIn = (list) => (id) => list.find(([key]) => key === id)?.[1] || "";
export const reasonLabel = labelIn(REASONS);
export const interestLabel = labelIn(INTEREST);
export const kindLabel = labelIn([...UPDATE_KINDS, ...OTHER_KINDS]);

// ── Days: "2026-12-31" strings, so no time zone can move them ────────────

export function dayOf(value = new Date()) {
  const date = new Date(value);
  const pad = (n) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}
const utc = (day) => Date.parse(`${day}T00:00:00Z`);
export const addDays = (day, n) => new Date(utc(day) + n * 86400000).toISOString().slice(0, 10);
export const daysBetween = (from, to) => Math.round((utc(to) - utc(from)) / 86400000);

function shortDay(day, today) {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "UTC",
    weekday: "short",
    day: "numeric",
    month: "short",
    ...(day.slice(0, 4) === today.slice(0, 4) ? {} : { year: "numeric" }),
  }).format(new Date(utc(day)));
}

/** When to contact them: "Today", "2 days late", "Tue 5 Jan". */
export function dueLabel(day, today) {
  if (!day) return "No date yet";
  const n = daysBetween(today, day);
  if (n === 0) return "Today";
  if (n === 1) return "Tomorrow";
  if (n < 0) return n === -1 ? "1 day late" : `${-n} days late`;
  return shortDay(day, today);
}

/** How long ago something happened. */
export function agoLabel(at, today) {
  const day = dayOf(at);
  const n = daysBetween(day, today);
  if (n <= 0) return "today";
  if (n === 1) return "yesterday";
  return n <= 30 ? `${n} days ago` : shortDay(day, today);
}

// ── The list ─────────────────────────────────────────────────────────────

const plainDigits = (text) => text.replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x660)).replace(/\D/g, "");

export function matchesSearch(person, query) {
  const text = query.trim().toLowerCase();
  if (!text) return true;
  if ([person.name, person.note, person.goal, person.country, person.planDiscussed].some((v) => v?.toLowerCase().includes(text))) return true;
  // Numbers only: "0100…" finds +20100… as well.
  if (/[^\d\u0660-\u0669\s+()-]/.test(text)) return false;
  const digits = plainDigits(text).replace(/^0+/, "");
  return digits.length > 1 && Boolean(person.phone) && plainDigits(person.phone).includes(digits);
}

const byDate = (a, b) => (a.nextContactOn || "9").localeCompare(b.nextContactOn || "9") || b.interest - a.interest || b.id - a.id;
const lastAt = (p) => p.entries[0]?.at || p.createdAt;

/** The people shown, in their headings, soonest first. */
export function groupPeople(people, tab, today) {
  if (tab !== "open") {
    const items = [...people].sort((a, b) => new Date(lastAt(b)) - new Date(lastAt(a)));
    return items.length ? [{ key: tab, title: tab === "started" ? "Started the course" : "Closed", items }] : [];
  }
  const inDays = (p) => (p.nextContactOn ? daysBetween(today, p.nextContactOn) : null);
  const sorted = [...people].sort(byDate);
  return [
    { key: "now", title: "Contact now", hint: "due today or late", items: sorted.filter((p) => inDays(p) !== null && inDays(p) <= 0) },
    { key: "week", title: "Next 7 days", items: sorted.filter((p) => inDays(p) > 0 && inDays(p) <= 7) },
    { key: "later", title: "Later", items: sorted.filter((p) => inDays(p) > 7) },
    { key: "none", title: "No date yet", hint: "pick a day so they aren’t forgotten", items: sorted.filter((p) => inDays(p) === null) },
  ].filter((group) => group.items.length);
}

/** Someone already in the list with this number. */
export function sameNumber(people, phone, exceptId) {
  const digits = plainDigits(phone || "").replace(/^0+/, "");
  if (digits.length < 9) return null;
  return people.find((p) => p.id !== exceptId && p.phone && plainDigits(p.phone).endsWith(digits)) || null;
}

// ── WhatsApp ─────────────────────────────────────────────────────────────

const EN = {
  price: "If the price is what’s holding you back, we have several plans and I can help you find one that fits your budget.\n\nWhen is a good time to talk this week?",
  time: "I know your days are full right now. We can start with a light plan and choose times that fit your week.\n\nShall I suggest a few times?",
  later: "You told me you’d like to start later, so I’m checking in.\n\nIs now a better time? If so, I’ll help you choose a plan.",
  ask: "Did you get a chance to talk it over?\n\nI’m happy to answer any questions, yours or theirs.",
  compare: "If you’re still comparing courses, tell me what matters most to you and I’ll tell you honestly if we’re a good fit.",
  unsure: "If you’re not sure the course is right for you, tell me what’s on your mind. We can start from any level.",
  silent: "If you’re still thinking about your English, I’m here to help.\n\nAnd if now isn’t the right time, that’s fine too. Just let me know.",
  other: "I wanted to check in and see if I can help with anything before you start.",
};
// Arabic: worded to fit a man or a woman, with no English words in the lines.
const AR = {
  price: "إن كانت التكلفة هي ما يؤخرك، فلدينا أكثر من خطة، ويمكننا اختيار ما يناسب ميزانيتك.\n\nما الوقت المناسب لك لنتحدث هذا الأسبوع؟",
  time: "أعرف أن أيامك مزدحمة الآن.\nيمكننا البدء بخطة خفيفة، في مواعيد تناسب أسبوعك.\n\nهل أقترح عليك بعض المواعيد؟",
  later: "اتفقنا أن نتحدث لاحقًا عن موعد البداية.\n\nهل الوقت مناسب لك الآن؟\nيسعدني أن أساعدك في اختيار الخطة.",
  ask: "هل كانت هناك فرصة للتشاور في الأمر؟\n\nيسعدني أن أجيب عن أي سؤال.",
  compare: "إن كانت المقارنة بين الخيارات ما زالت مستمرة، فما أهم شيء بالنسبة لك؟\n\nسأخبرك بصراحة إن كنا الخيار المناسب.",
  unsure: "إن كان لديك أي تردد بشأن الدورة، فيسعدني أن أسمعه.\n\nيمكننا البدء من أي مستوى.",
  silent: "إن كان تطوير لغتك الإنجليزية ما زال يهمك، فأنا هنا للمساعدة.\n\nوإن لم يكن الوقت مناسبًا الآن، فلا بأس أبدًا.",
  other: "أردت الاطمئنان عليك، ومعرفة إن كان بإمكاني المساعدة في أي شيء قبل البداية.",
};
const ARABIC = /[\u0600-\u06ff]/;

/** A message to start from, for the reason they gave. */
export function starterMessage(person, language) {
  const name = person.name.trim();
  // A name in the other alphabet would mix two languages in one line.
  if (language === "ar") return `أهلًا${ARABIC.test(name) ? ` ${name}` : ""}، أنا بلال.\n\n${AR[person.reason] || AR.other}`;
  return `Hi${ARABIC.test(name) ? "" : ` ${name.split(/\s+/)[0]}`}, it’s Belal from Speexify.\n\n${EN[person.reason] || EN.other}`;
}

/** Only numbers saved with their country code, so it never opens a stranger's chat. */
export const canWhatsapp = (person) => /^\+\d{10,15}$/.test(person.phone || "");
export const whatsappUrl = (phone, text) => `https://wa.me/${phone.replace(/\D/g, "")}?text=${encodeURIComponent(text)}`;

/** "+20 100 123 4567", easier to read than one long number. */
export function showPhone(phone) {
  const egypt = /^\+20(\d{3})(\d{3})(\d{4})$/.exec(phone || "");
  if (egypt) return `+20 ${egypt[1]} ${egypt[2]} ${egypt[3]}`;
  const gulf = /^\+(966|971|965|974|968|973)(\d{2})(\d{3})(\d+)$/.exec(phone || "");
  return gulf ? `+${gulf[1]} ${gulf[2]} ${gulf[3]} ${gulf[4]}` : phone || "";
}
