"use client";

// Plan B: when the Speexify classroom fails, the lesson goes on in the
// teacher's own Google Meet. The teacher moves it with one tap (a running call
// asks once more, so a slip doesn't move a good lesson); what went wrong is
// asked afterwards. A learner whose call won't connect gets a button too:
// one-to-one it moves the lesson, in a group it tells the teacher. Learners
// see a full card with a big Join on Google Meet button. The server tells
// people by notification and email as well, so this is only one of the ways.
import { useCallback, useEffect, useRef, useState } from "react";
import { Check, Copy, ExternalLink, LifeBuoy, Loader2, RotateCcw, X } from "lucide-react";
import api from "@/lib/api";
import useFocusTrap from "@/hooks/useFocusTrap";
import { useNotificationStream } from "@/hooks/useNotificationStream";
import { BACKUP_NOTICE_TYPES } from "@/lib/backupAlert.mjs";
import useBackupMove from "@/components/backup/useBackupMove";
import { backupCopy, meetUrlAs } from "@/components/backup/backupCopy";
import { isPrivilegedSender } from "@/lib/classroomVideoModeration.mjs";
import { useClassroomLocale } from "./classroomText";

export const BACKUP_MEETING_EVENT = "BACKUP_MEETING";
const POLL_MS = 20_000;
const REASONS = ["microphone", "cant_join", "slow_internet", "other"];
// Short drops mostly mend themselves, so the learner's button waits a minute.
// The teacher, who has a lesson to keep going, sees theirs sooner.
export const LEARNER_TROUBLE_MS = 60_000;
export const TEACHER_TROUBLE_MS = 20_000;

const COPY = {
  en: {
    button: "Google Meet",
    buttonHint: "Classroom not working? Continue on Google Meet",
    buttonActive: "On Google Meet",
    dialogTitle: "Move this lesson to Google Meet?",
    dialogIntro: "Your learner is told straight away and can join with one tap.",
    whatWentWrong: "What went wrong? (optional)",
    reasonSaved: "Saved, thank you.",
    reasons: { microphone: "Microphone", cant_join: "Can't join", slow_internet: "Slow internet", other: "Other" },
    notePlaceholder: "Add a short note (optional)",
    cancel: "Cancel",
    confirmHint: "Meet opens in a new tab for you, and this classroom call closes. You can still share this tab in Meet to show the lesson.",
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
    stripWaiting: "Your learner is waiting for you on Google Meet.",
    troubleTeacher: "Can't connect? Your learner can join you on Google Meet.",
    troubleLearner: "Still can't connect?",
    // The non-breaking spaces keep the two-word names on one line.
    learnerTitle: "Your lesson moved to Google\u00a0Meet",
    learnerText: (teacher) => (teacher ? `${teacher} is waiting for you there.` : "Your teacher is waiting for you there."),
    learnerMovedText: (teacher) => (teacher ? `We've told ${teacher}. They'll join you there.` : "We've told your teacher. They'll join you there."),
    learnerJoin: "Join on Google Meet",
    learnerBack: "Your lesson is back in the Speexify classroom.",
    reload: "Reload the classroom",
    popupBlocked: "Your browser blocked the new tab. Use Open Meet.",
    failed: "Could not bring the lesson back. Try again.",
    // A lesson planned on Google Meet from the start.
    plannedTitle: "This lesson is on Google\u00a0Meet",
    plannedTeacher: "Your learner joins you there. If they ask to come in, let them in from Google Meet.",
    plannedTeacherMaterials: "Share this tab in Google Meet to show the lesson materials.",
    plannedLearner: "Join your coach there. If Google Meet asks you to wait, they will let you in.",
    plannedLearnerMaterials: "The lesson materials stay open here.",
    plannedReturn: "Use the Speexify call instead",
    plannedReturnHint: "If Google Meet has a problem, bring the lesson back here. Tell your learner to open the lesson again in Speexify.",
  },
  ar: {
    button: "الرابط البديل",
    buttonHint: "الجلسة لا تعمل؟ تابع على الرابط البديل",
    buttonActive: "على الرابط البديل",
    dialogTitle: "نقل هذه الجلسة إلى الرابط البديل؟",
    dialogIntro: "سنُبلغ المتعلّم فورًا، ويدخل بضغطة واحدة.",
    whatWentWrong: "ما المشكلة؟ (اختياري)",
    reasonSaved: "تم الحفظ، شكرًا لك.",
    reasons: { microphone: "الميكروفون", cant_join: "لا يستطيع الدخول", slow_internet: "إنترنت بطيء", other: "سبب آخر" },
    notePlaceholder: "أضف ملاحظة قصيرة (اختياري)",
    cancel: "إلغاء",
    confirmHint: "سيُفتح الرابط البديل في علامة تبويب جديدة، وتُغلق مكالمة الجلسة. يمكنك مشاركة هذه الصفحة في الاجتماع لعرض المواد.",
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
    stripWaiting: "المتعلّم ينتظرك على الرابط البديل.",
    troubleTeacher: "لا تستطيع الاتصال؟ يمكن للمتعلّم أن ينضم إليك على الرابط البديل.",
    troubleLearner: "ما زلت لا تستطيع الاتصال؟",
    learnerTitle: "انتقلت جلستك إلى رابط\u00a0بديل",
    // A coach's name is often in Latin letters, so the Arabic says «مدرّبك».
    learnerText: () => "مدرّبك في انتظارك هناك.",
    learnerMovedText: () => "أبلغنا مدرّبك، وسينضم إليك هناك.",
    learnerJoin: "ادخل إلى الرابط البديل",
    learnerBack: "عادت جلستك إلى هنا.",
    reload: "إعادة تحميل الجلسة",
    popupBlocked: "منع المتصفح فتح علامة تبويب جديدة. اضغط «فتح الرابط البديل».",
    failed: "تعذّرت إعادة الجلسة. حاول مرة أخرى.",
    plannedTitle: "مكالمة هذه الجلسة في تطبيق الاجتماعات",
    plannedTeacher: "ينضم إليك المتعلّم هناك. إذا طلب الدخول، فاسمح له من التطبيق.",
    plannedTeacherMaterials: "شارك هذه الصفحة هناك لعرض مواد الجلسة.",
    plannedLearner: "انضم إلى مدرّبك هناك. إذا طُلب منك الانتظار، فسيسمح لك بالدخول.",
    plannedLearnerMaterials: "تبقى مواد الجلسة مفتوحة هنا.",
    plannedReturn: "إجراء المكالمة هنا بدلًا من ذلك",
    plannedReturnHint: "إذا واجهت المكالمة مشكلة، فأعد الجلسة إلى هنا، واطلب من المتعلّم فتح الجلسة مرة أخرى.",
  },
};

