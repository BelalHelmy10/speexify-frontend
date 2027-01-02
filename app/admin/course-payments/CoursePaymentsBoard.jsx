"use client";

import { useCallback, useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  CalendarClock,
  ChevronRight,
  CircleDollarSign,
  Download,
  Eye,
  EyeOff,
  GripVertical,
  Landmark,
  MessageCircle,
  NotebookPen,
  ReceiptText,
  RefreshCw,
  Search,
  Wallet,
  X,
} from "lucide-react";
import api from "@/lib/api";
import { useToast } from "@/components/ToastProvider";
import { setVisibleInterval } from "@/lib/visibleInterval.mjs";
import CourseDrawer, { Pill } from "./CourseDrawer";
import {
  LESSON_LABELS,
  PAY_META,
  apiError,
  coursesCsv,
  downloadText,
  dueText,
  formatDay,
  formatMoney,
  reminderMessage,
  stateMeta,
  toDateInput,
  whatsappUrl,
} from "./coursePaymentsUtils";
import LearnerLink from "@/components/admin/LearnerLink";

const STATE_TABS = [
  ["current", "Active"],
  ["not_started", "Not started"],
  ["used_up", "Used up"],
  ["expired", "Expired"],
  ["all", "All"],
  ["hidden", "Hidden"],
];

const PAY_TABS = [
  ["all", "Any"],
  ["overdue", "Overdue"],
  ["dueSoon", "Due this week"],
  ["owing", "Still owing"],
  ["unset", "Price not set"],
  ["unpaid", "Unpaid"],
  ["partial", "Partly paid"],
  ["paid", "Paid in full"],
];

const SORTS = [
  ["manual", "My order (drag to arrange)"],
  ["attention", "Needs attention first"],
  ["nextDue", "Next payment date"],
  ["outstanding", "Most left to pay"],
  ["newest", "Newest first"],
  ["oldest", "Oldest first"],
  ["learner", "Learner A–Z"],
];

const EMPTY = { items: [], summary: { counts: {}, money: {} } };

function Metric({ label, value, detail, tone, icon: Icon, onClick, active }) {
  const Tag = onClick ? "button" : "div";
  return (
    <Tag
      type={onClick ? "button" : undefined}
      className={`adm-payments-metric adm-payments-metric--${tone}${onClick ? " adm-cp-metric--button" : ""}${active ? " is-active" : ""}`}
      onClick={onClick}
    >
      <div className="adm-payments-metric__topline">
        <span className="adm-payments-metric__label">{label}</span>
        <span className="adm-payments-metric__icon" aria-hidden="true">
          <Icon size={18} />
        </span>
      </div>
      <strong className="adm-payments-metric__value">{value}</strong>
      <span className="adm-payments-metric__detail">{detail}</span>
    </Tag>
  );
}

/**
 * The note shown under the learner's name, to remember who they are. It can
 * be written or changed right in the row.
 */
function RowNote({ course, onSaved }) {
  const { toast } = useToast();
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(course.notes || "");
  const [saving, setSaving] = useState(false);

  async function save() {
    setSaving(true);
    try {
      await api.patch(`/admin/course-payments/${course.id}`, { notes: text.trim() || null });
      toast.success("Note saved");
      setEditing(false);
      onSaved();
    } catch (err) {
      toast.error(apiError(err, "Couldn't save the note"));
    } finally {
      setSaving(false);
    }
  }

  if (editing) {
    return (
      <div className="adm-cp-rownote-edit" onClick={(e) => e.stopPropagation()}>
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Escape") setEditing(false);
            if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) save();
          }}
          rows={3}
          maxLength={2000}
          placeholder="Who is this? e.g. Ahmed's sister, engineer at X, prefers evenings…"
          aria-label={`Note for ${course.learner.name || "this learner"}`}
          autoFocus
        />
        <div>
          <button type="button" className="adm-btn-secondary adm-btn-secondary--compact" onClick={() => { setText(course.notes || ""); setEditing(false); }}>
            Cancel
          </button>
          <button type="button" className="adm-btn-primary adm-btn-secondary--compact" onClick={save} disabled={saving}>
            {saving ? "Saving…" : "Save note"}
          </button>
        </div>
      </div>
    );
  }

  return course.notes ? (
    <button
      type="button"
      className="adm-cp-rownote"
      onClick={(e) => { e.stopPropagation(); setText(course.notes); setEditing(true); }}
      title="Edit the note"
    >
      <NotebookPen size={13} aria-hidden="true" />
      <span>{course.notes}</span>
    </button>
  ) : (
    <button type="button" className="adm-cp-rownote adm-cp-rownote--empty" onClick={(e) => { e.stopPropagation(); setEditing(true); }}>
      <NotebookPen size={13} aria-hidden="true" />
      <span>Add a note</span>
    </button>
  );
}

