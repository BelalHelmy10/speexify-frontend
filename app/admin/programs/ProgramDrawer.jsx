"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  CalendarClock,
  Check,
  ClipboardCopy,
  MessageCircle,
  Pencil,
  RefreshCw,
  Undo2,
  X,
} from "lucide-react";
import api from "@/lib/api";
import { useConfirm, useToast } from "@/components/ToastProvider";
import {
  FORMAT_LABELS,
  INSTALLMENT_META,
  PAYMENT_METHODS,
  PAY_META,
  STATUS_META,
  apiError,
  centsToPounds,
  dueText,
  formatDateTime,
  formatDay,
  formatMoney,
  methodLabel,
  poundsToCents,
  reminderMessage,
  statementText,
  toDateInput,
  whatsappUrl,
} from "./programPaymentsUtils";

export function Pill({ tone, children }) {
  return <span className={`adm-prog-pill adm-prog-pill--${tone}`}>{children}</span>;
}

const STATUS_BUTTONS = {
  pending: [["activate", "Start now without a payment"], ["cancel", "Cancel program"]],
  active: [["pause", "Pause"], ["complete", "Mark completed"], ["cancel", "Cancel program"]],
  paused: [["resume", "Resume"], ["complete", "Mark completed"], ["cancel", "Cancel program"]],
  completed: [["reopen", "Reopen"]],
  canceled: [],
};

const STATUS_CONFIRM = {
  activate: "Start this program now? The learner gets its sessions as credits, and payment 1 stays owed.",
  pause: "Pause this program? The learner can't book its sessions until you resume it, and its payments stop showing as due.",
  resume: "Resume this program? Its sessions can be booked again.",
  complete: "Mark this program completed? Any sessions left can no longer be booked.",
  reopen: "Reopen this program? Its remaining sessions can be booked again.",
  cancel: "Cancel this program? Its remaining sessions can no longer be booked. Payments already received stay on record.",
};

const HISTORY_LABELS = {
  program_assigned: "Program assigned",
  program_payment_recorded: "Payment recorded",
  program_payment_voided: "Payment voided",
  program_status_changed: "Status changed",
  program_installment_updated: "Payment plan changed",
  program_details_updated: "Notes or title changed",
};

