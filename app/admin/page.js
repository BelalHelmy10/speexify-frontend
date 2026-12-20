// app/admin/page.js
// Admin home: what needs attention now. Every other admin area has its own
// page in the sidebar (see adminNav.js).
"use client";
import { Suspense, useEffect } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import AdminDashboardHeader from "./components/AdminDashboardHeader";
import AdminOverviewSection from "./components/AdminOverviewSection";
import { LEGACY_SECTION_PATHS } from "./adminNav";

/**
 * Where an old link such as /admin?section=payments&orderId=7 now lives
 * (/admin/payments?orderId=7), or null for a plain /admin link.
 */
function legacySectionTarget(searchParams, prefix) {
  const path = LEGACY_SECTION_PATHS[searchParams.get("section")];
  if (!path) return null;
  const rest = new URLSearchParams(searchParams.toString());
  rest.delete("section");
  const query = rest.toString();
  return `${prefix}${path}${query ? `?${query}` : ""}`;
}

function AdminHome() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const prefix = pathname?.startsWith("/ar") ? "/ar" : "";
  const target = legacySectionTarget(searchParams, prefix);

  useEffect(() => {
    if (target) router.replace(target);
  }, [target, router]);

  if (target) {
    return <div className="adm-admin-modern adm-admin-loading">Opening…</div>;
  }

  return (
    <div className="adm-admin-modern">
      <AdminDashboardHeader />
      <AdminOverviewSection prefix={prefix} />
    </div>
  );
}

export default function AdminHomePage() {
  return (
    <Suspense fallback={<div className="adm-admin-modern adm-admin-loading">Loading…</div>}>
      <AdminHome />
    </Suspense>
  );
}
