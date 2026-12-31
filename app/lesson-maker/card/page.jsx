// IELTS Speaking: the window the coach shares, with the card and the clock.
"use client";
import { useSearchParams } from "next/navigation";
import { LearnerCard } from "@/components/ielts/Examiner";
import StaffOnly from "@/components/lesson-maker/StaffOnly";
import "@/styles/ielts.scss";

export default function LearnerCardPage() {
  const id = useSearchParams().get("lesson");
  return <StaffOnly bare><LearnerCard id={id} /></StaffOnly>;
}
