"use client";

import Link from "next/link";
import { Activity, CalendarClock, CheckCircle2, ClipboardCheck, Film, MessageCircle, MessagesSquare, Package, UserMinus } from "lucide-react";
import { usePathname } from "next/navigation";
import NotificationsBell from "@/components/NotificationsBell";

export default function AdminDashboardHeader() {
  const pathname = usePathname();
  const prefix = pathname?.startsWith("/ar") ? "/ar" : "";

  return (
    <div className="adm-admin-header">
      <div className="adm-admin-header__content">
        <h1 className="adm-admin-title">
          Admin Dashboard
          <span className="adm-admin-subtitle">
            Manage users, sessions, intake, and teacher workload
          </span>
        </h1>
      </div>

      <div className="adm-admin-header__actions">
        <div className="adm-admin-header__notifications" aria-label="Admin notifications">
          <NotificationsBell locale={prefix ? "ar" : "en"} />
        </div>
        <a href="#admin-payments" className="adm-btn-primary">
          <CheckCircle2 size={16} aria-hidden="true" />
          Payments
        </a>
        <Link href={`${prefix}/admin/classrooms`} className="adm-btn-primary">
          <Activity size={16} aria-hidden="true" />
          Live classrooms
        </Link>
        <Link href={`${prefix}/admin/free-sessions`} className="adm-btn-primary">
          <CalendarClock size={16} aria-hidden="true" />
          Free sessions
        </Link>
        <Link href={`${prefix}/admin/intake`} className="adm-btn-primary">
          <ClipboardCheck size={16} aria-hidden="true" />
          Intake
        </Link>
        <Link href={`${prefix}/admin/absences`} className="adm-btn-secondary">
          <UserMinus size={16} aria-hidden="true" />
          Absences
        </Link>
        <Link href={`${prefix}/admin/messages`} className="adm-btn-secondary">
          <MessagesSquare size={16} aria-hidden="true" />
          Trainer messages
        </Link>
        <Link href={`${prefix}/admin/support`} className="adm-btn-secondary">
          <MessageCircle size={16} aria-hidden="true" />
          Support Inbox
        </Link>
        <Link href={`${prefix}/admin/packages`} className="adm-btn-secondary">
          <Package size={16} aria-hidden="true" />
          Packages
        </Link>
        <Link href={`${prefix}/admin/recordings`} className="adm-btn-secondary">
          <Film size={16} aria-hidden="true" />
          Recordings
        </Link>
      </div>
    </div>
  );
}
