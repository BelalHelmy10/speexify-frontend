"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { CalendarDays, Download, Plus, RefreshCw } from "lucide-react";
import api from "@/lib/api";
import useAuth from "@/hooks/useAuth";
import AdminAccessFallback from "@/app/admin/components/AdminAccessFallback";
import FreeSessionRequestsPage from "@/app/admin/free-sessions/FreeSessionRequestsPage";
import TrialInvites from "./TrialInvites";
import TrialAvailability from "./TrialAvailability";
import TrialLearnerLink from "./TrialLearnerLink";
import { dayKey, downloadFile, formatTrial, TRIAL_STATUSES, zonedDayBounds } from "@/lib/trialBooking.mjs";
import { trialCopy } from "./copy";
import { adminTrialCopy } from "./adminCopy";
import "@/styles/trial-admin.scss";
import LearnerLink from "@/components/admin/LearnerLink";

const initialSettings = { leadHours: 12, horizonDays: 14, durationMin: 30, bufferMin: 0 };
const format = (at, locale) => formatTrial(at, locale, "Africa/Cairo", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" });
// The trial's classroom session, while it's on the timetable. Its time wins:
// an admin may have moved the session.
const liveSession = (b) => (b.session && b.session.status !== "canceled" ? b.session : null);
const when = (b) => { const s = liveSession(b); return s ? { startAt: s.startAt, endAt: s.endAt || b.slot.endAt } : b.slot; };
function BookingEditor({ booking, trainers, locale, onSave, busy, justSaved }) {
  const c = adminTrialCopy[locale]; const statuses = trialCopy[locale].statuses;
  const [trainerId, setTrainerId] = useState(booking.trainerId || ""); const [status, setStatus] = useState(booking.status); const [notes, setNotes] = useState(booking.notes || ""); const [learner, setLearner] = useState(booking.learner || null); const [confirm, setConfirm] = useState(false); const [failure, setFailure] = useState("");
  const scheduled = Boolean(liveSession(booking));
  // The learner's no-sign-in link into the session (see the backend's trialJoinLinks.js).
  const joinUrl = scheduled ? booking.joinUrl : null; const [copied, setCopied] = useState(false);
  const own = adminTrialCopy[booking.locale === "ar" ? "ar" : "en"];
  const message = own.whatsappText.replace("{name}", booking.name).replace("{date}", format(when(booking).startAt, booking.locale)) + (joinUrl ? own.whatsappJoin.replace("{link}", joinUrl) : "");
  return <form className="ta-editor" onSubmit={(e) => { e.preventDefault(); if (status === "CANCELLED" && booking.status !== "CANCELLED" && !confirm) { setConfirm(true); return; } setFailure(""); onSave(booking.id, { status, trainerId: trainerId ? Number(trainerId) : null, notes, ...((learner?.id ?? null) !== (booking.learner?.id ?? null) ? { learnerId: learner?.id ?? null } : {}) }).then((r) => { if (r && !r.ok) setFailure(r.message); }); }}>
    <div className="ta-grid"><label>{c.trainer}<select value={trainerId} onChange={(e) => setTrainerId(e.target.value)}><option value="">{c.unassigned}</option>{trainers.map((t) => <option key={t.id} value={t.id}>{t.name || `#${t.id}`}</option>)}</select></label><label>{c.status}<select value={status} onChange={(e) => { setStatus(e.target.value); setConfirm(false); }}>{TRIAL_STATUSES.filter((s) => !scheduled || s !== "RESERVED").map((s) => <option key={s} value={s}>{statuses[s]}</option>)}</select></label></div>
    {scheduled ? <p className="ta-hint">{booking.learner ? <><strong><LearnerLink id={booking.learner.id}>{booking.learner.name || booking.learner.email}</LearnerLink></strong> · </> : null}{c.learnerOnSession}</p> : <TrialLearnerLink bookingId={booking.id} value={learner} onChange={setLearner} c={c} />}
    <label>{c.notes}<textarea maxLength={2000} rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} /></label><p className="ta-hint">{c.contactReminder} {c.manageHint}</p>
    {confirm && <p className="ta-warning" role="alert">{c.cancelWarning}</p>}
    {failure && <p className="ta-warning" role="alert">{failure}</p>}
    {justSaved && !failure && <p className="ta-notice" role="status">{c.savedBooking.replace("{status}", statuses[booking.status])}</p>}
    <div className="ta-actions"><button className="ta-primary" disabled={busy} type="submit">{confirm ? c.cancelYes : c.save}</button>{confirm && <button type="button" onClick={() => { setConfirm(false); setStatus(booking.status); }}>{c.keep}</button>}<a href={`https://wa.me/${booking.phone.replace(/\D/g, "")}?text=${encodeURIComponent(message)}`} target="_blank" rel="noreferrer">{c.whatsapp}</a>{joinUrl && <button type="button" onClick={async () => { try { await navigator.clipboard.writeText(joinUrl); setCopied(true); } catch { setFailure(c.errors.DEFAULT); } }}>{copied ? c.joinLinkCopied : c.copyJoinLink}</button>}</div>
    {joinUrl && <p className="ta-hint">{c.joinLinkHint}</p>}
  </form>;
}
export default function TrialAdminPage({ locale = "en" }) {
  const c = adminTrialCopy[locale]; const statuses = trialCopy[locale].statuses; const ar = locale === "ar"; const prefix = ar ? "/ar" : "";
  const { user, checking } = useAuth(); const isAdmin = user?.role === "admin";
  const [tab, setTab] = useState("bookings"); const [items, setItems] = useState([]); const [total, setTotal] = useState(0); const [slots, setSlots] = useState([]); const [trainers, setTrainers] = useState([]);
  const [config, setConfig] = useState(initialSettings);
  const [q, setQ] = useState(""); const [status, setStatus] = useState(""); const [range, setRange] = useState("upcoming"); const [page, setPage] = useState(0);
  const [loading, setLoading] = useState(true); const [busy, setBusy] = useState(false); const [error, setError] = useState(""); const [notice, setNotice] = useState(""); const [expanded, setExpanded] = useState(null); const [savedId, setSavedId] = useState(null);
  const version = useRef(0); const locking = useRef(false);
  useEffect(() => { const params = new URLSearchParams(window.location.search); const value = params.get("tab"); if (["bookings", "invites", "availability", "requests"].includes(value)) setTab(value); else if (params.has("requestId")) setTab("requests"); if (params.get("needsLink") === "1") { setTab("bookings"); setRange("toLink"); } }, []);
  const parameters = useCallback(() => {
    const params = { q, status, page };
    // Trials that took place but aren't on a learner account yet (their own date window).
    if (range === "toLink") params.needsLink = "1";
    if (range === "upcoming") params.from = new Date().toISOString();
    if (range === "today") {
      Object.assign(params, zonedDayBounds(dayKey(new Date(), "Africa/Cairo"), "Africa/Cairo"));
    }
    return params;
  }, [q, status, page, range]);
  const load = useCallback(async () => {
    const request = ++version.current; setLoading(true);
    try {
      const [bookings, setup] = await Promise.all([api.get("/admin/trial-bookings", { params: parameters() }), api.get("/admin/trial-bookings/setup")]);
      if (request !== version.current) return;
      setItems(bookings.data.items); setTotal(bookings.data.total); setSlots(setup.data.slots); setTrainers(setup.data.trainers); setConfig(setup.data.settings);
    } catch { if (request === version.current) setError(c.errors.DEFAULT); }
    finally { if (request === version.current) setLoading(false); }
  }, [parameters, c]);
  useEffect(() => { if (!isAdmin) return; const timer = setTimeout(() => { void load(); }, 200); return () => { clearTimeout(timer); version.current++; }; }, [load, isAdmin]);
  async function action(work, success = c.saved) {
    if (locking.current) return; locking.current = true; setBusy(true); setError(""); setNotice("");
    try { const result = await work(); const message = typeof success === "function" ? success(result) : success; setNotice(message); await load(); return { ok: true, message }; }
    catch (e) { const message = c.errors[e?.response?.data?.code] || c.errors.DEFAULT; setError(message); return { ok: false, message }; }
    finally { locking.current = false; setBusy(false); }
  }
  // Success messages clear themselves; errors stay until dismissed.
  useEffect(() => { if (!notice || error) return; const timer = setTimeout(() => setNotice(""), 5000); return () => clearTimeout(timer); }, [notice, error]);
  function changeTab(value) { setTab(value); window.history.replaceState(null, "", `${window.location.pathname}?tab=${value}`); }
  if (checking || !isAdmin) return <AdminAccessFallback checking={checking} isAdmin={isAdmin} />;
  return <div className="trial-admin" dir={ar ? "rtl" : "ltr"} lang={locale}>
    <header className="ta-header"><div><Link href={`${prefix}/admin`}>{c.dashboard}</Link><h1>{c.title}</h1><p>{c.subtitle}</p></div><div className="ta-actions"><Link href={`${prefix}/trial-booking`} target="_blank">{c.publicPage}</Link><button onClick={async () => { try { await navigator.clipboard.writeText(`${window.location.origin}${prefix}/trial-booking`); setNotice(c.linkCopied); } catch { setError(c.errors.DEFAULT); } }}>{c.copyPublic}</button><button onClick={load} disabled={loading}><RefreshCw size={16} />{c.refresh}</button></div></header>
    <nav className="ta-tabs" aria-label={c.title}>{["bookings", "invites", "availability", "requests"].map((value) => <button key={value} onClick={() => changeTab(value)} aria-current={tab === value ? "page" : undefined}>{c[value]}</button>)}</nav>
    {(error || notice) && <div className={`ta-toast ${error ? "is-error" : "is-ok"}`} role={error ? "alert" : "status"}><span>{error || notice}</span><button type="button" aria-label={c.dismiss} onClick={() => { setError(""); setNotice(""); }}>×</button></div>}
    {tab === "requests" ? <FreeSessionRequestsPage /> : tab === "invites" ? <TrialInvites locale={locale} /> : tab === "bookings" ? <>
      <p className="ta-info"><CalendarDays size={20} />{range === "toLink" ? c.toLinkHint : c.manual}</p>
      <div className="ta-toolbar"><input aria-label={c.search} placeholder={c.search} value={q} onChange={(e) => { setQ(e.target.value); setPage(0); }} /><select aria-label={c.status} value={status} onChange={(e) => { setStatus(e.target.value); setPage(0); }}><option value="">{c.all}</option>{TRIAL_STATUSES.map((s) => <option key={s} value={s}>{statuses[s]}</option>)}</select><select aria-label={c.date} value={range} onChange={(e) => { setRange(e.target.value); setPage(0); }}>{["upcoming", "today", "history", "toLink"].map((v) => <option key={v} value={v}>{c[v]}</option>)}</select><button disabled={busy} onClick={() => action(async () => { const { data } = await api.get("/admin/trial-bookings", { params: { ...parameters(), export: "1" }, responseType: "blob" }); downloadFile(data, "trial-bookings.csv", "text/csv;charset=utf-8"); }, "")}><Download size={16} />{c.export}</button></div>
      {loading ? <p role="status" className="ta-empty">{c.loading}</p> : !items.length ? <p className="ta-empty">{c.empty}</p> : <div className="ta-bookings">{items.map((b) => <article className="ta-booking" key={b.id}><div className="ta-booking-row"><div><strong>{format(when(b).startAt, locale)}</strong><small>{Math.round((new Date(when(b).endAt) - new Date(when(b).startAt)) / 60000)} {trialCopy[locale].minutes} · Africa/Cairo</small></div><div><strong>{b.name}</strong><a dir="ltr" href={`tel:${b.phone}`}>{b.phone}</a></div><div><span className={`ta-badge ta-badge-${b.status.toLowerCase()}`}>{statuses[b.status]}</span><small>{b.trainer?.name || c.unassigned}</small>{liveSession(b) && <Link className="ta-session-link" href={`${prefix}/admin/sessions?sessionId=${b.session.id}`}>{c.sessionLink}</Link>}</div><button aria-expanded={expanded === b.id} aria-controls={`booking-${b.id}`} onClick={() => setExpanded(expanded === b.id ? null : b.id)}>{c.details}</button></div>{expanded === b.id && <div id={`booking-${b.id}`}><BookingEditor key={`${b.id}-${b.updatedAt}`} booking={b} trainers={trainers} locale={locale} busy={busy} justSaved={savedId === b.id} onSave={(id, data) => action(() => api.patch(`/admin/trial-bookings/${id}`, data)).then((r) => { setSavedId(r.ok ? id : null); return r; })} /></div>}</article>)}</div>}
      <div className="ta-pagination"><span>{total} {c.total}</span><div><button disabled={!page || loading} onClick={() => setPage(page - 1)}>{c.previous}</button><button disabled={(page + 1) * 30 >= total || loading} onClick={() => setPage(page + 1)}>{c.next}</button></div></div>
    </> : <TrialAvailability locale={locale} slots={slots} trainers={trainers} config={config} busy={busy} action={action} />}
  </div>;
}