function historyDetail(item) {
  const m = item.meta || {};
  if (item.action === "program_payment_recorded") return `${formatMoney(m.amountCents)} by ${methodLabel(m.method)}${m.activated ? " · program started" : ""}`;
  if (item.action === "program_payment_voided") return `${formatMoney(m.amountCents)} · ${m.reason}`;
  if (item.action === "program_status_changed") return STATUS_META[m.status]?.label || m.status;
  if (item.action === "program_assigned") return `${formatMoney(m.priceCents)} in ${m.payments} payment${m.payments === 1 ? "" : "s"}`;
  if (item.action === "program_installment_updated") {
    const parts = [];
    if (m.amountCents) parts.push(`payment ${m.installment}: ${formatMoney(m.amountCents[0])} → ${formatMoney(m.amountCents[1])}`);
    if (m.dueDate) parts.push(`payment ${m.installment} planned for ${formatDay(m.dueDate[1])}`);
    if (m.waived !== undefined) parts.push(`payment ${m.installment} ${m.waived ? "waived" : "no longer waived"}${m.reason ? ` (${m.reason})` : ""}`);
    return parts.join(" · ");
  }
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

function InstallmentRow({ item, currency, busy, onSave }) {
  const [mode, setMode] = useState(null); // null | "edit" | "waive"
  const [amount, setAmount] = useState(centsToPounds(item.amountCents));
  const [date, setDate] = useState(toDateInput(item.dueDate));
  const [reason, setReason] = useState("");
  const meta = INSTALLMENT_META[item.state];

  return (
    <li className={`adm-prog-inst${item.overdue ? " is-overdue" : item.dueSoon ? " is-soon" : ""}${item.state === "waived" ? " is-waived" : ""}`}>
      <div className="adm-prog-inst__main">
        <div>
          <strong>Payment {item.number}</strong>
          <span>Sessions {item.fromSession}–{item.toSession}</span>
        </div>
        <div className="adm-prog-inst__money">
          <strong>{formatMoney(item.amountCents, currency)}</strong>
          {item.state === "partial" ? <span>{formatMoney(item.paidCents, currency)} paid · {formatMoney(item.remainingCents, currency)} left</span> : null}
        </div>
        <Pill tone={item.overdue ? "failed" : item.dueSoon ? "pending" : meta.tone}>
          {item.overdue ? "Overdue" : item.dueSoon ? "Due soon" : meta.label}
        </Pill>
      </div>
      <div className="adm-prog-inst__due">
        {item.state === "waived" ? (
          <span>Waived{item.waivedReason ? `: ${item.waivedReason}` : ""}</span>
        ) : item.remainingCents > 0 ? (
          <span>{dueText(item)}</span>
        ) : (
          <span>Covered</span>
        )}
        <span className="adm-prog-inst__actions">
          {item.state !== "waived" ? (
            <>
              <button type="button" onClick={() => setMode(mode === "edit" ? null : "edit")} disabled={busy}>
                <Pencil size={13} /> Edit
              </button>
              {item.remainingCents > 0 ? (
                <button type="button" onClick={() => setMode(mode === "waive" ? null : "waive")} disabled={busy}>
                  Waive
                </button>
              ) : null}
            </>
          ) : (
            <button type="button" onClick={() => onSave(item, { waived: false })} disabled={busy}>
              <Undo2 size={13} /> Undo waive
            </button>
          )}
        </span>
      </div>
      {mode === "edit" ? (
        <form
          className="adm-prog-inline-form"
          onSubmit={async (e) => {
            e.preventDefault();
            const changes = {};
            const cents = poundsToCents(amount);
            if (cents !== item.amountCents) changes.amountCents = cents;
            if (date !== toDateInput(item.dueDate)) changes.dueDate = new Date(`${date}T00:00:00`).toISOString();
            if (!Object.keys(changes).length) return setMode(null);
            if (await onSave(item, changes)) setMode(null);
          }}
        >
          <label>
            <span>Amount (EGP)</span>
            <input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />
          </label>
          <label>
            <span>Planned date</span>
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </label>
          <button type="submit" className="adm-btn-primary adm-btn-secondary--compact" disabled={busy}>Save</button>
        </form>
      ) : null}
      {mode === "waive" ? (
        <form
          className="adm-prog-inline-form"
          onSubmit={async (e) => {
            e.preventDefault();
            if (await onSave(item, { waived: true, waivedReason: reason.trim() || null })) setMode(null);
          }}
        >
          <label className="is-wide">
            <span>Why is it waived? (optional)</span>
            <input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Scholarship, goodwill…" maxLength={300} />
          </label>
          <button type="submit" className="adm-btn-primary adm-btn-secondary--compact" disabled={busy}>Waive {formatMoney(item.remainingCents, currency)}</button>
        </form>
      ) : null}
    </li>
  );
}

function PaymentForm({ program, busy, onRecord }) {
  const suggested = program.nextDue?.remainingCents || 0;
  const [amount, setAmount] = useState(suggested ? centsToPounds(suggested) : "");
  const [method, setMethod] = useState("instapay");
  const [date, setDate] = useState(toDateInput());
  const [reference, setReference] = useState("");
  const [note, setNote] = useState("");
  const [overpay, setOverpay] = useState(false);

  useEffect(() => {
    setAmount(suggested ? centsToPounds(suggested) : "");
    setOverpay(false);
  }, [suggested]);

  async function submit(event, allowOverpay = false) {
    event?.preventDefault();
    const cents = poundsToCents(amount);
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
    <form className="adm-prog-pay-form" onSubmit={submit}>
      <div className="adm-prog-grid">
        <label className="adm-prog-field">
          <span>Amount received (EGP)</span>
          <input inputMode="decimal" value={amount} onChange={(e) => { setAmount(e.target.value); setOverpay(false); }} placeholder="0" />
        </label>
        <label className="adm-prog-field">
          <span>Paid by</span>
          <select value={method} onChange={(e) => setMethod(e.target.value)}>
            {PAYMENT_METHODS.map(([id, label]) => (
              <option key={id} value={id}>{label}</option>
            ))}
          </select>
        </label>
        <label className="adm-prog-field">
          <span>Date received</span>
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </label>
        <label className="adm-prog-field">
          <span>Reference (optional)</span>
          <input value={reference} onChange={(e) => setReference(e.target.value)} placeholder="Transfer number…" maxLength={120} />
        </label>
        <label className="adm-prog-field adm-prog-field--wide">
          <span>Note (optional)</span>
          <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} />
        </label>
      </div>
      {overpay ? (
        <div className="adm-prog-warning" role="alert">
          <AlertTriangle size={16} aria-hidden="true" />
          <span>
            That&apos;s more than the {formatMoney(program.money.outstandingCents, program.currency)} still owed.
          </span>
          <button type="button" className="adm-btn-secondary adm-btn-secondary--compact" onClick={() => submit(null, true)} disabled={busy}>
            Record anyway
          </button>
        </div>
      ) : null}
      <div className="adm-prog-pay-form__actions">
        {program.status === "pending" ? <small>Recording it starts the program and adds its sessions to the learner&apos;s credits.</small> : <span />}
        <button type="submit" className="adm-btn-primary" disabled={busy || !(poundsToCents(amount) > 0)}>
          <Check size={16} /> Record {amount ? formatMoney(poundsToCents(amount), program.currency) : "payment"}
        </button>
      </div>
    </form>
  );
}

