"use client";
import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { channelName, clampSlide, keyStep } from "@/lib/presentLesson.mjs";
import LessonSlide from "./LessonSlide";
import useLesson from "./useLesson";

export default function SlidesWindow() {
  const id = useSearchParams().get("lesson");
  const { lesson, error, again } = useLesson(id);
  const [at, setAt] = useState(0);
  const channel = useRef(null);

  // The name the teacher looks for in Google Meet's list of windows.
  useEffect(() => { document.title = "Speexify slides"; }, [lesson]);
  useEffect(() => {
    if (!id) return undefined;
    const line = new BroadcastChannel(channelName(id));
    channel.current = line;
    line.onmessage = ({ data }) => {
      if (data?.type === "show") setAt(data.at);
      if (data?.type === "end") window.close();
    };
    line.postMessage({ type: "ready" });
    const bye = () => line.postMessage({ type: "closed" });
    window.addEventListener("pagehide", bye);
    const onKey = (event) => {
      const step = keyStep(event.key);
      if (!step) return;
      event.preventDefault();
      line.postMessage({ type: "step", step });
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("pagehide", bye);
      window.removeEventListener("keydown", onKey);
      line.close();
    };
  }, [id]);

  if (error) return <p className="lm-shared lm-shared--word">{error} <button type="button" onClick={again}>Try again</button></p>;
  if (!lesson) return <div className="lm-shared" />;
  return <div className="lm-shared"><LessonSlide slide={lesson.slides[clampSlide(at, lesson.slides.length)]} /></div>;
}