function readUrl() {
  const search = new URLSearchParams(window.location.search);
  return {
    state: STATE_TABS.some(([id]) => id === search.get("state")) ? search.get("state") : "current",
    pay: PAY_TABS.some(([id]) => id === search.get("pay")) ? search.get("pay") : "all",
    q: search.get("q") || "",
    id: Number(search.get("id")) || null,
    userId: Number(search.get("userId")) || null,
    name: search.get("name") || "",
  };
}

/** Keep the address in step, so a view or an open package can be shared or reloaded. */
function writeUrl({ state, pay, q, id, learner }) {
  const search = new URLSearchParams();
  if (state !== "current") search.set("state", state);
  if (pay !== "all") search.set("pay", pay);
  if (q) search.set("q", q);
  if (learner) {
    search.set("userId", String(learner.id));
    if (learner.name) search.set("name", learner.name);
  }
  if (id) search.set("id", String(id));
  const query = search.toString();
  window.history.replaceState(null, "", `${window.location.pathname}${query ? `?${query}` : ""}`);
}

export default function CoursePaymentsBoard() {
  const pathname = usePathname();
  const prefix = pathname?.startsWith("/ar") ? "/ar" : "";
  const [state, setState] = useState("current");
  const [pay, setPay] = useState("all");
  const [q, setQ] = useState("");
  const [qDebounced, setQDebounced] = useState("");
  const { toast } = useToast();
  const [sort, setSort] = useState("manual");
  const [dragId, setDragId] = useState(null);
  const [drop, setDrop] = useState(null); // { id, after } while dragging over a row
  const [learner, setLearner] = useState(null); // { id, name } when showing one learner
  const [data, setData] = useState(EMPTY);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [openId, setOpenId] = useState(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const url = readUrl();
    /* eslint-disable react-hooks/set-state-in-effect -- one read from the address on load */
    setState(url.userId ? "all" : url.state);
    setPay(url.pay);
    setQ(url.q);
    setQDebounced(url.q);
    setOpenId(url.id);
    if (url.userId) setLearner({ id: url.userId, name: url.name });
    setReady(true);
    /* eslint-enable react-hooks/set-state-in-effect */
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => setQDebounced(q.trim()), 300);
    return () => clearTimeout(timer);
  }, [q]);

  useEffect(() => {
    if (ready) writeUrl({ state, pay, q: qDebounced, id: openId, learner });
  }, [ready, state, pay, qDebounced, openId, learner]);

  const load = useCallback(
    async (manual = false) => {
      if (manual) setRefreshing(true);
      try {
        const { data: res } = await api.get("/admin/course-payments", {
          params: { state, pay, q: qDebounced || undefined, userId: learner?.id, sort, t: Date.now() },
        });
        setData(res);
        setError("");
      } catch (err) {
        setError(apiError(err, "Couldn't load course payments"));
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [state, pay, qDebounced, learner, sort]
  );

  useEffect(() => {
    if (!ready) return undefined;
    load();
    return setVisibleInterval(() => load(), 60000);
  }, [ready, load]);

  const { counts = {}, money = {} } = data.summary || {};
  const tabCount = (id) =>
    id === "current" ? (counts.active || 0) + (counts.not_started || 0) : id === "all" ? counts.all || 0 : counts[id] || 0;
  const payCount = (id) => (id === "owing" ? (counts.unpaid || 0) + (counts.partial || 0) : counts[id] || 0);
  const togglePay = (id) => setPay((current) => (current === id ? "all" : id));
  const arranging = sort === "manual";

  /** Move one pack to a new place in the list shown, and save the order. */
  async function moveTo(id, targetId, after) {
    const order = data.items.map((c) => c.id);
    const from = order.indexOf(id);
    if (from < 0 || id === targetId) return;
    order.splice(from, 1);
    const to = order.indexOf(targetId) + (after ? 1 : 0);
    order.splice(to, 0, id);
    const byId = new Map(data.items.map((c) => [c.id, c]));
    setData((current) => ({ ...current, items: order.map((key) => byId.get(key)) }));
    try {
      await api.put("/admin/course-payments/order", { ids: order });
    } catch (err) {
      toast.error(apiError(err, "Couldn't save the new order"));
    }
    load();
  }

  function moveBy(id, step) {
    const index = data.items.findIndex((c) => c.id === id);
    const target = data.items[index + step];
    if (target) moveTo(id, target.id, step > 0);
  }

  async function setHidden(course, hidden) {
    try {
      await api.patch(`/admin/course-payments/${course.id}`, { hidden });
      toast.success(hidden ? "Hidden from this list. It's under Hidden if you need it back." : "Back in the list");
      setData((current) => ({ ...current, items: current.items.filter((c) => c.id !== course.id) }));
      load();
    } catch (err) {
      toast.error(apiError(err, "That didn't work"));
    }
  }

  return (
    <div className="adm-admin-modern">
      <section className="adm-admin-card adm-payments-section adm-cp-board" aria-labelledby="course-payments-title">
        <div className="adm-admin-card__header adm-payments-section__header">
          <div className="adm-admin-card__title-group">
            <div className="adm-admin-card__icon adm-admin-card__icon--primary" aria-hidden="true">
              <ReceiptText size={25} />
            </div>
            <div>
              <span className="adm-payments-eyebrow">Money</span>
              <h2 className="adm-admin-card__title" id="course-payments-title">Course payments</h2>
              <p className="adm-admin-card__subtitle">Track learner packages and their payments. Open a course to view its payment history or manage its payment plan.</p>
            </div>
          </div>
          <div className="adm-admin-card__actions">
            <button type="button" className="adm-btn-secondary" onClick={() => downloadText(`course-payments-${toDateInput()}.csv`, coursesCsv(data.items))} disabled={!data.items.length}>
              <Download size={16} /> Export CSV
            </button>
            <button type="button" className="adm-btn-primary" onClick={() => load(true)} disabled={refreshing}>
              <RefreshCw size={16} className={refreshing ? "adm-payments-spin" : ""} /> Refresh
            </button>
          </div>
        </div>

        <div className="adm-payments-metrics adm-cp-metrics" aria-label="Course payments summary">
          <Metric label="Agreed" value={formatMoney(money.agreedCents || 0)} detail={`${(counts.all || 0) - (counts.unset || 0)} with a price set · ${counts.unset || 0} not set`} tone="coral" icon={Landmark} />
          <Metric label="Collected" value={formatMoney(money.collectedCents || 0)} detail="Payments entered here" tone="paid" icon={Wallet} />
          <Metric
            label="Still owed"
            value={formatMoney(money.outstandingCents || 0)}
            detail={`${payCount("owing")} not paid in full · click to see them`}
            tone="pending"
            icon={CircleDollarSign}
            onClick={() => togglePay("owing")}
            active={pay === "owing"}
          />
          <Metric
            label="Overdue"
            value={formatMoney(money.overdueCents || 0)}
            detail={`${counts.overdue || 0} past a planned date · click to see them`}
            tone="failed"
            icon={AlertTriangle}
            onClick={() => togglePay("overdue")}
            active={pay === "overdue"}
          />
          <Metric
            label="Due this week"
            value={formatMoney(money.dueSoonCents || 0)}
            detail={`${counts.dueSoon || 0} planned in the next 7 days · click to see them`}
            tone="pending"
            icon={CalendarClock}
            onClick={() => togglePay("dueSoon")}
            active={pay === "dueSoon"}
          />
        </div>

        <div className="adm-cp-filters" role="search" aria-label="Filter course payments">
          <div className="adm-payments-status-tabs adm-cp-tabs" role="tablist" aria-label="Package status">
            {STATE_TABS.map(([id, label]) => (
              <button key={id} type="button" role="tab" aria-selected={state === id} className={state === id ? "is-active" : ""} onClick={() => setState(id)}>
                {label} <span className="adm-cp-count">{tabCount(id)}</span>
              </button>
            ))}
          </div>
          <div className="adm-cp-filters__row">
            <div className="adm-cp-chips" aria-label="Payment state">
              {PAY_TABS.map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  aria-pressed={pay === id}
                  className={`adm-cp-chip${pay === id ? " is-active" : ""}${id === "overdue" && counts.overdue ? " is-alert" : ""}`}
                  onClick={() => setPay(id)}
                >
                  {label}
                  {id !== "all" ? <span className="adm-cp-count">{payCount(id)}</span> : null}
                </button>
              ))}
            </div>
            <label className="adm-payments-search adm-cp-search">
              <Search size={17} aria-hidden="true" />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search learner, phone, course, notes…" aria-label="Search" />
            </label>
            <select className="adm-payments-select" value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Sort">
              {SORTS.map(([id, label]) => (
                <option key={id} value={id}>{label}</option>
              ))}
            </select>
          </div>
          {arranging && state !== "hidden" && data.items.length > 1 ? (
            <p className="adm-cp-arrange-hint">
              <GripVertical size={14} aria-hidden="true" /> Drag a row by its handle to move it above or below anyone. Newly activated packs show at the top until you place them.
            </p>
          ) : null}
          {learner ? (
            <div className="adm-cp-learner-filter">
              Showing {learner.name || `learner #${learner.id}`} only
              <button type="button" onClick={() => { setLearner(null); setState("current"); }} aria-label="Show everyone">
                <X size={14} /> Show everyone
              </button>
            </div>
          ) : null}
        </div>

        {error ? (
          <div className="adm-payments-error" role="alert">
            {error}
            <button type="button" onClick={() => load(true)}>Try again</button>
          </div>
        ) : null}

        <div className="adm-payments-table-wrap">
          {loading ? (
            <div className="adm-payments-loading">
              <RefreshCw className="adm-payments-spin" size={20} /> Loading course payments…
            </div>
          ) : data.items.length ? (
            <table className="adm-payments-table adm-cp-table">
              <thead>
                <tr>
                  {arranging ? <th scope="col" className="adm-cp-grip-col"><span className="sr-only">Arrange</span></th> : null}
                  <th scope="col">Learner</th>
                  <th scope="col">Course</th>
                  <th scope="col">Sessions</th>
                  <th scope="col">Paid</th>
                  <th scope="col">Next payment</th>
                  <th scope="col"><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((c, index) => {
                  const pct = c.money.owedCents ? Math.min(100, Math.round((c.money.paidCents / c.money.owedCents) * 100)) : 0;
                  const reminder = reminderMessage(c);
                  const wa = reminder && c.learner.phone ? whatsappUrl(c.learner.phone, reminder) : null;
                  const sm = stateMeta(c.state);
                  return (
                    <tr
                      key={c.id}
                      className={[
                        c.overdue ? "is-overdue" : c.dueSoon ? "is-soon" : c.payState === "unset" ? "is-unset" : "",
                        dragId === c.id ? "is-dragging" : "",
                        drop?.id === c.id && dragId !== c.id ? (drop.after ? "is-drop-after" : "is-drop-before") : "",
                      ].join(" ")}
                      onClick={() => setOpenId(c.id)}
                      onDragOver={(e) => {
                        if (!dragId) return;
                        e.preventDefault();
                        const box = e.currentTarget.getBoundingClientRect();
                        const after = e.clientY > box.top + box.height / 2;
                        if (drop?.id !== c.id || drop.after !== after) setDrop({ id: c.id, after });
                      }}
                      onDrop={(e) => {
                        e.preventDefault();
                        if (dragId && drop) moveTo(dragId, drop.id, drop.after);
                        setDragId(null);
                        setDrop(null);
                      }}
                    >
                      {arranging ? (
                        <td className="adm-cp-grip" onClick={(e) => e.stopPropagation()}>
                          <span
                            className="adm-cp-grip__handle"
                            draggable
                            role="img"
                            aria-label="Drag to move"
                            title="Drag to move"
                            onDragStart={(e) => {
                              setDragId(c.id);
                              e.dataTransfer.effectAllowed = "move";
                              e.dataTransfer.setData("text/plain", String(c.id));
                              const row = e.currentTarget.closest("tr");
                              if (row) e.dataTransfer.setDragImage(row, 24, 24);
                            }}
                            onDragEnd={() => {
                              setDragId(null);
                              setDrop(null);
                            }}
                          >
                            <GripVertical size={18} />
                          </span>
                          <span className="adm-cp-grip__steps">
                            <button type="button" onClick={() => moveBy(c.id, -1)} disabled={index === 0} aria-label={`Move ${c.learner.name || "this pack"} up`}>
                              <ArrowUp size={12} />
                            </button>
                            <button type="button" onClick={() => moveBy(c.id, 1)} disabled={index === data.items.length - 1} aria-label={`Move ${c.learner.name || "this pack"} down`}>
                              <ArrowDown size={12} />
                            </button>
                          </span>
                        </td>
                      ) : null}
                      <td>
                        <strong><LearnerLink id={c.learner.id}>{c.learner.name || c.learner.email || `Learner #${c.learner.id}`}</LearnerLink></strong>
                        <span dir="ltr">{c.learner.phone || c.learner.email || "No contact details"}</span>
                        <RowNote key={`${c.id}-${c.notes}`} course={c} onSaved={() => load()} />
                      </td>
                      <td>
                        <strong>{c.title}</strong>
                        <span>
                          {c.packageTitle && c.packageTitle !== c.title ? `${c.packageTitle} · ` : ""}
                          {c.lessonType ? `${LESSON_LABELS[c.lessonType] || c.lessonType} · ` : ""}given {formatDay(c.assignedAt)}
                        </span>
                        <div className="adm-cp-pills">
                          <Pill tone={sm.tone}>{sm.label}</Pill>
                          <Pill tone={PAY_META[c.payState].tone}>{PAY_META[c.payState].label}</Pill>
                        </div>
                      </td>
                      <td>
                        <strong>
                          {c.sessions.done}/{c.sessions.total} done
                        </strong>
                        <span>
                          {[
                            c.sessions.upcoming ? `${c.sessions.upcoming} booked ahead` : null,
                            c.sessions.left ? `${c.sessions.left} not booked` : null,
                            c.sessions.nextAt ? `next ${formatDay(c.sessions.nextAt)}` : null,
                          ].filter(Boolean).join(" · ") || "All held"}
                        </span>
                        {c.expiresAt ? <span>Until {formatDay(c.expiresAt)}</span> : null}
                      </td>
                      <td>
                        {c.payState === "unset" ? (
                          <span className="adm-cp-unset">Price not set · click to enter</span>
                        ) : (
                          <div className="adm-cp-paid">
                            {c.money.owedCents ? (
                              <div className="adm-cp-bar adm-cp-bar--small" aria-hidden="true">
                                <span className="adm-cp-bar__done" style={{ width: `${pct}%` }} />
                              </div>
                            ) : null}
                            <strong>
                              {formatMoney(c.money.paidCents, c.currency)}
                              {c.money.owedCents !== null ? <small> of {formatMoney(c.money.owedCents, c.currency)}</small> : null}
                            </strong>
                            {c.money.outstandingCents ? <span>{formatMoney(c.money.outstandingCents, c.currency)} left</span> : null}
                          </div>
                        )}
                      </td>
                      <td>
                        {c.nextDue ? (
                          <div className={`adm-cp-next${c.nextDue.overdue ? " is-overdue" : c.nextDue.dueSoon ? " is-soon" : ""}`}>
                            <strong>{formatMoney(c.nextDue.remainingCents, c.currency)}</strong>
                            <span>{dueText(c.nextDue)}</span>
                          </div>
                        ) : c.money.outstandingCents ? (
                          <span className="adm-cp-muted">No dates planned</span>
                        ) : c.payState === "paid" ? (
                          <span className="adm-cp-done">Nothing left to pay</span>
                        ) : (
                          <span className="adm-cp-muted">—</span>
                        )}
                      </td>
                      <td className="adm-cp-row-actions" onClick={(e) => e.stopPropagation()}>
                        {wa && (c.overdue || c.dueSoon) ? (
                          <a className="adm-payments-open-button" href={wa} target="_blank" rel="noopener noreferrer" aria-label={`Send ${c.learner.name || "the learner"} a WhatsApp payment reminder`} title="WhatsApp reminder">
                            <MessageCircle size={17} />
                          </a>
                        ) : null}
                        <button
                          type="button"
                          className="adm-payments-open-button adm-cp-hide-button"
                          onClick={() => setHidden(c, !c.hidden)}
                          aria-label={c.hidden ? `Show ${c.learner.name || "this pack"} in the list again` : `Hide ${c.learner.name || "this pack"} from this list`}
                          title={c.hidden ? "Show in the list again" : "Hide from this list (nothing else changes)"}
                        >
                          {c.hidden ? <Eye size={16} /> : <EyeOff size={16} />}
                        </button>
                        <button type="button" className="adm-payments-open-button" onClick={() => setOpenId(c.id)} aria-label={`Open ${c.title} for ${c.learner.name || "learner"}`}>
                          <ChevronRight size={18} />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          ) : (
            <div className="adm-payments-empty">
              <ReceiptText size={25} />
              {state === "hidden" ? (
                <>
                  <strong>Nothing hidden</strong>
                  <span>Packs you hide from the list (with the eye button on a row) wait here, in case you need them back.</span>
                </>
              ) : counts.all ? (
                <>
                  <strong>Nothing matches this view</strong>
                  <span>Try another tab or filter, or clear the search.</span>
                </>
              ) : (
                <>
                  <strong>No activated packs yet</strong>
                  <span>Every pack you activate for a learner shows up here automatically.</span>
                </>
              )}
            </div>
          )}
        </div>
        {data.items.length ? <p className="adm-cp-footnote">{data.items.length} in this view · updates every minute</p> : null}
      </section>

      {openId ? <CourseDrawer courseId={openId} prefix={prefix} onClose={() => setOpenId(null)} onChanged={() => load()} /> : null}
    </div>
  );
}
