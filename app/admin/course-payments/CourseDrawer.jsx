"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { AlertTriangle, CalendarClock, Check, ClipboardCopy, MessageCircle, Pencil, Plus, RefreshCw, Trash2, X } from "lucide-react";
import api from "@/lib/api";
import { useToast } from "@/components/ToastProvider";
import {
  LESSON_LABELS,
  PAYMENT_METHODS,
  PAY_META,
  PLAN_META,
  apiError,
  centsToPounds,
  dueText,
  formatDateTime,
  formatDay,
  formatMoney,
  fromDateInput,
  methodLabel,
  poundsToCents,
  reminderMessage,
  splitPlan,
  stateMeta,
  statementText,
  toDateInput,
  whatsappUrl,
} from "./coursePaymentsUtils";
import LearnerLink from "@/components/admin/LearnerLink";

export function Pill({ tone, children }) {
  return <span className={`adm-cp-pill adm-cp-pill--${tone}`}>{children}</span>;
}

const HISTORY_LABELS = {
  course_price_set: "Price set",
  course_schedule_saved: "Payment plan saved",
  course_payment_recorded: "Payment recorded",
  course_payment_voided: "Payment voided",
  course_notes_saved: "Notes saved",
};

function historyDetail(item) {
  const m = item.meta || {};
  if (item.action === "course_price_set") return `${m.priceCents?.[0] == null ? "not set" : formatMoney(m.priceCents[0])} → ${m.priceCents?.[1] == null ? "not set" : formatMoney(m.priceCents[1])}`;
  if (item.action === "course_schedule_saved") return m.count ? `${m.count} payment${m.count === 1 ? "" : "s"}, ${formatMoney(m.totalCents)}` : "Plan cleared";
  if (item.action === "course_payment_recorded") return `${formatMoney(m.amountCents)} by ${methodLabel(m.method)}`;
  if (item.action === "course_payment_voided") return `${formatMoney(m.amountCents)} · ${m.reason}`;
  return "";
}

async function copy(text, toast, what) {
  try {
    await navigator.clipboard.writeText(text);
    toast.success(`${what} copied`);
  } catch {
    toast.error("Couldn't copy to the clipboard");
  }
}

function PriceEditor({ course, busy, onSave, onCancel }) {
  const [price, setPrice] = useState(centsToPounds(course.money.priceCents));
  const cents = poundsToCents(price);
  return (
    <form
      className="adm-cp-price-form"
      onSubmit={(e) => {
        e.preventDefault();
        onSave(price.trim() === "" ? null : cents);
      }}
    >
      <label className="adm-cp-field">
        <span>Agreed price for this package (EGP)</span>
        <input inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} placeholder="e.g. 4200" autoFocus />
      </label>
      <div className="adm-cp-price-form__actions">
        {course.catalogPriceCents && cents !== course.catalogPriceCents ? (
          <button type="button" className="adm-cp-link" onClick={() => setPrice(centsToPounds(course.catalogPriceCents))}>
            Use the catalog price, {formatMoney(course.catalogPriceCents)}
          </button>
        ) : <span />}
        <span className="adm-cp-price-form__buttons">
          {onCancel ? <button type="button" className="adm-btn-secondary adm-btn-secondary--compact" onClick={onCancel}>Cancel</button> : null}
          <button type="submit" className="adm-btn-primary adm-btn-secondary--compact" disabled={busy || (price.trim() !== "" && !(cents >= 0))}>
            Save price
          </button>
        </span>
      </div>
    </form>
  );
}

const toRow = (p) => ({
  id: p.id,
  dueDate: p.dueDate ? toDateInput(p.dueDate) : "",
  amount: centsToPounds(p.amountCents),
  note: p.note || "",
  waived: p.state === "waived",
  waivedReason: p.waivedReason || "",
});

