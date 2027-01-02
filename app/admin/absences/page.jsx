"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  AlertTriangle,
  CheckCircle2,
  Coins,
  DoorOpen,
  ExternalLink,
  Mail,
  Phone,
  RefreshCw,
  RotateCcw,
  UserCheck,
  UserX,
} from "lucide-react";
import api from "@/lib/api";
import useAuth from "@/hooks/useAuth";
import { useConfirm, useToast } from "@/components/ToastProvider";
import AdminAccessFallback from "../components/AdminAccessFallback";
import "@/styles/admin-absences.scss";
import LearnerLink from "@/components/admin/LearnerLink";

const VIEWS = [
  ["to_review", "To review"],
  ["reviewed", "Reviewed"],
  ["all", "All"],
];
const PERIODS = [
  ["7", "Last 7 days"],
  ["30", "Last 30 days"],
  ["90", "Last 90 days"],
  ["365", "Last 12 months"],
  ["all", "All time"],
];
const TYPE = { ONE_ON_ONE: "One-to-one", GROUP: "Group", TRAINING: "Training" };
const STATUS = { no_show: "No-show", excused: "Excused" };
const PAY_STATUS = { PENDING: "Awaiting payout", PAID: "Paid" };

function when(value, opts = { dateStyle: "medium", timeStyle: "short" }) {
  if (!value) return "—";
  return new Intl.DateTimeFormat(undefined, opts).format(new Date(value));
}
const time = (value) => when(value, { timeStyle: "short" });

function egp(minor) {
  return new Intl.NumberFormat(undefined, { style: "currency", currency: "EGP" }).format((Number(minor) || 0) / 100);
}

/** What the classroom says about one person. */
function Presence({ seen, external, backup, onMeet, who }) {
  // Planned on Google Meet: a tap on Join is all Speexify can see.
  if (onMeet) {
    return seen?.joined
      ? <span className="abs-presence abs-presence--check"><DoorOpen size={14} aria-hidden /> Tapped Join at {time(seen.firstJoinAt)}. Held on Google Meet, so check with the trainer whether they came in.</span>
      : <span className="abs-presence abs-presence--unknown">Held on Google Meet: no tap on Join in Speexify</span>;
  }
  // Plan B: the lesson went on in Google Meet, which Speexify can't see into.
  if (backup && !seen?.joined && !seen?.lobby) {
    return <span className="abs-presence abs-presence--unknown">Held on Google Meet: who came can&apos;t be tracked</span>;
  }
  if (external) {
    return <span className="abs-presence abs-presence--unknown">Own meeting link: classroom activity can&apos;t be tracked</span>;
  }
  if (!seen) return <span className="abs-presence abs-presence--unknown">No classroom record</span>;
  if (seen.joined) {
    return (
      <span className={`abs-presence ${who === "learner" ? "abs-presence--check" : "abs-presence--ok"}`}>
        <DoorOpen size={14} aria-hidden /> Opened the classroom at {time(seen.firstJoinAt)}
        {seen.lastLeaveAt ? `, last left ${time(seen.lastLeaveAt)}` : ""}
        {seen.joins > 1 ? ` (${seen.joins} times)` : ""}
      </span>
    );
  }
  if (seen.lobby) {
    return (
      <span className="abs-presence abs-presence--check">
        <DoorOpen size={14} aria-hidden /> Asked to be let in at {time(seen.lobby.at)} (waiting room: {String(seen.lobby.status).toLowerCase()})
      </span>
    );
  }
  return (
    <span className={`abs-presence ${who === "learner" ? "abs-presence--ok" : "abs-presence--check"}`}>
      Never opened the classroom
    </span>
  );
}

