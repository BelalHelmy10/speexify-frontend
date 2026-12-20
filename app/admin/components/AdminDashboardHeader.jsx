"use client";

// The links that used to sit here are in the sidebar now (adminNav.js), and
// the notifications bell is in the site header.
export default function AdminDashboardHeader() {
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
    </div>
  );
}
