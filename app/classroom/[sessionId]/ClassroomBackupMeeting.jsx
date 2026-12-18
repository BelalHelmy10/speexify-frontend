"use client";

// Plan B: when the Speexify classroom fails, the teacher moves the lesson to
// their own Google Meet link. The teacher gets a Switch to backup button and
// a dialog; learners get a banner with a big Join on Google Meet button.
// The server tells learners by notification, email and WhatsApp too, so this
// is only one of the ways they find out.
import { useCallback, useEffect, useRef, useState } from "react";
import { Check, Copy, ExternalLink, LifeBuoy, Loader2, RotateCcw, X } from "lucide-react";
import api from "@/lib/api";
import useFocusTrap from "@/hooks/useFocusTrap";
import { isPrivilegedSender } from "@/lib/classroomVideoModeration.mjs";
import { useClassroomLocale } from "./classroomText";

export const BACKUP_MEETING_EVENT = "BACKUP_MEETING";
const POLL_MS = 20_000;
const REASONS = ["microphone", "cant_join", "slow_internet", "other"];

const COPY = {
  en: {
    button: "Switch to backup",
    buttonActive: "On Google Meet",
    dialogTitle: "Move this lesson to Google Meet?",
    dialogIntro: "Use this when the classroom isn't working after a quick fix (refresh, allow the microphone, slow internet mode).",
    whatWentWrong: "What went wrong?",
    reasons: { microphone: "Microphone", cant_join: "Can't join", slow_internet: "Slow internet", other: "Other" },
    notePlaceholder: "Add a short note (optional)",
    noLink: "You haven't saved a backup link yet. Paste your Google Meet link:",
    linkPlaceholder: "meet.google.com/abc-defg-hij",
    cancel: "Cancel",
    confirm: "Switch and open Meet",
    switching: "Switching…",
    confirmHint: "Meet opens in a new tab for you, and this classroom call closes. You can still share this tab in Meet to show the lesson.",
    chooseReason: "Choose what went wrong first.",
    doneTitle: "Lesson moved to Google Meet",
    doneTold: (n) => `${n === 1 ? "Your learner was" : `All ${n} learners were`} told in the classroom, by notification and by email.`,
    doneWhatsApp: "They also got a WhatsApp message.",
    doneNoWhatsApp: "WhatsApp messages aren't set up yet. Copy the message below and send it to them yourself.",
    copy: "Copy message",
    copied: "Copied",
    openMeet: "Open Meet",
    backToClassroom: "Back to the classroom",
    close: "Done",
    details: "Message and options",
    stripTeacher: "This lesson is on Google Meet.",
    learnerTitle: "Your lesson moved to Google Meet",
    learnerText: (teacher) => (teacher ? `${teacher} is waiting for you there.` : "Your teacher is waiting for you there."),
    learnerJoin: "Join on Google Meet",
    learnerBack: "Your lesson is back in the Speexify classroom.",
    reload: "Reload the classroom",
    popupBlocked: "Your browser blocked the new tab. Use Open Meet.",
    failed: "Could not move the lesson. Try again.",
  },
  ar: {
    button: "الانتقال إلى البديل",
    buttonActive: "على الرابط البديل",
    dialogTitle: "نقل هذه الجلسة إلى الرابط البديل؟",
    dialogIntro: "استخدم هذا إذا لم تعمل الجلسة بعد محاولة سريعة (تحديث الصفحة، السماح بالميكروفون، وضع الإنترنت البطيء).",
    whatWentWrong: "ما المشكلة؟",
    reasons: { microphone: "الميكروفون", cant_join: "لا يستطيع الدخول", slow_internet: "إنترنت بطيء", other: "سبب آخر" },
    notePlaceholder: "أضف ملاحظة قصيرة (اختياري)",
    noLink: "لم تحفظ رابطًا بديلًا بعد. الصق رابط الاجتماع:",
    linkPlaceholder: "meet.google.com/abc-defg-hij",
    cancel: "إلغاء",
    confirm: "الانتقال وفتح الرابط البديل",
    switching: "جارٍ النقل…",
    confirmHint: "سيُفتح الرابط البديل في علامة تبويب جديدة، وتُغلق مكالمة الجلسة. يمكنك مشاركة هذه الصفحة في الاجتماع لعرض المواد.",
    chooseReason: "اختر المشكلة أولًا.",
    doneTitle: "انتقلت الجلسة إلى الرابط البديل",
    doneTold: (n) => (n === 1 ? "أُبلغ المتعلّم في صفحة الجلسة وبإشعار وبالبريد الإلكتروني." : `أُبلغ المتعلّمون (${n}) في صفحة الجلسة وبإشعار وبالبريد الإلكتروني.`),
    doneWhatsApp: "ووصلتهم أيضًا رسالة على واتساب.",
    doneNoWhatsApp: "رسائل واتساب غير مفعّلة بعد. انسخ الرسالة التالية وأرسلها لهم بنفسك.",
    copy: "نسخ الرسالة",
    copied: "تم النسخ",
    openMeet: "فتح الرابط البديل",
    backToClassroom: "العودة إلى صفحة الجلسة",
    close: "تم",
    details: "الرسالة والخيارات",
    stripTeacher: "هذه الجلسة الآن على الرابط البديل.",
    learnerTitle: "انتقلت جلستك إلى رابط بديل",
    // A coach's name is often in Latin letters, so the Arabic says «مدرّبك».
    learnerText: () => "مدرّبك في انتظارك هناك.",
    learnerJoin: "ادخل إلى الرابط البديل",
    learnerBack: "عادت جلستك إلى هنا.",
    reload: "إعادة تحميل الجلسة",
    popupBlocked: "منع المتصفح فتح علامة تبويب جديدة. اضغط «فتح الرابط البديل».",
    failed: "تعذّر نقل الجلسة. حاول مرة أخرى.",
  },
};

