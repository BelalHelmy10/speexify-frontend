// One lesson slide, scaled to the space it has.
"use client";
import { useEffect, useRef } from "react";
import DOMPurify from "dompurify";
import { drawSlide } from "@/lib/lessonSlides.mjs";

export default function LessonSlide({ slide, waiting, title = "", n = 1, total = 1 }) {
  const host = useRef(null);
  const { html, base, logo, tone } = slide || {};

  useEffect(() => {
    const el = host.current;
    if (!el || !html) return undefined;
    const page = drawSlide(el, { html, base, logo, tone }, DOMPurify, { title, n, total });
    const fit = () => { page.style.transform = `scale(${el.clientWidth / 1280})`; };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(el);
    return () => observer.disconnect();
  }, [html, base, logo, tone, title, n, total]);

  if (!slide) {
    return (
      <div className="adm-lm-wait">
        <strong>{waiting?.title || "Next slide"}</strong>
        {waiting?.task ? <p>{waiting.task}</p> : null}
        {waiting?.busy ? <i aria-hidden="true" /> : null}
      </div>
    );
  }
  return <div className="adm-lm-slide" ref={host} />;
}
