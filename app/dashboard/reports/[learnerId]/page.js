"use client";

import { useParams } from "next/navigation";
import CoachOnly from "@/components/placement/CoachOnly";
import ReportEditor from "@/components/placement/ReportEditor";

export default function CoachReportPage() {
  const learnerId = Number(useParams()?.learnerId);
  return (
    <CoachOnly>
      {({ locale, prefix, c, user }) => (
        <ReportEditor
          key={`${user.id}-${learnerId}`}
          learnerId={learnerId}
          locale={locale}
          backHref={`${prefix}/dashboard/reports`}
          backLabel={c.backCoach}
          asCoach
        />
      )}
    </CoachOnly>
  );
}