export function useBackupMeetingCopy() {
  const locale = useClassroomLocale();
  return COPY[locale] || COPY.en;
}

/** The call itself works: talking, or in the room with nobody else there yet. */
export function isCallRunning(connectionState) {
  return connectionState === "connected" || connectionState === "waiting";
}

/**
 * True once the call has been down for `afterMs` in a row. Moving between
 * connecting, reconnecting and failed doesn't start the wait again. `paused`
 * is for a call that is down on purpose (open on another device, or moved).
 */
export function useCallTrouble(connectionState, { afterMs, paused = false }) {
  const down = !paused && !isCallRunning(connectionState);
  const [trouble, setTrouble] = useState(false);
  useEffect(() => {
    if (!down) { setTrouble(false); return undefined; }
    const timer = window.setTimeout(() => setTrouble(true), afterMs);
    return () => window.clearTimeout(timer);
  }, [down, afterMs]);
  return down && trouble;
}

/**
 * Where the lesson's Plan B stands. Learners hear about a switch from the
 * teacher's classroom event straight away, and both sides from their live
 * notifications; in case those are the thing that's broken, by checking every
 * 20 seconds.
 */
export function useClassroomBackupMeeting({ sessionId, isTeacher, subscribe, send, session = null }) {
  // A lesson planned on Google Meet says so itself, so its link is there from
  // the first moment and stays when a check fails.
  const [state, setState] = useState(() => (session?.onMeet && session.backupMeetingUrl
    ? { active: true, planned: true, url: session.backupMeetingUrl, joinAs: session.meetAccount || null }
    : null));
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

  useNotificationStream({
    enabled: Boolean(sessionKey),
    onEvent: (payload) => {
      const notice = payload?.kind === "created" ? payload.notification : null;
      if (BACKUP_NOTICE_TYPES.has(notice?.type) && String(notice.data?.sessionId) === sessionKey) refresh();
    },
  });

  // The lesson moved from this page. Only a teacher's word reaches the others
  // through the classroom; a learner's move reaches the teacher from the server.
  const moved = useCallback((data) => {
    setState(data);
    if (isTeacher) send?.({ type: BACKUP_MEETING_EVENT });
  }, [isTeacher, send]);

  const saveReason = useCallback(async ({ reason, note }) => {
    const { data } = await api.patch(`/sessions/${sessionKey}/backup-meeting`, { reason, note });
    setState(data);
  }, [sessionKey]);

  const backToClassroom = useCallback(async () => {
    const { data } = await api.delete(`/sessions/${sessionKey}/backup-meeting`);
    setState(data);
    send?.({ type: BACKUP_MEETING_EVENT });
    return data;
  }, [sessionKey, send]);

  return { state, active: Boolean(state?.active), planned: Boolean(state?.active && state?.planned), refresh, moved, saveReason, backToClassroom };
}

