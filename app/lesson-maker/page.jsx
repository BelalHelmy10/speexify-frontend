// The teacher's Lesson maker: write what a learner needs, get practice slides.
"use client";
import LessonMaker from "@/components/lesson-maker/LessonMaker";
import StaffOnly from "@/components/lesson-maker/StaffOnly";

export default function LessonMakerPage() {
  return <StaffOnly><LessonMaker /></StaffOnly>;
}
