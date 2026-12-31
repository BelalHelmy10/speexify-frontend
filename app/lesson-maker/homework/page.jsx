// A lesson's homework: the three sets to read, and to send to a class.
"use client";
import LessonHomework from "@/components/lesson-maker/LessonHomework";
import StaffOnly from "@/components/lesson-maker/StaffOnly";

export default function LessonHomeworkPage() {
  return <StaffOnly><LessonHomework /></StaffOnly>;
}