function PlanEditor({ course, busy, onSave, onCancel }) {
  const [rows, setRows] = useState(() => (course.plan.length ? course.plan.map(toRow) : []));
  const [split, setSplit] = useState({ count: "3", every: "month", first: toDateInput() });
  const totalCents = rows.reduce((sum, r) => sum + (r.waived ? 0 : poundsToCents(r.amount) || 0), 0);
  const leftToPlan = course.money.outstandingCents ?? 0;
  const invalid = rows.some((r) => !(poundsToCents(r.amount) > 0));
  const update = (index, changes) => setRows((list) => list.map((r, i) => (i === index ? { ...r, ...changes } : r)));

  return (
    <div className="adm-cp-plan-editor">
      {rows.length ? (
        <div className="adm-cp-plan-rows">
          <div className="adm-cp-plan-row adm-cp-plan-row--head" aria-hidden="true">
            <span>Date (optional)</span>
            <span>Amount (EGP)</span>
            <span>Note</span>
            <span />
          </div>
          {rows.map((row, index) => (
            <div key={index} className={`adm-cp-plan-row${row.waived ? " is-waived" : ""}`}>
              <input type="date" aria-label={`Payment ${index + 1} date`} value={row.dueDate} onChange={(e) => update(index, { dueDate: e.target.value })} />
              <input inputMode="decimal" aria-label={`Payment ${index + 1} amount`} value={row.amount} onChange={(e) => update(index, { amount: e.target.value })} placeholder="0" />
              <input aria-label={`Payment ${index + 1} note`} value={row.note} onChange={(e) => update(index, { note: e.target.value })} placeholder="Optional" maxLength={200} />
              <span className="adm-cp-plan-row__actions">
                <label className="adm-cp-mini-check" title="Waive: the learner no longer owes this amount">
                  <input type="checkbox" checked={row.waived} onChange={(e) => update(index, { waived: e.target.checked })} /> Waive
                </label>
                <button type="button" className="adm-cp-icon-btn" onClick={() => setRows((list) => list.filter((_, i) => i !== index))} aria-label={`Remove payment ${index + 1}`}>
                  <Trash2 size={14} />
                </button>
              </span>
              {row.waived ? (
                <input className="adm-cp-plan-row__reason" aria-label="Why it is waived" value={row.waivedReason} onChange={(e) => update(index, { waivedReason: e.target.value })} placeholder="Why it's waived (optional)" maxLength={300} />
              ) : null}
            </div>
          ))}
        </div>
      ) : (
        <p className="adm-cp-hint">No planned payments yet. Add them one by one, or split an amount below.</p>
      )}

      <div className="adm-cp-plan-tools">
        <button type="button" className="adm-btn-secondary adm-btn-secondary--compact" onClick={() => setRows((list) => [...list, { dueDate: "", amount: "", note: "", waived: false, waivedReason: "" }])}>
          <Plus size={14} /> Add a payment
        </button>
        {leftToPlan > 0 ? (
          <div className="adm-cp-split">
            <span>Split {formatMoney(leftToPlan, course.currency)} into</span>
            <select value={split.count} onChange={(e) => setSplit((s) => ({ ...s, count: e.target.value }))} aria-label="Number of payments">
              {[2, 3, 4, 5, 6, 8, 10, 12].map((n) => (
                <option key={n} value={n}>{n} payments</option>
              ))}
            </select>
            <select value={split.every} onChange={(e) => setSplit((s) => ({ ...s, every: e.target.value }))} aria-label="How often">
              <option value="month">every month</option>
              <option value="2weeks">every 2 weeks</option>
              <option value="week">every week</option>
            </select>
            <span>from</span>
            <input type="date" value={split.first} onChange={(e) => setSplit((s) => ({ ...s, first: e.target.value }))} aria-label="First payment date" />
            <button
              type="button"
              className="adm-btn-secondary adm-btn-secondary--compact"
              onClick={() =>
                setRows([
                  // Money already received goes first, so the split is only what's left.
                  ...(course.money.paidCents > 0
                    ? [{ dueDate: toDateInput(course.lastPaymentAt), amount: centsToPounds(course.money.paidCents), note: "Already paid", waived: false, waivedReason: "" }]
                    : []),
                  ...splitPlan({ totalCents: leftToPlan, count: Number(split.count), firstDate: split.first, every: split.every }),
                ])
              }
            >
              Fill in
            </button>
          </div>
        ) : course.money.priceCents === null ? (
          <span className="adm-cp-hint">Set the price first to split it into payments.</span>
        ) : null}
      </div>

      <div className="adm-cp-plan-editor__footer">
        <span>
          Planned {formatMoney(totalCents, course.currency)}
          {course.money.owedCents !== null ? ` of the ${formatMoney(course.money.owedCents, course.currency)} price` : ""}
          {rows.length && course.money.paidCents ? ` · payments received (${formatMoney(course.money.paidCents, course.currency)}) count toward the earliest first` : ""}
        </span>
        <span className="adm-cp-price-form__buttons">
          <button type="button" className="adm-btn-secondary adm-btn-secondary--compact" onClick={onCancel}>Cancel</button>
          <button
            type="button"
            className="adm-btn-primary adm-btn-secondary--compact"
            disabled={busy || invalid}
            onClick={() =>
              onSave(
                rows.map((r) => ({
                  id: r.id,
                  dueDate: fromDateInput(r.dueDate),
                  amountCents: poundsToCents(r.amount),
                  note: r.note.trim() || null,
                  waived: r.waived,
                  waivedReason: r.waived ? r.waivedReason.trim() || null : null,
                }))
              )
            }
          >
            Save plan
          </button>
        </span>
      </div>
    </div>
  );
}

