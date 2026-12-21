"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ClipboardCheck,
  CreditCard,
  LifeBuoy,
  Link2,
  MessageSquareText,
  PhoneCall,
  ReceiptText,
  RefreshCw,
  UserMinus,
  UserX,
} from "lucide-react";
import api from "@/lib/api";

/**
 * Admin home: what is waiting on the team right now. Each card opens the list
 * behind it, already filtered, and counts with the same rule as that list.
 */
export default function AdminOverviewSection({ prefix = "" }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get("/admin/overview", { params: { t: Date.now() } });
      setData(res.data);
      setError("");
    } catch (e) {
      setError(e?.response?.data?.error || "Couldn't load the overview");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const s = data?.sessions || {};
  const support = data?.support || {};
  const cards = [
    {
      key: "needs-teacher",
      icon: UserX,
      label: "Sessions without a trainer",
      value: s.needsTeacher,
      note: s.needsTeacherSoon ? `${s.needsTeacherSoon} start within 24 hours` : "Upcoming, nobody assigned",
      urgent: s.needsTeacherSoon > 0,
      href: `${prefix}/admin/sessions?needsTeacher=1`,
    },
    {
      key: "missing-feedback",
      icon: MessageSquareText,
      label: "Trainer feedback missing",
      value: s.missingFeedback,
      note: "Completed sessions with no written feedback",
      href: `${prefix}/admin/sessions?needsFeedback=1`,
    },
    {
      key: "assessments",
      icon: ClipboardCheck,
      label: "Placement tests to review",
      value: data?.assessments?.toReview,
      note: "Submitted and waiting for a coach",
      href: `${prefix}/admin/intake?status=needs_review`,
    },
    {
      key: "support",
      icon: LifeBuoy,
      label: "Open support tickets",
      value: support.active,
      note: [support.overdue ? `${support.overdue} overdue` : "", support.unassigned ? `${support.unassigned} unassigned` : ""]
        .filter(Boolean)
        .join(" · ") || "None overdue",
      urgent: support.overdue > 0,
      href: `${prefix}/admin/support?queue=${support.overdue ? "overdue" : "active"}`,
    },
    {
      key: "free-sessions",
      icon: PhoneCall,
      label: "New free-session requests",
      value: data?.freeSessions?.new,
      note: "Not contacted yet",
      href: `${prefix}/admin/free-sessions?tab=requests&status=NEW`,
    },
    {
      key: "trials-to-link",
      icon: Link2,
      label: "Trials to link to an account",
      value: data?.trials?.toLink,
      note: "Trainers can't write the level report until you do",
      href: `${prefix}/admin/free-sessions?tab=bookings&needsLink=1`,
    },
    {
      key: "absences",
      icon: UserMinus,
      label: "Absences to review",
      value: data?.absences?.toReview,
      note: "Learners a trainer marked absent",
      href: `${prefix}/admin/absences`,
    },
    {
      key: "payments",
      icon: CreditCard,
      label: "Checkouts left pending",
      value: data?.payments?.stuck,
      note: "Pending over 15 min, last 7 days",
      href: `${prefix}/admin/payments?paymentStatus=pending`,
    },
    {
      key: "course-payments",
      icon: ReceiptText,
      label: "Course payments overdue",
      value: data?.coursePayments?.overdue,
      note: data?.coursePayments?.dueSoon ? `${data.coursePayments.dueSoon} more due this week` : "Planned payments past their date",
      urgent: data?.coursePayments?.overdue > 0,
      href: `${prefix}/admin/course-payments?pay=overdue`,
    },
  ];

  const waiting = cards.reduce((sum, c) => sum + (Number(c.value) || 0), 0);

  return (
    <section className="adm-admin-card adm-overview" id="admin-overview" aria-labelledby="admin-overview-title">
      <div className="adm-overview__head">
        <div>
          <h2 id="admin-overview-title" className="adm-admin-card__title">Needs attention</h2>
          <p className="adm-admin-card__subtitle">
            {data
              ? `${waiting ? `${waiting} item${waiting === 1 ? "" : "s"} waiting` : "Nothing waiting"} · ${s.next24h || 0} session${s.next24h === 1 ? "" : "s"} in the next 24 hours`
              : "What's waiting on the team right now"}
          </p>
        </div>
        <button type="button" className="adm-btn-secondary adm-overview__refresh" onClick={load} disabled={loading}>
          <RefreshCw size={15} aria-hidden className={loading ? "adm-overview__spin" : ""} /> Refresh
        </button>
      </div>

      {error && <p className="adm-overview__error" role="alert">{error}</p>}

      <div className="adm-overview__grid">
        {cards.map(({ key, icon: Icon, label, value, note, urgent, href, onClick }) => {
          const count = Number(value) || 0;
          const tone = !data ? "" : count === 0 ? " is-clear" : urgent ? " is-urgent" : " is-waiting";
          const body = (
            <>
              <span className="adm-overview__icon" aria-hidden><Icon size={18} /></span>
              <span className="adm-overview__value">{data ? count : "–"}</span>
              <span className="adm-overview__label">{label}</span>
              <span className="adm-overview__note">{data ? note : " "}</span>
            </>
          );
          return href ? (
            <Link key={key} href={href} className={`adm-overview__card${tone}`}>{body}</Link>
          ) : (
            <button key={key} type="button" className={`adm-overview__card${tone}`} onClick={onClick}>{body}</button>
          );
        })}
      </div>
    </section>
  );
}
