// app/admin/adminNav.js
//
// The admin sidebar is built from this list, and only from it.
//
// To add an admin page:
//   1. Create the page:          app/admin/<slug>/page.jsx
//   2. Mirror it for Arabic:     app/ar/admin/<slug>/page.js
//                                (one line: export { default } from "@/app/admin/<slug>/page";)
//   3. Add one item below, in the group it belongs to.
//
// To add a group, add an object to ADMIN_NAV with a label and items.
// `href` is the English path; the sidebar adds /ar for Arabic pages itself.

import {
  Activity,
  CalendarCheck,
  CalendarClock,
  CalendarDays,
  ClipboardCheck,
  CreditCard,
  Film,
  LayoutDashboard,
  Mail,
  MessageCircle,
  MessagesSquare,
  Package,
  Presentation,
  ReceiptText,
  UserMinus,
  UserRoundPlus,
  Users,
  Video,
  Wallet,
} from "lucide-react";

export const ADMIN_HOME = "/admin";

export const ADMIN_NAV = [
  {
    key: "home",
    items: [
      { href: "/admin", label: "Overview", icon: LayoutDashboard, exact: true },
    ],
  },
  {
    key: "sessions",
    label: "Sessions",
    items: [
      { href: "/admin/sessions", label: "Sessions", icon: CalendarDays },
      { href: "/admin/classrooms", label: "Live classrooms", icon: Activity },
      { href: "/admin/google-meet", label: "Google Meet", icon: Video },
      { href: "/admin/absences", label: "Absences", icon: UserMinus },
      { href: "/admin/recordings", label: "Recordings", icon: Film },
      { href: "/admin/availability", label: "Availability", icon: CalendarCheck },
    ],
  },
  {
    key: "people",
    label: "People",
    items: [
      // `also`: sub-pages that light up this item (a learner's profile, a placement report).
      { href: "/admin/users", label: "Users", icon: Users, also: ["/admin/registrations"] },
      { href: "/admin/free-sessions", label: "Free sessions", icon: CalendarClock },
      { href: "/admin/follow-ups", label: "Follow-ups", icon: UserRoundPlus },
      { href: "/admin/intake", label: "Intake", icon: ClipboardCheck, also: ["/admin/reports"] },
    ],
  },
  {
    key: "materials",
    label: "Materials",
    items: [
      { href: "/admin/lesson-maker", label: "Lesson maker", icon: Presentation },
    ],
  },
  {
    key: "money",
    label: "Money",
    items: [
      { href: "/admin/payments", label: "Payments", icon: CreditCard },
      { href: "/admin/course-payments", label: "Course payments", icon: ReceiptText },
      { href: "/admin/packages", label: "Packages", icon: Package },
      { href: "/admin/teacher-pay", label: "Teacher pay & hours", icon: Wallet },
    ],
  },
  {
    key: "communication",
    label: "Communication",
    items: [
      { href: "/admin/support", label: "Support inbox", icon: MessageCircle },
      { href: "/admin/messages", label: "Trainer messages", icon: MessagesSquare },
      { href: "/admin/deliveries", label: "Notification deliveries", icon: Mail },
    ],
  },
];

// Old links (emails, alerts, saved notifications) point at sections of the
// single admin page: /admin?section=payments&orderId=… . Each section now has
// its own page; the overview sends these links there, keeping the other
// query values.
export const LEGACY_SECTION_PATHS = {
  sessions: "/admin/sessions",
  payments: "/admin/payments",
  users: "/admin/users",
  "teacher-earnings": "/admin/teacher-pay",
  deliveries: "/admin/deliveries",
};

/** Strip the Arabic prefix so paths can be compared with ADMIN_NAV hrefs. */
export function toEnglishAdminPath(pathname = "") {
  return pathname.startsWith("/ar/") || pathname === "/ar" ? pathname.slice(3) || "/" : pathname;
}

/** Is this nav item the page being shown (or one of its sub-pages)? */
export function isActiveAdminItem(item, pathname) {
  const path = toEnglishAdminPath(pathname).replace(/\/+$/, "") || "/";
  const matches = (href) => path === href || path.startsWith(`${href}/`);
  if (item.exact) return path === item.href;
  return matches(item.href) || (item.also || []).some(matches);
}

/** The nav item for the page being shown, if any. */
export function findActiveAdminItem(pathname) {
  for (const group of ADMIN_NAV) {
    const item = group.items.find((entry) => isActiveAdminItem(entry, pathname));
    if (item) return item;
  }
  return null;
}