function PaymentForm({ course, busy, onRecord }) {
  const suggested = course.nextDue?.remainingCents || course.money.outstandingCents || 0;
  const [amount, setAmount] = useState(suggested ? centsToPounds(suggested) : "");
  const [method, setMethod] = useState("instapay");
  const [date, setDate] = useState(toDateInput());
  const [reference, setReference] = useState("");
  const [note, setNote] = useState("");
  const [overpay, setOverpay] = useState(false);
  const cents = poundsToCents(amount);

  async function submit(event, allowOverpay = false) {
    event?.preventDefault();
    if (!(cents > 0)) return;
    const result = await onRecord({
      amountCents: cents,
      method,
      paidAt: new Date(`${date}T12:00:00`).toISOString(),
      reference: reference.trim() || null,
      note: note.trim() || null,
      allowOverpay,
    });
    if (result === "overpayment") setOverpay(true);
    if (result === "ok") {
      setReference("");
      setNote("");
      setOverpay(false);
    }
  }

  return (
    <form className="adm-cp-pay-form" onSubmit={submit}>
      <div className="adm-cp-grid">
        <label className="adm-cp-field">
          <span>Amount received (EGP)</span>
          <input inputMode="decimal" value={amount} onChange={(e) => { setAmount(e.target.value); setOverpay(false); }} placeholder="0" />
        </label>
        <label className="adm-cp-field">
          <span>Paid by</span>
          <select value={method} onChange={(e) => setMethod(e.target.value)}>
            {PAYMENT_METHODS.map(([id, label]) => (
              <option key={id} value={id}>{label}</option>
            ))}
          </select>
        </label>
        <label className="adm-cp-field">
          <span>Date received</span>
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </label>
        <label className="adm-cp-field">
          <span>Reference (optional)</span>
          <input value={reference} onChange={(e) => setReference(e.target.value)} placeholder="Transfer number…" maxLength={120} />
        </label>
        <label className="adm-cp-field adm-cp-field--wide">
          <span>Note (optional)</span>
          <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} />
        </label>
      </div>
      {overpay ? (
        <div className="adm-cp-warning" role="alert">
          <AlertTriangle size={16} aria-hidden="true" />
          <span>That&apos;s more than the {formatMoney(course.money.outstandingCents, course.currency)} still owed.</span>
          <button type="button" className="adm-btn-secondary adm-btn-secondary--compact" onClick={() => submit(null, true)} disabled={busy}>
            Record anyway
          </button>
        </div>
      ) : null}
      <div className="adm-cp-pay-form__actions">
        <span />
        <button type="submit" className="adm-btn-primary" disabled={busy || !(cents > 0)}>
          <Check size={16} /> Record {cents > 0 ? formatMoney(cents, course.currency) : "payment"}
        </button>
      </div>
    </form>
  );
}

