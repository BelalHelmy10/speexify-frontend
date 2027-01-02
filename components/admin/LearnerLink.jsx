"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import useAuth from "@/hooks/useAuth";
import "@/styles/learner-link.scss";

/**
 * A learner's name that opens their profile: the full one for an admin, the
 * trainer's version for a trainer, and plain text for anyone else. Use it
 * wherever staff see a learner. Without an id it is plain text too, so it is
 * safe for people who have no account. For a person who may not be a learner,
 * pass `role`: only learners have a profile. The server checks who may open it.
 */
export default function LearnerLink({ id, role, children, className = "", ...props }) {
  const pathname = usePathname();
  const { user } = useAuth();
  const base = { admin: "/admin/learners", teacher: "/dashboard/learners" }[user?.role];
  if (!id || !base || (role && role !== "learner")) return children;
  const ar = pathname?.startsWith("/ar");
  return (
    <Link href={`${ar ? "/ar" : ""}${base}/${id}`} className={`learner-link ${className}`.trim()} title={ar && user.role === "teacher" ? "افتح الصفحة" : "Open their profile"} {...props}>
      {children}
    </Link>
  );
}
