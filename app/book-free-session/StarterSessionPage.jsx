"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Check, CheckCircle2, Clock3, MessageCircle, ShieldCheck } from "lucide-react";
import api, { clearCsrfToken } from "@/lib/api";
import useAuth from "@/hooks/useAuth";
import { APP_ROUTES, routeHref } from "@/lib/routes";
import { getDictionary } from "@/app/i18n";
import "@/styles/free-session.scss";

const DAYS = [
  { value: "sunday", en: "Sunday", ar: "الأحد" },
  { value: "monday", en: "Monday", ar: "الاثنين" },
  { value: "tuesday", en: "Tuesday", ar: "الثلاثاء" },
  { value: "wednesday", en: "Wednesday", ar: "الأربعاء" },
  { value: "thursday", en: "Thursday", ar: "الخميس" },
  { value: "friday", en: "Friday", ar: "الجمعة" },
  { value: "saturday", en: "Saturday", ar: "السبت" },
];
const TIMES = [
  { value: "morning", en: "Morning", ar: "الصبح", hoursEn: "9 AM – 12 PM", hoursAr: "من 9 الصبح إلى 12 الضهر" },
  { value: "afternoon", en: "Afternoon", ar: "بعد الظهر", hoursEn: "12 PM – 5 PM", hoursAr: "من 12 الضهر إلى 5 العصر" },
  { value: "evening", en: "Evening", ar: "بالليل", hoursEn: "5 PM – 10 PM", hoursAr: "من 5 العصر إلى 10 بالليل" },
];

const GOAL_OPTIONS = [
  { value: "work", en: "Work & career", ar: "الشغل والتطور المهني" },
  { value: "travel", en: "Travel", ar: "السفر" },
  { value: "conversation", en: "Everyday conversation", ar: "المحادثات اليومية" },
  { value: "interviews", en: "Interviews", ar: "مقابلات العمل" },
  { value: "exams", en: "Exams", ar: "الامتحانات" },
  { value: "other", en: "Something else", ar: "هدف آخر" },
];