function PaymentRow({ payment, currency, busy, onVoid }) {
  const [voiding, setVoiding] = useState(false);
  const [reason, setReason] = useState("");
  return (
    <li className={`adm-cp-payment${payment.voidedAt ? " is-voided" : ""}`}>
      <div className="adm-cp-payment__main">
        <div>
          <strong>{formatMoney(payment.amountCents, currency)}</strong>
          <span>
            {methodLabel(payment.method)} · {formatDay(payment.paidAt)}
            {payment.reference ? ` · ${payment.reference}` : ""}
          </span>
          {payment.note ? <small>{payment.note}</small> : null}
          <small>
            Recorded by {payment.recordedBy || "—"}
            {payment.voidedAt ? ` · voided by ${payment.voidedBy || "—"} on ${formatDay(payment.voidedAt)}: ${payment.voidReason}` : ""}
          </small>
        </div>
        {!payment.voidedAt ? (
          <button type="button" className="adm-cp-text-button" onClick={() => setVoiding(!voiding)} disabled={busy}>
            Void
          </button>
        ) : (
          <Pill tone="muted">Voided</Pill>
        )}
      </div>
      {voiding ? (
        <form
          className="adm-cp-inline-form"
          onSubmit={async (e) => {
            e.preventDefault();
            if (reason.trim().length < 3) return;
            if (await onVoid(payment, reason.trim())) setVoiding(false);
          }}
        >
          <label className="is-wide">
            <span>Why void it? It stays on record, struck out.</span>
            <input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Entered twice, wrong amount…" minLength={3} maxLength={300} required />
          </label>
          <button type="submit" className="adm-btn-secondary adm-btn-secondary--compact" disabled={busy}>Void payment</button>
        </form>
      ) : null}
    </li>
  );
}

