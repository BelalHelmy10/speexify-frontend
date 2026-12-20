// Shared helpers for the Program payments admin page.

const DAY_MS = 24 * 60 * 60 * 1000;

export const STATUS_META = {
  pending: { label: "Waiting to start", tone: "pending" },
  active: { label: "Active", tone: "paid" },
  paused: { label: "Paused", tone: "muted" },
  completed: { label: "Completed", tone: "info" },
  canceled: { label: "Canceled", tone: "failed" },
};

export const PAY_META = {
  paid: { label: "Paid in full", tone: "paid" },
  partial: { label: "Partly paid", tone: "pending" },
  unpaid: { label: "Unpaid", tone: "failed" },
};

export const INSTALLMENT_META = {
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

export const FORMAT_LABELS = { "1on1": "One-to-one", group: "Group" };

export function formatMoney(cents, currency = "EGP") {
  const value = Number(cents || 0) / 100;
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

/** Whole days from today to a date (negative when past). */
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

/** How a payment's due date reads: overdue, before which session, or planned. */
export function dueText(due, now = new Date()) {
  if (!due) return "";
  const when = `${formatDay(due.dueAt)} (${relativeDay(due.dueAt, now)})`;
  if (due.dueBySession) return `Before session ${due.dueBySession.number}, ${when}`;
  return `Planned ${when}`;
}

export const toDateInput = (value) => {
  const date = value ? new Date(value) : new Date();
  const pad = (n) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
};

/** Pounds typed in a box → minor units. */
export const poundsToCents = (value) => Math.round(Number(String(value).replace(/,/g, "")) * 100);
export const centsToPounds = (cents) => (Number(cents || 0) / 100).toString();

/**
 * The same split the server makes (programEnrollmentService.buildInstallmentPlan),
 * for the preview while assigning.
 */
export function previewPlan({ priceCents, paymentsCount, sessionsTotal, startDate, perWeek = 2 }) {
  if (!priceCents || !paymentsCount || !sessionsTotal) return [];
  const count = Math.max(1, Math.min(paymentsCount, sessionsTotal));
  const base = Math.floor(priceCents / count / 100) * 100;
  const block = Math.floor(sessionsTotal / count);
  const start = new Date(startDate || Date.now());
  return Array.from({ length: count }, (_, index) => {
    const number = index + 1;
    const fromSession = index * block + 1;
    return {
      number,
      amountCents: number === count ? priceCents - base * (count - 1) : base,
      fromSession,
      toSession: number === count ? sessionsTotal : number * block,
      dueDate: new Date(start.getTime() + Math.round(((fromSession - 1) / Math.max(1, perWeek)) * 7) * DAY_MS),
    };
  });
}

const firstName = (name) => String(name || "").trim().split(/\s+/)[0] || "";

/** A friendly payment reminder, in the learner's language, ready for WhatsApp. */
export function reminderMessage(program) {
  const due = program.nextDue;
  if (!due) return "";
  const amount = formatMoney(due.remainingCents, program.currency);
  const total = program.paymentsCount;
  const name = firstName(program.learner?.name);
  const when = due.dueBySession ? formatDay(due.dueBySession.startAt) : formatDay(due.dueAt);
  const late = due.overdue;
  if (program.learner?.language === "ar") {
    const amountAr = `${new Intl.NumberFormat("en-US").format(due.remainingCents / 100)} جنيه`;
    const dayAr = new Intl.DateTimeFormat("ar-EG-u-nu-latn", { weekday: "long", day: "numeric", month: "long" }).format(
      new Date(due.dueBySession ? due.dueBySession.startAt : due.dueAt)
    );
    return [
      `أهلاً ${name} 👋`,
      late
        ? `فكرة صغيرة: الدفعة ${due.number} من ${total} لبرنامج ${program.title} (${amountAr}) كان ميعادها ${dayAr}.`
        : `فكرة صغيرة: الدفعة ${due.number} من ${total} لبرنامج ${program.title} (${amountAr}) ميعادها ${dayAr}${due.dueBySession ? `، قبل الجلسة ${due.dueBySession.number}` : ""}.`,
      "تقدر تدفع بإنستاباي أو فودافون كاش، وابعتلنا صورة التحويل هنا. شكراً! 🙏",
      "— فريق Speexify",
    ].join("\n");
  }
  return [
    `Hi ${name} 👋`,
    late
      ? `A quick reminder: payment ${due.number} of ${total} for your ${program.title} program (${amount}) was due on ${when}.`
      : `A quick reminder: payment ${due.number} of ${total} for your ${program.title} program (${amount}) is due ${due.dueBySession ? `before session ${due.dueBySession.number} on ${when}` : `on ${when}`}.`,
    "You can pay by InstaPay or Vodafone Cash; just send us the transfer screenshot here. Thank you!",
    "— The Speexify team",
  ].join("\n");
}

/** wa.me link with the message filled in (Egyptian numbers without a country code get +20). */
export function whatsappUrl(phone, text) {
  let digits = String(phone || "").replace(/\D/g, "");
  if (!digits) return null;
  if (digits.startsWith("00")) digits = digits.slice(2);
  if (digits.startsWith("0")) digits = `20${digits.slice(1)}`;
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}

/** A plain-text statement of the program's payments, to share with the learner. */
export function statementText(program) {
  const lines = [
    `${program.title}: ${program.learner?.name || program.learner?.email || "Learner"}`,
    `Agreed price: ${formatMoney(program.money.dueTotalCents, program.currency)}`,
    `Paid: ${formatMoney(program.money.paidCents, program.currency)}`,
    `Left to pay: ${formatMoney(program.money.outstandingCents, program.currency)}`,
    "",
    ...program.installments.map((i) => {
      const state = INSTALLMENT_META[i.state].label;
      return `Payment ${i.number} (sessions ${i.fromSession}–${i.toSession}): ${formatMoney(i.amountCents, program.currency)} · ${state}${
        i.state === "partial" ? `, ${formatMoney(i.remainingCents, program.currency)} left` : ""
      }`;
    }),
  ];
  const live = (program.payments || []).filter((p) => !p.voidedAt);
  if (live.length) {
    lines.push("", "Payments received:");
    for (const p of [...live].reverse()) lines.push(`${formatDay(p.paidAt)}: ${formatMoney(p.amountCents, program.currency)} (${methodLabel(p.method)})`);
  }
  return lines.join("\n");
}

const csvCell = (value) => {
  const text = value === null || value === undefined ? "" : String(value);
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

export function programsCsv(items) {
  const header = [
    "Learner", "Email", "Phone", "Program", "Format", "Status", "Payment status", "Agreed (EGP)", "Paid (EGP)",
    "Left (EGP)", "Overdue (EGP)", "Next payment", "Next amount (EGP)", "Next due", "Sessions done", "Sessions total", "Started",
  ];
  const rows = items.map((p) => [
    p.learner.name, p.learner.email, p.learner.phone, p.title, FORMAT_LABELS[p.format] || p.format,
    STATUS_META[p.status]?.label, PAY_META[p.payState]?.label,
    p.money.dueTotalCents / 100, p.money.paidCents / 100, p.money.outstandingCents / 100, p.money.overdueCents / 100,
    p.nextDue ? `${p.nextDue.number} of ${p.paymentsCount}` : "", p.nextDue ? p.nextDue.remainingCents / 100 : "",
    p.nextDue ? toDateInput(p.nextDue.dueAt) : "", p.progress.done, p.progress.total, toDateInput(p.startDate),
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
