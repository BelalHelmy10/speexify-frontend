// app/admin/lesson-maker/page.jsx
// Lesson maker: write what a learner needs and get practice slides. Admins only
// for now, so lessons can be tried before teachers see it.
"use client";
import { Suspense } from "react";
import "@/styles/admin-lesson-maker.scss";
import LessonMaker from "./LessonMaker";

const FONTS = "https://fonts.googleapis.com/css2?family=Anton&family=Caveat:wght@500;600;700&family=Fraunces:opsz,wght@9..144,400;9..144,600;9..144,700;9..144,900&family=Inter:wght@400;500;600;700;800&family=Outfit:wght@400;500;600;700;800;900&family=Space+Mono:wght@400;700&family=Syne:wght@500;600;700;800&display=swap";

export default function AdminLessonMakerPage() {
  return (
    <>
      {/* The fonts lesson slides may use. Loaded on this page only. */}
      <link rel="stylesheet" href={FONTS} precedence="default" />
      <Suspense fallback={null}><LessonMaker /></Suspense>
    </>
  );
}