const COPY = {
  en: {
    eyebrow: "FREE LIVE SESSION",
    title: "Meet a coach",
    titleAccent: "for free.",
    intro: "Tell us your goal and when you're free. In the session, your coach will check your level and help you choose a pack.",
    time: "Takes about 2 minutes",
    noPayment: "No payment details",
    whatsapp: "We confirm the time on WhatsApp",
    formTitle: "Request your free session",
    formSubtitle: "We'll message you on WhatsApp to agree on a time.",
    step1: "About you",
    step2: "Your goal",
    step3: "Your availability",
    name: "Your name",
    namePlaceholder: "e.g. Ahmed Hassan",
    phone: "Mobile / WhatsApp number",
    phonePlaceholder: "+20 10 1234 5678",
    email: "Email address",

    emailPlaceholder: "you@example.com",
    goal: "What would you like to improve?",
    availabilityHint: "Egypt time",
    note: "What do you want to do in English?",
    notePlaceholder: "For example: speak in meetings, pass an interview, or talk to people when I travel",
    account: "Your Speexify account",
    accountNew: "Use your email to create an account and request your free session.",
    accountExisting: "This request will be linked to the account below.",
    signIn: "Already have an account? Sign in",
    emailInUse: "This email is already registered. Sign in to finish your request.",
    sendCode: "Email me a verification code",
    sendingCode: "Sending your code…",
    verifyTitle: "Verify your email",
    verifyBody: "Enter the 6-digit code we sent to {email}, then choose your password.",
    code: "Email verification code",
    password: "Create a password",
    passwordHint: "At least 8 characters, including an English letter and a number.",
    editDetails: "Edit your details",
    resend: "Resend code",
    resendWait: "Resend in {seconds}s",
    codeInvalid: "Enter the 6-digit code from your email.",
    codeExpired: "Your code expired or can no longer be used. Request a new one.",
    passwordInvalid: "Use at least 8 characters, including an English letter and a number.",
    emailInvalid: "Enter a valid email address for your account.",
    phoneInvalid: "Enter a valid WhatsApp number with 8 to 15 digits.",
    rateLimit: "Please wait before trying again.",
    accountSubmit: "Create account and request free session",
    submit: "Request my free session",
    accountCreated: "Account created · Request received",
    alreadyTitle: "You already have a free session request",
    alreadyBody: "Your existing request is linked to this account. You can follow up with us on WhatsApp if you need to change your availability.",
    dashboard: "Go to my account",
    policyPrefix: "Your information is handled according to our",
    privacyLink: "Privacy Policy",
    submitting: "Sending your request…",
    error: "Something went wrong. Please try again in a moment.",
    successEyebrow: "REQUEST RECEIVED",
    successTitle: "We've received your request.",
    successBody: "Thanks, {name}. We'll message you on WhatsApp to agree on a time.",
    successNote: "After the session, your coach will tell you your starting level and recommend a pack.",
    successStep1: "We agree on a time",
    successStep2: "You meet your coach for free",
    successStep3: "You choose your pack",
    planContext: "You chose {plan}. You don't have to decide now. Your coach can help after the free session.",
    free: "Free",
    step1Hint: "So we can contact you",
    step2Hint: "So your coach can prepare",
    step3Hint: "Choose everything that works for you",
    days: "Which days work for you?",
    anyDay: "Any day",
    times: "What time of day?",
    optional: "(optional)",
    missingName: "Enter your name.",
    missingGoal: "Choose what you'd like to improve.",
    missingDays: "Choose at least one day.",
    missingTimes: "Choose at least one time of day.",
    chooseGoal: "Choose one",
  },
  ar: {
    eyebrow: "جلسة مباشرة مجانية",
    title: "قابل مدرّب",
    titleAccent: "مجانًا.",
    intro: "قولنا هدفك والمواعيد اللي تناسبك. في الجلسة، المدرّب هيحدد مستواك ويساعدك تختار باقة.",
    time: "حوالي دقيقتين",
    noPayment: "من غير بيانات دفع",
    whatsapp: "هنأكد الميعاد على واتساب",
    formTitle: "اطلب جلستك المجانية",
    formSubtitle: "هنبعتلك على واتساب عشان نتفق على ميعاد.",
    step1: "بياناتك",
    step2: "هدفك",
    step3: "مواعيدك",
    name: "اسمك",
    namePlaceholder: "مثال: أحمد حسن",
    phone: "رقم الموبايل (واتساب)",
    phonePlaceholder: "+20 10 1234 5678",
    email: "البريد الإلكتروني",

    emailPlaceholder: "you@example.com",
    goal: "محتاج تطوّر الإنجليزي عشان إيه؟",
    availabilityHint: "بتوقيت مصر",
    note: "عايز تقدر تعمل إيه بالإنجليزي؟",
    notePlaceholder: "مثال: أتكلم في الاجتماعات، أنجح في مقابلة شغل، أو أتعامل مع الناس في السفر",
    account: "حسابك على Speexify",
    accountNew: "اكتب بريدك الإلكتروني عشان نعمل حسابك ونستلم طلبك.",
    accountExisting: "هنربط طلب الجلسة بالحساب اللي ظاهر هنا.",
    signIn: "عندك حساب بالفعل؟ سجّل دخول",
    emailInUse: "البريد الإلكتروني ده مسجّل بالفعل. سجّل دخولك عشان تكمّل الطلب.",
    sendCode: "ابعتلي رمز التأكيد بالبريد الإلكتروني",
    sendingCode: "بنبعت لك الرمز…",
    verifyTitle: "أكّد بريدك الإلكتروني",
    verifyBody: "اكتب الرمز المكوّن من 6 أرقام اللي بعتناه على {email}، وبعدها اختار كلمة مرور.",
    code: "رمز التأكيد",
    password: "اختار كلمة مرور",
    passwordHint: "8 خانات على الأقل، فيها حرف إنجليزي ورقم.",
    editDetails: "عدّل بياناتك",
    resend: "ابعت الرمز تاني",
    resendWait: "إعادة الإرسال بعد {seconds} ثانية",
    codeInvalid: "اكتب رمز التأكيد المكوّن من 6 أرقام اللي وصلك.",
    codeExpired: "الرمز انتهت صلاحيته أو مبقاش متاح. اطلب رمز جديد.",
    passwordInvalid: "اختار كلمة مرور من 8 خانات على الأقل، وفيها حرف إنجليزي ورقم.",
    emailInvalid: "اكتب بريد إلكتروني صحيح عشان نعمل حسابك.",
    phoneInvalid: "اكتب رقم واتساب صحيح من 8 إلى 15 رقم.",
    rateLimit: "استنى شوية قبل ما تجرّب تاني.",
    accountSubmit: "اعمل حساب واطلب جلستي المجانية",
    submit: "اطلب جلستي المجانية",
    accountCreated: "حسابك اتعمل وطلبك وصل",
    alreadyTitle: "عندك طلب جلسة مجانية بالفعل",
    alreadyBody: "طلبك موجود على الحساب ده. لو محتاج تعدّل مواعيدك، تقدر تتابع معانا على واتساب.",
    dashboard: "افتح حسابي",
    policyPrefix: "بنتعامل مع بياناتك حسب",
    privacyLink: "سياسة الخصوصية",
    submitting: "بنجهّز طلبك…",
    error: "حصلت مشكلة. جرّب تاني كمان شوية.",
    successEyebrow: "وصلنا طلبك",
    successTitle: "استلمنا طلبك.",
    successBody: "شكرًا يا {name}. هنبعتلك على واتساب عشان نتفق على ميعاد.",
    successNote: "بعد الجلسة، المدرّب هيقولك مستوى البداية ويرشحلك باقة.",
    successStep1: "بنتفق على الميعاد",
    successStep2: "بتقابل المدرّب مجانًا",
    successStep3: "بتختار باقتك",
    planContext: "إنت اخترت {plan}. مش لازم تقرر دلوقتي. المدرّب هيساعدك بعد الجلسة المجانية.",
    free: "مجانًا",
    step1Hint: "عشان نتواصل معاك",
    step2Hint: "عشان المدرّب يجهّز للجلسة",
    step3Hint: "اختار كل اللي يناسبك",
    days: "إيه الأيام اللي تناسبك؟",
    anyDay: "أي يوم",
    times: "إيه الوقت المناسب؟",
    optional: "(اختياري)",
    missingName: "اكتب اسمك.",
    missingGoal: "اختار عايز تطوّر إيه.",
    missingDays: "اختار يوم واحد على الأقل.",
    missingTimes: "اختار وقت واحد على الأقل.",
    chooseGoal: "اختار هدفك",
  },
};

