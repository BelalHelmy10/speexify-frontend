"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useToast } from "@/components/ToastProvider";
import { channelName, clampSlide, clock, keyStep } from "@/lib/presentLesson.mjs";
import CoachNote from "./CoachNote";
import LessonSlide from "./LessonSlide";
import SendHomework from "./SendHomework";
import api from "./lessonMakerApi";
import useLesson from "./useLesson";

export default function PresentLesson() {
  const { toast } = useToast();
  const router = useRouter();
  const prefix = usePathname()?.startsWith("/ar") ? "/ar" : "";
  const search = useSearchParams();
  const id = search.get("lesson");
  const fromResources = search.get("from") === "resources";
  const { lesson, error, again } = useLesson(id);
  const count = lesson?.slides.length || 0;
  const [at, setAt] = useState(0);
  const [shown, setShown] = useState(false); // is the slides window open?
  const [startedAt, setStartedAt] = useState(null);
  const [seconds, setSeconds] = useState(0);
  const [ending, setEnding] = useState(false); // asking about the homework
  const [repeats, setRepeats] = useState([]); // learners in this class who had it before
  const channel = useRef(null);
  const slides = useRef(null);
  const now = useRef(0);

  const go = useCallback((to) => {
    const next = clampSlide(to, count);
    now.current = next;
    setAt(next);
    channel.current?.postMessage({ type: "show", at: next });
  }, [count]);

  useEffect(() => {
    if (!id || !count) return undefined;
    const line = new BroadcastChannel(channelName(id));
    channel.current = line;
    line.onmessage = ({ data }) => {
      if (data?.type === "ready") {
        setShown(true);
        line.postMessage({ type: "show", at: now.current });
      }
      if (data?.type === "step") go(now.current + data.step);
      if (data?.type === "closed") setShown(false);
    };
    return () => line.close();
  }, [id, count, go]);

  useEffect(() => {
    const onKey = (event) => {
      if (event.target.closest?.("button, a, input, textarea") && event.key === " ") return;
      const step = keyStep(event.key);
      if (!step || !count || document.querySelector("dialog[open]")) return;
      event.preventDefault();
      go(now.current + step);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [count, go]);

  useEffect(() => {
    if (!startedAt) return undefined;
    const tick = () => setSeconds((Date.now() - startedAt) / 1000);
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [startedAt]);

  useEffect(() => {
    if (id) api.get(`/lesson-maker/${id}/repeats`).then(({ data }) => setRepeats(data.repeats)).catch(() => {}); // a warning is never worth stopping a class
  }, [id]);

  function openSlides() {
    const page = window.open(`${prefix}/lesson-maker/slides?lesson=${id}`, `speexify-slides-${id}`, "popup,width=1280,height=720");
    if (!page) {
      toast.error("Your browser blocked the slides window. Allow pop-ups for speexify.com, then try again.");
      return;
    }
    slides.current = page;
    page.focus();
    if (!startedAt) {
      setStartedAt(Date.now());
      api.post(`/lesson-maker/${id}/taught`).catch(() => {}); // only for “Taught today”
    }
  }
  function end() {
    setEnding(true);
    channel.current?.postMessage({ type: "end" });
    slides.current?.close();
  }
  function leave() {
    // Back to where the lesson was opened.
    router.push(fromResources ? `${prefix}/resources?file=${encodeURIComponent(`${id}:slides`)}` : `${prefix}/lesson-maker?lesson=${id}`);
  }

  if (!lesson) {
    return (
      <div className="adm-lm lm-present">
        <p className={error ? "adm-lm-error" : "adm-lm-soft"} role={error ? "alert" : "status"}>{error || "Opening the lesson…"} {error && id ? <button type="button" onClick={again}>Try again</button> : null}</p>
      </div>
    );
  }
  const next = lesson.slides[at + 1];
  return (
    <div className="adm-lm lm-present">
      <header>
        <h1>{lesson.title}</h1>
        <p className="lm-clock"><strong>{clock(seconds)}</strong> of {lesson.minutes || lesson.numbers.minutes} minutes</p>
        <button type="button" onClick={end}>End lesson</button>
      </header>
      {repeats.length && !startedAt ? (
        <div className="lm-had" role="status">
          {repeats.map((r) => (
            <p key={r.learner}><strong>{r.learner}</strong> {r.same ? "already had this lesson" : <>had a lesson very close to this one, “{r.title}”,</>} on {new Date(r.date).toLocaleDateString("en", { month: "long", day: "numeric" })}.</p>
          ))}
        </div>
      ) : null}
      {shown ? (
        <div className="lm-live"><p role="status">The slides window is open. In Google Meet, choose <strong>Present now</strong>, then <strong>A window</strong>, then <strong>Speexify slides</strong>.</p><button type="button" onClick={openSlides}>Show the window</button></div>
      ) : (
        <div className="lm-first">
          <div>
            <h2>{startedAt ? "The slides window is closed" : "Open the slides in their own window"}</h2>
            <p>Share only that window in Google Meet. This page, with your notes, stays private.</p>
          </div>
          <button type="button" className="adm-lm-main" onClick={openSlides}>Open the slides</button>
        </div>
      )}
      <div className="lm-desk">
        <section aria-label="Now showing">
          <LessonSlide slide={lesson.slides[at]} />
          <div className="lm-move">
            <strong aria-live="polite">Slide {at + 1} of {count}</strong>
            <button type="button" disabled={!at} onClick={() => go(at - 1)}>Back</button>
            <button type="button" className="adm-lm-main" disabled={at >= count - 1} onClick={() => go(at + 1)}>Next slide</button>
          </div>
        </section>
        <section className="lm-next">
          <h2>{next ? "Next" : "This is the last slide"}</h2>
          {next ? <button type="button" onClick={() => go(at + 1)} aria-label="Show the next slide"><LessonSlide slide={next} /></button> : null}
        </section>
        <CoachNote slide={lesson.slides[at]} title={`Your notes for slide ${at + 1}`} />
      </div>
      {ending ? <SendHomework lessonId={id} title={lesson.title} onClose={leave} /> : null}
    </div>
  );
}