export default function CourseDrawer({ courseId, prefix = "", onClose, onChanged }) {
  const { toast } = useToast();
  const [course, setCourse] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [editingPrice, setEditingPrice] = useState(false);
  const [editingPlan, setEditingPlan] = useState(false);
  const [notes, setNotes] = useState("");

  const load = useCallback(async () => {
    try {
      const { data } = await api.get(`/admin/course-payments/${courseId}`, { params: { t: Date.now() } });
      setCourse(data.course);
      setNotes(data.course.notes || "");
      setError("");
    } catch (err) {
      setError(apiError(err, "Couldn't load this package"));
    }
  }, [courseId]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    const onKey = (event) => event.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  async function change(request, success) {
    setBusy(true);
    try {
      const { data } = await request();
      setCourse(data.course);
      setNotes(data.course.notes || "");
      onChanged?.();
      if (success) toast.success(success);
      return true;
    } catch (err) {
      if (err?.response?.data?.code === "OVERPAYMENT") return "overpayment";
      toast.error(apiError(err, "That didn't work"));
      return false;
    } finally {
      setBusy(false);
    }
  }

  const savePrice = async (priceCents) => {
    if (await change(() => api.patch(`/admin/course-payments/${courseId}`, { priceCents }), "Price saved")) setEditingPrice(false);
  };
  const savePlan = async (items) => {
    if (await change(() => api.put(`/admin/course-payments/${courseId}/schedule`, { items }), "Payment plan saved")) setEditingPlan(false);
  };
  const record = async (payment) => {
    const result = await change(() => api.post(`/admin/course-payments/${courseId}/payments`, payment), "Payment recorded");
    return result === "overpayment" ? "overpayment" : result ? "ok" : "error";
  };
  const voidPayment = (payment, reason) => change(() => api.post(`/admin/course-payments/${courseId}/payments/${payment.id}/void`, { reason }), "Payment voided");
  const saveNotes = () => change(() => api.patch(`/admin/course-payments/${courseId}`, { notes: notes.trim() || null }), "Note saved");

  const c = course;
  const reminder = c ? reminderMessage(c) : "";
  const waLink = c?.learner?.phone && reminder ? whatsappUrl(c.learner.phone, reminder) : null;
  const pct = c && c.money.owedCents ? Math.min(100, Math.round((c.money.paidCents / c.money.owedCents) * 100)) : 0;
  const usedPct = c ? Math.min(100, Math.round((c.sessions.done / Math.max(1, c.sessions.total)) * 100)) : 0;
  const bookedPct = c ? Math.min(100, Math.round(((c.sessions.used + c.sessions.upcoming) / Math.max(1, c.sessions.total)) * 100)) : 0;

  return (
    <div className="adm-payments-drawer-layer adm-cp-layer" role="presentation">
      <button type="button" className="adm-payments-drawer-backdrop" onClick={onClose} aria-label="Close" />
      <aside className="adm-payments-drawer adm-cp-drawer" role="dialog" aria-modal="true" aria-labelledby="course-title">
        <div className="adm-payments-drawer__header">
          <div>
            <span className="adm-payments-eyebrow">{c ? `${c.packageTitle || "Package"} · given ${formatDay(c.assignedAt)}` : "Package"}</span>
            <h3 id="course-title">{c ? <LearnerLink id={c.learner.id}>{c.learner.name || c.learner.email}</LearnerLink> : "Loading…"}</h3>
            {c ? (
              <div className="adm-cp-drawer__pills">
                <span className="adm-cp-drawer__title">{c.title}</span>
                <Pill tone={stateMeta(c.state).tone}>{stateMeta(c.state).label}</Pill>
                <Pill tone={PAY_META[c.payState].tone}>{PAY_META[c.payState].label}</Pill>
                {c.paidOnline ? <Pill tone="info">Paid online</Pill> : null}
                {c.overdue ? <Pill tone="failed">Overdue</Pill> : c.dueSoon ? <Pill tone="pending">Due soon</Pill> : null}
              </div>
            ) : null}
          </div>
          <button type="button" className="adm-payments-icon-button" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>

        <div className="adm-payments-drawer__body adm-cp-detail">
          {error ? (
            <div className="adm-payments-error" role="alert">
              {error}
              <button type="button" onClick={load}>Try again</button>
            </div>
          ) : null}
          {!c && !error ? (
            <div className="adm-payments-drawer__loading">
              <RefreshCw className="adm-payments-spin" size={20} /> Loading…
            </div>
          ) : null}

          {c ? (
            <>
              <section className="adm-cp-contact">
                <div>
                  {c.learner.phone ? <a href={`tel:${c.learner.phone}`} dir="ltr">{c.learner.phone}</a> : <span>No phone on file</span>}
                  {c.learner.email ? <a href={`mailto:${c.learner.email}`}>{c.learner.email}</a> : null}
                  <Link href={`${prefix}/admin/learners/${c.learner.id}`}>Learner profile</Link>
                </div>
                <div className="adm-cp-contact__actions">
                  {waLink ? (
                    <a className="adm-btn-primary adm-btn-secondary--compact" href={waLink} target="_blank" rel="noopener noreferrer">
                      <MessageCircle size={15} /> WhatsApp reminder
                    </a>
                  ) : null}
                  {reminder ? (
                    <button type="button" className="adm-btn-secondary adm-btn-secondary--compact" onClick={() => copy(reminder, toast, "Reminder")}>
                      <ClipboardCopy size={15} /> Copy reminder
                    </button>
                  ) : null}
                  <button type="button" className="adm-btn-secondary adm-btn-secondary--compact" onClick={() => copy(statementText(c), toast, "Statement")}>
                    <ClipboardCopy size={15} /> Copy statement
                  </button>
                </div>
              </section>

              <section className="adm-cp-section adm-cp-section--note">
                <h4>Note</h4>
                <textarea className="adm-cp-notes" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={2000} placeholder="Who is this? Anything to remember or anything agreed. It shows on their row in the list. Only the team sees it." />
                {notes !== (c.notes || "") ? (
                  <button type="button" className="adm-btn-primary adm-btn-secondary--compact" onClick={saveNotes} disabled={busy}>Save note</button>
                ) : null}
              </section>

              {c.money.priceCents === null || editingPrice ? (
                <section className={`adm-cp-section${c.money.priceCents === null ? " adm-cp-section--attention" : ""}`}>
                  <h4>{c.money.priceCents === null ? "What did they agree to pay?" : "Change the price"}</h4>
                  <PriceEditor course={c} busy={busy} onSave={savePrice} onCancel={editingPrice ? () => setEditingPrice(false) : null} />
                </section>
              ) : null}

              <section className="adm-cp-money">
                <div>
                  <span>
                    Price
                    {c.money.priceCents !== null && !c.paidOnline ? (
                      <button type="button" className="adm-cp-icon-btn" onClick={() => setEditingPrice(true)} aria-label="Change the price">
                        <Pencil size={12} />
                      </button>
                    ) : null}
                  </span>
                  <strong>{c.money.priceCents === null ? "Not set" : formatMoney(c.money.owedCents, c.currency)}</strong>
                  {c.money.waivedCents ? <small>{formatMoney(c.money.waivedCents, c.currency)} waived</small> : c.paidOnline ? <small>Bought online</small> : null}
                </div>
                <div>
                  <span>Paid</span>
                  <strong className="is-paid">{formatMoney(c.money.paidCents, c.currency)}</strong>
                  {c.money.overpaidCents ? <small>{formatMoney(c.money.overpaidCents, c.currency)} paid over</small> : c.money.owedCents ? <small>{pct}% of the price</small> : null}
                </div>
                <div>
                  <span>Left to pay</span>
                  <strong>{c.money.outstandingCents === null ? "—" : formatMoney(c.money.outstandingCents, c.currency)}</strong>
                  {c.money.overdueCents ? <small className="is-overdue">{formatMoney(c.money.overdueCents, c.currency)} overdue</small> : null}
                </div>
              </section>

              <section className="adm-cp-progress">
                <div className="adm-cp-progress__head">
                  <span>
                    <CalendarClock size={15} aria-hidden="true" /> Sessions: {c.sessions.done} done of {c.sessions.total}
                    {c.sessions.upcoming ? `, ${c.sessions.upcoming} booked ahead` : ""}
                  </span>
                  <span>
                    {c.sessions.left ? `${c.sessions.left} not booked yet` : "all booked"}
                    {c.lessonType ? ` · ${LESSON_LABELS[c.lessonType] || c.lessonType}` : ""}
                    {c.minutesPerSession ? ` · ${c.minutesPerSession} min` : ""}
                    {c.expiresAt ? ` · expires ${formatDay(c.expiresAt)}` : ""}
                  </span>
                </div>
                <div className="adm-cp-bar" aria-hidden="true">
                  <span className="adm-cp-bar__booked" style={{ width: `${bookedPct}%` }} />
                  <span className="adm-cp-bar__done" style={{ width: `${usedPct}%` }} />
                </div>
                {c.sessions.nextAt ? <p className="adm-cp-hint">Next session {formatDateTime(c.sessions.nextAt)}</p> : null}
              </section>

              <section className="adm-cp-section">
                <div className="adm-cp-section__head">
                  <h4>Payment plan</h4>
                  {!editingPlan ? (
                    <button type="button" className="adm-btn-secondary adm-btn-secondary--compact" onClick={() => setEditingPlan(true)}>
                      <Pencil size={13} /> {c.plan.length ? "Edit plan" : "Plan payments"}
                    </button>
                  ) : null}
                </div>
                {editingPlan ? (
                  <PlanEditor course={c} busy={busy} onSave={savePlan} onCancel={() => setEditingPlan(false)} />
                ) : c.plan.length ? (
                  <>
                    <ol className="adm-cp-insts">
                      {c.plan.map((item) => (
                        <li key={item.id} className={`adm-cp-inst${item.overdue ? " is-overdue" : item.dueSoon ? " is-soon" : ""}${item.state === "waived" ? " is-waived" : ""}`}>
                          <div className="adm-cp-inst__main">
                            <div>
                              <strong>{item.dueDate ? formatDay(item.dueDate) : "No date"}</strong>
                              <span>{item.state === "waived" ? `Waived${item.waivedReason ? `: ${item.waivedReason}` : ""}` : item.remainingCents > 0 ? dueText(item) : "Covered"}{item.note ? ` · ${item.note}` : ""}</span>
                            </div>
                            <div className="adm-cp-inst__money">
                              <strong>{formatMoney(item.amountCents, c.currency)}</strong>
                              {item.state === "partial" ? <span>{formatMoney(item.remainingCents, c.currency)} left</span> : null}
                            </div>
                            <Pill tone={item.overdue ? "failed" : item.dueSoon ? "pending" : PLAN_META[item.state].tone}>
                              {item.overdue ? "Overdue" : item.dueSoon ? "Due soon" : PLAN_META[item.state].label}
                            </Pill>
                          </div>
                        </li>
                      ))}
                    </ol>
                    {c.money.unscheduledCents ? <p className="adm-cp-hint">{formatMoney(c.money.unscheduledCents, c.currency)} of the price has no planned date yet.</p> : null}
                  </>
                ) : (
                  <p className="adm-cp-hint">
                    No planned payments. If you agreed on dates, add them and the page will flag anything late. Without a plan, payments just reduce what&apos;s left.
                  </p>
                )}
              </section>

              {!(c.money.outstandingCents === 0 && c.money.priceCents !== null) ? (
                <section className="adm-cp-section">
                  <h4>Record a payment</h4>
                  <PaymentForm key={`${c.money.paidCents}-${c.money.outstandingCents}-${c.nextDue?.id || 0}`} course={c} busy={busy} onRecord={record} />
                </section>
              ) : null}

              <section className="adm-cp-section">
                <h4>Payments received</h4>
                {c.online?.paidAt || c.payments.length ? (
                  <ul className="adm-cp-payments">
                    {c.payments.map((payment) => (
                      <PaymentRow key={payment.id} payment={payment} currency={c.currency} busy={busy} onVoid={voidPayment} />
                    ))}
                    {c.online?.paidAt ? (
                      <li className="adm-cp-payment">
                        <div className="adm-cp-payment__main">
                          <div>
                            <strong>{formatMoney(c.online.amountCents, c.currency)}</strong>
                            <span>Paid online (Paymob) · {formatDay(c.online.paidAt)}</span>
                            <small>Order {c.online.id}</small>
                          </div>
                          <Pill tone="info">Online</Pill>
                        </div>
                      </li>
                    ) : null}
                  </ul>
                ) : (
                  <p className="adm-cp-hint">Nothing received yet.</p>
                )}
              </section>

              <details className="adm-cp-section adm-cp-collapsible">
                <summary>Sessions on this package ({c.sessionsList.length})</summary>
                {c.sessionsList.length ? (
                  <ol className="adm-cp-sessions">
                    {c.sessionsList.map((s) => (
                      <li key={s.id}>
                        <Link href={`${prefix}/admin/sessions?sessionId=${s.id}`}>{formatDateTime(s.startAt)}</Link>
                        <span>{s.teacher || "No trainer yet"}</span>
                        <span className={`adm-cp-session-status is-${s.status}`}>{s.status}</span>
                      </li>
                    ))}
                  </ol>
                ) : (
                  <p className="adm-cp-hint">No sessions booked on this package yet.</p>
                )}
              </details>

              <details className="adm-cp-section adm-cp-collapsible">
                <summary>History</summary>
                {c.history.length ? (
                  <ul className="adm-cp-history">
                    {c.history.map((item) => (
                      <li key={item.id}>
                        <strong>{HISTORY_LABELS[item.action] || item.action}</strong>
                        <span>{historyDetail(item)}</span>
                        <small>{formatDateTime(item.at)} · {item.by || "—"}</small>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="adm-cp-hint">Nothing entered yet.</p>
                )}
              </details>
            </>
          ) : null}
        </div>
      </aside>
    </div>
  );
}
