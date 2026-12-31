// The real test exercise of an IELTS lesson, for the coach.
"use client";
import LessonExam from "@/components/lesson-maker/LessonExam";
import StaffOnly from "@/components/lesson-maker/StaffOnly";

export default function LessonExamPage() {
  return <StaffOnly><LessonExam /></StaffOnly>;
}
