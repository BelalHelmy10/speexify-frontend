// One lesson slide, scaled to the space it has.
"use client";
import { useEffect, useRef } from "react";
import DOMPurify from "dompurify";
import { drawSlide } from "@/lib/lessonSlides.mjs";

export default function LessonSlide({ slide, waiting }) {
  const host = useRef(null);
  const { html, logo, tone, look, stage: part, sub, title, at, photos } = slide || {};
  const pictures = photos ? JSON.stringify(photos) : "";
  const place = at ? JSON.stringify(at) : "";

  useEffect(() => {
    const el = host.current;
    if (!el || !html) return undefined;
    const stage = drawSlide(el, { html, logo, tone, look, stage: part, sub, title, at: place ? JSON.parse(place) : null, photos: pictures ? JSON.parse(pictures) : null }, DOMPurify);
    const fit = () => { stage.style.transform = `scale(${el.clientWidth / 1280})`; };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(el);
    return () => observer.disconnect();
  }, [html, logo, tone, look, part, sub, title, place, pictures]);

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
