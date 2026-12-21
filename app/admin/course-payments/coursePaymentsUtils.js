// Shared helpers for the Course payments admin page.

const DAY_MS = 24 * 60 * 60 * 1000;

export const STATE_META = {
  active: { label: "Active", tone: "paid" },
  not_started: { label: "Not started", tone: "info" },
  used_up: { label: "Used up", tone: "muted" },
  expired: { label: "Expired", tone: "failed" },
};
export const stateMeta = (state) => STATE_META[state] || { label: state ? state[0].toUpperCase() + state.slice(1) : "—", tone: "muted" };

export const PAY_META = {
  unset: { label: "Price not set", tone: "muted" },
  unpaid: { label: "Unpaid", tone: "failed" },
  partial: { label: "Partly paid", tone: "pending" },
  paid: { label: "Paid in full", tone: "paid" },
};

export const PLAN_META = {
  paid: { label: "Paid", tone: "paid" },
  partial: { label: "Part paid", tone: "pending" },
  unpaid: { label: "Not paid", tone: "muted" },
  waived: { label: "Waived", tone: "info" },
};

export const PAYMENT_METHODS = [
  ["instapay", "InstaPay"],
  ["vodafone_cash", "Vodafone Cash"],
  ["cash", "Cash"],
  ["bank_transfer", "Bank transfer"],
  ["card", "Card / Paymob link"],
  ["other", "Other"],
];
export const methodLabel = (id) => PAYMENT_METHODS.find(([key]) => key === id)?.[1] || id;

export const LESSON_LABELS = { ONE_ON_ONE: "1:1", GROUP: "Group", TRAINING: "Training" };

export function formatMoney(cents, currency = "EGP") {
  if (cents === null || cents === undefined) return "—";
  const value = Number(cents) / 100;
  return `${currency} ${new Intl.NumberFormat("en-US", {
    minimumFractionDigits: Number.isInteger(value) ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(value)}`;
}

/** "Tue 14 Jan" this year, "Tue 14 Jan 2027" otherwise. */
export function formatDay(value) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  const sameYear = date.getFullYear() === new Date().getFullYear();
  return new Intl.DateTimeFormat("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    ...(sameYear ? {} : { year: "numeric" }),
  }).format(date);
}

export function formatDateTime(value) {
  if (!value) return "—";
  return new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));
}

export function daysFromToday(value, now = new Date()) {
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  const day = new Date(value);
  day.setHours(0, 0, 0, 0);
  return Math.round((day - start) / DAY_MS);
}

export function relativeDay(value, now = new Date()) {
  const days = daysFromToday(value, now);
  if (days === 0) return "today";
  if (days === 1) return "tomorrow";
  if (days === -1) return "yesterday";
  return days > 0 ? `in ${days} days` : `${-days} days ago`;
}

/** How a planned payment's date reads. */
export function dueText(item) {
  if (!item?.dueDate) return "No date set";
  return `${item.overdue ? "Was due" : "Due"} ${formatDay(item.dueDate)} (${relativeDay(item.dueDate)})`;
}

export const toDateInput = (value) => {
  const date = value ? new Date(value) : new Date();
  const pad = (n) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
};
export const fromDateInput = (value) => (value ? new Date(`${value}T00:00:00`).toISOString() : null);

/** Pounds typed in a box → minor units (NaN when empty or not a number). */
export const poundsToCents = (value) => {
  const text = String(value ?? "").replace(/,/g, "").trim();
  return text === "" ? NaN : Math.round(Number(text) * 100);
};
export const centsToPounds = (cents) => (cents === null || cents === undefined ? "" : (Number(cents) / 100).toString());

/** Split an amount into `count` whole-pound payments, every week, two weeks or month from a date. */
export function splitPlan({ totalCents, count, firstDate, every = "month" }) {
  const n = Math.max(1, Math.min(24, count));
  const base = Math.floor(totalCents / n / 100) * 100;
  const start = new Date(`${firstDate}T00:00:00`);
  return Array.from({ length: n }, (_, i) => {
    const date = new Date(start);
    if (every === "month") date.setMonth(date.getMonth() + i);
    else date.setDate(date.getDate() + i * (every === "2weeks" ? 14 : 7));
    return { dueDate: toDateInput(date), amount: centsToPounds(i === n - 1 ? totalCents - base * (n - 1) : base), note: "", waived: false, waivedReason: "" };
  });
}

const firstName = (name) => String(name || "").trim().split(/\s+/)[0] || "";

