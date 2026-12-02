"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { CalendarDays, Check, ChevronLeft, ChevronRight, Clock3, Eye, EyeOff, Globe2, Mail, ShieldCheck, Sparkles, UserRound } from "lucide-react";
import api from "@/lib/api";
import useAuth from "@/hooks/useAuth";
import BrandLogo from "@/components/brand/BrandLogo";
import { calendarFile, downloadFile, formatTrial, groupSlots, makeToken, normalizeTrialPhone, period } from "@/lib/trialBooking.mjs";
import { trialCopy } from "./copy";
import "@/styles/trial-booking.scss";

const GoogleButton = dynamic(() => import("@/components/GoogleButton"), { ssr: false });
const EMAIL = /^\S+@\S+\.\S+$/;
const strongPassword = (value) => value.length >= 8 && /[A-Za-z]/.test(value) && /\d/.test(value);

// Booking a free session also gives the learner their account: after picking a
// time they add an email and password (or use Google), confirm the emailed
// code, and land on their dashboard with the session already there. Signed-in
// learners only confirm the time. Staff accounts book the old way (unlinked).
export default function TrialBookingPage({ locale = "en" }) {
  const c = trialCopy[locale]; const ar = locale === "ar"; const prefix = ar ? "/ar" : "";
  const { user, status: authStatus, setUser, logout } = useAuth();
  const learner = user?.role === "learner" ? user : null;
  const staff = !!user && !learner;
  const [slots, setSlots] = useState([]); const [loading, setLoading] = useState(true); const [loadError, setLoadError] = useState(false);
  const [timezone, setTimezone] = useState("Africa/Cairo"); const [zones, setZones] = useState(["Africa/Cairo"]);
  const [day, setDay] = useState(""); const [selectedId, setSelectedId] = useState(null);
  const [name, setName] = useState(""); const [phone, setPhone] = useState(""); const [website, setWebsite] = useState("");
  const [email, setEmail] = useState(""); const [password, setPassword] = useState(""); const [code, setCode] = useState(""); const [showPassword, setShowPassword] = useState(false);
  // details → code (new account) or login (email already registered)
  const [step, setStep] = useState("details"); const [notice, setNotice] = useState("");
  const [booking, setBooking] = useState(null); const [owned, setOwned] = useState(false); const [rescheduling, setRescheduling] = useState(false);
  const [busy, setBusy] = useState(""); const [error, setError] = useState(""); const [fieldError, setFieldError] = useState({});
  const [invite, setInvite] = useState(null); const [checkingLink, setCheckingLink] = useState(false);
  const [cancelPrompt, setCancelPrompt] = useState(false); const [copied, setCopied] = useState(false); const [manageLink, setManageLink] = useState("");
  const token = useRef(null); const strip = useRef(null); const successHeading = useRef(null); const submitting = useRef(false);
  const codeInput = useRef(null); const loginInput = useRef(null); const linkOpened = useRef(false); const leaving = useRef(false);
  const format = (value, options) => formatTrial(value, locale, timezone, options);
  const message = (e) => c.errors[e?.response?.data?.code] || (e?.response?.status === 429 ? c.errors.RATE_LIMITED : c.errors.DEFAULT);
  const refresh = useCallback(async () => {
    setLoading(true); setLoadError(false);
    try { const { data } = await api.get("/trial-bookings/availability"); setSlots(data.slots); }
    catch { setLoadError(true); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => {
    const local = Intl.DateTimeFormat().resolvedOptions().timeZone || "Africa/Cairo";
    setZones([...new Set([local, "Africa/Cairo", "Asia/Riyadh", "Asia/Dubai", "Europe/London", "Europe/Paris", "America/New_York", "America/Los_Angeles", "Asia/Kolkata", "Australia/Sydney"])]);
    setTimezone(local);
    try {
      const draft = JSON.parse(sessionStorage.getItem("trial-language-draft") || "null");
      sessionStorage.removeItem("trial-language-draft");
      if (draft) { setName(draft.name || ""); setPhone(draft.phone || ""); setEmail(draft.email || ""); setSelectedId(draft.selectedId); setDay(draft.day || ""); if (draft.timezone) setTimezone(draft.timezone); }
    } catch { /* Storage may be disabled. */ }
    const hash = new URLSearchParams(window.location.hash.slice(1));
    // A personal link from the team: name and phone are already known, so the
    // person only picks a time. After booking, the same link manages it.
    const inviteSecret = hash.get("invite");
    if (inviteSecret && /^[a-f0-9]{64}$/.test(inviteSecret)) {
      linkOpened.current = true; token.current = inviteSecret; setCheckingLink(true);
      api.post("/trial-bookings/invite", { token: inviteSecret }).then(({ data }) => {
        if (data.booking) { setBooking(data.booking); setTimezone(data.booking.timezone); } else setInvite(data);
        setManageLink(window.location.href);
      }).catch((e) => {
        token.current = null; window.history.replaceState(null, "", window.location.pathname);
        setError(c.errors[e?.response?.data?.code] || c.errors.DEFAULT);
      }).finally(() => setCheckingLink(false));
      void refresh();
      return;
    }
    const fragment = hash.get("manage");
    let pending;
    try { pending = sessionStorage.getItem("trial-pending-token"); } catch { /* optional recovery */ }
    const secret = fragment || pending;
    if (secret && /^[a-f0-9]{64}$/.test(secret)) {
      linkOpened.current = true; token.current = secret;
      setBusy("load"); if (fragment) setCheckingLink(true);
      api.post("/trial-bookings/lookup", { token: secret }).then(({ data }) => {
        setBooking(data); setTimezone(data.timezone);
        window.history.replaceState(null, "", `${window.location.pathname}#manage=${secret}`);
        setManageLink(window.location.href);
      }).catch((e) => {
        if (fragment) setError(c.errors[e?.response?.data?.code] || c.errors.DEFAULT);
        else { linkOpened.current = false; token.current = null; try { sessionStorage.removeItem("trial-pending-token"); } catch { /* optional */ } }
      }).finally(() => { setBusy(""); setCheckingLink(false); });
    }
    void refresh();
  }, [refresh, c]);
  // A signed-in learner who already has a free session sees it here, to move or cancel.
  const loadOwn = useCallback(async () => {
    const { data } = await api.get("/trial-bookings/mine");
    const mine = data?.booking;
    if (mine && ["RESERVED", "CONFIRMED"].includes(mine.status) && new Date(mine.slot.endAt) > new Date()) {
      setBooking(mine); setOwned(true); setTimezone(mine.timezone); return true;
    }
    return false;
  }, []);
  useEffect(() => {
    if (!learner || linkOpened.current || booking) return;
    loadOwn().catch(() => {});
  }, [learner, booking, loadOwn]);
  // Signed in: their name and number come from the account where we have them.
  useEffect(() => {
    if (!learner) return;
    setName((current) => current || learner.name || "");
    setPhone((current) => current || learner.phone || "");
  }, [learner]);
  useEffect(() => { if (booking && !rescheduling) successHeading.current?.focus(); }, [booking, rescheduling]);
  useEffect(() => { if (step === "code") codeInput.current?.focus(); if (step === "login") loginInput.current?.focus(); }, [step]);
  const groups = useMemo(() => groupSlots(slots, timezone), [slots, timezone]);
  const activeDay = groups.some(([key]) => key === day) ? day : groups[0]?.[0];
  const daySlots = groups.find(([key]) => key === activeDay)?.[1] || [];
  const selected = daySlots.find((slot) => slot.id === selectedId);
  const active = booking && ["RESERVED", "CONFIRMED"].includes(booking.status) && new Date(booking.slot.startAt) > new Date();
  const showBooking = booking && !rescheduling;
  // Signed out and booking for the first time: the account is made on the way.
  const needsAccount = !rescheduling && !learner && !staff;
  const dashboardHref = `${prefix}/dashboard`;
  function rememberLanguage() {
    try { sessionStorage.setItem("trial-language-draft", JSON.stringify({ name, phone, email, selectedId, day: activeDay, timezone })); } catch { /* optional */ }
  }
  function saved(data) {
    setBooking(data); setRescheduling(false); setCancelPrompt(false); setError("");
    if (owned) return;
    const url = `${window.location.pathname}#manage=${token.current}`;
    window.history.replaceState(null, "", url); setManageLink(window.location.href);
    try { sessionStorage.removeItem("trial-pending-token"); } catch { /* optional */ }
  }
  function signedIn(account) {
    if (account) setUser(account);
  }
  // Books the chosen time. When the booking belongs to an account, the learner
  // goes straight to their dashboard, where it is waiting for them.
  async function reserve({ linked, bookName = name.trim(), bookPhone = normalizeTrialPhone(phone) }) {
    setBusy("booking");
    if (!token.current) token.current = makeToken();
    try { sessionStorage.setItem("trial-pending-token", token.current); } catch { /* token remains in memory */ }
    try {
      const { data } = invite
        ? await api.post("/trial-bookings/invite/reserve", { token: token.current, slotId: selected.id, timezone })
        : await api.post("/trial-bookings", { token: token.current, slotId: selected.id, name: bookName, phone: bookPhone, timezone, locale, website });
      if (!linked) { saved(data); return; }
      try { sessionStorage.removeItem("trial-pending-token"); } catch { /* optional */ }
      leaving.current = true; // keep "Booking your session…" on screen until the dashboard opens
      window.location.assign(`${dashboardHref}?trial=booked`);
    } catch (e) {
      const errorCode = e?.response?.data?.code;
      if (linked && errorCode === "ACTIVE_BOOKING_EXISTS" && !invite && await loadOwn().catch(() => false)) {
        token.current = null; setNotice(c.haveBooking); return;
      }
      setError(message(e)); setStep("details");
      if (e?.response?.status === 409) { setSelectedId(null); await refresh(); }
      throw e;
    }
  }
  function accountError(e) {
    const status = e?.response?.status; const errorCode = e?.response?.data?.code;
    if (errorCode === "INVALID_VERIFICATION_CODE") return { field: "code", text: c.codeError };
    if (["VERIFICATION_EXPIRED", "VERIFICATION_ATTEMPTS_EXHAUSTED"].includes(errorCode)) return { field: "code", text: c.codeExpired };
    if (errorCode === "INVALID_PASSWORD") return { field: "password", text: c.passwordError };
    if (status === 429) return { text: c.accountErrors.EMAIL_WAIT };
    if (status === 503) return { text: c.accountErrors.EMAIL_UNAVAILABLE };
    if (status === 403) return { text: c.accountErrors.DISABLED };
    return { text: c.errors.DEFAULT };
  }
  function validateDetails() {
    const errors = {};
    if (!invite) {
      if (name.trim().length < 2) errors.name = c.nameError;
      if (!/^\+[1-9]\d{7,14}$/.test(normalizeTrialPhone(phone))) errors.phone = c.phoneError;
    }
    if (needsAccount) {
      if (!EMAIL.test(email.trim())) errors.email = c.emailError;
      if (!strongPassword(password)) errors.password = c.passwordError;
    }
    setFieldError(errors);
    const first = ["name", "phone", "email", "password"].find((key) => errors[key]);
    if (first) document.getElementById(`trial-${first}`)?.focus();
    return !first;
  }
  async function sendCode() {
    await api.post("/auth/register/start", { email: email.trim().toLowerCase(), locale });
  }
  // The email already has an account: their typed password often is that
  // account's password, so try it before asking for anything.
  async function tryLogin(pass) {
    try {
      const { data } = await api.post("/auth/login", { email: email.trim().toLowerCase(), password: pass });
      if (data?.user?.role && data.user.role !== "learner") { signedIn(data.user); return "staff"; }
      signedIn(data?.user); return "ok";
    } catch (e) {
      if (e?.response?.status === 401) return "wrong";
      throw e;
    }
  }
  async function submit(event) {
    event.preventDefault(); if (!selected || submitting.current) return;
    submitting.current = true; setError(""); setNotice("");
    try {
      if (rescheduling) {
        setBusy("saving");
        try {
          const { data } = owned
            ? await api.post("/trial-bookings/mine/change", { bookingId: booking.id, action: "reschedule", slotId: selected.id })
            : await api.post("/trial-bookings/change", { token: token.current, action: "reschedule", slotId: selected.id });
          saved(data);
        } catch (e) { setError(message(e)); if (e?.response?.status === 409) await refresh(); }
        return;
      }
      if (step === "code") {
        if (!/^\d{6}$/.test(code.trim())) { setFieldError({ code: c.codeError }); codeInput.current?.focus(); return; }
        setBusy("booking");
        try {
          const { data } = await api.post("/auth/register/complete", {
            email: email.trim().toLowerCase(), code: code.trim(), password,
            ...(invite ? { trialInviteToken: token.current } : { name: name.trim(), phone: normalizeTrialPhone(phone) }),
          });
          signedIn(data?.user);
        } catch (e) {
          if (e?.response?.data?.code === "EMAIL_ALREADY_REGISTERED") { setStep("login"); setPassword(""); return; }
          const problem = accountError(e);
          if (problem.field === "password") { setStep("details"); setFieldError({ password: problem.text }); return; }
          setFieldError(problem.field ? { [problem.field]: problem.text } : {}); if (!problem.field) setError(problem.text);
          return;
        }
        await reserve({ linked: true }).catch(() => {});
        return;
      }
      if (step === "login") {
        if (!password) { setFieldError({ login: c.wrongPassword }); loginInput.current?.focus(); return; }
        setBusy("booking");
        let result;
        try { result = await tryLogin(password); } catch (e) { setError(accountError(e).text); return; }
        if (result === "wrong") { setFieldError({ login: c.wrongPassword }); loginInput.current?.select(); return; }
        await reserve({ linked: result === "ok" }).catch(() => {});
        return;
      }
      if (!validateDetails()) return;
      if (!needsAccount) { await reserve({ linked: !!learner }).catch(() => {}); return; }
      setBusy("code");
      try {
        await sendCode();
        setCode(""); setFieldError({}); setStep("code");
      } catch (e) {
        if (e?.response?.data?.code !== "EMAIL_ALREADY_REGISTERED") { setError(accountError(e).text); return; }
        setBusy("booking");
        let result;
        try { result = await tryLogin(password); } catch (err) { setError(accountError(err).text); return; }
        if (result === "wrong") { setPassword(""); setFieldError({}); setStep("login"); return; }
        await reserve({ linked: result === "ok" }).catch(() => {});
      }
    } finally { if (!leaving.current) setBusy(""); submitting.current = false; }
  }
  async function resend() {
    if (submitting.current) return;
    setError(""); setNotice(""); setFieldError({});
    try { await sendCode(); setNotice(c.resent); setCode(""); codeInput.current?.focus(); }
    catch (e) { setError(accountError(e).text); }
  }
  async function onGoogle(response) {
    if (submitting.current) return;
    if (!response?.credential) { setError(c.accountErrors.GOOGLE); return; }
    submitting.current = true; setBusy("booking"); setError(""); setNotice("");
    try {
      let account;
      try { ({ data: { user: account } } = await api.post("/auth/google", { credential: response.credential })); }
      catch (e) { setError(e?.response?.status === 403 ? c.accountErrors.DISABLED : c.accountErrors.GOOGLE); return; }
      signedIn(account);
      const isLearner = account?.role === "learner";
      if (invite) { await reserve({ linked: isLearner }).catch(() => {}); return; }
      const bookName = name.trim().length >= 2 ? name.trim() : String(account?.name || "").trim();
      const typed = normalizeTrialPhone(phone);
      const bookPhone = /^\+[1-9]\d{7,14}$/.test(typed) ? typed : normalizeTrialPhone(String(account?.phone || ""));
      setName(bookName);
      if (bookName.length < 2 || !/^\+[1-9]\d{7,14}$/.test(bookPhone)) {
        // Signed in now; only the missing detail is asked for.
        setFieldError(bookName.length < 2 ? { name: c.nameError } : { phone: c.phoneGoogle });
        setTimeout(() => document.getElementById(bookName.length < 2 ? "trial-name" : "trial-phone")?.focus(), 50);
        return;
      }
      await reserve({ linked: isLearner, bookName, bookPhone }).catch(() => {});
    } finally { if (!leaving.current) setBusy(""); submitting.current = false; }
  }
  async function cancel() {
    if (submitting.current) return; submitting.current = true; setBusy("saving"); setError("");
    try {
      const { data } = owned
        ? await api.post("/trial-bookings/mine/change", { bookingId: booking.id, action: "cancel" })
        : await api.post("/trial-bookings/change", { token: token.current, action: "cancel" });
      saved(data);
    }
    catch (e) { setError(message(e)); }
    finally { setBusy(""); submitting.current = false; }
  }
  function startAgain() {
    if (booking) { setName(booking.name); setPhone(booking.phone); }
    token.current = null; linkOpened.current = true; setOwned(false); setInvite(null); setBooking(null); setRescheduling(false); setSelectedId(null); setError(""); setNotice(""); setManageLink(""); setStep("details");
    window.history.replaceState(null, "", window.location.pathname); void refresh();
  }
  async function signOut() {
    await logout(); setStep("details"); setName(""); setPhone(""); setFieldError({});
  }
  function editEmail() {
    setStep("details"); setCode(""); setFieldError({}); setNotice(""); setError("");
    setTimeout(() => document.getElementById("trial-email")?.focus(), 50);
  }
  const carried = !token.current || owned ? "" : booking ? `#manage=${token.current}` : invite ? `#invite=${token.current}` : "";
  const otherHref = `${ar ? "" : "/ar"}/trial-booking${carried}`;
  const firstName = invite?.name.trim().split(/\s+/)[0] || "";
  const isBusy = !!busy;
  const submitLabel = busy === "code" ? c.sendingCode : busy === "booking" ? c.booking : busy ? c.busy
    : rescheduling ? c.save : step === "code" ? c.codeConfirm : step === "login" ? c.loginButton
    : invite && !needsAccount ? c.inviteConfirm : c.book;
  const detailFields = !invite && step === "details" && <>
    <label htmlFor="trial-name">{c.name}</label><input id="trial-name" name="name" autoComplete="name" maxLength={120} value={name} onChange={(e) => setName(e.target.value)} aria-invalid={!!fieldError.name} aria-describedby={fieldError.name ? "trial-name-error" : undefined} />{fieldError.name && <span id="trial-name-error" className="trial-field-error">{fieldError.name}</span>}
    <label htmlFor="trial-phone">{c.phone}</label><input id="trial-phone" name="tel" type="tel" dir="ltr" autoComplete="tel" placeholder="010 0123 4567" maxLength={40} value={phone} onChange={(e) => setPhone(e.target.value)} aria-invalid={!!fieldError.phone} aria-describedby={fieldError.phone ? "trial-phone-error" : "trial-phone-hint"} /><small id="trial-phone-hint">{c.phoneHint}</small>{fieldError.phone && <span id="trial-phone-error" className="trial-field-error">{fieldError.phone}</span>}
  </>;
  return <div className="trial-page" dir={ar ? "rtl" : "ltr"} lang={locale}>
    <div className="trial-topline"><BrandLogo context="auth" href={prefix || "/"} className="trial-wordmark" /><Link href={otherHref} onClick={rememberLanguage} className="trial-language"><Globe2 size={17} />{ar ? "English" : "العربية"}</Link></div>
    <div className="trial-layout">
      <aside className="trial-intro"><p className="trial-eyebrow">{c.eyebrow}</p><h1>{c.title}</h1><p className="trial-lead">{c.intro}</p><div className="trial-benefits"><span><Sparkles size={18} />{c.free}</span><span><Check size={18} />{c.personal}</span><span><ShieldCheck size={18} />{c.noAccount}</span></div>
        <div className="trial-next"><span className="trial-icon"><CalendarDays size={22} /></span><h2>{c.next}</h2><p>{c.nextText}</p></div>
      </aside>
      <section className="trial-card" aria-busy={isBusy || loading}>
        {error && <div className="trial-error" role="alert">{error}</div>}
        {notice && <div className="trial-notice" role="status">{notice}</div>}
        {checkingLink || (authStatus === "checking" && !booking && !invite) ? <div className="trial-state" role="status">{c.loading}<div className="trial-skeleton" /></div> : showBooking ? <div className="trial-success">
          <span className="trial-success-icon"><Check size={30} /></span><p className="trial-eyebrow">{c.learnerStatuses[booking.status] || c.statuses[booking.status]}</p>
          <h2 ref={successHeading} tabIndex={-1}>{booking.status === "CANCELLED" ? c.cancelled : booking.status === "CONFIRMED" ? c.confirmed : ["COMPLETED", "NO_SHOW"].includes(booking.status) ? c.finished : c.success}</h2>
          <p>{booking.status === "CANCELLED" ? c.cancelledText : booking.status === "CONFIRMED" ? c.confirmedText : c.successText}</p>
          <div className="trial-receipt"><strong>{format(booking.slot.startAt, { weekday: "long", day: "numeric", month: "long", year: "numeric" })}</strong><span>{format(booking.slot.startAt, { hour: "numeric", minute: "2-digit" })} – {format(booking.slot.endAt, { hour: "numeric", minute: "2-digit" })}</span><small>{timezone}</small><span>{booking.name}</span><span dir="ltr">{booking.phone}</span><small>{c.reference}: {booking.id.slice(0, 8).toUpperCase()}</small></div>
          {booking.status !== "CANCELLED" && <button className="trial-primary" onClick={() => downloadFile(calendarFile(booking), "speexify-trial.ics", "text/calendar;charset=utf-8")}><CalendarDays size={18} />{c.calendar}</button>}
          {learner && <Link className="trial-secondary" href={dashboardHref}>{c.goDashboard}</Link>}
          {!owned && <><button className="trial-secondary" onClick={async () => { try { await navigator.clipboard.writeText(manageLink); setCopied(true); } catch { document.getElementById("trial-private-link")?.select(); } }}>{copied ? c.copied : c.copy}</button>
          <label className="trial-link-label" htmlFor="trial-private-link">{c.linkHint}</label><input id="trial-private-link" className="trial-private-link" readOnly value={manageLink} dir="ltr" onFocus={(e) => e.target.select()} /></>}
          {active ? <div className="trial-manage"><button disabled={isBusy} onClick={() => { setRescheduling(true); setSelectedId(null); setError(""); setNotice(""); void refresh(); }}>{c.change}</button><button disabled={isBusy} onClick={() => setCancelPrompt(true)}>{c.cancel}</button></div> : <><p>{c.closed}</p><button className="trial-secondary" onClick={startAgain}>{c.newBooking}</button></>}
          {cancelPrompt && <div className="trial-cancel" role="group" aria-label={c.cancel}><p>{c.cancelPrompt}</p><button className="trial-secondary" disabled={isBusy} onClick={() => setCancelPrompt(false)}>{c.keep}</button><button className="trial-danger" disabled={isBusy} onClick={cancel}>{isBusy ? c.busy : c.cancelYes}</button></div>}
        </div> : <>
          {invite && !rescheduling
            ? <div className="trial-card-heading"><p className="trial-eyebrow">{c.inviteEyebrow}</p><h2>{c.inviteHello.replace("{name}", firstName)}</h2><p>{c.inviteHint}</p></div>
            : <div className="trial-card-heading"><p className="trial-eyebrow">{c.progress}</p><h2>{c.choose}</h2><p>{c.chooseHint}</p></div>}
          {rescheduling && <button className="trial-text-button" onClick={() => setRescheduling(false)}>{c.back}</button>}
          <label className="trial-timezone"><Globe2 size={16} /><span>{c.timezone}</span><select value={timezone} onChange={(e) => { setTimezone(e.target.value); setDay(""); setSelectedId(null); }}>{[...new Set([...zones, timezone])].map((zone) => <option key={zone} value={zone}>{zone.replaceAll("_", " ")}</option>)}</select></label>
          {loading ? <div className="trial-state" role="status">{c.loading}<div className="trial-skeleton" /></div> : loadError ? <div className="trial-state" role="alert"><p>{c.errors.DEFAULT}</p><button className="trial-secondary" onClick={refresh}>{c.retry}</button></div> : !groups.length ? <div className="trial-state"><CalendarDays size={36} /><h3>{c.empty}</h3><p>{c.emptyText}</p><Link className="trial-secondary" href={`${prefix}/contact`}>{c.contact}</Link></div> : <>
            <div className="trial-day-nav"><button type="button" aria-label={c.earlier} onClick={() => strip.current?.scrollBy({ left: ar ? 300 : -300, behavior: "smooth" })}>{ar ? <ChevronRight size={18} /> : <ChevronLeft size={18} />}</button><span>{format(daySlots[0]?.startAt, { month: "long", year: "numeric" })}</span><button type="button" aria-label={c.later} onClick={() => strip.current?.scrollBy({ left: ar ? -300 : 300, behavior: "smooth" })}>{ar ? <ChevronLeft size={18} /> : <ChevronRight size={18} />}</button></div>
            <div className="trial-days" ref={strip} role="group" aria-label={c.choose}>{groups.map(([key, list]) => <button type="button" key={key} aria-pressed={key === activeDay} disabled={step !== "details" && !rescheduling} onClick={() => { setDay(key); setSelectedId(null); }} className={key === activeDay ? "is-selected" : ""}><span>{format(list[0].startAt, { weekday: "short" })}</span><strong>{format(list[0].startAt, { day: "numeric" })}</strong><small>{format(list[0].startAt, { month: "short" })}</small><i aria-hidden="true" /><span className="trial-sr-only">{list.length} {c.available}</span></button>)}</div>
            <div className="trial-times" role="group" aria-label={c.chooseHint}>{["morning", "afternoon", "evening"].map((part) => {
              const list = daySlots.filter((s) => period(s.startAt, timezone) === part);
              return list.length ? <div className="trial-time-group" key={part}><h3>{c[part]}</h3><div>{list.map((s) => <button type="button" key={s.id} disabled={step !== "details" && !rescheduling} className={selected?.id === s.id ? "is-selected" : ""} aria-pressed={selected?.id === s.id} onClick={() => { setSelectedId(selected?.id === s.id ? null : s.id); setError(""); }}>{format(s.startAt, { hour: "numeric", minute: "2-digit" })}{selected?.id === s.id && <Check size={15} aria-hidden="true" />}</button>)}</div></div> : null;
            })}</div>
            <form onSubmit={submit} noValidate>
              {selected ? <>
                <div className="trial-selection" aria-live="polite"><CalendarDays size={20} /><div><strong>{format(selected.startAt, { weekday: "long", month: "short", day: "numeric" })} · {format(selected.startAt, { hour: "numeric", minute: "2-digit" })}</strong><span><Clock3 size={14} />{Math.round((new Date(selected.endAt) - new Date(selected.startAt)) / 60000)} {c.minutes} · {timezone}</span></div></div>
                {invite && !rescheduling && <p className="trial-invite-for"><UserRound size={17} aria-hidden="true" /><span>{c.inviteFor.replace("{name}", invite.name)} <bdi dir="ltr">{invite.phoneEnding}</bdi></span></p>}

                {!rescheduling && step === "code" && <fieldset disabled={isBusy} className="trial-fields trial-account-step">
                  <legend><Mail size={20} aria-hidden="true" />{c.codeTitle}</legend>
                  <p>{c.codeText.split("{email}")[0]}<bdi dir="ltr"><strong>{email.trim()}</strong></bdi>{c.codeText.split("{email}")[1]}</p>
                  <label htmlFor="trial-code">{c.code}</label>
                  <input ref={codeInput} id="trial-code" className="trial-code-input" name="code" value={code} onChange={(e) => { setCode(normalizeDigits(e.target.value).slice(0, 6)); setFieldError({}); }} inputMode="numeric" autoComplete="one-time-code" dir="ltr" maxLength={6} placeholder="••••••" aria-invalid={!!fieldError.code} aria-describedby={fieldError.code ? "trial-code-error" : "trial-code-hint"} />
                  {fieldError.code ? <span id="trial-code-error" className="trial-field-error">{fieldError.code}</span> : <small id="trial-code-hint">{c.spam}</small>}
                  <div className="trial-inline-actions"><button type="button" className="trial-text-button" onClick={resend}>{c.resend}</button><button type="button" className="trial-text-button" onClick={editEmail}>{c.changeEmail}</button></div>
                </fieldset>}

                {!rescheduling && step === "login" && <fieldset disabled={isBusy} className="trial-fields trial-account-step">
                  <legend>{c.loginTitle}</legend>
                  <p>{c.loginText.split("{email}")[0]}<bdi dir="ltr"><strong>{email.trim()}</strong></bdi>{c.loginText.split("{email}")[1]}</p>
                  <label htmlFor="trial-login">{c.loginPassword}</label>
                  <div className="trial-password"><input ref={loginInput} id="trial-login" type={showPassword ? "text" : "password"} name="password" autoComplete="current-password" dir="ltr" value={password} onChange={(e) => { setPassword(e.target.value); setFieldError({}); }} aria-invalid={!!fieldError.login} aria-describedby={fieldError.login ? "trial-login-error" : undefined} /><button type="button" onClick={() => setShowPassword(!showPassword)} aria-label={showPassword ? c.hide : c.show}>{showPassword ? <EyeOff size={18} /> : <Eye size={18} />}</button></div>
                  {fieldError.login && <span id="trial-login-error" className="trial-field-error">{fieldError.login}</span>}
                  <div className="trial-inline-actions"><Link className="trial-text-button" href={`${prefix}/forgot-password`} onClick={rememberLanguage}>{c.forgot}</Link><button type="button" className="trial-text-button" onClick={editEmail}>{c.changeEmail}</button></div>
                </fieldset>}

                {!rescheduling && step === "details" && (learner || staff) && <fieldset disabled={isBusy} className="trial-fields">
                  <legend>{c.details}</legend>
                  <p className="trial-signed-in"><UserRound size={17} aria-hidden="true" /><span>{c.signedInAs} <bdi dir="ltr"><strong>{user.email}</strong></bdi></span><button type="button" className="trial-text-button" onClick={signOut}>{c.notYou} {c.signOut}</button></p>
                  {learner && <p>{c.signedInHint}</p>}
                  {detailFields}
                </fieldset>}

                {needsAccount && step === "details" && <fieldset disabled={isBusy} className="trial-fields">
                  <legend>{c.details}</legend><p>{c.detailsHint}</p>
                  <div className="trial-google"><GoogleButton onSuccess={onGoogle} onError={() => setError(c.accountErrors.GOOGLE)} localeOverride={locale} label={c.google} text="continue_with" /></div>
                  <div className="trial-divider"><span>{c.orEmail}</span></div>
                  {detailFields}
                  <label htmlFor="trial-email">{c.email}</label><input id="trial-email" name="email" type="email" dir="ltr" autoComplete="email" inputMode="email" maxLength={200} value={email} onChange={(e) => setEmail(e.target.value)} aria-invalid={!!fieldError.email} aria-describedby={fieldError.email ? "trial-email-error" : undefined} />{fieldError.email && <span id="trial-email-error" className="trial-field-error">{fieldError.email}</span>}
                  <label htmlFor="trial-password">{c.password}</label>
                  <div className="trial-password"><input id="trial-password" name="new-password" type={showPassword ? "text" : "password"} dir="ltr" autoComplete="new-password" maxLength={200} value={password} onChange={(e) => setPassword(e.target.value)} aria-invalid={!!fieldError.password} aria-describedby={fieldError.password ? "trial-password-error" : "trial-password-hint"} /><button type="button" onClick={() => setShowPassword(!showPassword)} aria-label={showPassword ? c.hide : c.show}>{showPassword ? <EyeOff size={18} /> : <Eye size={18} />}</button></div>
                  {fieldError.password ? <span id="trial-password-error" className="trial-field-error">{fieldError.password}</span> : <small id="trial-password-hint">{c.passwordHint}</small>}
                  <div className="trial-honeypot" aria-hidden="true"><label>Website<input tabIndex={-1} autoComplete="off" value={website} onChange={(e) => setWebsite(e.target.value)} /></label></div>
                </fieldset>}

                <button className="trial-primary" disabled={isBusy} type="submit">{submitLabel}</button><p className="trial-privacy"><ShieldCheck size={15} /><span>{c.privacy} <Link href={`${prefix}/privacy`}>{c.privacyLink}</Link></span></p>
              </> : <p className="trial-select-hint"><Clock3 size={17} />{c.selectHint}</p>}
            </form>
          </>}
        </>}
      </section>
    </div>
  </div>;
}

// Codes typed on an Arabic keyboard arrive as ٠١٢…; the server wants 012….
function normalizeDigits(value) {
  return String(value).replace(/[٠-٩]/g, (d) => "٠١٢٣٤٥٦٧٨٩".indexOf(d)).replace(/[۰-۹]/g, (d) => "۰۱۲۳۴۵۶۷۸۹".indexOf(d)).replace(/\D/g, "");
}
