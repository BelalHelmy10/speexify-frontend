// One lesson: its slides, the coach's private notes, and the box to change it.
"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import DOMPurify from "dompurify";
import { ArrowLeft, ChevronLeft, ChevronRight, Maximize2 } from "lucide-react";
import api, { apiError } from "./lessonMakerApi";
import { useToast } from "@/components/ToastProvider";
import { measureSlide } from "@/lib/lessonSlides.mjs";
import CoachNote from "./CoachNote";
import LessonCheck from "./LessonCheck";
import LessonPhotos from "./LessonPhotos";
import LessonUse from "./LessonUse";
import LessonSlide from "./LessonSlide";

const NEWS_MS = 2500;
const WORKING = ["planning", "making", "changing"];

export default function LessonView({ id, onBack }) {
  const { toast } = useToast();
  const [lesson, setLesson] = useState(null);
  const [error, setError] = useState("");
  const [at, setAt] = useState(0);
  const [words, setWords] = useState("");
  const [sending, setSending] = useState(false);
  const stage = useRef(null);
  const thumbs = useRef(null);
  const log = useRef(null);
  const measured = useRef(new Set());
  const url = `/lesson-maker/${id}`;
  const router = useRouter();
  const pathname = usePathname();
  const prefix = pathname?.startsWith("/ar") ? "/ar" : "";

  const load = useCallback(async () => {
    try {
      const { data } = await api.get(url, { params: { t: Date.now() } });
      setLesson(data.lesson);
      setError("");
    } catch (err) {
      setError(apiError(err, "Couldn’t load this lesson. Check your connection and try again."));
    }
  }, [url]);
  useEffect(() => { load(); }, [load]);

  const working = WORKING.includes(lesson?.status);
  useEffect(() => {
    if (!working) return undefined;
    const timer = setInterval(load, NEWS_MS);
    return () => clearInterval(timer);
  }, [working, load]);

  const send = useCallback(async (path, body) => {
    setSending(true);
    try {
      const { data } = await api.post(`${url}/${path}`, body);
      setLesson(data.lesson);
      return true;
    } catch (err) {
      toast.error(apiError(err, "That didn’t work. Please try again."));
      return false;
    } finally {
      setSending(false);
    }
  }, [url, toast]);

  // When a lesson is ready, its new slides are measured. The ones that don't fit
  // are sent back once, together, because the free AI counts every request.
  useEffect(() => {
    if (lesson?.status !== "ready" || !lesson.mine) return undefined;
    let stopped = false;
    (async () => {
      const broken = [];
      for (const slide of lesson.slides) {
        if (slide.repaired || measured.current.has(slide.key)) continue;
        const problems = await measureSlide(slide, DOMPurify);
        if (stopped) return;
        if (problems.length) broken.push({ key: slide.key, problems });
        else measured.current.add(slide.key);
      }
      if (!broken.length) return;
      const now = broken.slice(0, 4);
      now.forEach(({ key }) => measured.current.add(key));
      try {
        const { data } = await api.post(`${url}/repair`, { slides: now });
        if (!stopped) setLesson(data.lesson);
      } catch {
        // The slides stay as they are; the coach can still ask for a change.
      }
    })();
    return () => { stopped = true; };
  }, [lesson, url]);

  const count = lesson?.slides.length || 0;
  const now = Math.min(at, Math.max(0, count - 1));
  const slide = lesson?.slides[now];
  const go = useCallback((to) => setAt(Math.max(0, Math.min(to, count - 1))), [count]);

  useEffect(() => {
    const onKey = (e) => {
      if (/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
      if (e.key === "ArrowRight") go(now + 1);
      if (e.key === "ArrowLeft") go(now - 1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [go, now]);
  useEffect(() => {
    const row = thumbs.current;
    const el = row?.children[now];
    if (el) row.scrollTo({ left: el.offsetLeft - row.clientWidth / 2 + el.offsetWidth / 2 });
  }, [now, count]);
  useEffect(() => { if (log.current) log.current.scrollTop = log.current.scrollHeight; }, [lesson?.log.length]);

  async function change(event) {
    event.preventDefault();
    if (words.trim().length < 2) return;
    if (await send("change", { at: now, ask: words })) setWords("");
  }

  async function copy() {
    setSending(true);
    try {
      const { data } = await api.post(`${url}/copy`);
      toast.success("This is your own copy");
      router.push(`${pathname}?lesson=${data.lesson.id}`);
    } catch (err) {
      toast.error(apiError(err, "It couldn’t be copied. Please try again."));
      setSending(false);
    }
  }
  async function remove() {
    if (!window.confirm(`Delete “${lesson.title}”? This can’t be undone.`)) return;
    setSending(true);
    try {
      await api.delete(url);
      onBack();
    } catch (err) {
      toast.error(apiError(err, "It couldn’t be deleted. Please try again."));
      setSending(false);
    }
  }

  const back = <button type="button" className="adm-lm-back" onClick={onBack}><ArrowLeft size={18} aria-hidden="true" /> All lessons</button>;
  if (!lesson) return <div className="adm-admin-modern adm-lm" dir="ltr" lang="en">{back}<p className="adm-lm-soft" role="status">{error || "Opening the lesson…"}</p></div>;

  const done = lesson.slides.filter(Boolean).length;
  const planned = lesson.plan[now];
  const { numbers } = lesson;
  return (
    <div className="adm-admin-modern adm-lm" dir="ltr" lang="en">
      {back}
      <div className="adm-lm-view">
        <div>
          <header className="adm-lm-head">
            <h1>{lesson.title}</h1>
            <p role="status">
              {lesson.status === "planning" ? "Planning the lesson. This can take a minute or two."
                : done < count ? `${done} of ${count} slides ready`
                  : lesson.status === "making" ? "All slides are made. Now they are checked and photos are added, about a minute."
                  : `${lesson.level}, ${count} slides${lesson.mine ? "" : `, by ${lesson.by || "a former teacher"}`}`}
            </p>
          </header>
          {numbers.minutes ? (
            <p className="adm-lm-practice">Planned practice: <strong>the learner speaks for about {numbers.speakingMinutes} of {numbers.minutes} minutes</strong>, around {numbers.turns} times.</p>
          ) : null}
          {lesson.request ? <p className="adm-lm-asked"><strong>The request:</strong> {lesson.request}{lesson.learner ? ` (for ${lesson.learner.name})` : ""}</p> : null}
          {error ? <p className="adm-lm-error" role="alert">{error}</p> : null}
          {lesson.status === "unfinished" && lesson.canChange ? (
            <p className="adm-lm-error" role="alert">{lesson.error || "This lesson isn’t finished."} <button type="button" disabled={sending} onClick={() => send("finish")}>Finish it</button></p>
          ) : null}
          <div className="adm-lm-stage" ref={stage}><LessonSlide slide={slide} waiting={{ title: planned?.title || lesson.title, task: planned?.task, busy: working }} /></div>
          {count ? (
            <>
              <div className="adm-lm-controls">
                <strong aria-live="polite">Slide {now + 1} of {count}</strong>
                {lesson.canChange ? <button type="button" disabled={working || sending || !slide || count < 3} onClick={() => send("remove-slide", { key: slide.key })}>Remove this slide</button> : null}
                <button type="button" disabled={!slide} onClick={() => stage.current?.requestFullscreen?.().catch(() => toast.error("Your browser didn’t allow full screen"))}><Maximize2 size={18} aria-hidden="true" /> Full screen</button>
                <button type="button" disabled={!now} onClick={() => go(now - 1)} aria-label="Previous slide"><ChevronLeft size={20} aria-hidden="true" /></button>
                <button type="button" disabled={now >= count - 1} onClick={() => go(now + 1)} aria-label="Next slide"><ChevronRight size={20} aria-hidden="true" /></button>
              </div>
              <LessonPhotos slide={slide} canChange={lesson.canChange} busy={working || sending} onAct={(query, act) => send("photo", { key: slide.key, query, act })} />
              <div className="adm-lm-thumbs" ref={thumbs}>
                {lesson.slides.map((s, i) => (
                  <button key={s?.key || `wait-${i}`} type="button" aria-label={`Slide ${i + 1}`} aria-current={i === now ? "true" : undefined} onClick={() => go(i)}>
                    <LessonSlide slide={s} waiting={lesson.plan[i]} />
                  </button>
                ))}
              </div>
            </>
          ) : null}
        </div>
        <aside>
          <LessonUse lesson={lesson} busy={sending} prefix={prefix} send={send} onCopy={copy} onDelete={remove} />
          {count && done === count && lesson.status !== "making" ? <LessonCheck check={lesson.check} learner={lesson.learner} busy={working || sending} onShow={go}
            onSettle={(item, use) => send("settle", { item: item.id, use })} onAsk={(words) => send("change", { at: now, ask: words })} onCheck={() => send("check")} /> : null}
          <CoachNote slide={slide} title="Only the coach sees this" />
          {lesson.targets.length ? (
            <details className="adm-lm-panel"><summary>What they practice again and again</summary><ul>{lesson.targets.map((t) => <li key={t}>{t}</li>)}</ul></details>
          ) : null}
          {lesson.canChange ? <section className="adm-lm-panel">
            <h2>Change anything</h2>
            <div className="adm-lm-log" ref={log} aria-live="polite">
              {lesson.log.map(([who, text], i) => <p key={i} className={who === "me" ? "is-me" : undefined}>{text}</p>)}
              {lesson.status === "changing" ? <p>Working on it…</p> : null}
            </div>
            <form onSubmit={change}>
              <textarea value={words} onChange={(e) => setWords(e.target.value)} maxLength={4000} aria-label="What should change?" placeholder="Make this slide harder. Or: add a round about salary."
                onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); e.currentTarget.form.requestSubmit(); } }} />
              <button type="submit" className="adm-lm-main" disabled={working || sending || done < count || !count}>Change it</button>
            </form>
            <div className="adm-lm-minor">
              {working ? <button type="button" disabled={sending} onClick={() => send("stop")}>Stop</button> : null}
              <button type="button" disabled={working || sending || !lesson.canUndo} onClick={() => send("undo")}>Undo last change</button>
            </div>
          </section> : null}
        </aside>
      </div>
    </div>
  );
}