function getLabel(option, locale) {
  return locale === "ar" ? option.ar : option.en;
}

const EMPTY_FORM = {
  name: null,
  phone: null,
  email: "",
  goal: "",
  preferredDays: [],
  preferredTimes: [],
  notes: "",
};
const SIGN_IN_DRAFT_KEY = "speexify-free-session-draft";
const CODE_COOLDOWN_SECONDS = 60;
const AUTH_TIMEOUT_MS = 45_000;

function localDigits(value) {
  return value.replace(/[٠-٩۰-۹]/g, (digit) => String(digit.charCodeAt(0) & 15));
}

function loadSignInDraft() {
  try {
    const stored = window.sessionStorage.getItem(SIGN_IN_DRAFT_KEY);
    window.sessionStorage.removeItem(SIGN_IN_DRAFT_KEY);
    if (!stored) return null;
    const { form, savedAt } = JSON.parse(stored);
    if (Date.now() - savedAt < 30 * 60_000) return form;
  } catch {
    // The learner can enter their details again if browser storage is unavailable.
  }
  return null;
}

export default function StarterSessionPage({ locale = "en" }) {
  const searchParams = useSearchParams();
  const { user, checking, refresh } = useAuth();
  const isArabic = locale === "ar";
  const copy = COPY[isArabic ? "ar" : "en"];
  const [verifyLead, verifyTail] = copy.verifyBody.split("{email}");
  const packageDict = useMemo(() => getDictionary(locale, "packages"), [locale]);
  const planId = useMemo(() => {
    const value = String(searchParams.get("plan") || "").trim();
    return /^[a-z0-9-]{1,40}$/i.test(value) ? value : "";
  }, [searchParams]);
  const selectedPlanLabel = planId
    ? packageDict[`plan_${planId}_title`] || ""
    : "";
  const [form, setForm] = useState(EMPTY_FORM);
  const [step, setStep] = useState("details");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState(null);
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [cooldown, setCooldown] = useState(0);
  const [sentTo, setSentTo] = useState("");
  const pendingRef = useRef(false);
  const formRef = useRef(null);
  const codeInputRef = useRef(null);
  const successHeadingRef = useRef(null);
  const name = form.name ?? user?.name ?? "";
  const phone = form.phone ?? user?.phone ?? "";
  const email = (user?.email ?? form.email).trim().toLowerCase();
  const resume = searchParams.get("resume") === "1";
  const bookHref = routeHref(APP_ROUTES.starterSession, locale);
  const loginHref = routeHref(APP_ROUTES.login, locale,
    `?next=${encodeURIComponent(`${bookHref}?resume=1${planId ? `&plan=${planId}` : ""}`)}`);

  useEffect(() => {
    if (!resume) return;
    const draft = loadSignInDraft();
    if (draft) setForm({ ...EMPTY_FORM, ...draft });
  }, [resume]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setTimeout(() => setCooldown(cooldown - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [cooldown]);

  useEffect(() => {
    if (step === "verify") codeInputRef.current?.focus();
  }, [step]);

  useEffect(() => {
    if (result) successHeadingRef.current?.focus();
  }, [result]);

  function saveSignInDraft() {
    try {
      window.sessionStorage.setItem(SIGN_IN_DRAFT_KEY, JSON.stringify({
        form: { ...form, name, phone },
        savedAt: Date.now(),
      }));
    } catch {
      // Signing in is still available when browser storage is blocked.
    }
  }

  const update = (key, value) => setForm((current) => ({ ...current, [key]: value }));

  const toggle = (key, value) => setForm((current) => ({
    ...current,
    [key]: current[key].includes(value)
      ? current[key].filter((item) => item !== value)
      : [...current[key], value],
  }));
  const allDays = form.preferredDays.length === DAYS.length;

  // Say exactly what is wrong and move to it.
  function showFieldError(message, field) {
    setError(message);
    formRef.current?.querySelector(`[name="${field}"]`)?.focus();
  }

  function reportError(err, operation) {
    const { status, data } = err?.response || {};
    if (status === 409) {
      setPassword("");
      setStep("details");
      setError(copy.emailInUse);
    } else if (data?.code === "INVALID_VERIFICATION_CODE") {
      setError(copy.codeInvalid);
    } else if (["VERIFICATION_EXPIRED", "VERIFICATION_ATTEMPTS_EXHAUSTED"].includes(data?.code)) {
      setError(copy.codeExpired);
    } else if (data?.code === "INVALID_PASSWORD") {
      setError(copy.passwordInvalid);
    } else if (status === 429) {
      setError(copy.rateLimit);
    } else if (status === 400 && operation === "send") {
      setError(copy.emailInvalid);
    } else {
      setError(copy.error);
    }
  }

  async function run(operation, work) {
    if (pendingRef.current) return;
    pendingRef.current = true;
    setBusy(true);
    setError("");
    try {
      await work();
    } catch (err) {
      reportError(err, operation);
    } finally {
      pendingRef.current = false;
      setBusy(false);
    }
  }

  function sendCode() {
    return run("send", async () => {
      await api.post("/auth/register/start", { email, locale }, { timeout: AUTH_TIMEOUT_MS });
      setSentTo(email);
      setCode("");
      setCooldown(CODE_COOLDOWN_SECONDS);
      setStep("verify");
      codeInputRef.current?.focus();
    });
  }

  async function submit(event) {
    event.preventDefault();
    if (pendingRef.current || (checking && !user)) return;

    const cleanPhone = localDigits(phone.trim());
    const phoneDigits = cleanPhone.replace(/\D/g, "");
    if (name.trim().length < 2) return showFieldError(copy.missingName, "name");
    if (phoneDigits.length < 8 || phoneDigits.length > 15 || cleanPhone.length > 40) {
      return showFieldError(copy.phoneInvalid, "phone");
    }
    if (!form.goal) return showFieldError(copy.missingGoal, "goal");
    if (!form.preferredDays.length) return showFieldError(copy.missingDays, "preferredDays");
    if (!form.preferredTimes.length) return showFieldError(copy.missingTimes, "preferredTimes");
    if (!user && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return showFieldError(copy.emailInvalid, "email");
    }

    if (!user && step === "details") {
      if (email === sentTo && cooldown > 0) {
        setError("");
        setStep("verify");
        return;
      }
      await sendCode();
      return;
    }

    if (!user && !/^\d{6}$/.test(code)) {
      setError(copy.codeInvalid);
      return;
    }
    if (!user && (password.length < 8 || !/[a-z]/i.test(password) || !/\d/.test(password))) {
      setError(copy.passwordInvalid);
      return;
    }

    const trial = {
      goal: form.goal,
      preferredDays: form.preferredDays,
      preferredTimes: form.preferredTimes,
      notes: [
        form.notes.trim(),
        selectedPlanLabel ? `Package viewed before booking: ${selectedPlanLabel} (${planId})` : "",
      ].filter(Boolean).join("\n\n"),
      locale,
    };

    await run("submit", async () => {
      const contact = { name: name.trim(), phone: cleanPhone };
      const { data } = user
        ? await api.post("/free-session-requests/account", { ...contact, ...trial })
        : await api.post("/auth/register/complete-trial", {
            ...contact, email, code, password, trial,
          }, { timeout: AUTH_TIMEOUT_MS });

      if (!data?.requestId || (!user && !data?.user?.id)) throw new Error("Incomplete trial submission");
      setPassword("");
      setCode("");
      setResult({ accountCreated: !user, alreadyRequested: data.alreadyRequested, name: name.trim() });
      if (!user) {
        clearCsrfToken();
        void refresh();
      }
    });
  }

  if (result) {
    return (
      <main className="starter-page starter-page--success" dir={isArabic ? "rtl" : "ltr"}>
        <section className="starter-success" aria-live="polite">
          <div className="starter-success__icon"><CheckCircle2 size={34} aria-hidden="true" /></div>
          <p className="starter-kicker">{result.accountCreated ? copy.accountCreated : copy.successEyebrow}</p>
          <h1 ref={successHeadingRef} tabIndex={-1}>{result.alreadyRequested ? copy.alreadyTitle : copy.successTitle}</h1>
          <p>{result.alreadyRequested ? copy.alreadyBody : copy.successBody.replace("{name}", result.name)}</p>
          {!result.alreadyRequested && (
            <>
              <div className="starter-success__note"><MessageCircle size={18} aria-hidden="true" />{copy.successNote}</div>
              <div className="starter-success__steps">
                {[copy.successStep1, copy.successStep2, copy.successStep3].map((item, index) => (
                  <div key={item}><span>{index + 1}</span><strong>{item}</strong></div>
                ))}
              </div>
            </>
          )}
          <Link className="starter-button starter-button--secondary" href={routeHref(APP_ROUTES.dashboard, locale)}>
            {copy.dashboard}
          </Link>
        </section>
      </main>
    );
  }

  return (
    <main className="starter-page" dir={isArabic ? "rtl" : "ltr"}>
      <div className="starter-orb starter-orb--one" aria-hidden="true" />
      <div className="starter-orb starter-orb--two" aria-hidden="true" />
      <div className="starter-layout">
        <section className="starter-intro">
          <p className="starter-kicker">{copy.eyebrow}</p>
          <h1>{copy.title}<br /><span>{copy.titleAccent}</span></h1>
          <p className="starter-intro__body">{copy.intro}</p>

          <div className="starter-promises">
            <div><Clock3 size={18} aria-hidden="true" /><span>{copy.time}</span></div>
            <div><ShieldCheck size={18} aria-hidden="true" /><span>{copy.noPayment}</span></div>
            <div><MessageCircle size={18} aria-hidden="true" /><span>{copy.whatsapp}</span></div>
          </div>

        </section>

        <section className="starter-card" aria-labelledby="starter-form-title">
          <div className="starter-card__heading">
            <div><h2 id="starter-form-title">{copy.formTitle}</h2><p>{copy.formSubtitle}</p></div>
            <span className="starter-free-pill">{copy.free}</span>
          </div>
          {selectedPlanLabel && (
            <p className="starter-plan-context">
              {copy.planContext.replace("{plan}", selectedPlanLabel)}
            </p>
          )}

          <form ref={formRef} onSubmit={submit} noValidate aria-busy={busy}>
            <fieldset className="starter-details" disabled={busy} hidden={step === "verify" && !user}>
              <div className="starter-form-section">
                <div className="starter-section-label"><span>1</span><div><strong>{copy.step1}</strong><small>{copy.step1Hint}</small></div></div>
                <div className="starter-fields starter-fields--two">
                  <label className="starter-field"><span>{copy.name} <em>*</em></span><input name="name" value={name} maxLength={120} onChange={(event) => update("name", event.target.value)} placeholder={copy.namePlaceholder} autoComplete="name" required /></label>
                  <label className="starter-field"><span>{copy.phone} <em>*</em></span><input name="phone" value={phone} maxLength={40} onChange={(event) => update("phone", event.target.value)} placeholder={copy.phonePlaceholder} autoComplete="tel" inputMode="tel" dir="ltr" required /></label>
                </div>
              </div>

              <div className="starter-form-section">
                <div className="starter-section-label"><span>2</span><div><strong>{copy.step2}</strong><small>{copy.step2Hint}</small></div></div>
                <fieldset className="starter-fieldset">
                  <legend>{copy.goal} <em>*</em></legend>
                  <div className="starter-goal-grid">
                    {GOAL_OPTIONS.map((option) => {
                      const selected = form.goal === option.value;
                      return (
                        <label className={`starter-choice starter-choice--goal ${selected ? "is-selected" : ""}`} key={option.value}>
                          <input type="radio" name="goal" value={option.value} checked={selected} onChange={() => update("goal", option.value)} />
                          <span>{getLabel(option, locale)}</span>
                          <Check size={16} aria-hidden="true" />
                        </label>
                      );
                    })}
                  </div>
                </fieldset>
                <label className="starter-field"><span>{copy.note} {copy.optional}</span><textarea rows="3" maxLength={selectedPlanLabel ? 1000 : 1200} value={form.notes} onChange={(event) => update("notes", event.target.value)} placeholder={copy.notePlaceholder} /></label>
              </div>

              <div className="starter-form-section">
                <div className="starter-section-label"><span>3</span><div><strong>{copy.step3}</strong><small>{copy.step3Hint}</small></div></div>
                <fieldset className="starter-fieldset">
                  <legend>{copy.days} <em>*</em></legend>
                  <div className="starter-day-grid">
                    {DAYS.map((day) => {
                      const selected = form.preferredDays.includes(day.value);
                      return (
                        <label className={`starter-choice ${selected ? "is-selected" : ""}`} key={day.value}>
                          <input type="checkbox" name="preferredDays" value={day.value} checked={selected} onChange={() => toggle("preferredDays", day.value)} />
                          <span>{getLabel(day, locale)}</span>
                          <Check size={16} aria-hidden="true" />
                        </label>
                      );
                    })}
                    <label className={`starter-choice ${allDays ? "is-selected" : ""}`}>
                      <input type="checkbox" checked={allDays} onChange={() => update("preferredDays", allDays ? [] : DAYS.map((day) => day.value))} />
                      <span>{copy.anyDay}</span>
                      <Check size={16} aria-hidden="true" />
                    </label>
                  </div>
                </fieldset>
                <fieldset className="starter-fieldset">
                  <legend>{copy.times} <em>*</em> <small>{copy.availabilityHint}</small></legend>
                  <div className="starter-time-grid">
                    {TIMES.map((time) => {
                      const selected = form.preferredTimes.includes(time.value);
                      return (
                        <label className={`starter-choice starter-choice--time ${selected ? "is-selected" : ""}`} key={time.value}>
                          <input type="checkbox" name="preferredTimes" value={time.value} checked={selected} onChange={() => toggle("preferredTimes", time.value)} />
                          <span>{getLabel(time, locale)}<small>{isArabic ? time.hoursAr : time.hoursEn}</small></span>
                          <Check size={16} aria-hidden="true" />
                        </label>
                      );
                    })}
                  </div>
                </fieldset>
              </div>

              <div className="starter-form-section">
                <div className="starter-section-label">
                  <span>4</span>
                  <div><strong>{copy.account}</strong><small>{user ? copy.accountExisting : copy.accountNew}</small></div>
                </div>
                <label className="starter-field">
                  <span>{copy.email} {!user && <em>*</em>}</span>
                  <input name="email" type="email" value={user ? email : form.email}
                    onChange={(event) => update("email", event.target.value)}
                    placeholder={copy.emailPlaceholder} autoComplete="email" dir="ltr"
                    maxLength={254} required readOnly={Boolean(user)} />
                </label>
                {!user && <Link className="starter-account-link" href={loginHref} onClick={saveSignInDraft}>{copy.signIn}</Link>}
              </div>
            </fieldset>

            {step === "verify" && !user && (
              <div className="starter-form-section">
                <div className="starter-section-label">
                  <span>4</span>
                  <div>
                    <strong>{copy.verifyTitle}</strong>
                    <small role="status">
                      {verifyLead}<bdi>{sentTo}</bdi>{verifyTail}
                    </small>
                  </div>
                </div>
                <label className="starter-field">
                  <span>{copy.code} <em>*</em></span>
                  <input ref={codeInputRef} name="code" value={code}
                    onChange={(event) => setCode(localDigits(event.target.value).replace(/\D/g, "").slice(0, 6))}
                    inputMode="numeric" autoComplete="one-time-code" dir="ltr" required />
                </label>
                <label className="starter-field">
                  <span>{copy.password} <em>*</em></span>
                  <input name="password" type="password" value={password}
                    onChange={(event) => setPassword(event.target.value)} autoComplete="new-password" dir="ltr"
                    aria-describedby="starter-password-hint" minLength={8} maxLength={200} required />
                  <small className="starter-account-hint" id="starter-password-hint">{copy.passwordHint}</small>
                </label>
                <div className="starter-account-actions">
                  <button className="starter-account-link" type="button" disabled={busy} onClick={() => {
                    setPassword("");
                    setCode("");
                    setError("");
                    setStep("details");
                  }}>{copy.editDetails}</button>
                  <button className="starter-account-link" type="button" disabled={busy || cooldown > 0} onClick={sendCode}>
                    {cooldown ? copy.resendWait.replace("{seconds}", cooldown) : copy.resend}
                  </button>
                </div>
              </div>
            )}

            {error && <p className="starter-form-error" role="alert">{error}</p>}
            <div className="starter-submit-row">
              <button className="starter-button" type="submit" disabled={busy || (checking && !user)}>
                {user || step === "verify"
                  ? (busy ? copy.submitting : user ? copy.submit : copy.accountSubmit)
                  : (busy ? copy.sendingCode : copy.sendCode)}
              </button>
              <p><ShieldCheck size={15} aria-hidden="true" /><span>{copy.policyPrefix}{" "}
                <Link href={routeHref(APP_ROUTES.privacy, locale)}>{copy.privacyLink}</Link>
              </span></p>
            </div>
          </form>
        </section>
      </div>
    </main>
  );
}