export default function AdminAbsencesPage() {
  const { user, checking } = useAuth();
  const { toast } = useToast();
  const { confirmModal } = useConfirm();
  const pathname = usePathname();
  const prefix = pathname?.startsWith("/ar") ? "/ar" : "";
  const isAdmin = user?.role === "admin";

  const [view, setView] = useState("to_review");
  const [days, setDays] = useState("30");
  const [teacherId, setTeacherId] = useState("");
  const [q, setQ] = useState("");
  const [qDebounced, setQDebounced] = useState("");
  const [teachers, setTeachers] = useState([]);
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [working, setWorking] = useState(null);

  useEffect(() => {
    const id = window.setTimeout(() => setQDebounced(q.trim()), 350);
    return () => window.clearTimeout(id);
  }, [q]);

  useEffect(() => {
    if (!isAdmin) return;
    api.get("/teachers?active=1").then(({ data: list }) => setTeachers(Array.isArray(list) ? list : [])).catch(() => {});
  }, [isAdmin]);

  const load = useCallback(async () => {
    if (!isAdmin) return;
    setBusy(true);
    try {
      const res = await api.get("/admin/absences", {
        params: { view, days, teacherId, q: qDebounced, t: Date.now() },
      });
      setData(res.data);
      setError("");
    } catch (err) {
      setError(err?.response?.data?.error || "Couldn't load absences.");
    } finally {
      setBusy(false);
    }
  }, [isAdmin, view, days, teacherId, qDebounced]);

  useEffect(() => {
    load();
  }, [load]);

  async function review(participantIds, reviewed) {
    setWorking(participantIds.join(","));
    try {
      await api.post("/admin/absences/review", { participantIds, reviewed });
      toast.success(reviewed ? (participantIds.length > 1 ? `${participantIds.length} absences reviewed` : "Marked as reviewed") : "Moved back to To review");
      await load();
    } catch (err) {
      toast.error(err?.response?.data?.error || "Couldn't save");
    } finally {
      setWorking(null);
    }
  }

  async function markAttended(item, absence) {
    const ok = await confirmModal(
      `Mark ${absence.learner?.name || "this learner"} as attended?\n\nThe session goes back on ${item.teacher?.name || "the trainer"}'s after-class cards, and if their pay for it isn't paid yet it is held again until feedback is sent and homework is assigned.`
    );
    if (!ok) return;
    setWorking(`attend:${absence.participantId}`);
    try {
      await api.delete(`/sessions/${item.session.id}/absence/${absence.learner.id}`);
      toast.success("Marked as attended");
      await load();
    } catch (err) {
      toast.error(err?.response?.data?.error || "Couldn't save");
    } finally {
      setWorking(null);
    }
  }

  const items = useMemo(() => data?.items || [], [data]);
  const unreviewedShown = useMemo(
    () => items.flatMap((item) => item.absent.filter((a) => !a.reviewedAt).map((a) => a.participantId)),
    [items]
  );
  const summary = data?.summary;

  if (checking || !isAdmin) return <AdminAccessFallback checking={checking} />;

  return (
    <main className="abs-page">
      <div className="abs-page__top">
        <Link href={`${prefix}/admin`}>← Admin dashboard</Link>
        <button type="button" onClick={load} disabled={busy}>
          <RefreshCw size={16} aria-hidden className={busy ? "abs-spin" : ""} /> {busy ? "Refreshing…" : "Refresh"}
        </button>
      </div>

      <header className="abs-page__header">
        <span className="abs-page__eyebrow"><UserX size={16} aria-hidden /> Attendance</span>
        <h1>Absences</h1>
        <p>Every learner a trainer marked absent. Check each one against the classroom record, then tick it as reviewed.</p>
      </header>

      <div className="abs-page__rules">
        <p><strong>How pay works.</strong> When nobody came, the trainer is paid for the session and owes no feedback or homework. When only some learners were absent, the trainer still owes feedback and homework for the ones who came.</p>
        <p><strong>What to check.</strong> A learner marked absent who still opened the classroom is flagged in amber. Ask the trainer about it before you tick it reviewed.</p>
      </div>

      <section className="abs-stats" aria-label="Summary">
        <div className={`abs-stat${summary?.toReview ? " is-waiting" : ""}`}>
          <span>To review</span>
          <strong>{summary ? summary.toReview : "–"}</strong>
          <small>Absences nobody has checked yet</small>
        </div>
        <div className="abs-stat">
          <span>Absences</span>
          <strong>{summary ? summary.absences : "–"}</strong>
          <small>Learners marked absent in this period</small>
        </div>
        <div className="abs-stat">
          <span>Nobody came</span>
          <strong>{summary ? summary.everyoneAbsentSessions : "–"}</strong>
          <small>Sessions in this list where every learner was absent</small>
        </div>
        <div className="abs-stat">
          <span>Pay for those</span>
          <strong>{summary ? egp(summary.payForAbsentSessionsMinor) : "–"}</strong>
          <small>Trainer pay for the sessions where nobody came</small>
        </div>
      </section>

      {summary?.repeat?.length > 0 && (
        <section className="abs-repeat" aria-labelledby="abs-repeat-title">
          <h2 id="abs-repeat-title"><AlertTriangle size={16} aria-hidden /> Absent more than once in this period</h2>
          <div>
            {summary.repeat.map((r) => (
              <button key={r.id} type="button" onClick={() => { setQ(r.name); setView("all"); }}>
                {r.name} <span>× {r.count}</span>
              </button>
            ))}
          </div>
        </section>
      )}

      <div className="abs-toolbar">
        <div className="abs-tabs" role="tablist" aria-label="Review status">
          {VIEWS.map(([value, label]) => (
            <button key={value} type="button" role="tab" aria-selected={view === value} className={view === value ? "is-active" : ""} onClick={() => setView(value)}>
              {label}
              {value === "to_review" && summary?.toReview ? <span>{summary.toReview}</span> : null}
            </button>
          ))}
        </div>
        <div className="abs-filters">
          <label>
            Period
            <select value={days} onChange={(e) => setDays(e.target.value)}>
              {PERIODS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
          <label>
            Trainer
            <select value={teacherId} onChange={(e) => setTeacherId(e.target.value)}>
              <option value="">All trainers</option>
              {teachers.map((tch) => <option key={tch.id} value={tch.id}>{tch.name || tch.email}</option>)}
            </select>
          </label>
          <label>
            Learner
            <input type="search" value={q} placeholder="Name or email" onChange={(e) => setQ(e.target.value)} />
          </label>
        </div>
      </div>

      {view === "to_review" && unreviewedShown.length > 1 && (
        <div className="abs-bulk">
          <span>{unreviewedShown.length} absences shown are waiting for review.</span>
          <button type="button" disabled={Boolean(working)} onClick={() => review(unreviewedShown, true)}>
            <CheckCircle2 size={15} aria-hidden /> Mark all shown as reviewed
          </button>
        </div>
      )}

      {error && <p className="abs-error" role="alert">{error}</p>}
      {data?.truncated && <p className="abs-error" role="status">Showing the newest 200 sessions. Narrow the period or filters to see older ones.</p>}

      {!data && !error ? (
        <p className="abs-empty">Loading absences…</p>
      ) : data && items.length === 0 ? (
        <p className="abs-empty">
          {view === "to_review" ? "Nothing to review. Every absence in this period has been checked." : "No absences match these filters."}
        </p>
      ) : null}

      <div className="abs-list">
        {items.map((item) => {
          const s = item.session;
          const came = item.present.length;
          const total = came + item.absent.length;
          return (
            <article key={s.id} className={`abs-card${item.everyoneAbsent ? " is-nobody" : ""}`}>
              <header className="abs-card__head">
                <div>
                  <h3>{s.title || "Session"}</h3>
                  <p>
                    {when(s.startAt, { weekday: "short", day: "numeric", month: "short", year: "numeric" })} · {time(s.startAt)}
                    {s.endAt ? `–${time(s.endAt)}` : ""}
                    {s.durationMinutes ? ` · ${s.durationMinutes} min` : ""} · {TYPE[s.type] || s.type} · #{s.id}
                  </p>
                </div>
                <div className="abs-card__head-side">
                  {s.backupMeeting && (
                    <span className="abs-badge abs-badge--some">
                      Moved to Google Meet{s.backupMeetingAt ? ` at ${time(s.backupMeetingAt)}` : ""}
                    </span>
                  )}
                  {s.onMeet && <span className="abs-badge abs-badge--some">On Google Meet</span>}
                  <span className={`abs-badge ${item.everyoneAbsent ? "abs-badge--nobody" : "abs-badge--some"}`}>
                    {item.everyoneAbsent ? "Nobody came" : `${came} of ${total} came`}
                  </span>
                  <Link href={`${prefix}/admin/sessions?sessionId=${s.id}`}>
                    Open session <ExternalLink size={13} aria-hidden />
                  </Link>
                </div>
              </header>

              <dl className="abs-facts">
                <div>
                  <dt>Trainer</dt>
                  <dd>
                    <strong>{item.teacher?.name || "No trainer"}</strong>
                    {item.teacher?.email && <span>{item.teacher.email}</span>}
                    {item.teacher && <Presence seen={item.teacherClassroom} external={s.externalMeeting} backup={s.backupMeeting} onMeet={s.onMeet} who="trainer" />}
                  </dd>
                </div>
                <div>
                  <dt>Trainer pay</dt>
                  <dd>
                    {item.pay ? (
                      <>
                        <strong><Coins size={14} aria-hidden /> {egp(item.pay.amountMinor)}</strong>
                        <span>
                          {PAY_STATUS[item.pay.status] || item.pay.status}
                          {item.pay.paidAt ? ` · ${when(item.pay.paidAt, { dateStyle: "medium" })}` : ""}
                        </span>
                        <span className="abs-muted">
                          {item.everyoneAbsent
                            ? item.pay.halfPay
                              ? "Half pay: nobody came, so no feedback or homework is owed."
                              : "Full pay: nobody came, but it was paid or recorded before half pay applied."
                            : `Feedback ${item.feedbackWritten ? "sent" : "not sent yet"} · homework ${item.homeworkGiven ? "given" : "not given yet"}`}
                        </span>
                      </>
                    ) : (
                      <span className="abs-muted">No pay recorded yet (the session isn&apos;t marked complete).</span>
                    )}
                  </dd>
                </div>
                {came > 0 && (
                  <div>
                    <dt>Came</dt>
                    <dd>{item.present.filter((p) => p.learner?.name).map((p, i) => <span key={p.learner.id}>{i ? ", " : ""}<LearnerLink id={p.learner.id}>{p.learner.name}</LearnerLink></span>)}</dd>
                  </div>
                )}
              </dl>

              <ul className="abs-learners">
                {item.absent.map((a) => {
                  const flagged = !s.externalMeeting && !s.onMeet && (a.classroom?.joined || a.classroom?.lobby);
                  return (
                    <li key={a.participantId} className={`abs-learner${flagged ? " is-flagged" : ""}${a.reviewedAt ? " is-reviewed" : ""}`}>
                      <div className="abs-learner__who">
                        <strong><LearnerLink id={a.learner?.id}>{a.learner?.name || "Learner"}</LearnerLink></strong>
                        <span className={`abs-badge abs-badge--${a.status}`}>{STATUS[a.status] || a.status}</span>
                        <span className="abs-learner__contact">
                          {a.learner?.email && <a href={`mailto:${a.learner.email}`}><Mail size={13} aria-hidden /> {a.learner.email}</a>}
                          {a.learner?.phone && <a href={`tel:${a.learner.phone}`}><Phone size={13} aria-hidden /> {a.learner.phone}</a>}
                        </span>
                      </div>

                      <dl className="abs-learner__facts">
                        <div>
                          <dt>Marked absent</dt>
                          <dd>
                            {a.markedAt
                              ? <>by {a.markedBy?.name || "someone"}{a.markedBy?.role === "admin" ? " (admin)" : a.markedBy?.role === "teacher" ? " (trainer)" : ""} · {when(a.markedAt)}</>
                              : <span className="abs-muted">Before absences were tracked (last change {when(a.markedAtApprox)})</span>}
                          </dd>
                        </div>
                        <div>
                          <dt>Trainer&apos;s note</dt>
                          <dd>{a.note ? <q>{a.note}</q> : <span className="abs-muted">No note</span>}</dd>
                        </div>
                        <div>
                          <dt>Classroom</dt>
                          <dd>
                            <Presence seen={a.classroom} external={s.externalMeeting} backup={s.backupMeeting} onMeet={s.onMeet} who="learner" />
                            {flagged && <span className="abs-flag"><AlertTriangle size={13} aria-hidden /> Marked absent but reached the classroom. Check with the trainer.</span>}
                          </dd>
                        </div>
                      </dl>

                      <div className="abs-learner__actions">
                        {a.reviewedAt ? (
                          <>
                            <span className="abs-reviewed">
                              <CheckCircle2 size={15} aria-hidden /> Reviewed by {a.reviewedBy?.name || "an admin"} · {when(a.reviewedAt)}
                            </span>
                            <button type="button" className="abs-btn abs-btn--quiet" disabled={Boolean(working)} onClick={() => review([a.participantId], false)}>
                              <RotateCcw size={14} aria-hidden /> Undo
                            </button>
                          </>
                        ) : (
                          <button type="button" className="abs-btn abs-btn--primary" disabled={Boolean(working)} onClick={() => review([a.participantId], true)}>
                            <CheckCircle2 size={15} aria-hidden /> Mark reviewed
                          </button>
                        )}
                        <button type="button" className="abs-btn abs-btn--quiet" disabled={Boolean(working)} onClick={() => markAttended(item, a)}>
                          <UserCheck size={14} aria-hidden /> They attended
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </article>
          );
        })}
      </div>
    </main>
  );
}
