"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu, X } from "lucide-react";
import useAuth from "@/hooks/useAuth";
import AdminAccessFallback from "./AdminAccessFallback";
import { ADMIN_NAV, findActiveAdminItem, isActiveAdminItem } from "../adminNav";

/**
 * Frame around every admin page: the sidebar (from adminNav.js) and the page.
 * Non-admins get the access message and never see the menu.
 */
export default function AdminShell({ children }) {
  const pathname = usePathname() || "";
  const prefix = pathname.startsWith("/ar") ? "/ar" : "";
  const { user, checking } = useAuth();
  const isAdmin = user?.role === "admin";

  // The phone menu stays open only on the page it was opened on, so following
  // a link closes it.
  const [menuOpenOn, setMenuOpenOn] = useState(null);
  const menuOpen = menuOpenOn === pathname;

  if (checking || !isAdmin) {
    return <AdminAccessFallback checking={checking} isAdmin={isAdmin} />;
  }

  const current = findActiveAdminItem(pathname);

  return (
    <div className="adm-shell">
      <aside className={`adm-shell__aside${menuOpen ? " is-open" : ""}`}>
        <div className="adm-shell__sticky">
          <div className="adm-shell__brand">
            <Link href={`${prefix}/admin`} className="adm-shell__title">
              Admin
            </Link>
            <button
              type="button"
              className="adm-shell__toggle"
              aria-expanded={menuOpen}
              aria-controls="adm-shell-menu"
              onClick={() => setMenuOpenOn(menuOpen ? null : pathname)}
            >
              {menuOpen ? <X size={18} aria-hidden="true" /> : <Menu size={18} aria-hidden="true" />}
              <span>{current?.label || "Menu"}</span>
            </button>
          </div>

          <nav id="adm-shell-menu" className="adm-shell__menu" aria-label="Admin">
            {ADMIN_NAV.map((group) => (
              <div className="adm-shell__group" key={group.key}>
                {group.label && (
                  <p className="adm-shell__group-label" id={`adm-shell-group-${group.key}`}>
                    {group.label}
                  </p>
                )}
                <ul aria-labelledby={group.label ? `adm-shell-group-${group.key}` : undefined}>
                  {group.items.map((item) => {
                    const active = isActiveAdminItem(item, pathname);
                    const Icon = item.icon;
                    return (
                      <li key={item.href}>
                        <Link
                          href={`${prefix}${item.href}`}
                          className={`adm-shell__link${active ? " is-active" : ""}`}
                          aria-current={active ? "page" : undefined}
                        >
                          {Icon && <Icon size={17} aria-hidden="true" />}
                          <span>{item.label}</span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </nav>
        </div>
      </aside>

      <div className="adm-shell__main">{children}</div>
    </div>
  );
}
