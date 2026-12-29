"use client";
// Shows the lesson maker's pages to teachers and admins. The server checks
// access separately on every request.
import { Suspense } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import useAuth from "@/hooks/useAuth";
import LessonFonts from "./LessonFonts";
import "@/styles/lesson-maker.scss";

export default function StaffOnly({ bare = false, children }) {
  const { user, checking } = useAuth();
  const prefix = usePathname()?.startsWith("/ar") ? "/ar" : "";
  const allowed = user?.role === "teacher" || user?.role === "admin";
  let body = <p className="adm-lm-soft" role="status">Loading…</p>;
  if (allowed) body = <Suspense fallback={null}>{children}</Suspense>;
  else if (user && !checking) {
    body = <><h1>This page is for coaches</h1><p><Link href={`${prefix}/dashboard`}>Go to your dashboard</Link></p></>;
  }
  return (
    <>
      <LessonFonts />
      <div className={bare ? "lm-bare" : "lm-page"} dir="ltr" lang="en">{allowed ? body : <div className="adm-lm">{body}</div>}</div>
    </>
  );
}
