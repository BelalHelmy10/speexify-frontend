// The teacher's side of presenting: the notes, the next slide and the time.
"use client";
import PresentLesson from "@/components/lesson-maker/PresentLesson";
import StaffOnly from "@/components/lesson-maker/StaffOnly";

export default function PresentLessonPage() {
  return <StaffOnly bare><PresentLesson /></StaffOnly>;
}