/** The teacher's control-bar button. */
export function ClassroomBackupButton({ active, planned = false, onClick }) {
  const copy = useBackupMeetingCopy();
  return (
    <button
      type="button"
      className={`cr-controls__btn cr-controls__btn--backup${active ? " cr-controls__btn--backup-active" : ""}`}
      onClick={onClick}
      title={planned ? copy.plannedReturn : active ? copy.buttonActive : copy.buttonHint}
      aria-label={planned ? copy.plannedReturn : active ? copy.buttonActive : copy.buttonHint}
    >
      <span className="cr-controls__btn-icon"><LifeBuoy size={16} /></span>
      {/* Icon only on tablets: with the label the teacher's bar ran off an
          upright iPad and pushed Chat out of reach. */}
      <span className="cr-controls__btn-label cr-controls__btn-label--collapsible">
        {planned ? copy.plannedReturn : active ? copy.buttonActive : copy.button}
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

/** Join on Google Meet; a coach goes in with the account they are invited with. */
function PlannedJoinLink({ backup, sessionId, className }) {
  const words = backupCopy(useClassroomLocale());
  const { url, joinAs } = backup.state;
  return (
    <a href={meetUrlAs(url, joinAs)} data-session-join={sessionId} className={className} target="_blank" rel="noopener noreferrer">
      <ExternalLink size={18} aria-hidden="true" /> {words.plannedJoin}
    </a>
  );
}

/**
 * In the call's place, when the lesson is planned on Google Meet: the way in,
 * and for the coach the way back to the Speexify call.
 */
export function ClassroomMeetPanel({ backup, isTeacher, sessionId, onReturn }) {
  const copy = useBackupMeetingCopy();
  const locale = useClassroomLocale();
  const words = backupCopy(locale);
  const { state } = backup;
  if (!state?.url) return null;
  return (
    <div className="cr-meet-panel" dir={locale === "ar" ? "rtl" : "ltr"}><div className="cr-meet-panel__inner">
      <h2>{copy.plannedTitle}</h2>
      <p>{isTeacher ? copy.plannedTeacher : copy.plannedLearner}</p>
      <PlannedJoinLink backup={backup} sessionId={sessionId} className="cr-meet-panel__join" />
      {state.joinAs ? <p className="cr-meet-panel__account">{words.joinAs} <bdi dir="ltr">{state.joinAs}</bdi></p> : null}
      <p className="cr-meet-panel__hint">{isTeacher ? copy.plannedTeacherMaterials : copy.plannedLearnerMaterials}</p>
      {isTeacher && onReturn ? <button type="button" className="cr-meet-panel__return" onClick={onReturn}>{copy.plannedReturn}</button> : null}
    </div></div>
  );
}

/** After the move: what went wrong, saved as soon as it is tapped. */
function BackupReason({ backup }) {
  const copy = useBackupMeetingCopy();
  const [reason, setReason] = useState(backup.state?.startedBy === "coach" ? backup.state?.reason || "" : "");
  const [note, setNote] = useState("");
  const [saved, setSaved] = useState(false);
  const save = (next) => {
    setSaved(false);
    backup.saveReason(next).then(() => setSaved(true)).catch(() => {});
  };
  return (
    <>
      <p className="cr-backup-dialog__label" id="cr-backup-reason">{copy.whatWentWrong}</p>
      <div className="cr-backup-dialog__reasons" role="radiogroup" aria-labelledby="cr-backup-reason">
        {REASONS.map((key) => (
          <button
            key={key}
            type="button"
            role="radio"
            aria-checked={reason === key}
            className={`cr-backup-dialog__reason${reason === key ? " is-selected" : ""}`}
            onClick={() => { setReason(key); save({ reason: key, note }); }}
          >
            {copy.reasons[key]}
          </button>
        ))}
      </div>
      {reason ? (
        <input
          className="cr-backup-dialog__input"
          value={note}
          maxLength={500}
          onChange={(event) => setNote(event.target.value)}
          onBlur={() => { if (note.trim()) save({ reason, note }); }}
          placeholder={copy.notePlaceholder}
          aria-label={copy.notePlaceholder}
        />
      ) : null}
      <p className="cr-backup-dialog__saved" role="status">{saved ? copy.reasonSaved : ""}</p>
    </>
  );
}

/**
 * The teacher's dialog. Before the move, for a call that is running or a
 * teacher with no saved link: one button. After it: open Meet, say what went
 * wrong, copy the message, or bring the lesson back.
 */
export function ClassroomBackupDialog({ open, onClose, backup, mover }) {
  const copy = useBackupMeetingCopy();
  const words = backupCopy(useClassroomLocale());
  const modalRef = useFocusTrap(open);
  const [pasted, setPasted] = useState("");
  const [goingBack, setGoingBack] = useState(false);
  const [error, setError] = useState("");
  const [told, setTold] = useState(null);
  const { state, active, planned } = backup;
  const needsLink = !active && (!state?.teacherLink || mover.status === "needs_link");
  const busy = mover.busy || goingBack;

  useEffect(() => {
    if (!open) { setError(""); setGoingBack(false); }
  }, [open]);
  // Who was told comes only with the move itself, not with later checks.
  useEffect(() => {
    if (state?.notified) setTold(state.notified);
  }, [state]);

  if (!open) return null;
  const message = state?.message;

  const confirm = () => mover.move({ url: needsLink ? pasted : undefined });

  async function goBack() {
    setGoingBack(true);
    try {
      await backup.backToClassroom();
      window.location.reload();
    } catch {
      setError(copy.failed);
      setGoingBack(false);
    }
  }

  const learners = told?.learners;
  const whatsappSent = (told?.whatsapp || 0) > 0;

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
            {planned ? copy.plannedTitle : active ? copy.doneTitle : copy.dialogTitle}
          </h2>
          <button type="button" className="cr-modal__close" onClick={onClose} aria-label={copy.close} disabled={busy}><X size={18} /></button>
        </div>

        {active ? (
          <div className="cr-modal__body">
            {mover.blocked ? <p className="cr-backup-dialog__error" role="alert">{copy.popupBlocked}</p> : null}
            {learners ? (
              <p className="cr-backup-dialog__text">
                {copy.doneTold(learners)} {whatsappSent ? copy.doneWhatsApp : copy.doneNoWhatsApp}
              </p>
            ) : null}
            {planned ? <p className="cr-backup-dialog__text">{copy.plannedReturnHint}</p> : <BackupReason backup={backup} />}
            {message ? <pre className="cr-backup-dialog__message" dir="auto">{message}</pre> : null}
            {error ? <p className="cr-backup-dialog__error" role="alert">{error}</p> : null}
          </div>
        ) : (
          <div className="cr-modal__body">
            <p className="cr-backup-dialog__text">{copy.dialogIntro}</p>
            {needsLink ? (
              <>
                <label className="cr-backup-dialog__label" htmlFor="cr-backup-link">{words.noLink}</label>
                <input
                  id="cr-backup-link"
                  className="cr-backup-dialog__input"
                  dir="ltr"
                  value={pasted}
                  onChange={(event) => setPasted(event.target.value)}
                  placeholder={words.linkPlaceholder}
                  inputMode="url"
                  autoComplete="off"
                />
                <p className="cr-backup-dialog__hint">{words.linkHow}</p>
              </>
            ) : null}
            <p className="cr-backup-dialog__hint">{copy.confirmHint}</p>
            {mover.error ? <p className="cr-backup-dialog__error" role="alert">{words[mover.error]}</p> : null}
          </div>
        )}

        <div className="cr-modal__footer cr-backup-dialog__footer">
          {active ? (
            <>
              <button type="button" className="cr-button cr-button--ghost" onClick={goBack} disabled={busy}>
                <RotateCcw size={16} /> {planned ? copy.plannedReturn : copy.backToClassroom}
              </button>
              <CopyMessageButton message={message} />
              {state?.url ? (
                <a className="cr-button cr-button--primary" href={meetUrlAs(state.url, state.joinAs) || state.url} target="_blank" rel="noopener noreferrer">
                  <ExternalLink size={16} /> {copy.openMeet}
                </a>
              ) : null}
            </>
          ) : (
            <>
              <button type="button" className="cr-button cr-button--ghost" onClick={onClose} disabled={busy}>{copy.cancel}</button>
              <button type="button" className="cr-button cr-button--primary" onClick={confirm} disabled={busy || (needsLink && !pasted.trim())}>
                {busy ? <Loader2 size={16} className="cr-spin" /> : <ExternalLink size={16} />} {busy ? words.moving : words.move}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

/**
 * The call has been down for a while: one button to go on in Google Meet,
 * above the video so it shows on every tab and never covers Retry.
 */
export function ClassroomBackupOffer({ backup, mover, isTeacher, onTeacherMove }) {
  const copy = useBackupMeetingCopy();
  const words = backupCopy(useClassroomLocale());
  const { state } = backup;
  // Until the server has answered once, there is nothing certain to offer.
  if (backup.active || !state) return null;
  const alone = isTeacher || Boolean(state.canMove);

  if (mover.status === "requested") {
    return <div className="cr-backup-strip" role="status"><LifeBuoy size={16} aria-hidden="true" /><span>{words.requested}</span></div>;
  }
  return (
    <div className="cr-backup-strip cr-backup-strip--offer" role="status">
      <span>{isTeacher ? copy.troubleTeacher : copy.troubleLearner}</span>
      <button
        type="button"
        className="cr-backup-strip__move"
        disabled={mover.busy}
        onClick={() => (isTeacher ? onTeacherMove() : mover.move({ opensMeet: alone }))}
      >
        {mover.busy ? <Loader2 size={16} className="cr-spin" aria-hidden="true" /> : alone ? <ExternalLink size={16} aria-hidden="true" /> : <LifeBuoy size={16} aria-hidden="true" />}
        {alone ? (mover.busy ? words.moving : words.move) : mover.busy ? words.asking : words.askCoach}
      </button>
      {mover.status === "failed" ? <span className="cr-backup-strip__error" role="alert">{words.failed}</span> : null}
    </div>
  );
}

/**
 * Learners: a banner that can't be missed, with one button. Joining Meet
 * hangs up the classroom call so nobody hears themselves twice. If the
 * teacher brings the lesson back, a reload puts them in the call again.
 */
export function ClassroomBackupBanner({ backup, isTeacher, sessionId, inClassroom = false, onOpenDialog, onLeaveCall }) {
  const copy = useBackupMeetingCopy();
  const { state, active, planned } = backup;
  const [leftForMeet, setLeftForMeet] = useState(false);
  const wasActive = useRef(false);
  const [cameBack, setCameBack] = useState(false);

  useEffect(() => {
    if (active) { wasActive.current = true; setCameBack(false); }
    else if (wasActive.current && leftForMeet) setCameBack(true);
  }, [active, leftForMeet]);

  // Planned on Google Meet: the classroom has the way in where the call would
  // be; before it (waiting room), the full card has it.
  if (planned && inClassroom) return null;
  if (planned && !isTeacher) {
    return (
      <div className="cr-backup-banner" role="dialog" aria-labelledby="cr-backup-banner-title">
        <div className="cr-backup-banner__card">
          <h2 id="cr-backup-banner-title">{copy.plannedTitle}</h2>
          <p>{copy.plannedLearner}</p>
          <PlannedJoinLink backup={backup} sessionId={sessionId} className="cr-backup-banner__join" />
        </div>
      </div>
    );
  }

  if (isTeacher) {
    if (!active) return null;
    return (
      <div className="cr-backup-strip" role="status">
        <LifeBuoy size={16} aria-hidden="true" />
        <span>{state.startedBy === "learner" ? copy.stripWaiting : copy.stripTeacher}</span>
        <a
          href={state.url}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => { Promise.resolve().then(() => onLeaveCall?.()).catch(() => {}); }}
        >
          {copy.openMeet}
        </a>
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
        <p>{state.startedBy === "learner" ? copy.learnerMovedText(state.teacherName) : copy.learnerText(state.teacherName)}</p>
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