export function useBackupMeetingCopy() {
  const locale = useClassroomLocale();
  return COPY[locale] || COPY.en;
}

/**
 * Where the lesson's Plan B stands. Learners hear about a switch from the
 * teacher's classroom event straight away and, in case the live channel is
 * the thing that's broken, by checking every 20 seconds.
 */
export function useClassroomBackupMeeting({ sessionId, isTeacher, subscribe, send }) {
  const [state, setState] = useState(null);
  const sessionKey = String(sessionId || "");

  const refresh = useCallback(async () => {
    if (!sessionKey) return null;
    try {
      const { data } = await api.get(`/sessions/${sessionKey}/backup-meeting`);
      setState(data);
      return data;
    } catch {
      return null;
    }
  }, [sessionKey]);

  useEffect(() => {
    refresh();
    const timer = window.setInterval(() => {
      if (document.visibilityState !== "hidden" || !isTeacher) refresh();
    }, POLL_MS);
    return () => window.clearInterval(timer);
  }, [refresh, isTeacher]);

  useEffect(() => {
    if (typeof subscribe !== "function") return undefined;
    return subscribe((msg) => {
      if (msg?.type === BACKUP_MEETING_EVENT && isPrivilegedSender(msg)) refresh();
    });
  }, [subscribe, refresh]);

  const switchToBackup = useCallback(async ({ reason, note, url }) => {
    const { data } = await api.post(`/sessions/${sessionKey}/backup-meeting`, { reason, note, url });
    setState(data);
    send?.({ type: BACKUP_MEETING_EVENT });
    return data;
  }, [sessionKey, send]);

  const backToClassroom = useCallback(async () => {
    const { data } = await api.delete(`/sessions/${sessionKey}/backup-meeting`);
    setState(data);
    send?.({ type: BACKUP_MEETING_EVENT });
    return data;
  }, [sessionKey, send]);

  return { state, active: Boolean(state?.active), refresh, switchToBackup, backToClassroom };
}

/** The teacher's control-bar button. */
export function ClassroomBackupButton({ active, onClick }) {
  const copy = useBackupMeetingCopy();
  return (
    <button
      type="button"
      className={`cr-controls__btn cr-controls__btn--backup${active ? " cr-controls__btn--backup-active" : ""}`}
      onClick={onClick}
      title={active ? copy.buttonActive : copy.button}
      aria-label={active ? copy.buttonActive : copy.button}
    >
      <span className="cr-controls__btn-icon"><LifeBuoy size={16} /></span>
      {/* Icon only on tablets: with the label the teacher's bar ran off an
          upright iPad and pushed Chat out of reach. */}
      <span className="cr-controls__btn-label cr-controls__btn-label--collapsible">
        {active ? copy.buttonActive : copy.button}
      </span>
    </button>
  );
}

