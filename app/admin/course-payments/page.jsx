// app/admin/course-payments/page.jsx
// Course payments: every package given to a learner and what they paid for it.
"use client";
import "@/styles/admin-course-payments.scss";
import CoursePaymentsBoard from "./CoursePaymentsBoard";

export default function AdminCoursePaymentsPage() {
  return <CoursePaymentsBoard />;
}