function PaymentRow({ payment, currency, busy, onVoid }) {
  const [voiding, setVoiding] = useState(false);
  const [reason, setReason] = useState("");
  return (
    <li className={`adm-prog-payment${payment.voidedAt ? " is-voided" : ""}`}>
      <div className="adm-prog-payment__main">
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
          <button type="button" className="adm-prog-text-button" onClick={() => setVoiding(!voiding)} disabled={busy}>
            Void
          </button>
        ) : (
          <Pill tone="muted">Voided</Pill>
        )}
      </div>
      {voiding ? (
        <form
          className="adm-prog-inline-form"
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

export default function ProgramDrawer({ programId, prefix = "", onClose, onChanged }) {
  const { toast } = useToast();
  const { confirmModal } = useConfirm();
  const [program, setProgram] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [notes, setNotes] = useState("");

  const load = useCallback(async () => {
    try {
      const { data } = await api.get(`/admin/program-enrollments/${programId}`, { params: { t: Date.now() } });
      setProgram(data.program);
      setNotes(data.program.notes || "");
      setError("");
    } catch (err) {
      setError(apiError(err, "Couldn't load this program"));
    }
  }, [programId]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    const onKey = (event) => event.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  /** Run a change; on success show the updated program and refresh the list. */
  async function change(request, success) {
    setBusy(true);
    try {
      const { data } = await request();
      setProgram(data.program);
      setNotes(data.program.notes || "");
      onChanged?.();
      if (success) toast.success(typeof success === "function" ? success(data) : success);
      return data;
    } catch (err) {
      toast.error(apiError(err, "That didn't work"));
      throw err;
    } finally {
      setBusy(false);
    }
  }

  async function record(payment) {
    try {
      await change(
        () => api.post(`/admin/program-enrollments/${programId}/payments`, payment),
        (data) => (data.activated ? "Payment recorded · program started" : "Payment recorded")
      );
      return "ok";
    } catch (err) {
      return err?.response?.data?.code === "OVERPAYMENT" ? "overpayment" : "error";
    }
  }

  async function saveInstallment(item, changes) {
    try {
      await change(() => api.patch(`/admin/program-enrollments/${programId}/installments/${item.id}`, changes), "Payment plan updated");
      return true;
    } catch {
      return false;
    }
  }

  async function voidPayment(payment, reason) {
    try {
      await change(() => api.post(`/admin/program-enrollments/${programId}/payments/${payment.id}/void`, { reason }), "Payment voided");
      return true;
    } catch {
      return false;
    }
  }

  async function setStatus(action) {
    if (!(await confirmModal(STATUS_CONFIRM[action]))) return;
    try {
      await change(() => api.post(`/admin/program-enrollments/${programId}/status`, { action }), "Program updated");
    } catch {
      /* toast shown */
    }
  }

  async function saveNotes() {
    try {
      await change(() => api.patch(`/admin/program-enrollments/${programId}`, { notes }), "Notes saved");
    } catch {
      /* toast shown */
    }
  }

  const p = program;
  const reminder = p ? reminderMessage(p) : "";
  const waLink = p?.learner?.phone && reminder ? whatsappUrl(p.learner.phone, reminder) : null;
  const pct = p && p.money.dueTotalCents ? Math.min(100, Math.round((p.money.paidCents / p.money.dueTotalCents) * 100)) : 0;
  const sessionsPct = p ? Math.min(100, Math.round((p.progress.done / p.progress.total) * 100)) : 0;
  const bookedPct = p ? Math.min(100, Math.round((p.progress.booked / p.progress.total) * 100)) : 0;

  return (
    <div className="adm-payments-drawer-layer adm-prog-layer" role="presentation">
      <button type="button" className="adm-payments-drawer-backdrop" onClick={onClose} aria-label="Close program" />
      <aside className="adm-payments-drawer adm-prog-drawer" role="dialog" aria-modal="true" aria-labelledby="program-title">
        <div className="adm-payments-drawer__header">
          <div>
            <span className="adm-payments-eyebrow">{p ? `${FORMAT_LABELS[p.format] || p.format} · ${p.progress.total} sessions` : "Program"}</span>
            <h3 id="program-title">{p ? p.learner.name || p.learner.email : "Loading…"}</h3>
            {p ? (
              <div className="adm-prog-drawer__pills">
                <span className="adm-prog-drawer__title">{p.title}</span>
                <Pill tone={STATUS_META[p.status].tone}>{STATUS_META[p.status].label}</Pill>
                <Pill tone={PAY_META[p.payState].tone}>{PAY_META[p.payState].label}</Pill>
                {p.overdue ? <Pill tone="failed">Overdue</Pill> : p.dueSoon ? <Pill tone="pending">Due soon</Pill> : null}
              </div>
            ) : null}
          </div>
          <button type="button" className="adm-payments-icon-button" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>

        <div className="adm-payments-drawer__body adm-prog-detail">
          {error ? (
            <div className="adm-payments-error" role="alert">
              {error}
              <button type="button" onClick={load}>Try again</button>
            </div>
          ) : null}
          {!p && !error ? (
            <div className="adm-payments-drawer__loading">
              <RefreshCw className="adm-payments-spin" size={20} /> Loading program…
            </div>
          ) : null}

          {p ? (
            <>
              <section className="adm-prog-contact">
                <div>
                  {p.learner.phone ? <a href={`tel:${p.learner.phone}`} dir="ltr">{p.learner.phone}</a> : <span>No phone on file</span>}
                  {p.learner.email ? <a href={`mailto:${p.learner.email}`}>{p.learner.email}</a> : null}
                  <Link href={`${prefix}/admin/registrations/${p.learner.id}`}>Learner profile</Link>
                </div>
                <div className="adm-prog-contact__actions">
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
                  <button type="button" className="adm-btn-secondary adm-btn-secondary--compact" onClick={() => copy(statementText(p), toast, "Statement")}>
                    <ClipboardCopy size={15} /> Copy statement
                  </button>
                </div>
              </section>

              <section className="adm-prog-money">
                <div>
                  <span>Agreed</span>
                  <strong>{formatMoney(p.money.dueTotalCents, p.currency)}</strong>
                  {p.money.discountCents ? <small>{formatMoney(p.money.discountCents, p.currency)} off the list price</small> : null}
                  {p.money.waivedCents ? <small>{formatMoney(p.money.waivedCents, p.currency)} waived</small> : null}
                </div>
                <div>
                  <span>Paid</span>
                  <strong className="is-paid">{formatMoney(p.money.paidCents, p.currency)}</strong>
                  {p.money.overpaidCents ? <small>{formatMoney(p.money.overpaidCents, p.currency)} paid over</small> : <small>{pct}% of the price</small>}
                </div>
                <div>
                  <span>Left to pay</span>
                  <strong>{formatMoney(p.money.outstandingCents, p.currency)}</strong>
                  {p.money.overdueCents ? <small className="is-overdue">{formatMoney(p.money.overdueCents, p.currency)} overdue</small> : null}
                </div>
              </section>

              <section className="adm-prog-progress">
                <div className="adm-prog-progress__head">
                  <span>
                    <CalendarClock size={15} aria-hidden="true" /> Sessions: {p.progress.done} done
                    {p.progress.upcoming ? `, ${p.progress.upcoming} booked ahead` : ""} of {p.progress.total}
                    {p.progress.before ? ` (${p.progress.before} before tracking)` : ""}
                  </span>
                  <span>Started {formatDay(p.startDate)} · {p.perWeek}× a week</span>
                </div>
                <div className="adm-prog-bar" aria-hidden="true">
                  <span className="adm-prog-bar__booked" style={{ width: `${bookedPct}%` }} />
                  <span className="adm-prog-bar__done" style={{ width: `${sessionsPct}%` }} />
                </div>
                {p.status === "pending" ? (
                  <p className="adm-prog-hint">Waiting to start: the learner doesn&apos;t have these sessions as credits yet.</p>
                ) : null}
              </section>

              {p.status !== "canceled" && p.money.outstandingCents > 0 ? (
                <section className="adm-prog-section">
                  <h4>Record a payment</h4>
                  <PaymentForm program={p} busy={busy} onRecord={record} />
                </section>
              ) : null}

              <section className="adm-prog-section">
                <h4>Payment plan</h4>
                <ol className="adm-prog-insts">
                  {p.installments.map((item) => (
                    <InstallmentRow key={`${item.id}-${item.amountCents}-${item.dueDate}-${item.state}`} item={item} currency={p.currency} busy={busy} onSave={saveInstallment} />
                  ))}
                </ol>
              </section>

              <section className="adm-prog-section">
                <h4>Payments received</h4>
                {p.payments.length ? (
                  <ul className="adm-prog-payments">
                    {p.payments.map((payment) => (
                      <PaymentRow key={payment.id} payment={payment} currency={p.currency} busy={busy} onVoid={voidPayment} />
                    ))}
                  </ul>
                ) : (
                  <p className="adm-prog-hint">Nothing received yet.</p>
                )}
              </section>

              <section className="adm-prog-section">
                <h4>Notes</h4>
                <textarea className="adm-prog-notes" rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={2000} placeholder="Only the team sees these." />
                {notes !== (p.notes || "") ? (
                  <button type="button" className="adm-btn-secondary adm-btn-secondary--compact" onClick={saveNotes} disabled={busy}>Save notes</button>
                ) : null}
              </section>

              <details className="adm-prog-section adm-prog-collapsible">
                <summary>Sessions on this program ({p.sessions.length})</summary>
                {p.sessions.length ? (
                  <ol className="adm-prog-sessions">
                    {p.sessions.map((s) => (
                      <li key={s.id}>
                        <span>#{s.number}</span>
                        <Link href={`${prefix}/admin/sessions?sessionId=${s.id}`}>{formatDateTime(s.startAt)}</Link>
                        <span>{s.teacher || "No trainer yet"}</span>
                        <span className={`adm-prog-session-status is-${s.status}`}>{s.status}</span>
                      </li>
                    ))}
                  </ol>
                ) : (
                  <p className="adm-prog-hint">
                    {p.status === "pending"
                      ? "None yet: sessions count once the program has started."
                      : "None booked yet. Sessions booked for this learner use these credits and show here."}
                  </p>
                )}
              </details>

              <details className="adm-prog-section adm-prog-collapsible">
                <summary>History</summary>
                <ul className="adm-prog-history">
                  {p.history.map((item) => (
                    <li key={item.id}>
                      <strong>{HISTORY_LABELS[item.action] || item.action}</strong>
                      <span>{historyDetail(item)}</span>
                      <small>{formatDateTime(item.at)} · {item.by || "—"}</small>
                    </li>
                  ))}
                </ul>
              </details>

              {STATUS_BUTTONS[p.status].length ? (
                <section className="adm-prog-section adm-prog-status-actions">
                  {STATUS_BUTTONS[p.status].map(([action, label]) => (
                    <button
                      key={action}
                      type="button"
                      className={action === "cancel" ? "adm-prog-danger" : "adm-btn-secondary adm-btn-secondary--compact"}
                      onClick={() => setStatus(action)}
                      disabled={busy}
                    >
                      {label}
                    </button>
                  ))}
                </section>
              ) : null}
            </>
          ) : null}
        </div>
      </aside>
    </div>
  );
}
