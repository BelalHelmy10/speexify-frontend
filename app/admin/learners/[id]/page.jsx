// app/admin/learners/[id]/page.jsx
// One learner's profile: sessions, learning, payments, notes and account.
"use client";
import { useParams } from "next/navigation";
import "@/styles/learner-profiles.scss";
import LearnerProfile from "./LearnerProfile";

export default function AdminLearnerPage() {
  const id = Number(useParams()?.id);
  return <LearnerProfile key={id} id={id} />;
}
