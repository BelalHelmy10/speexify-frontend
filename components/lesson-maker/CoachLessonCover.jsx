"use client";
// The first slide of a teacher's lesson, on its card in Resources.
import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import api from "@/lib/api";
import LessonFonts from "./LessonFonts";
import "@/styles/lesson-maker.scss";

const LessonSlide = dynamic(() => import("./LessonSlide"), { ssr: false });

export default function CoachLessonCover({ id }) {
  const [slide, setSlide] = useState(null);
  useEffect(() => {
    let gone = false;
    api.get(`/lesson-maker/${id}`).then(({ data }) => { if (!gone) setSlide(data.lesson.slides[0]); }).catch(() => {});
    return () => { gone = true; };
  }, [id]);
  return <div className="lm-cover" aria-hidden="true">{slide ? <><LessonFonts /><LessonSlide slide={slide} /></> : null}</div>;
}