function CopyMessageButton({ message }) {
  const copy = useBackupMeetingCopy();
  const [copied, setCopied] = useState(false);
  if (!message) return null;
  return (
    <button
      type="button"
      className="cr-button cr-button--ghost"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(message);
          setCopied(true);
          window.setTimeout(() => setCopied(false), 2500);
        } catch { /* the text is shown, so it can still be selected */ }
      }}
    >
      {copied ? <Check size={16} /> : <Copy size={16} />} {copied ? copy.copied : copy.copy}
    </button>
  );
}

/** Opens Meet in a new tab; the tab is opened in the click itself so the
 * browser doesn't block it, then pointed at the link once it is known. */
function openPendingTab() {
  try {
    const tab = window.open("", "_blank");
    if (tab) tab.opener = null;
    return tab;
  } catch {
    return null;
  }
}

/** The teacher's dialog: choose the reason, switch, then share the message. */
export function ClassroomBackupDialog({ open, onClose, backup, onLeaveCall }) {
  const copy = useBackupMeetingCopy();
  const modalRef = useFocusTrap(open);
  const [reason, setReason] = useState("");
  const [note, setNote] = useState("");
  const [pasted, setPasted] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState(null);
  const [blocked, setBlocked] = useState(false);
  const { state } = backup;
  const needsLink = !state?.teacherLink && !state?.active;

  useEffect(() => {
    if (!open) { setError(""); setBusy(false); setBlocked(false); }
  }, [open]);

  if (!open) return null;
  const showDone = Boolean(result || state?.active);
  const message = state?.message;

  async function confirm() {
    if (!reason) { setError(copy.chooseReason); return; }
    setBusy(true);
    setError("");
    const tab = openPendingTab();
    try {
      const data = await backup.switchToBackup({ reason, note, url: needsLink ? pasted : undefined });
      setResult(data);
      if (tab && data.url) tab.location.href = data.url;
      else { tab?.close(); setBlocked(true); }
      Promise.resolve().then(() => onLeaveCall?.()).catch(() => {});
    } catch (err) {
      tab?.close();
      setError(err?.response?.data?.error || copy.failed);
    } finally {
      setBusy(false);
    }
  }

  async function goBack() {
    setBusy(true);
    try {
      await backup.backToClassroom();
      window.location.reload();
    } catch (err) {
      setError(err?.response?.data?.error || copy.failed);
      setBusy(false);
    }
  }

  const learners = result?.notified?.learners;
  const whatsappSent = (result?.notified?.whatsapp || 0) > 0;

  return (
    <div className="cr-modal-overlay" onClick={busy ? undefined : onClose}>
      <div
        ref={modalRef}
        className="cr-modal cr-modal--small cr-backup-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="cr-backup-title"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="cr-modal__header">
          <h2 id="cr-backup-title" className="cr-modal__title">
            <LifeBuoy size={18} />
            {showDone ? copy.doneTitle : copy.dialogTitle}
          </h2>
          <button type="button" className="cr-modal__close" onClick={onClose} aria-label={copy.close} disabled={busy}><X size={18} /></button>
        </div>

        {showDone ? (
          <div className="cr-modal__body">
            {learners != null ? (
              <p className="cr-backup-dialog__text">
                {copy.doneTold(learners)} {whatsappSent ? copy.doneWhatsApp : copy.doneNoWhatsApp}
              </p>
            ) : null}
            {blocked ? <p className="cr-backup-dialog__error" role="alert">{copy.popupBlocked}</p> : null}
            {message ? <pre className="cr-backup-dialog__message" dir="auto">{message}</pre> : null}
            {error ? <p className="cr-backup-dialog__error" role="alert">{error}</p> : null}
          </div>
        ) : (
          <div className="cr-modal__body">
            <p className="cr-backup-dialog__text">{copy.dialogIntro}</p>
            <p className="cr-backup-dialog__label" id="cr-backup-reason">{copy.whatWentWrong}</p>
            <div className="cr-backup-dialog__reasons" role="radiogroup" aria-labelledby="cr-backup-reason">
              {REASONS.map((key) => (
                <button
                  key={key}
                  type="button"
                  role="radio"
                  aria-checked={reason === key}
                  className={`cr-backup-dialog__reason${reason === key ? " is-selected" : ""}`}
                  onClick={() => { setReason(key); setError(""); }}
                >
                  {copy.reasons[key]}
                </button>
              ))}
            </div>
            <input
              className="cr-backup-dialog__input"
              value={note}
              maxLength={500}
              onChange={(event) => setNote(event.target.value)}
              placeholder={copy.notePlaceholder}
            />
            {needsLink ? (
              <>
                <p className="cr-backup-dialog__label">{copy.noLink}</p>
                <input
                  className="cr-backup-dialog__input"
                  dir="ltr"
                  value={pasted}
                  onChange={(event) => setPasted(event.target.value)}
                  placeholder={copy.linkPlaceholder}
                  inputMode="url"
                />
              </>
            ) : null}
            <p className="cr-backup-dialog__hint">{copy.confirmHint}</p>
            {error ? <p className="cr-backup-dialog__error" role="alert">{error}</p> : null}
          </div>
        )}

        <div className="cr-modal__footer cr-backup-dialog__footer">
          {showDone ? (
            <>
              <button type="button" className="cr-button cr-button--ghost" onClick={goBack} disabled={busy}>
                <RotateCcw size={16} /> {copy.backToClassroom}
              </button>
              <CopyMessageButton message={message} />
              {state?.url ? (
                <a className="cr-button cr-button--primary" href={state.url} target="_blank" rel="noopener noreferrer">
                  <ExternalLink size={16} /> {copy.openMeet}
                </a>
              ) : null}
            </>
          ) : (
            <>
              <button type="button" className="cr-button cr-button--ghost" onClick={onClose} disabled={busy}>{copy.cancel}</button>
              <button type="button" className="cr-button cr-button--primary" onClick={confirm} disabled={busy}>
                {busy ? <Loader2 size={16} className="cr-spin" /> : <ExternalLink size={16} />} {busy ? copy.switching : copy.confirm}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

/**
 * Learners: a banner that can't be missed, with one button. Joining Meet
 * hangs up the classroom call so nobody hears themselves twice. If the
 * teacher brings the lesson back, a reload puts them in the call again.
 */
export function ClassroomBackupBanner({ backup, isTeacher, onOpenDialog, onLeaveCall }) {
  const copy = useBackupMeetingCopy();
  const { state, active } = backup;
  const [leftForMeet, setLeftForMeet] = useState(false);
  const wasActive = useRef(false);
  const [cameBack, setCameBack] = useState(false);

  useEffect(() => {
    if (active) { wasActive.current = true; setCameBack(false); }
    else if (wasActive.current && leftForMeet) setCameBack(true);
  }, [active, leftForMeet]);

  if (isTeacher) {
    if (!active) return null;
    return (
      <div className="cr-backup-strip" role="status">
        <LifeBuoy size={16} aria-hidden="true" />
        <span>{copy.stripTeacher}</span>
        <a href={state.url} target="_blank" rel="noopener noreferrer">{copy.openMeet}</a>
        <button type="button" onClick={onOpenDialog}>{copy.details}</button>
      </div>
    );
  }

  if (cameBack) {
    return (
      <div className="cr-backup-strip" role="status">
        <span>{copy.learnerBack}</span>
        <button type="button" onClick={() => window.location.reload()}>{copy.reload}</button>
      </div>
    );
  }
  if (!active || !state?.url) return null;

  return (
    <div className="cr-backup-banner" role="alertdialog" aria-labelledby="cr-backup-banner-title">
      <div className="cr-backup-banner__card">
        <LifeBuoy size={28} aria-hidden="true" className="cr-backup-banner__icon" />
        <h2 id="cr-backup-banner-title">{copy.learnerTitle}</h2>
        <p>{copy.learnerText(state.teacherName)}</p>
        <a
          className="cr-backup-banner__join"
          href={state.url}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => {
            setLeftForMeet(true);
            Promise.resolve().then(() => onLeaveCall?.()).catch(() => {});
          }}
        >
          <ExternalLink size={18} aria-hidden="true" /> {copy.learnerJoin}
        </a>
        <small dir="ltr">{state.url.replace("https://", "")}</small>
      </div>
    </div>
  );
}
