"use client";

import Link from "next/link";
import { answerLines, dayText, fullDay, timeText, whenText } from "@/lib/learnerProfiles.mjs";
import { Card, Facts, Nothing } from "@/components/learner-profile/parts";

const APPS = { ios: "iPhone", android: "Android" };
const TICKETS = { OPEN: "Open", IN_PROGRESS: "Being answered", RESOLVED: "Solved" };
const CATEGORIES = { PAYMENT: "Payment", BOOKING: "Booking", CLASSROOM_TECH: "Classroom problem", ACCOUNT: "Account", OTHER: "Something else" };

export default function AccountTab({ data, prefix }) {
  const { learner: l, tickets, told } = data;
  return (
    <div className="lp-columns is-even">
      <Card title="Contact and account">
        <Facts rows={[
          ["Name", l.name], ["Email", `${l.email}${l.emailConfirmed ? "" : " (not confirmed)"}`], ["Phone", l.phone ? <bdi dir="ltr">{l.phone}</bdi> : "Not given"],
          ["Language", l.language === "ar" ? "Arabic" : "English"], ["Time zone", l.timezone],
          ["Joined", fullDay(l.createdAt)], ["Last seen", l.lastSeenAt ? `${whenText(l.lastSeenAt)}, ${timeText(l.lastSeenAt)}` : ""],
          ["Speexify app", l.app.length ? `On ${l.app.map((a) => APPS[a] || a).join(" and ")}` : "Not seen with notifications on"],
          ["Offers by phone", l.marketing ? "Yes, they agreed" : "No"],
          ["Child’s account", l.guardianConsentAt ? `Parent agreed on ${fullDay(l.guardianConsentAt)}` : ""],
          ["Account", l.isDisabled ? "Turned off" : "On"], ["Number", `#${l.id}`],
        ]} />
        <p className="lp-links"><Link className="lp-link" href={`${prefix}/admin/users?q=${encodeURIComponent(l.email)}`}>Change role, password or access</Link><Link className="lp-link" href={`${prefix}/admin/intake?userId=${l.id}`}>Intake</Link></p>
      </Card>
      <div className="lp-stack">
        <Card title="Questions to support">
          {tickets.length ? <ul className="lp-lines">{tickets.map((t) => <li key={t.id}><div><Link href={`${prefix}/admin/support?ticket=${t.id}`} dir="auto">{t.subject || CATEGORIES[t.category] || "Question"}</Link><span className="lp-soft">{TICKETS[t.status]}</span></div><span className="lp-soft">{dayText(t.updatedAt)}</span></li>)}</ul> : <Nothing>They’ve never had to ask.</Nothing>}
        </Card>
        <Card title="Forms they filled in">
          {told.forms.length ? told.forms.map((f, i) => <details key={f.id} className="lp-more-text" open={i === 0}><summary>{fullDay(f.createdAt)}</summary><Facts rows={answerLines(f.answers)} /></details>) : <Nothing>No forms yet.</Nothing>}
        </Card>
      </div>
    </div>
  );
}
