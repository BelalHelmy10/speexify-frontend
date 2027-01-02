"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

/**
 * A learner's name that opens their profile (/admin/learners/<id>). Use it
 * wherever an admin page shows a learner. Without an id it is plain text, so
 * it is safe for people who have no account. For a person who may not be a
 * learner, pass `role`: only learners have a profile.
 */
export default function LearnerLink({ id, role, children, className = "", ...props }) {
  const pathname = usePathname();
  if (!id || (role && role !== "learner")) return children;
  const prefix = pathname?.startsWith("/ar") ? "/ar" : "";
  return (
    <Link href={`${prefix}/admin/learners/${id}`} className={`learner-link ${className}`.trim()} title="Open their profile" {...props}>
      {children}
    </Link>
  );
}
