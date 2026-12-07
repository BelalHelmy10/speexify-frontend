"use client";
import Brand from "./Brand";
import PrivateReturnLink from "./PrivateReturnLink";
import { api, ApiError, clearReturnFragment, practiceApiPath } from "@/lib/practiceClient";
import LanguageSwitch from "./LanguageSwitch";
import { copy, durationLabel, localizeMessage, numberLabel, pagePath, type Locale } from "./copy";
import { useCallback, useEffect, useRef, useState } from "react";
import { AudioLines, Check, CheckCheck, CircleHelp, Copy, Headphones, LockKeyhole, MessageCircle, Mic, Play, RefreshCw, Settings2, ShieldCheck, Square, Trash2, Video, X } from "lucide-react";
type Submission = {
    id: string;
    name: string;
    duration: number;
    created_at: number;
    feedback: string;
    reviewed_at: number | null;
};
type Details = {
    video_url: string;
    instructions: string;
};
type Draft = {
    blob: Blob;
    url: string;
    duration: number;
    id: string;
};
export default function PracticeRoom({ initialLocale = "en" }: {
    initialLocale?: Locale;
}) {
    const teacherMode = false;
    const [locale, setLocale] = useState<Locale>(initialLocale);
    const c = copy[locale];
    useEffect(() => {
        document.documentElement.lang = locale;
        document.documentElement.dir = locale === "ar" ? "rtl" : "ltr";
        document.title = locale === "ar" ? (teacherMode ? "سبيكسيفاي · مساحة المدرّب" : "سبيكسيفاي · تدريب النُطق") : "Speexify · Pronunciation practice";
    }, [locale, teacherMode]);
    const [ready, setReady] = useState(false);
    const [returnConflict, setReturnConflict] = useState("");
    const [returnFailed, setReturnFailed] = useState(false);
    const [openingReturn, setOpeningReturn] = useState(false);
    const [details, setDetails] = useState<Details>({ video_url: "", instructions: "" });
    const [rows, setRows] = useState<Submission[]>([]);
    const [total, setTotal] = useState(0);
    const [awaiting, setAwaiting] = useState(0);
    const [error, setError] = useState("");
    const [notice, setNotice] = useState("");
    const [name, setName] = useState("");
    const [recording, setRecording] = useState(false);
    const [requesting, setRequesting] = useState(false);
    const [elapsed, setElapsed] = useState(0);
    const [draft, setDraft] = useState<Draft | null>(null);
    const [saving, setSaving] = useState(false);
    const [refreshing, setRefreshing] = useState(false);
    const [filter, setFilter] = useState("all");
    const [search, setSearch] = useState("");
    const [showSettings, setShowSettings] = useState(false);
    const [showHelp, setShowHelp] = useState(false);
    const [copied, setCopied] = useState(false);
    const recorder = useRef<MediaRecorder | null>(null);
    const stream = useRef<MediaStream | null>(null);
    const started = useRef(0);
    const mounted = useRef(true);
    const draftUrl = useRef("");
    const nameInput = useRef<HTMLInputElement>(null);
    const listUrl = `/api/submissions${teacherMode ? "?view=teacher" : ""}`;
    const loadRows = useCallback(async (more = false) => {
        const url = `${listUrl}${listUrl.includes("?") ? "&" : "?"}offset=${more ? rows.length : 0}`;
        const result = await api<{
            submissions: Submission[];
            total: number;
            awaiting?: number;
        }>(url);
        setRows(previous => more ? [...previous, ...result.submissions] : result.submissions);
        setTotal(result.total || 0);
        setAwaiting(result.awaiting || 0);
        return result;
    }, [listUrl, rows.length]);
    useEffect(() => {
        mounted.current = true;
        try {
            setName(localStorage.getItem("practice_name") || "");
        }
        catch { }
        (async () => {
            try {
                const fragment = new URLSearchParams(location.hash.slice(1));
                const returnToken = teacherMode ? null : fragment.get("return");
                if (!teacherMode && fragment.has("return")) {
                    try {
                        await api("/api/return-link/restore", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token: returnToken }) });
                        clearReturnFragment();
                        setNotice("Your saved recordings are ready.");
                    }
                    catch (e) {
                        if (e instanceof ApiError && e.code === "return_conflict" && returnToken) {
                            setReturnConflict(returnToken);
                            return;
                        }
                        setReturnFailed(true);
                        throw e;
                    }
                }
                const result = await api<{
                    teacher: boolean;
                    settings: Details;
                }>("/api/bootstrap");
                if (teacherMode && !result.teacher) {
                    location.assign(pagePath(locale, true));
                    return;
                }
                if (!mounted.current)
                    return;
                setDetails(result.settings);
                const list = await loadRows();
                if (returnToken && list.submissions[0]) {
                    setName(list.submissions[0].name);
                    try {
                        localStorage.setItem("practice_name", list.submissions[0].name);
                    }
                    catch { }
                }
                setReady(true);
            }
            catch (e) {
                setError((e as Error).message);
            }
        })();
        return () => {
            mounted.current = false;
            if (recorder.current?.state === "recording") {
                recorder.current.onstop = null;
                recorder.current.stop();
            }
            stream.current?.getTracks().forEach(track => track.stop());
            if (draftUrl.current)
                URL.revokeObjectURL(draftUrl.current);
        };
        // Bootstrap once; refreshes retain the private browser session.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [teacherMode]);
    useEffect(() => {
        if (teacherMode)
            return;
        const openReturnLink = () => {
            if (new URLSearchParams(location.hash.slice(1)).has("return"))
                location.reload();
        };
        // Pasting another private link into an already-open page can be a same-document
        // navigation. Reload so recovery and the existing-recordings safeguard run.
        window.addEventListener("hashchange", openReturnLink);
        return () => window.removeEventListener("hashchange", openReturnLink);
    }, [teacherMode]);
    useEffect(() => {
        if (!recording)
            return;
        const timer = setInterval(() => {
            const value = Math.floor((performance.now() - started.current) / 1000);
            setElapsed(Math.min(value, 180));
            if (value >= 180 && recorder.current?.state === "recording")
                recorder.current.stop();
        }, 200);
        return () => clearInterval(timer);
    }, [recording]);
    useEffect(() => {
        if (!ready)
            return;
        const refresh = () => { if (document.visibilityState === "visible" && !recording && !saving && rows.length <= 50)
            loadRows().catch(() => { }); };
        const timer = setInterval(refresh, 30000);
        document.addEventListener("visibilitychange", refresh);
        return () => { clearInterval(timer); document.removeEventListener("visibilitychange", refresh); };
    }, [ready, recording, saving, loadRows, rows.length]);
    useEffect(() => {
        if (!recording && !draft)
            return;
        const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); };
        window.addEventListener("beforeunload", warn);
        return () => window.removeEventListener("beforeunload", warn);
    }, [recording, draft]);
    useEffect(() => {
        if (!notice)
            return;
        const timer = setTimeout(() => setNotice(""), 5000);
        return () => clearTimeout(timer);
    }, [notice]);
    useEffect(() => {
        if (!showHelp && !showSettings)
            return;
        const previous = document.activeElement as HTMLElement | null;
        const modal = document.querySelector<HTMLElement>(".pr-modal");
        const controls = () => Array.from(modal?.querySelectorAll<HTMLElement>('button:not(:disabled), a[href], input, textarea') || []);
        controls()[0]?.focus();
        const keydown = (event: KeyboardEvent) => {
            if (event.key === "Escape") {
                setShowHelp(false);
                setShowSettings(false);
            }
            if (event.key !== "Tab")
                return;
            const items = controls();
            if (event.shiftKey && document.activeElement === items[0]) {
                event.preventDefault();
                items.at(-1)?.focus();
            }
            else if (!event.shiftKey && document.activeElement === items.at(-1)) {
                event.preventDefault();
                items[0]?.focus();
            }
        };
        document.addEventListener("keydown", keydown);
        return () => { document.removeEventListener("keydown", keydown); previous?.focus(); };
    }, [showHelp, showSettings]);
    async function startRecording() {
        setError("");
        setNotice("");
        if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
            setError("Recording is not supported in this browser. Open this link in Safari or Chrome. If you came from a social app, choose Open in browser.");
            return;
        }
        setRequesting(true);
        try {
            const audioStream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true }, video: false });
            if (!mounted.current) {
                audioStream.getTracks().forEach(track => track.stop());
                return;
            }
            stream.current = audioStream;
            const mimeType = ["audio/webm;codecs=opus", "audio/mp4", "audio/ogg;codecs=opus", "audio/webm"].find(type => MediaRecorder.isTypeSupported(type));
            const media = new MediaRecorder(audioStream, mimeType ? { mimeType, audioBitsPerSecond: 96000 } : undefined);
            recorder.current = media;
            const chunks: BlobPart[] = [];
            media.ondataavailable = event => { if (event.data.size)
                chunks.push(event.data); };
            media.onstop = () => {
                audioStream.getTracks().forEach(track => track.stop());
                if (!mounted.current)
                    return;
                setRecording(false);
                const duration = Math.min(180, (performance.now() - started.current) / 1000);
                const blob = new Blob(chunks, { type: media.mimeType || mimeType || "audio/webm" });
                if (duration < 1 || blob.size < 100) {
                    setError("That was a little short. Record for at least one second and try again.");
                    return;
                }
                if (blob.size > 3 * 1024 * 1024) {
                    setError("That take is too large. Try a shorter recording.");
                    return;
                }
                if (draftUrl.current)
                    URL.revokeObjectURL(draftUrl.current);
                const url = URL.createObjectURL(blob);
                draftUrl.current = url;
                setDraft({ blob, url, duration: Math.max(1, Math.round(duration)), id: crypto.randomUUID() });
                setElapsed(Math.round(duration));
            };
            media.onerror = () => { audioStream.getTracks().forEach(track => track.stop()); setRecording(false); setError("The microphone stopped unexpectedly. Please record again."); };
            started.current = performance.now();
            setElapsed(0);
            setDraft(null);
            media.start(1000);
            setRecording(true);
        }
        catch (e) {
            stream.current?.getTracks().forEach(track => track.stop());
            const code = (e as DOMException).name;
            setError(code === "NotAllowedError" ? "Microphone access is blocked. Allow microphone access in your browser settings, then try again. If you’re inside a social app, open the link in Safari or Chrome." : code === "NotFoundError" ? "No microphone was found. Connect a microphone and try again." : "Your microphone could not start. Check that another app isn’t using it, then try again.");
        }
        finally {
            setRequesting(false);
        }
    }
    function discard() {
        if (draftUrl.current)
            URL.revokeObjectURL(draftUrl.current);
        draftUrl.current = "";
        setDraft(null);
        setElapsed(0);
        setError("");
    }
    async function submit() {
        if (!draft)
            return;
        if (!name.trim()) {
            nameInput.current?.focus();
            setError("Add your name so your coach knows who’s speaking.");
            return;
        }
        setSaving(true);
        setError("");
        try {
            const form = new FormData();
            form.append("name", name.trim());
            form.append("duration", String(draft.duration));
            form.append("id", draft.id);
            form.append("audio", draft.blob, draft.blob.type.includes("mp4") ? "practice.m4a" : draft.blob.type.includes("ogg") ? "practice.ogg" : "practice.webm");
            await api("/api/submissions", { method: "POST", body: form });
            try {
                localStorage.setItem("practice_name", name.trim());
            }
            catch { }
            discard();
            setNotice("Sent! Your coach can now listen and leave feedback.");
            await loadRows();
        }
        catch (e) {
            setError((e as Error).message);
        }
        finally {
            setSaving(false);
        }
    }
    async function refresh() {
        setRefreshing(true);
        setError("");
        try {
            await loadRows();
            setReady(true);
        }
        catch (e) {
            setError((e as Error).message);
        }
        finally {
            setRefreshing(false);
        }
    }
    async function copyLink() {
        try {
            await navigator.clipboard.writeText(`${location.origin}${pagePath(locale)}`);
            setCopied(true);
            setTimeout(() => setCopied(false), 2500);
        }
        catch {
            setError("Copy the practice page address from your browser to share it.");
        }
    }
    async function openLinkedRecordings() {
        setOpeningReturn(true);
        setError("");
        try {
            await api("/api/return-link/restore", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token: returnConflict, replace: true }) });
            clearReturnFragment();
            try {
                localStorage.removeItem("practice_name");
            }
            catch { }
            location.reload();
        }
        catch (e) {
            setError((e as Error).message);
            setOpeningReturn(false);
        }
    }
    function backToPractice() { clearReturnFragment(); location.reload(); }
    const visibleRows = rows.filter(row => (!search || row.name.toLowerCase().includes(search.toLowerCase())) && (filter === "all" || (filter === "awaiting" ? !row.reviewed_at : row.reviewed_at)));
    return <div className="pr-site-shell" lang={locale} dir={locale === "ar" ? "rtl" : "ltr"}>
    <header className="pr-site-header"><Brand locale={locale}/><div className="pr-header-right">
      {teacherMode ? <><span className="pr-teacher-label"><Headphones size={16}/>{c.coachSpace}</span><button className="pr-plain-button pr-share-button" aria-label={copied ? c.copied : c.share} onClick={copyLink}>{copied ? <Check size={16}/> : <Copy size={16}/>}<span className="pr-share-text">{copied ? c.copied : c.share}</span></button></> : <><span className="pr-header-label">{c.tagline}</span><button className="pr-icon-button" aria-label={c.help} onClick={() => setShowHelp(true)}><CircleHelp size={20}/></button></>}
      <LanguageSwitch locale={locale} coach={teacherMode} onChange={setLocale}/>
    </div></header>
    <div className={teacherMode ? "pr-main pr-teacher-main" : "pr-main"}>
      {returnConflict ? <section className="pr-return-conflict"><h1>{c.returnConflictTitle}</h1><p>{c.returnConflictHint}</p><PrivateReturnLink locale={locale}/>{error && <p className="pr-error" role="alert">{localizeMessage(error, locale)}</p>}<div className="pr-return-conflict-actions"><button className="pr-primary" disabled={openingReturn} onClick={openLinkedRecordings}>{openingReturn ? c.returnOpening : c.openLinked}</button><button className="pr-secondary" disabled={openingReturn} onClick={backToPractice}>{c.stayHere}</button></div></section> : <>
      {teacherMode ? <>
        <section className="pr-teacher-heading"><div><p className="pr-eyebrow">{c.coachEyebrow}</p><h1>{c.coachTitle}<br /><em>{c.coachAccent}</em></h1><p className="pr-intro">{c.coachIntro}</p></div><button className="pr-secondary" onClick={() => setShowSettings(true)}><Settings2 size={17}/>{c.details}</button></section>
        <section className="pr-stats" aria-label={c.stats}><div><span>{numberLabel(total, locale)}</span><p>{c.total}</p></div><div><span>{numberLabel(awaiting, locale)}</span><p>{c.awaiting}</p></div><div><span>{numberLabel(total - awaiting, locale)}</span><p>{c.reviewed}</p></div></section>
      </> : <>
        <section className="pr-hero"><p className="pr-eyebrow">{c.eyebrow}</p><h1>{c.title}<br /><em>{c.accent}</em></h1><p className="pr-intro">{c.intro}<br className="pr-mobile-break"/> {c.introNext}</p></section>
        {(details.video_url || details.instructions) && <section className="pr-practice-note">{details.video_url && <a href={details.video_url} target="_blank" rel="noopener noreferrer" className="pr-video-link"><span className="pr-video-icon"><Play size={19} fill="currentColor"/></span><span><strong>{c.video}</strong><small>{c.videoHint}</small></span><Video size={20}/></a>}{details.instructions && <p className="pr-instructions" dir="auto">{details.instructions}</p>}</section>}
        <section className={`pr-recorder-card ${recording ? "is-recording" : ""}`} aria-label={c.recorder}>
          <div className="pr-recorder-topline"><span><span className={`pr-record-dot ${recording ? "pr-active" : ""}`}/>{recording ? c.recording : draft ? c.take : c.ready}</span><span>{c.limit}</span></div>
          <div className="pr-recording-stage"><div className={`pr-sound-wave ${recording ? "pr-moving" : ""}`} aria-hidden="true">{Array.from({ length: 35 }, (_, i) => <span key={i} style={{ "--bar-height": `${10 + (Math.sin(i * 1.4) + 1) * 10 + (i > 10 && i < 24 ? 16 : 0)}px`, "--delay": `${(i % 7) * -.14}s` } as React.CSSProperties}/>)}</div><span className="pr-timer" dir="ltr">{durationLabel(elapsed, locale)}</span>
          {!draft && <button className={`pr-record-button ${recording ? "pr-stop-button" : ""}`} onClick={() => recording ? recorder.current?.stop() : startRecording()} disabled={!ready || requesting} aria-label={recording ? c.stop : requesting ? c.waitingMic : c.start}>{recording ? <Square size={28} fill="currentColor"/> : <Mic size={32} strokeWidth={1.7}/>}</button>}
          <p className="pr-record-prompt" aria-live="polite">{draft ? c.draftPrompt : recording ? c.recordingPrompt : requesting ? c.requestingPrompt : c.idlePrompt}</p>
          {!draft && !recording && <p className="pr-microphone-note">{c.courage}</p>}
          </div>
          {draft && <div className="pr-draft-panel"><audio controls src={draft.url} aria-label={c.preview}/><label htmlFor="learner-name">{c.name}</label><input ref={nameInput} id="learner-name" dir="auto" autoComplete="name" maxLength={80} placeholder={c.nameHint} value={name} onChange={event => setName(event.target.value)} disabled={saving}/><div className="pr-draft-actions"><button className="pr-secondary" onClick={discard} disabled={saving}><RefreshCw size={16}/>{c.retry}</button><button className="pr-primary" onClick={submit} disabled={saving}>{saving ? c.sending : c.send}</button></div></div>}
          <div className="pr-privacy-strip"><LockKeyhole size={14}/><span>{c.privacy}</span></div>
        </section>
      </>}
      {error && <div role="alert" className="pr-error pr-message">{localizeMessage(error, locale)}{!ready && <button className="pr-text-button" onClick={returnFailed ? backToPractice : () => location.reload()}>{returnFailed ? c.back : c.retry}</button>}</div>}
      {notice && <div role="status" className="pr-success pr-message"><CheckCheck size={18}/>{localizeMessage(notice, locale)}</div>}
      {!teacherMode && ready && total > 0 && <PrivateReturnLink locale={locale}/>}
      <section className="pr-submissions" aria-label={teacherMode ? c.allSubmissions : c.yourRecordings}>
        <div className="pr-section-heading"><div><h2>{teacherMode ? c.listeningList : c.yourRecordings}{total > 0 && <span className="pr-count">{numberLabel(total, locale)}</span>}</h2><p>{teacherMode ? c.privateComments : c.recordingsHint}</p></div><button className={`pr-icon-button ${refreshing ? "pr-spinning" : ""}`} onClick={refresh} disabled={refreshing || !ready} aria-label={c.refresh}><RefreshCw size={18}/></button></div>
        {teacherMode && <div className="pr-list-tools"><div className="pr-filter-tabs" aria-label={c.filter}>{[["all", c.all], ["awaiting", c.awaiting], ["reviewed", c.reviewedFilter]].map(([key, label]) => <button key={key} className={filter === key ? "pr-selected" : ""} aria-pressed={filter === key} onClick={() => setFilter(key)}>{label}</button>)}</div><input aria-label={c.search} placeholder={c.find} value={search} onChange={e => setSearch(e.target.value)}/></div>}
        {!ready && !error ? <div className="pr-empty-state"><AudioLines size={28}/><h3>{c.loading}</h3></div> : visibleRows.length ? <div className="pr-recording-list">{visibleRows.map(row => <Recording key={row.id} row={row} locale={locale} teacherMode={teacherMode} onChange={loadRows} onError={setError}/>)}</div> : <div className="pr-empty-state"><span className="pr-empty-icon">{teacherMode ? <Headphones size={25}/> : <AudioLines size={26}/>}</span><h3>{search || filter !== "all" ? c.noMatches : teacherMode ? c.firstCoach : c.first}</h3><p>{search || filter !== "all" ? c.noMatchesHint : teacherMode ? c.emptyCoachHint : c.emptyHint}</p>{teacherMode && !total && <button className="pr-text-button" onClick={copyLink}>{copied ? c.linkCopied : c.copy}</button>}</div>}
        {rows.length < total && <button className="pr-secondary pr-load-more" onClick={() => loadRows(true).catch(e => setError(e.message))}>{c.more}</button>}
        {!teacherMode && <p className="pr-browser-note"><ShieldCheck size={14}/>{c.browserNote}</p>}
      </section>
      </>}
      <footer className="pr-footer"><span>{c.tagline}</span><a href={pagePath(locale, !teacherMode)}>{teacherMode ? c.learnerView : c.coachSpace}</a></footer>
    </div>
    {showHelp && <div className="pr-modal-backdrop" onClick={() => setShowHelp(false)}><section className="pr-modal" role="dialog" aria-modal="true" aria-labelledby="help-title" onClick={e => e.stopPropagation()}><button className="pr-icon-button pr-modal-close" aria-label={c.closeHelp} onClick={() => setShowHelp(false)}><X size={20}/></button><span className="pr-eyebrow">{c.helpEyebrow}</span><h2 id="help-title">{c.helpTitle}</h2><p>{c.helpSteps}</p><p>{c.helpFeedback}</p><p>{c.helpBrowser}</p><button className="pr-primary" onClick={() => setShowHelp(false)}>{c.gotIt}</button></section></div>}
    {showSettings && <Settings locale={locale} details={details} close={() => setShowSettings(false)} onSave={value => { setDetails(value); setShowSettings(false); setNotice("Practice details saved."); }}/>}
  </div>;
}
function Recording({ row, locale, teacherMode, onChange, onError }: {
    row: Submission;
    locale: Locale;
    teacherMode: boolean;
    onChange: () => Promise<unknown>;
    onError: (error: string) => void;
}) {
    const c = copy[locale];
    const [feedback, setFeedback] = useState(row.feedback);
    const [busy, setBusy] = useState(false);
    const [saved, setSaved] = useState(false);
    const [removing, setRemoving] = useState(false);
    useEffect(() => { setFeedback(previous => previous === row.feedback ? previous : row.feedback); }, [row.feedback]);
    async function save() {
        setBusy(true);
        setSaved(false);
        try {
            await api(`/api/submissions/${row.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ feedback }) });
            setSaved(true);
            await onChange();
        }
        catch (e) {
            onError((e as Error).message);
        }
        finally {
            setBusy(false);
        }
    }
    async function remove() {
        setBusy(true);
        try {
            await api(`/api/submissions/${row.id}`, { method: "DELETE" });
            await onChange();
        }
        catch (e) {
            onError((e as Error).message);
            setBusy(false);
        }
    }
    const dateLocale = locale === "ar" ? "ar-EG" : undefined;
    return <article className="pr-submission-card"><div className="pr-submission-header"><div className="pr-avatar" aria-hidden="true">{row.name.slice(0, 1).toUpperCase()}</div><div className="pr-submission-person"><h3><bdi>{row.name}</bdi></h3><p><time dateTime={new Date(row.created_at).toISOString()}><bdi>{new Date(row.created_at).toLocaleDateString(dateLocale, { month: "short", day: "numeric" })} · {new Date(row.created_at).toLocaleTimeString(dateLocale, { hour: "2-digit", minute: "2-digit" })}</bdi></time> <span>· <bdi dir="ltr">{durationLabel(row.duration, locale)}</bdi></span></p></div><span className={`pr-badge ${row.reviewed_at ? "pr-reviewed" : ""}`}>{row.reviewed_at ? <><Check size={13}/>{c.reviewed}</> : c.awaiting}</span></div><audio controls preload="none" src={practiceApiPath(`/api/submissions/${row.id}/audio`)} aria-label={c.recordingBy.replace("{name}", row.name)} onError={() => onError("This recording could not be played. Try refreshing the page.")}/>
    {teacherMode ? <div className="pr-feedback-editor"><label htmlFor={`feedback-${row.id}`}><MessageCircle size={16}/>{c.feedback}</label><textarea id={`feedback-${row.id}`} dir="auto" maxLength={5000} rows={3} placeholder={c.feedbackHint} value={feedback} onChange={e => { setFeedback(e.target.value); setSaved(false); }}/><div className="pr-feedback-actions"><span aria-live="polite">{saved ? c.feedbackSaved : c.commentPrivacy}</span><button className="pr-primary pr-small" disabled={busy || feedback === row.feedback} onClick={save}>{busy ? c.saving : c.saveFeedback}</button></div></div> : row.feedback ? <div className="pr-feedback-note"><span><MessageCircle size={15}/>{c.coachNote}</span><p dir="auto">{row.feedback}</p></div> : <div className="pr-awaiting-note"><MessageCircle size={15}/><p>{c.awaitingNote}</p></div>}
    {!removing ? <button className="pr-remove-button" onClick={() => setRemoving(true)}><Trash2 size={13}/>{c.remove}</button> : <div className="pr-remove-confirm"><span>{c.removePrompt}</span><button className="pr-text-button" onClick={() => setRemoving(false)} disabled={busy}>{c.keep}</button><button className="pr-danger-button" disabled={busy} onClick={remove}>{busy ? c.removing : c.removeConfirm}</button></div>}
  </article>;
}
function Settings({ details, locale, close, onSave }: {
    details: Details;
    locale: Locale;
    close: () => void;
    onSave: (value: Details) => void;
}) {
    const c = copy[locale];
    const [url, setUrl] = useState(details.video_url);
    const [instructions, setInstructions] = useState(details.instructions);
    const [error, setError] = useState("");
    const [saving, setSaving] = useState(false);
    async function save(event: React.FormEvent) {
        event.preventDefault();
        setSaving(true);
        setError("");
        try {
            await api("/api/settings", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ videoUrl: url.trim(), instructions }) });
            onSave({ video_url: url.trim(), instructions });
        }
        catch (e) {
            setError((e as Error).message);
        }
        finally {
            setSaving(false);
        }
    }
    return <div className="pr-modal-backdrop"><section className="pr-modal" role="dialog" aria-modal="true" aria-labelledby="settings-title"><button className="pr-icon-button pr-modal-close" aria-label={c.closeDetails} onClick={close} disabled={saving}><X size={20}/></button><span className="pr-eyebrow">{c.settingsEyebrow}</span><h2 id="settings-title">{c.settingsTitle}</h2><p>{c.settingsIntro}</p><form onSubmit={save}><label htmlFor="video-url">{c.videoLink} <span>{c.optional}</span></label><input id="video-url" type="url" dir="ltr" placeholder="https://…" value={url} onChange={e => setUrl(e.target.value)} maxLength={2000}/><small>{c.platforms}</small><label htmlFor="instructions">{c.practiceQuestion} <span>{c.optional}</span></label><textarea id="instructions" dir="auto" rows={4} maxLength={2000} placeholder={c.instructionsHint} value={instructions} onChange={e => setInstructions(e.target.value)}/>{error && <p className="pr-error" role="alert">{localizeMessage(error, locale)}</p>}<button className="pr-primary" disabled={saving} type="submit">{saving ? c.saving : c.saveDetails}</button></form></section></div>;
}
