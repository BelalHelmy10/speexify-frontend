"use client";

// Plan B: the teacher's permanent Google Meet link. Used only when the
// Speexify classroom fails; the Switch to backup button in class sends it to
// the learners.
import { useEffect, useState } from "react";
import { CheckCircle2, ExternalLink, LifeBuoy, Loader2, Save } from "lucide-react";
import api from "@/lib/api";

const COPY = {
  en: {
    eyebrow: "Plan B",
    title: "Backup meeting link",
    description: "Your permanent Google Meet link. It's used only when the Speexify classroom fails, after you or your learner tap Continue on Google Meet. Set the meeting to Open in Google Meet, so nobody has to wait to be let in.",
    label: "Google Meet link",
    hint: "On meet.google.com choose New meeting, then Create a meeting for later, and paste the link here.",
    placeholder: "meet.google.com/abc-defg-hij",
    save: "Save link",
    saving: "Saving…",
    saved: "Link saved",
    test: "Test link",
    checked: (date) => `Checked by admin on ${date}`,
    notChecked: "Not checked by admin yet. An admin will open it once to make sure it works.",
    noLink: "You have no backup link yet. Add one before your next lesson.",
    loadError: "Could not load your backup link.",
    saveError: "Could not save your backup link.",
  },
  ar: {
    eyebrow: "الخطة البديلة",
    title: "رابط الاجتماع البديل",
    description: "رابط الاجتماع الدائم الخاص بك. يُستخدم فقط عندما تتعطّل صفحة الجلسة، بعد أن تضغط أنت أو المتعلّم زر الرابط البديل. اجعل الاجتماع مفتوحًا حتى لا ينتظر أحد الإذن بالدخول.",
    label: "رابط الاجتماع",
    hint: "من meet.google.com اختر «اجتماع جديد» ثم «إنشاء اجتماع لاحقًا»، والصق الرابط هنا.",
    placeholder: "meet.google.com/abc-defg-hij",
    save: "حفظ الرابط",
    saving: "جارٍ الحفظ…",
    saved: "تم حفظ الرابط",
    test: "تجربة الرابط",
    checked: (date) => `راجعه المسؤول في ${date}`,
    notChecked: "لم يراجعه المسؤول بعد. سيفتحه المسؤول مرة واحدة للتأكد من أنه يعمل.",
    noLink: "ليس لديك رابط بديل بعد. أضفه قبل جلستك القادمة.",
    loadError: "تعذّر تحميل الرابط البديل.",
    saveError: "تعذّر حفظ الرابط البديل.",
  },
};

export default function BackupMeetingCard({ locale = "en" }) {
  const copy = COPY[locale] || COPY.en;
  const [link, setLink] = useState(null);
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  useEffect(() => {
    let ignore = false;
    api.get("/me/backup-meeting")
      .then(({ data }) => { if (!ignore) { setLink(data); setValue(data?.url || ""); } })
      .catch(() => { if (!ignore) setError(copy.loadError); });
    return () => { ignore = true; };
  }, [copy.loadError]);

  async function save(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      const { data } = await api.put("/me/backup-meeting", { url: value });
      setLink(data);
      setValue(data?.url || "");
      setSuccess(copy.saved);
    } catch (err) {
      setError(err?.response?.data?.error || copy.saveError);
    } finally {
      setBusy(false);
    }
  }

  const checkedDate = link?.checkedAt
    ? new Intl.DateTimeFormat(locale === "ar" ? "ar-EG" : "en-GB", { dateStyle: "medium" }).format(new Date(link.checkedAt))
    : null;

  return (
    <section id="backup" className="settings-card">
      <div className="settings-card__header">
        <div className="settings-card__icon"><LifeBuoy size={21} /></div>
        <div>
          <p className="settings-card__eyebrow">{copy.eyebrow}</p>
          <h2>{copy.title}</h2>
          <p>{copy.description}</p>
        </div>
      </div>
      <form onSubmit={save} className="settings-form">
        <label className="settings-field">
          <span>{copy.label}</span>
          <small>{copy.hint}</small>
          <input
            dir="ltr"
            value={value}
            onChange={(event) => { setValue(event.target.value); setSuccess(""); }}
            placeholder={copy.placeholder}
            inputMode="url"
            autoComplete="off"
          />
        </label>
        {link ? (
          link.url ? (
            checkedDate ? (
              <div className="settings-status settings-status--success"><CheckCircle2 size={16} /><span>{copy.checked(checkedDate)}</span></div>
            ) : (
              <div className="settings-status settings-status--info"><span>{copy.notChecked}</span></div>
            )
          ) : (
            <div className="settings-status settings-status--error"><span>{copy.noLink}</span></div>
          )
        ) : null}
        <div className="settings-actions">
          <button type="submit" className="settings-btn settings-btn--primary" disabled={busy}>
            {busy ? <Loader2 size={16} className="settings-spin" /> : <Save size={16} />}
            {busy ? copy.saving : copy.save}
          </button>
          {link?.url ? (
            <a className="settings-btn settings-btn--ghost" href={link.url} target="_blank" rel="noopener noreferrer">
              <ExternalLink size={16} /> {copy.test}
            </a>
          ) : null}
          {success ? <div className="settings-status settings-status--success"><CheckCircle2 size={16} /><span>{success}</span></div> : null}
          {error ? <div className="settings-status settings-status--error" role="alert"><span>{error}</span></div> : null}
        </div>
      </form>
    </section>
  );
}
