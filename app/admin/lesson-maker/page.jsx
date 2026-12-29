// app/admin/lesson-maker/page.jsx
// The lesson maker inside admin: every lesson, and the ones waiting to be shared.
"use client";
import { Suspense } from "react";
import "@/styles/lesson-maker.scss";
import LessonFonts from "@/components/lesson-maker/LessonFonts";
import LessonMaker from "@/components/lesson-maker/LessonMaker";

export default function AdminLessonMakerPage() {
  return (
    <>
      <LessonFonts />
      <Suspense fallback={null}><LessonMaker /></Suspense>
    </>
  );
}
