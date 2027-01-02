"use client";

import { usePathname } from "next/navigation";
import useAuth from "@/hooks/useAuth";
import MyJourney from "@/components/learner-profile/MyJourney";
import ProgressSummary from "./ProgressSummary";

// Learners (and an admin viewing as one) get their own profile here.
export default function ProgressPage() {
  const { user } = useAuth();
  const locale = usePathname()?.startsWith("/ar") ? "ar" : "en";
  return user?.role === "learner" ? <MyJourney key={user.id} locale={locale} /> : <ProgressSummary />;
}
