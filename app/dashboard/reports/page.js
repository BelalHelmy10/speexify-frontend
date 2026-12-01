"use client";

import CoachOnly from "@/components/placement/CoachOnly";
import CoachReports from "@/components/placement/CoachReports";

export default function CoachReportsPage() {
  // The key reloads the list if the signed-in (or viewed) coach changes.
  return <CoachOnly>{({ locale, prefix, user }) => <CoachReports key={user.id} locale={locale} prefix={prefix} />}</CoachOnly>;
}
