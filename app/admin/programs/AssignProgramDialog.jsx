"use client";

import { useEffect, useMemo, useState } from "react";
import { Search, UserRound, X } from "lucide-react";
import api from "@/lib/api";
import { FORMATS, LEVELS, PACES, PAYMENT_OPTIONS, findStage, quoteStage } from "@/lib/programs.mjs";
import {
  FORMAT_LABELS,
  PAYMENT_METHODS,
  apiError,
  formatDay,
  formatMoney,
  poundsToCents,
  previewPlan,
  toDateInput,
} from "./programPaymentsUtils";

const CUSTOM_PAYMENT_OPTIONS = [1, 2, 3, 4, 5, 6, 8, 10, 12];

function LearnerPicker({ value, onChange }) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (value) return undefined;
    let active = true;
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const { data } = await api.get("/users", { params: { role: "learner", q: query.trim() || undefined } });
        if (active) setResults(Array.isArray(data) ? data.slice(0, 30) : []);
      } catch {
        if (active) setResults([]);
      } finally {
        if (active) setLoading(false);
      }
    }, 250);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [query, value]);

  if (value) {
    return (
      <div className="adm-prog-learner-chip">
        <UserRound size={16} aria-hidden="true" />
        <span>
          <strong>{value.name || value.email}</strong>
          {value.name && value.email ? <small>{value.email}</small> : null}
        </span>
        <button type="button" onClick={() => onChange(null)} aria-label="Choose another learner">
          <X size={15} />
        </button>
      </div>
    );
  }

  return (
    <div className="adm-prog-picker">
      <label className="adm-payments-search">
        <Search size={16} aria-hidden="true" />
        <input
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          placeholder="Search learners by name or email…"
          aria-label="Learner"
        />
      </label>
      {open ? (
        <ul className="adm-prog-picker__list" role="listbox" aria-label="Learners">
          {loading && !results.length ? <li className="adm-prog-picker__empty">Searching…</li> : null}
          {!loading && !results.length ? <li className="adm-prog-picker__empty">No learners match.</li> : null}
          {results.map((learner) => (
            <li key={learner.id}>
              <button
                type="button"
                role="option"
                aria-selected="false"
                onClick={() => {
                  onChange({ id: learner.id, name: learner.name, email: learner.email });
                  setOpen(false);
                }}
              >
                <strong>{learner.name || learner.email}</strong>
                {learner.name ? <small>{learner.email}</small> : null}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

export default function AssignProgramDialog({ initialLearner = null, onClose, onAssigned }) {
  const [learner, setLearner] = useState(initialLearner);
  const [kind, setKind] = useState("stage");
  const [stageId, setStageId] = useState("A2.1");
  const [formatId, setFormatId] = useState("1on1");
  const [paceId, setPaceId] = useState("standard");
  const [payments, setPayments] = useState(3);
  const [custom, setCustom] = useState({ title: "", sessions: "12", minutes: "60", listPrice: "" });
  const [price, setPrice] = useState("");
  const [priceTouched, setPriceTouched] = useState(false);
  const [startDate, setStartDate] = useState(toDateInput());
  const [alreadyStarted, setAlreadyStarted] = useState(false);
  const [sessionsBefore, setSessionsBefore] = useState("0");
  const [notes, setNotes] = useState("");
  const [paymentMode, setPaymentMode] = useState("now");
  const [pay, setPay] = useState({ amount: "", method: "instapay", reference: "", date: toDateInput() });
  const [payTouched, setPayTouched] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const onKey = (event) => event.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  const pace = PACES.find((p) => p.id === paceId) || PACES[1];
  const quote = useMemo(
    () => (kind === "stage" ? quoteStage({ stageId, formatId, paceId, payments }) : null),
    [kind, stageId, formatId, paceId, payments]
  );

  const sessionsTotal = kind === "stage" ? quote.sessions : Math.max(0, parseInt(custom.sessions, 10) || 0);
  const listPriceCents = kind === "stage" ? quote.total * 100 : poundsToCents(custom.listPrice || 0);
  const priceCents = priceTouched ? poundsToCents(price || 0) : listPriceCents;
  const paymentsCount = Math.min(payments, Math.max(1, sessionsTotal));
  const before = alreadyStarted ? Math.max(0, parseInt(sessionsBefore, 10) || 0) : 0;
  const plan = previewPlan({ priceCents, paymentsCount, sessionsTotal, startDate, perWeek: pace.perWeek });
  // Joining partway: suggest paying the first block not yet covered.
  const firstOpen = plan.find((step) => step.toSession > before) || plan[0];
  const payCents = payTouched ? poundsToCents(pay.amount || 0) : firstOpen?.amountCents || 0;
  const title = kind === "stage" ? `${stageId} · ${FORMAT_LABELS[formatId]}` : custom.title.trim();

  async function submit(event) {
    event.preventDefault();
    setError("");
    if (!learner) return setError("Choose the learner first.");
    if (!title) return setError("Give the course a name.");
    if (!sessionsTotal) return setError("How many sessions does the course have?");
    if (before >= sessionsTotal) return setError("Sessions already done must be fewer than the course's sessions.");
    if (paymentMode === "now" && !(payCents > 0)) return setError("Enter the amount received, or choose to record it later.");
    setSaving(true);
    try {
      const { data } = await api.post("/admin/program-enrollments", {
        userId: learner.id,
        kind,
        stageId: kind === "stage" ? stageId : null,
        title,
        format: kind === "stage" ? formatId : custom.format || "1on1",
        minutesPerSession: kind === "stage" ? FORMATS[formatId].minutes : parseInt(custom.minutes, 10) || 60,
        sessionsTotal,
        sessionsBefore: before,
        perWeek: pace.perWeek,
        listPriceCents,
        priceCents,
        paymentsCount,
        startDate: new Date(`${startDate}T00:00:00`).toISOString(),
        notes: notes.trim() || null,
        activate: paymentMode === "activate",
        firstPayment:
          paymentMode === "now"
            ? {
                amountCents: payCents,
                method: pay.method,
                reference: pay.reference.trim() || null,
                paidAt: new Date(`${pay.date}T12:00:00`).toISOString(),
              }
            : null,
      });
      onAssigned(data.program);
    } catch (err) {
      setError(apiError(err, "Couldn't assign the program"));
      setSaving(false);
    }
  }

  return (
    <div className="adm-payments-drawer-layer adm-prog-layer" role="presentation">
      <button type="button" className="adm-payments-drawer-backdrop" onClick={onClose} aria-label="Close" />
      <form className="adm-payments-drawer adm-prog-drawer" role="dialog" aria-modal="true" aria-labelledby="assign-title" onSubmit={submit}>
        <div className="adm-payments-drawer__header">
          <div>
            <span className="adm-payments-eyebrow">Program payments</span>
            <h3 id="assign-title">Assign a program</h3>
          </div>
          <button type="button" className="adm-payments-icon-button" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>

        <div className="adm-payments-drawer__body adm-prog-form">
          <section className="adm-prog-block">
            <h4>Learner</h4>
            <LearnerPicker value={learner} onChange={setLearner} />
          </section>

          <section className="adm-prog-block">
            <h4>Program</h4>
            <div className="adm-payments-status-tabs adm-prog-tabs" role="tablist" aria-label="Kind of program">
              <button type="button" role="tab" aria-selected={kind === "stage"} className={kind === "stage" ? "is-active" : ""} onClick={() => { setKind("stage"); setPriceTouched(false); if (!PAYMENT_OPTIONS.includes(payments)) setPayments(3); }}>
                Stage (A0 to C1.2)
              </button>
              <button type="button" role="tab" aria-selected={kind === "custom"} className={kind === "custom" ? "is-active" : ""} onClick={() => { setKind("custom"); setPriceTouched(false); }}>
                Custom course
              </button>
            </div>

            {kind === "stage" ? (
              <div className="adm-prog-grid">
                <label className="adm-prog-field">
                  <span>Stage</span>
                  <select value={stageId} onChange={(e) => setStageId(e.target.value)}>
                    {LEVELS.map((level) => (
                      <optgroup key={level.id} label={`${level.cefr}`}>
                        {level.stages.map((id) => (
                          <option key={id} value={id}>
                            {id} · {findStage(id).sessions} sessions
                          </option>
                        ))}
                      </optgroup>
                    ))}
                  </select>
                </label>
                <label className="adm-prog-field">
                  <span>Format</span>
                  <select value={formatId} onChange={(e) => setFormatId(e.target.value)}>
                    <option value="1on1">One-to-one · 60 min</option>
                    <option value="group">Group · 90 min</option>
                  </select>
                </label>
              </div>
            ) : (
              <div className="adm-prog-grid">
                <label className="adm-prog-field adm-prog-field--wide">
                  <span>Course name</span>
                  <input value={custom.title} onChange={(e) => setCustom((c) => ({ ...c, title: e.target.value }))} placeholder="e.g. IELTS Speaking · Company X" maxLength={120} />
                </label>
                <label className="adm-prog-field">
                  <span>Sessions</span>
                  <input type="number" min="1" max="500" value={custom.sessions} onChange={(e) => setCustom((c) => ({ ...c, sessions: e.target.value }))} />
                </label>
                <label className="adm-prog-field">
                  <span>Minutes per session</span>
                  <input type="number" min="15" max="240" step="5" value={custom.minutes} onChange={(e) => setCustom((c) => ({ ...c, minutes: e.target.value }))} />
                </label>
                <label className="adm-prog-field">
                  <span>Format</span>
                  <select value={custom.format || "1on1"} onChange={(e) => setCustom((c) => ({ ...c, format: e.target.value }))}>
                    <option value="1on1">One-to-one</option>
                    <option value="group">Group</option>
                  </select>
                </label>
                <label className="adm-prog-field">
                  <span>Price (EGP)</span>
                  <input inputMode="decimal" value={custom.listPrice} onChange={(e) => setCustom((c) => ({ ...c, listPrice: e.target.value }))} placeholder="0" />
                </label>
              </div>
            )}

            <div className="adm-prog-grid">
              <label className="adm-prog-field">
                <span>Pace</span>
                <select value={paceId} onChange={(e) => setPaceId(e.target.value)}>
                  {PACES.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.perWeek} session{p.perWeek > 1 ? "s" : ""} a week
                    </option>
                  ))}
                </select>
              </label>
              <label className="adm-prog-field">
                <span>Paid in</span>
                <select value={payments} onChange={(e) => setPayments(Number(e.target.value))}>
                  {(kind === "stage" ? PAYMENT_OPTIONS : CUSTOM_PAYMENT_OPTIONS).map((n) => (
                    <option key={n} value={n}>
                      {n === 1 ? "1 payment (all at once)" : `${n} payments`}
                    </option>
                  ))}
                </select>
              </label>
              <label className="adm-prog-field">
                <span>Starts</span>
                <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
              </label>
              <label className="adm-prog-field">
                <span>Agreed price (EGP)</span>
                <input
                  inputMode="decimal"
                  value={priceTouched ? price : String(listPriceCents / 100)}
                  onChange={(e) => {
                    setPriceTouched(true);
                    setPrice(e.target.value);
                  }}
                />
              </label>
            </div>
            {priceTouched && priceCents !== listPriceCents ? (
              <p className="adm-prog-hint">
                {priceCents < listPriceCents ? `${formatMoney(listPriceCents - priceCents)} discount on ` : "Above "}
                the list price of {formatMoney(listPriceCents)}.{" "}
                <button type="button" className="adm-prog-link" onClick={() => setPriceTouched(false)}>
                  Use the list price
                </button>
              </p>
            ) : null}

            <label className="adm-prog-check">
              <input type="checkbox" checked={alreadyStarted} onChange={(e) => setAlreadyStarted(e.target.checked)} />
              <span>The learner already started this program before it was tracked here</span>
            </label>
            {alreadyStarted ? (
              <label className="adm-prog-field adm-prog-field--inline">
                <span>Sessions already done</span>
                <input type="number" min="0" max={Math.max(0, sessionsTotal - 1)} value={sessionsBefore} onChange={(e) => setSessionsBefore(e.target.value)} />
              </label>
            ) : null}
          </section>

          {plan.length ? (
            <section className="adm-prog-block">
              <h4>Payment plan</h4>
              <ol className="adm-prog-plan">
                {plan.map((step) => (
                  <li key={step.number} className={step.toSession <= before ? "is-before" : ""}>
                    <strong>{formatMoney(step.amountCents)}</strong>
                    <span>
                      Payment {step.number} · sessions {step.fromSession}–{step.toSession}
                    </span>
                    <small>{step.number === 1 ? `Due at the start, ${formatDay(step.dueDate)}` : `Due before session ${step.fromSession}, around ${formatDay(step.dueDate)}`}</small>
                  </li>
                ))}
              </ol>
              <p className="adm-prog-hint">
                Each due date moves to the real date once that session is booked. You can change amounts and dates later.
              </p>
            </section>
          ) : null}

          <section className="adm-prog-block">
            <h4>First payment</h4>
            <div className="adm-prog-radio-group" role="radiogroup" aria-label="First payment">
              {[
                ["now", "Record it now", "The program starts and the sessions are added to the learner's credits."],
                ["activate", "Start now, pay later", "Sessions are added now; payment 1 shows as owed."],
                ["later", "Wait for the first payment", "The program waits; recording its first payment starts it."],
              ].map(([id, label, hint]) => (
                <label key={id} className={`adm-prog-radio${paymentMode === id ? " is-active" : ""}`}>
                  <input type="radio" name="payment-mode" value={id} checked={paymentMode === id} onChange={() => setPaymentMode(id)} />
                  <span>
                    <strong>{label}</strong>
                    <small>{hint}</small>
                  </span>
                </label>
              ))}
            </div>
            {paymentMode === "now" ? (
              <div className="adm-prog-grid">
                <label className="adm-prog-field">
                  <span>Amount received (EGP)</span>
                  <input
                    inputMode="decimal"
                    value={payTouched ? pay.amount : String(payCents / 100)}
                    onChange={(e) => {
                      setPayTouched(true);
                      setPay((p) => ({ ...p, amount: e.target.value }));
                    }}
                  />
                </label>
                <label className="adm-prog-field">
                  <span>Paid by</span>
                  <select value={pay.method} onChange={(e) => setPay((p) => ({ ...p, method: e.target.value }))}>
                    {PAYMENT_METHODS.map(([id, label]) => (
                      <option key={id} value={id}>{label}</option>
                    ))}
                  </select>
                </label>
                <label className="adm-prog-field">
                  <span>Date received</span>
                  <input type="date" value={pay.date} onChange={(e) => setPay((p) => ({ ...p, date: e.target.value }))} />
                </label>
                <label className="adm-prog-field">
                  <span>Reference (optional)</span>
                  <input value={pay.reference} onChange={(e) => setPay((p) => ({ ...p, reference: e.target.value }))} placeholder="Transfer number…" maxLength={120} />
                </label>
              </div>
            ) : null}
          </section>

          <section className="adm-prog-block">
            <label className="adm-prog-field adm-prog-field--wide">
              <span>Notes (only the team sees these)</span>
              <textarea rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={2000} placeholder="Anything agreed with the learner…" />
            </label>
          </section>

          {error ? <div className="adm-payments-error" role="alert">{error}</div> : null}
        </div>

        <div className="adm-prog-drawer__footer">
          <div className="adm-prog-drawer__total">
            <span>{title || "Program"} · {sessionsTotal} sessions</span>
            <strong>{formatMoney(priceCents)}</strong>
          </div>
          <button type="button" className="adm-btn-secondary" onClick={onClose}>Cancel</button>
          <button type="submit" className="adm-btn-primary" disabled={saving}>
            {saving ? "Assigning…" : "Assign program"}
          </button>
        </div>
      </form>
    </div>
  );
}