/** A friendly payment reminder, in the learner's language, ready for WhatsApp. */
export function reminderMessage(course) {
  const due = course.nextDue;
  const left = course.money.outstandingCents;
  if (!due && !(left > 0)) return "";
  const amountCents = due ? due.remainingCents : left;
  const name = firstName(course.learner?.name);
  const ar = course.learner?.language === "ar";
  if (ar) {
    const amount = `${new Intl.NumberFormat("en-US").format(amountCents / 100)} جنيه`;
    const day = due?.dueDate
      ? new Intl.DateTimeFormat("ar-EG-u-nu-latn", { weekday: "long", day: "numeric", month: "long" }).format(new Date(due.dueDate))
      : null;
    const line = !day
      ? `فكرة صغيرة: لسه فاضل ${amount} من حساب ${course.title}.`
      : due.overdue
        ? `فكرة صغيرة: دفعة ${amount} من حساب ${course.title} كان ميعادها ${day}.`
        : `فكرة صغيرة: دفعة ${amount} من حساب ${course.title} ميعادها ${day}.`;
    return [`أهلاً ${name} 👋`, line, "تقدر تدفع بإنستاباي أو فودافون كاش، وابعتلنا صورة التحويل هنا. شكراً! 🙏", "— فريق Speexify"].join("\n");
  }
  const amount = formatMoney(amountCents, course.currency);
  const line = !due?.dueDate
    ? `A quick reminder: ${amount} is still left to pay for your ${course.title}.`
    : due.overdue
      ? `A quick reminder: the ${amount} payment for your ${course.title} was due on ${formatDay(due.dueDate)}.`
      : `A quick reminder: the ${amount} payment for your ${course.title} is due on ${formatDay(due.dueDate)}.`;
  return [`Hi ${name} 👋`, line, "You can pay by InstaPay or Vodafone Cash; just send us the transfer screenshot here. Thank you!", "— The Speexify team"].join("\n");
}

/** wa.me link with the message filled in (Egyptian numbers without a country code get +20). */
export function whatsappUrl(phone, text) {
  let digits = String(phone || "").replace(/\D/g, "");
  if (!digits) return null;
  if (digits.startsWith("00")) digits = digits.slice(2);
  if (digits.startsWith("0")) digits = `20${digits.slice(1)}`;
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}

/** A plain-text statement to share with the learner. */
export function statementText(course) {
  const cur = course.currency;
  const lines = [
    `${course.title}: ${course.learner?.name || course.learner?.email || "Learner"}`,
    `Price: ${course.money.priceCents === null ? "not set" : formatMoney(course.money.owedCents, cur)}`,
    `Paid: ${formatMoney(course.money.paidCents, cur)}`,
  ];
  if (course.money.outstandingCents !== null) lines.push(`Left to pay: ${formatMoney(course.money.outstandingCents, cur)}`);
  if (course.plan.length) {
    lines.push("", "Payment plan:");
    for (const p of course.plan) {
      lines.push(`${p.dueDate ? formatDay(p.dueDate) : "No date"}: ${formatMoney(p.amountCents, cur)} · ${PLAN_META[p.state].label}${p.state === "partial" ? `, ${formatMoney(p.remainingCents, cur)} left` : ""}`);
    }
  }
  const received = [
    ...(course.online?.paidAt ? [{ paidAt: course.online.paidAt, amountCents: course.online.amountCents, method: "Paid online" }] : []),
    ...(course.payments || []).filter((p) => !p.voidedAt).map((p) => ({ ...p, method: methodLabel(p.method) })),
  ];
  if (received.length) {
    lines.push("", "Payments received:");
    for (const p of received.sort((a, b) => new Date(a.paidAt) - new Date(b.paidAt))) lines.push(`${formatDay(p.paidAt)}: ${formatMoney(p.amountCents, cur)} (${p.method})`);
  }
  return lines.join("\n");
}

const csvCell = (value) => {
  const text = value === null || value === undefined ? "" : String(value);
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};
const pounds = (cents) => (cents === null || cents === undefined ? "" : cents / 100);

export function coursesCsv(items) {
  const header = [
    "Learner", "Email", "Phone", "Course", "Package", "Status", "Payment status", "Price (EGP)", "Paid (EGP)", "Left (EGP)",
    "Overdue (EGP)", "Next payment (EGP)", "Next due", "Sessions done", "Sessions booked ahead", "Sessions total", "Assigned", "Expires", "Note",
  ];
  const rows = items.map((c) => [
    c.learner.name, c.learner.email, c.learner.phone, c.title, c.packageTitle, stateMeta(c.state).label, PAY_META[c.payState].label,
    pounds(c.money.owedCents), pounds(c.money.paidCents), pounds(c.money.outstandingCents), pounds(c.money.overdueCents),
    c.nextDue ? pounds(c.nextDue.remainingCents) : "", c.nextDue?.dueDate ? toDateInput(c.nextDue.dueDate) : "",
    c.sessions.done, c.sessions.upcoming, c.sessions.total, toDateInput(c.assignedAt), c.expiresAt ? toDateInput(c.expiresAt) : "", c.notes,
  ]);
  return [header, ...rows].map((row) => row.map(csvCell).join(",")).join("\n");
}

export function downloadText(filename, text, type = "text/csv;charset=utf-8") {
  const blob = new Blob([`\uFEFF${text}`], { type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export function apiError(error, fallback) {
  return error?.response?.data?.error || fallback;
}
