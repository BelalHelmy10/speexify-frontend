"use client";

import { useCallback, useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import {
  AlertTriangle,
  CalendarClock,
  ChevronRight,
  CircleDollarSign,
  Download,
  Landmark,
  MessageCircle,
  Plus,
  ReceiptText,
  RefreshCw,
  Search,
  Wallet,
} from "lucide-react";
import api from "@/lib/api";
import { setVisibleInterval } from "@/lib/visibleInterval.mjs";
import AssignProgramDialog from "./AssignProgramDialog";
import ProgramDrawer, { Pill } from "./ProgramDrawer";
import {
  FORMAT_LABELS,
  PAY_META,
  STATUS_META,
  apiError,
  downloadText,
  dueText,
  formatDay,
  formatMoney,
  programsCsv,
  reminderMessage,
  toDateInput,
  whatsappUrl,
} from "./programPaymentsUtils";

const STATUS_TABS = [
  ["open", "Open"],
  ["pending", "Waiting to start"],
  ["active", "Active"],
  ["paused", "Paused"],
  ["completed", "Completed"],
  ["canceled", "Canceled"],
  ["all", "All"],
];

const PAY_TABS = [
  ["all", "Any payment state"],
  ["overdue", "Overdue"],
  ["dueSoon", "Due this week"],
  ["unpaid", "Unpaid"],
  ["partial", "Partly paid"],
  ["paid", "Paid in full"],
];

const SORTS = [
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
      className={`adm-payments-metric adm-payments-metric--${tone}${onClick ? " adm-prog-metric--button" : ""}${active ? " is-active" : ""}`}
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

function readUrl() {
  if (typeof window === "undefined") return {};
  const search = new URLSearchParams(window.location.search);
  return {
    status: STATUS_TABS.some(([id]) => id === search.get("status")) ? search.get("status") : "open",
    pay: PAY_TABS.some(([id]) => id === search.get("pay")) ? search.get("pay") : "all",
    q: search.get("q") || "",
    id: Number(search.get("id")) || null,
    assign: search.get("assign") === "1",
    userId: Number(search.get("userId")) || null,
    name: search.get("name") || "",
  };
}

/** Keep the address in step, so a view or an open program can be shared or reloaded. */
function writeUrl({ status, pay, q, id }) {
  const search = new URLSearchParams();
  if (status !== "open") search.set("status", status);
  if (pay !== "all") search.set("pay", pay);
  if (q) search.set("q", q);
  if (id) search.set("id", String(id));
  const query = search.toString();
  window.history.replaceState(null, "", `${window.location.pathname}${query ? `?${query}` : ""}`);
}

export default function ProgramPaymentsBoard() {
  const pathname = usePathname();
  const prefix = pathname?.startsWith("/ar") ? "/ar" : "";
  const [status, setStatus] = useState("open");
  const [pay, setPay] = useState("all");
  const [q, setQ] = useState("");
  const [qDebounced, setQDebounced] = useState("");
  const [sort, setSort] = useState("attention");
  const [data, setData] = useState(EMPTY);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [openId, setOpenId] = useState(null);
  const [assign, setAssign] = useState(null); // null | { learner }
  const [ready, setReady] = useState(false);

  // Read filters, an open program or an "assign" request from the address once.
  useEffect(() => {
    const url = readUrl();
    /* eslint-disable react-hooks/set-state-in-effect -- one read from the address on load */
    setStatus(url.status);
    setPay(url.pay);
    setQ(url.q);
    setQDebounced(url.q);
    setOpenId(url.id);
    if (url.assign) setAssign({ learner: url.userId ? { id: url.userId, name: url.name || `Learner #${url.userId}` } : null });
    setReady(true);
    /* eslint-enable react-hooks/set-state-in-effect */
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => setQDebounced(q.trim()), 300);
    return () => clearTimeout(timer);
  }, [q]);

  useEffect(() => {
    if (ready) writeUrl({ status, pay, q: qDebounced, id: openId });
  }, [ready, status, pay, qDebounced, openId]);

  const load = useCallback(
    async (manual = false) => {
      if (manual) setRefreshing(true);
      try {
        const { data: res } = await api.get("/admin/program-enrollments", {
          params: { status, pay, q: qDebounced || undefined, sort, t: Date.now() },
        });
        setData(res);
        setError("");
      } catch (err) {
        setError(apiError(err, "Couldn't load program payments"));
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [status, pay, qDebounced, sort]
  );

  useEffect(() => {
    if (!ready) return undefined;
    load();
    return setVisibleInterval(() => load(), 60000);
  }, [ready, load]);

  const { counts = {}, money = {} } = data.summary || {};
  const openCount = (counts.pending || 0) + (counts.active || 0) + (counts.paused || 0);
  const tabCount = (id) => (id === "open" ? openCount : id === "all" ? counts.all || 0 : counts[id] || 0);
  const setPayFilter = (id) => {
    setPay((current) => (current === id ? "all" : id));
  };

  function exportCsv() {
    downloadText(`program-payments-${toDateInput()}.csv`, programsCsv(data.items));
  }

  return (
    <div className="adm-admin-modern">
      <section className="adm-admin-card adm-payments-section adm-prog-board" aria-labelledby="programs-title">
        <div className="adm-admin-card__header adm-payments-section__header">
          <div className="adm-admin-card__title-group">
            <div className="adm-admin-card__icon adm-admin-card__icon--primary" aria-hidden="true">
              <ReceiptText size={25} />
            </div>
            <div>
              <span className="adm-payments-eyebrow">Money</span>
              <h2 className="adm-admin-card__title" id="programs-title">Program payments</h2>
              <p className="adm-admin-card__subtitle">Every program you assign: what&apos;s paid, what&apos;s left, and what&apos;s due next.</p>
            </div>
          </div>
          <div className="adm-admin-card__actions">
            <button type="button" className="adm-btn-secondary" onClick={exportCsv} disabled={!data.items.length}>
              <Download size={16} /> Export CSV
            </button>
            <button type="button" className="adm-btn-secondary" onClick={() => load(true)} disabled={refreshing}>
              <RefreshCw size={16} className={refreshing ? "adm-payments-spin" : ""} /> Refresh
            </button>
            <button type="button" className="adm-btn-primary" onClick={() => setAssign({ learner: null })}>
              <Plus size={16} /> Assign a program
            </button>
          </div>
        </div>

        <div className="adm-payments-metrics adm-prog-metrics" aria-label="Program payments summary">
          <Metric label="Agreed" value={formatMoney(money.agreedCents)} detail={`${(counts.all || 0) - (counts.canceled || 0)} programs, not counting canceled`} tone="coral" icon={Landmark} />
          <Metric label="Collected" value={formatMoney(money.collectedCents)} detail="All payments received" tone="paid" icon={Wallet} />
          <Metric label="Still owed" value={formatMoney(money.outstandingCents)} detail={`${(counts.unpaid || 0) + (counts.partial || 0)} programs not paid in full`} tone="pending" icon={CircleDollarSign} />
          <Metric
            label="Overdue"
            value={formatMoney(money.overdueCents)}
            detail={`${counts.overdue || 0} program${counts.overdue === 1 ? "" : "s"} · click to see them`}
            tone="failed"
            icon={AlertTriangle}
            onClick={() => setPayFilter("overdue")}
            active={pay === "overdue"}
          />
          <Metric
            label="Due this week"
            value={formatMoney(money.dueSoonCents)}
            detail={`${counts.dueSoon || 0} program${counts.dueSoon === 1 ? "" : "s"} · click to see them`}
            tone="pending"
            icon={CalendarClock}
            onClick={() => setPayFilter("dueSoon")}
            active={pay === "dueSoon"}
          />
        </div>

        <div className="adm-prog-filters" role="search" aria-label="Filter programs">
          <div className="adm-payments-status-tabs adm-prog-tabs" role="tablist" aria-label="Program status">
            {STATUS_TABS.map(([id, label]) => (
              <button key={id} type="button" role="tab" aria-selected={status === id} className={status === id ? "is-active" : ""} onClick={() => setStatus(id)}>
                {label} <span className="adm-prog-count">{tabCount(id)}</span>
              </button>
            ))}
          </div>
          <div className="adm-prog-filters__row">
            <div className="adm-prog-chips" aria-label="Payment state">
              {PAY_TABS.map(([id, label]) => (
                <button key={id} type="button" aria-pressed={pay === id} className={`adm-prog-chip${pay === id ? " is-active" : ""}${id === "overdue" && counts.overdue ? " is-alert" : ""}`} onClick={() => setPay(id)}>
                  {label}
                  {id !== "all" ? <span className="adm-prog-count">{counts[id] || 0}</span> : null}
                </button>
              ))}
            </div>
            <label className="adm-payments-search adm-prog-search">
              <Search size={17} aria-hidden="true" />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search learner, phone, program, notes…" aria-label="Search programs" />
            </label>
            <select className="adm-payments-select" value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Sort programs">
              {SORTS.map(([id, label]) => (
                <option key={id} value={id}>{label}</option>
              ))}
            </select>
          </div>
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
              <RefreshCw className="adm-payments-spin" size={20} /> Loading programs…
            </div>
          ) : data.items.length ? (
            <table className="adm-payments-table adm-prog-table">
              <thead>
                <tr>
                  <th scope="col">Learner</th>
                  <th scope="col">Program</th>
                  <th scope="col">Status</th>
                  <th scope="col">Paid</th>
                  <th scope="col">Next payment</th>
                  <th scope="col">Sessions</th>
                  <th scope="col"><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((p) => {
                  const pct = p.money.dueTotalCents ? Math.min(100, Math.round((p.money.paidCents / p.money.dueTotalCents) * 100)) : 100;
                  const next = p.nextDue;
                  const wa = next && p.learner.phone ? whatsappUrl(p.learner.phone, reminderMessage(p)) : null;
                  return (
                    <tr key={p.id} className={p.overdue ? "is-overdue" : p.dueSoon ? "is-soon" : ""} onClick={() => setOpenId(p.id)}>
                      <td>
                        <strong>{p.learner.name || p.learner.email || `Learner #${p.learner.id}`}</strong>
                        <span dir="ltr">{p.learner.phone || p.learner.email || "No contact details"}</span>
                      </td>
                      <td>
                        <strong>{p.title}</strong>
                        <span>
                          {FORMAT_LABELS[p.format] || p.format} · {p.paymentsCount} payment{p.paymentsCount === 1 ? "" : "s"} · from {formatDay(p.startDate)}
                        </span>
                      </td>
                      <td>
                        <div className="adm-prog-pills">
                          <Pill tone={STATUS_META[p.status].tone}>{STATUS_META[p.status].label}</Pill>
                          <Pill tone={PAY_META[p.payState].tone}>{PAY_META[p.payState].label}</Pill>
                        </div>
                      </td>
                      <td>
                        <div className="adm-prog-paid">
                          <div className="adm-prog-bar adm-prog-bar--small" aria-hidden="true">
                            <span className="adm-prog-bar__done" style={{ width: `${pct}%` }} />
                          </div>
                          <strong>
                            {formatMoney(p.money.paidCents, p.currency)} <small>of {formatMoney(p.money.dueTotalCents, p.currency)}</small>
                          </strong>
                          {p.money.outstandingCents ? <span>{formatMoney(p.money.outstandingCents, p.currency)} left</span> : null}
                        </div>
                      </td>
                      <td>
                        {next ? (
                          <div className={`adm-prog-next${next.overdue ? " is-overdue" : next.dueSoon ? " is-soon" : ""}`}>
                            <strong>
                              {formatMoney(next.remainingCents, p.currency)} <small>· payment {next.number} of {p.paymentsCount}</small>
                            </strong>
                            <span>{next.overdue ? "Overdue: " : ""}{dueText(next)}</span>
                          </div>
                        ) : (
                          <span className="adm-prog-done">Nothing left to pay</span>
                        )}
                      </td>
                      <td>
                        <strong>
                          {p.progress.done}/{p.progress.total}
                        </strong>
                        <span>{p.progress.upcoming ? `${p.progress.upcoming} booked ahead` : p.status === "pending" ? "Not started" : "Nothing booked ahead"}</span>
                      </td>
                      <td className="adm-prog-row-actions" onClick={(e) => e.stopPropagation()}>
                        {wa && (next.overdue || next.dueSoon) ? (
                          <a className="adm-payments-open-button" href={wa} target="_blank" rel="noopener noreferrer" aria-label={`Send ${p.learner.name || "the learner"} a WhatsApp payment reminder`} title="WhatsApp reminder">
                            <MessageCircle size={17} />
                          </a>
                        ) : null}
                        <button type="button" className="adm-payments-open-button" onClick={() => setOpenId(p.id)} aria-label={`Open ${p.title} for ${p.learner.name || "learner"}`}>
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
              {counts.all ? (
                <>
                  <strong>No programs match this view</strong>
                  <span>Try another status or payment filter, or clear the search.</span>
                </>
              ) : (
                <>
                  <strong>No programs yet</strong>
                  <span>Assign a program to a learner and it shows here, with its payment plan.</span>
                  <button type="button" className="adm-btn-primary" onClick={() => setAssign({ learner: null })}>
                    <Plus size={16} /> Assign a program
                  </button>
                </>
              )}
            </div>
          )}
        </div>
        {data.items.length ? <p className="adm-prog-footnote">{data.items.length} program{data.items.length === 1 ? "" : "s"} in this view · updates every minute</p> : null}
      </section>

      {openId ? <ProgramDrawer programId={openId} prefix={prefix} onClose={() => setOpenId(null)} onChanged={() => load()} /> : null}
      {assign ? (
        <AssignProgramDialog
          initialLearner={assign.learner}
          onClose={() => setAssign(null)}
          onAssigned={(program) => {
            setAssign(null);
            setStatus("open");
            setPay("all");
            setOpenId(program.id);
            load();
          }}
        />
      ) : null}
    </div>
  );
}
