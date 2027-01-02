"use client";

import Link from "next/link";
import { dayText, moneyText } from "@/lib/learnerProfiles.mjs";
import { Card, Nothing } from "@/components/learner-profile/parts";

const STATES = { active: "Running", not_started: "Not started", used_up: "All sessions used", expired: "Expired" };
const PAY = { paid: "Paid in full", partial: "Partly paid", unpaid: "Not paid yet", unset: "No price set" };
const ORDERS = { paid: "Paid", pending: "Not finished", failed: "Failed" };
const words = (value) => `${value[0].toUpperCase()}${value.slice(1).replaceAll("_", " ")}`;

function Course({ course: c, prefix }) {
  const { total, done, upcoming, left } = c.sessions;
  const share = (n) => `${total ? Math.min(100, (n / total) * 100) : 0}%`;
  return (
    <li className="lp-course">
      <div className="lp-course__head"><strong dir="auto">{c.title}</strong><span className="lp-stage">{STATES[c.state] || words(c.state)}</span></div>
      <div className="lp-meter" aria-hidden="true"><i className="is-done" style={{ width: share(done) }} /><i className="is-booked" style={{ width: share(upcoming) }} /></div>
      <p>{done} of {total} used, {upcoming} booked, {left} left</p>
      <p className="lp-soft">{[`Started ${dayText(c.assignedAt)}`, c.expiresAt ? `ends ${dayText(c.expiresAt)}` : "no end date", c.minutesPerSession ? `${c.minutesPerSession} min each` : ""].filter(Boolean).join(", ")}</p>
      <p><strong>{PAY[c.payState]}</strong>{c.money.paidCents ? `: ${moneyText(c.money.paidCents, c.currency)}` : ""}{c.money.outstandingCents ? `, ${moneyText(c.money.outstandingCents, c.currency)} to go` : ""}</p>
      {c.nextDue?.dueDate ? <p className={c.nextDue.overdue ? "lp-signal is-bad" : "lp-soft"}>{moneyText(c.nextDue.remainingCents, c.currency)} {c.nextDue.overdue ? "was due" : "due"} {dayText(c.nextDue.dueDate)}</p> : null}
      <Link className="lp-link" href={`${prefix}/admin/course-payments?id=${c.id}`}>Open its payments</Link>
    </li>
  );
}

export default function PaymentsTab({ data, prefix }) {
  const { courses, orders, paid, summary, learner } = data;
  return (
    <div className="lp-stack">
      <div className="lp-tiles is-few">
        <div className="lp-tile"><strong>{paid.length ? paid.map((p) => moneyText(p.cents, p.currency)).join(" + ") : "–"}</strong><span>Paid in total</span><small>Online and recorded by the team</small></div>
        <div className="lp-tile"><strong>{summary.hadPackage ? summary.sessionsLeft : "–"}</strong><span>Left to book</span><small>Across packages that are still open</small></div>
        <div className="lp-tile"><strong>{courses.length}</strong><span>{courses.length === 1 ? "Package" : "Packages"}</span><small>Since they joined</small></div>
      </div>
      <Card title="Packages" aside={<Link className="lp-link" href={`${prefix}/admin/course-payments?userId=${learner.id}&name=${encodeURIComponent(learner.name || learner.email)}`}>Course payments</Link>}>
        {courses.length ? <ul className="lp-courses">{courses.map((c) => <Course key={c.id} course={c} prefix={prefix} />)}</ul> : <Nothing>No package yet.</Nothing>}
      </Card>
      <Card title="Online checkouts">
        {orders.length ? (
          <ul className="lp-lines">{orders.map((o) => <li key={o.id}><div><Link href={`${prefix}/admin/payments?orderId=${encodeURIComponent(o.id)}`} dir="auto">{o.title || "Order"}</Link><span className="lp-soft">{ORDERS[o.status] || words(o.status)}, {moneyText(o.amountCents, o.currency)}</span></div><span className="lp-soft">{dayText(o.createdAt)}</span></li>)}</ul>
        ) : <Nothing>They haven’t used the online checkout.</Nothing>}
      </Card>
    </div>
  );
}
