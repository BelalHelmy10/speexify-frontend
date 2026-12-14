"use client";

// The learner's upcoming free session, at the top of their dashboard. It is
// filled in from the trial booking linked to their account.
import { useEffect, useState } from "react";
import Link from "next/link";
import { CalendarDays, Clock3, PartyPopper } from "lucide-react";
import api from "@/lib/api";
import { calendarFile, downloadFile, formatTrial } from "@/lib/trialBooking.mjs";
import "@/styles/trial-dashboard.scss";

const copy = {
  en: {
    eyebrow: "YOUR FREE SESSION",
    bookedEyebrow: "YOU’RE BOOKED",
    welcome: (name) => (name ? `Welcome to Speexify, ${name}! Your free session is booked.` : "Welcome to Speexify! Your free session is booked."),
    reserved: "We’re arranging your coach and will message you on WhatsApp to confirm your session.",
    confirmed: (trainer) => (trainer ? `Booked with ${trainer}. Join from your dashboard when it’s time, and we’ll remind you before it starts.` : "Your session is booked. Join from your dashboard when it’s time, and we’ll remind you before it starts."),
    calendar: "Add to calendar",
    change: "Change or cancel",
    minutes: "minutes",
  },
  ar: {
    eyebrow: "جلستك المجانية",
    bookedEyebrow: "تم الحجز",
    welcome: (name) => (name ? `أهلاً بيك يا ${name}! جلستك المجانية محجوزة.` : "أهلاً بيك! جلستك المجانية محجوزة."),
    reserved: "بنرتّب مدرّبك، وهنكلمك على واتساب عشان نأكد الجلسة.",
    confirmed: (trainer) => (trainer ? `اتحجزت مع ${trainer}. هتدخل الجلسة من حسابك في ميعادها، وهنفكّرك قبلها.` : "جلستك اتحجزت. هتدخل الجلسة من حسابك في ميعادها، وهنفكّرك قبلها."),
    calendar: "ضيف للتقويم",
    change: "غيّر الميعاد أو الغيه",
    minutes: "دقيقة",
  },
};

export default function DashboardTrialCard({ locale = "en", prefix = "", firstName = "" }) {
  const c = copy[locale] || copy.en;
  const [booking, setBooking] = useState(null);
  const [welcome, setWelcome] = useState(false);

  useEffect(() => {
    // Arriving straight from booking: say so once, then tidy the address.
    const params = new URLSearchParams(window.location.search);
    if (params.get("trial") === "booked") {
      setWelcome(true);
      params.delete("trial");
      const rest = params.toString();
      window.history.replaceState(null, "", `${window.location.pathname}${rest ? `?${rest}` : ""}`);
    }
    let alive = true;
    api.get("/trial-bookings/mine")
      .then(({ data }) => { if (alive) setBooking(data?.booking || null); })
      .catch(() => {});
    return () => { alive = false; };
  }, []);

  const upcoming = booking && ["RESERVED", "CONFIRMED"].includes(booking.status) && new Date(booking.slot.endAt) > new Date();
  if (!upcoming) return null;

  const zone = booking.timezone || "Africa/Cairo";
  const format = (value, options) => formatTrial(value, locale, zone, options);
  const trainer = String(booking.trainerName || "").trim().split(/\s+/)[0] || "";
  const minutes = Math.round((new Date(booking.slot.endAt) - new Date(booking.slot.startAt)) / 60000);

  return (
    <section className={`dash-trial${welcome ? " dash-trial--welcome" : ""}`} dir={locale === "ar" ? "rtl" : "ltr"} lang={locale} aria-labelledby="dash-trial-title">
      <div className="dash-trial__copy">
        <p className="dash-trial__eyebrow">
          {welcome && <PartyPopper size={15} aria-hidden="true" />}
          {welcome ? c.bookedEyebrow : c.eyebrow}
        </p>
        {welcome && <p className="dash-trial__welcome" role="status">{c.welcome(firstName)}</p>}
        <h2 id="dash-trial-title" className="dash-trial__date">
          {format(booking.slot.startAt, { weekday: "long", day: "numeric", month: "long" })}
        </h2>
        <p className="dash-trial__time">
          <Clock3 size={16} aria-hidden="true" />
          <span>
            <bdi>{format(booking.slot.startAt, { hour: "numeric", minute: "2-digit" })}</bdi>
            {" · "}{minutes} {c.minutes}{" · "}<bdi dir="ltr">{zone.replaceAll("_", " ")}</bdi>
          </span>
        </p>
        <p className="dash-trial__status">{booking.status === "CONFIRMED" ? c.confirmed(trainer) : c.reserved}</p>
      </div>
      <div className="dash-trial__actions">
        <button type="button" className="dash-trial__btn dash-trial__btn--solid" onClick={() => downloadFile(calendarFile(booking), "speexify-trial.ics", "text/calendar;charset=utf-8")}>
          <CalendarDays size={17} aria-hidden="true" />{c.calendar}
        </button>
        <Link href={`${prefix}/trial-booking`} className="dash-trial__btn dash-trial__btn--ghost">{c.change}</Link>
      </div>
    </section>
  );
}
