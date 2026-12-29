// The window the teacher shares with the learner: the slide, and nothing else.
"use client";
import SlidesWindow from "@/components/lesson-maker/SlidesWindow";
import StaffOnly from "@/components/lesson-maker/StaffOnly";

export default function SlidesWindowPage() {
  return <StaffOnly bare><SlidesWindow /></StaffOnly>;
}
