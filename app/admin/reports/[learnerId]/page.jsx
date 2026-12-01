"use client";

// Admin: write, edit and publish any learner's placement report. Coaches use
// the same editor at /dashboard/reports/[learnerId] for learners they've taught.
import { useParams } from "next/navigation";
import useAuth from "@/hooks/useAuth";
import AdminAccessFallback from "@/app/admin/components/AdminAccessFallback";
import AdminDashboardHeader from "@/app/admin/components/AdminDashboardHeader";
import ReportEditor from "@/components/placement/ReportEditor";
import { EDITOR_COPY } from "@/components/placement/editorCopy";
import "@/styles/admin.scss";

export default function AdminPlacementReportPage() {
  const learnerId = Number(useParams()?.learnerId);
  const { user, checking } = useAuth();
  const isAdmin = user?.role === "admin";
  if (checking || !isAdmin) return <AdminAccessFallback checking={checking} isAdmin={isAdmin} />;

  // The admin area is in English.
  return (
    <div className="adm-admin-modern">
      <AdminDashboardHeader />
      <ReportEditor key={learnerId} learnerId={learnerId} backHref="/admin/intake" backLabel={EDITOR_COPY.en.backAdmin} />
    </div>
  );
}
