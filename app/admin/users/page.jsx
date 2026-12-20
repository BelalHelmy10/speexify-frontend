// app/admin/users/page.jsx
// Users: search, roles, trainer rates, packages, attendance, sign-in as a user.
"use client";
import { useEffect, useState, useRef } from "react";
import { useRouter } from "next/navigation";
import api, { clearCsrfToken } from "@/lib/api";
import useAuth from "@/hooks/useAuth";
import { useToast, useConfirm } from "@/components/ToastProvider";
import AdminPackagesModal from "../components/AdminPackagesModal";
import AdminAttendanceModal from "../components/AdminAttendanceModal";
import AdminBulkActionBar from "../components/AdminBulkActionBar";
import AdminUserManagementSection from "../components/AdminUserManagementSection";
import AdminAccessFallback from "../components/AdminAccessFallback";
import { toDateInput, fmt } from "../components/adminPageUtils";

const NO_SESSIONS_SELECTED = new Set();

export default function AdminUsersPage() {
  const { toast } = useToast();
  const { confirmModal } = useConfirm();
  const { user, checking } = useAuth();
  const isAdmin = user?.role === "admin";
  const router = useRouter();
  // ─────────────────────────────────────────────
  // USER MANAGEMENT STATE
  // ─────────────────────────────────────────────
  const [usersAdmin, setUsersAdmin] = useState([]);
  const [usersQ, setUsersQ] = useState("");
  const [usersBusy, setUsersBusy] = useState(false);
  // ─────────────────────────────────────────────
  // PACKAGES MODAL STATE
  // ─────────────────────────────────────────────
  const [showPackagesModal, setShowPackagesModal] = useState(false);
  const [selectedUser, setSelectedUser] = useState(null);
  const [packages, setPackages] = useState([]);
  const [packagesLoading, setPackagesLoading] = useState(false);
  const modalRef = useRef(null);
  // ─────────────────────────────────────────────
  // ATTENDANCE MODAL STATE
  // ─────────────────────────────────────────────
  const [showAttendanceModal, setShowAttendanceModal] = useState(false);
  const [attendanceUser, setAttendanceUser] = useState(null);
  const [attendanceData, setAttendanceData] = useState(null);
  const [attendanceLoading, setAttendanceLoading] = useState(false);
  const attendanceModalRef = useRef(null);
  // ─────────────────────────────────────────────
  // BULK SELECTION STATE
  // ─────────────────────────────────────────────
  const [selectedUserIds, setSelectedUserIds] = useState(new Set());
  const [bulkActionLoading, setBulkActionLoading] = useState(false);
  // ─────────────────────────────────────────────
  // USER MANAGEMENT
  // ─────────────────────────────────────────────
  // ─────────────────────────────────────────────
  // PACKAGES HANDLERS
  // ─────────────────────────────────────────────
  async function loadPackages(userId) {
    setPackagesLoading(true);
    try {
      const { data } = await api.get(`/admin/users/${userId}/packages`);
      setPackages(Array.isArray(data) ? data : []);
    } catch (e) {
      toast.error(e.response?.data?.error || "Failed to load packages");
      setPackages([]);
    } finally {
      setPackagesLoading(false);
    }
  }
  // ─────────────────────────────────────────────
  // ATTENDANCE HANDLERS
  // ─────────────────────────────────────────────
  async function loadAttendance(userId) {
    setAttendanceLoading(true);
    try {
      const { data } = await api.get(`/admin/users/${userId}/attendance`);
      setAttendanceData(data);
    } catch (e) {
      toast.error(e.response?.data?.error || "Failed to load attendance");
      setAttendanceData(null);
    } finally {
      setAttendanceLoading(false);
    }
  }
  async function loadUsersAdmin(searchQuery) {
    const q = typeof searchQuery === "string" ? searchQuery : usersQ;
    setUsersBusy(true);
    try {
      const { data } = await api.get(
        `/admin/users?q=${encodeURIComponent(q)}`
      );
      console.log("[AdminPage] loadUsersAdmin response:", data?.length ?? data);
      setUsersAdmin(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error("[AdminPage] loadUsersAdmin error:", err);
      toast.error(err?.response?.data?.error || "Failed to load users");
      setUsersAdmin([]);
    } finally {
      setUsersBusy(false);
    }
  }
  // Load users when auth resolves and user is admin
  useEffect(() => {
    if (checking || !isAdmin) return;
    loadUsersAdmin("");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [checking, isAdmin]);
  // Debounced search
  useEffect(() => {
    if (checking || !isAdmin) return;
    const t = setTimeout(() => loadUsersAdmin(usersQ), 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [usersQ]);
  async function changeRole(u, role) {
    try {
      await api.patch(`/admin/users/${u.id}`, { role });
      toast.success("Role updated");
      loadUsersAdmin();
    } catch (e) {
      toast.error(e.response?.data?.error || "Failed to update role");
    }
  }
  async function toggleDisabled(u) {
    try {
      await api.patch(`/admin/users/${u.id}`, { isDisabled: !u.isDisabled });
      toast.success(!u.isDisabled ? "User disabled" : "User enabled");
      loadUsersAdmin();
    } catch (e) {
      toast.error(e.response?.data?.error || "Failed to change status");
    }
  }
  async function sendReset(u) {
    try {
      await api.post(`/admin/users/${u.id}/reset-password`);
      toast.success("Reset email sent");
    } catch (e) {
      toast.error(e.response?.data?.error || "Failed to send reset");
    }
  }
  async function impersonate(u) {
    try {
      await api.post(`/admin/impersonate/${u.id}`);
      clearCsrfToken();
      toast.success(`Now viewing as ${u.name || u.email}`);

      // IMPORTANT: Use window.location.href for FULL page navigation
      // This forces useAuth to re-fetch from /auth/me with the new session
      window.location.href = "/dashboard";
    } catch (e) {
      toast.error(e.response?.data?.error || "Failed to impersonate");
    }
  }
  async function stopImpersonate() {
    try {
      await api.post(`/admin/impersonate/stop`);
      clearCsrfToken();
      toast.success("Stopped viewing as user");
      // Return to admin page and refresh to get admin session back
      router.push("/admin");
      setTimeout(() => window.location.reload(), 100);
    } catch (e) {
      toast.error(e?.response?.data?.error || "Failed to stop impersonation");
    }
  }

  async function onRateHourlyBlur(userId, raw) {
    const value = String(raw ?? "").trim();
    const amount = value === "" ? null : Number(value);
    if (amount !== null && (!Number.isFinite(amount) || amount < 0)) {
      toast.error("Enter a valid non-negative hourly EGP rate.");
      return;
    }
    try {
      const rateMinor = amount === null ? null : Math.round(amount * 100);
      await api.patch(`/admin/users/${userId}`, { rateHourlyEgpPiastres: rateMinor });
      loadUsersAdmin();
    } catch (e) {
      toast.error(e.response?.data?.error || "Failed to save the hourly EGP rate");
    }
  }

  async function onRatePerSessionBlur(userId, raw) {
    const value = String(raw ?? "").trim();
    const amount = value === "" ? null : Number(value);
    if (amount !== null && (!Number.isFinite(amount) || amount < 0)) {
      toast.error("Enter a valid non-negative per-session EGP rate.");
      return;
    }
    try {
      const rateMinor = amount === null ? null : Math.round(amount * 100);
      await api.patch(`/admin/users/${userId}`, { ratePerSessionEgpPiastres: rateMinor });
      loadUsersAdmin();
    } catch (e) {
      toast.error(e.response?.data?.error || "Failed to save the per-session EGP rate");
    }
  }

  function openPackagesForUser(u) {
    setSelectedUser(u);
    loadPackages(u.id);
    setShowPackagesModal(true);
  }

  function openAttendanceForUser(u) {
    setAttendanceUser(u);
    loadAttendance(u.id);
    setShowAttendanceModal(true);
  }

  // ─────────────────────────────────────────────
  // BULK SELECTION HANDLERS
  // ─────────────────────────────────────────────
  const toggleUserSelection = (userId) => {
    setSelectedUserIds((prev) => {
      const next = new Set(prev);
      if (next.has(userId)) {
        next.delete(userId);
      } else {
        next.add(userId);
      }
      return next;
    });
  };
  const toggleAllUsers = () => {
    if (selectedUserIds.size === usersAdmin.length) {
      setSelectedUserIds(new Set());
    } else {
      setSelectedUserIds(new Set(usersAdmin.map((u) => u.id)));
    }
  };
  const clearAllSelections = () => {
    setSelectedUserIds(new Set());
  };
  // ─────────────────────────────────────────────
  // BULK ACTION HANDLERS
  // ─────────────────────────────────────────────
  async function bulkEnableUsers() {
    if (selectedUserIds.size === 0) return;
    const ok = await confirmModal(
      `Enable ${selectedUserIds.size} selected user(s)?`
    );
    if (!ok) return;
    setBulkActionLoading(true);
    try {
      const { data } = await api.post("/admin/users/bulk", {
        ids: Array.from(selectedUserIds),
        action: "enable",
      });
      toast.success(`${data.affected} user(s) enabled`);
      setSelectedUserIds(new Set());
      loadUsersAdmin();
    } catch (e) {
      toast.error(e.response?.data?.error || "Failed to enable users");
    } finally {
      setBulkActionLoading(false);
    }
  }
  async function bulkDisableUsers() {
    if (selectedUserIds.size === 0) return;
    const ok = await confirmModal(
      `⚠️ Disable ${selectedUserIds.size} selected user(s)? They will not be able to log in.`
    );
    if (!ok) return;
    setBulkActionLoading(true);
    try {
      const { data } = await api.post("/admin/users/bulk", {
        ids: Array.from(selectedUserIds),
        action: "disable",
      });
      toast.success(`${data.affected} user(s) disabled`);
      setSelectedUserIds(new Set());
      loadUsersAdmin();
    } catch (e) {
      toast.error(e.response?.data?.error || "Failed to disable users");
    } finally {
      setBulkActionLoading(false);
    }
  }
  async function bulkChangeUserRole(role) {
    if (selectedUserIds.size === 0) return;
    const roleLabel = { learner: "Learner", teacher: "Teacher", admin: "Admin" }[role];
    const ok = await confirmModal(
      `Change ${selectedUserIds.size} selected user(s) to ${roleLabel} role?`
    );
    if (!ok) return;
    setBulkActionLoading(true);
    try {
      const { data } = await api.post("/admin/users/bulk", {
        ids: Array.from(selectedUserIds),
        action: "role",
        role,
      });
      toast.success(`${data.affected} user(s) changed to ${roleLabel}`);
      setSelectedUserIds(new Set());
      loadUsersAdmin();
    } catch (e) {
      toast.error(e.response?.data?.error || "Failed to change roles");
    } finally {
      setBulkActionLoading(false);
    }
  }
  async function bulkResetPasswords() {
    if (selectedUserIds.size === 0) return;
    const ok = await confirmModal(
      `Send password reset emails to ${selectedUserIds.size} selected user(s)?`
    );
    if (!ok) return;
    setBulkActionLoading(true);
    try {
      const { data } = await api.post("/admin/users/bulk/reset-password", {
        ids: Array.from(selectedUserIds),
      });
      toast.success(`Reset emails sent: ${data.sent} successful, ${data.failed} failed`);
      setSelectedUserIds(new Set());
    } catch (e) {
      toast.error(e.response?.data?.error || "Failed to send reset emails");
    } finally {
      setBulkActionLoading(false);
    }
  }
  // Close modal on click outside - Packages
  useEffect(() => {
    function handleClickOutside(event) {
      if (modalRef.current && !modalRef.current.contains(event.target)) {
        setShowPackagesModal(false);
      }
    }
    if (showPackagesModal) {
      document.addEventListener("mousedown", handleClickOutside);
    }
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [showPackagesModal]);
  // Close modal on click outside - Attendance
  useEffect(() => {
    function handleClickOutside(event) {
      if (
        attendanceModalRef.current &&
        !attendanceModalRef.current.contains(event.target)
      ) {
        setShowAttendanceModal(false);
      }
    }
    if (showAttendanceModal) {
      document.addEventListener("mousedown", handleClickOutside);
    }
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [showAttendanceModal]);
  // ─────────────────────────────────────────────
  // ACCESS CONTROL
  // ─────────────────────────────────────────────
  if (checking || !isAdmin) {
    return <AdminAccessFallback checking={checking} isAdmin={isAdmin} />;
  }
  // ─────────────────────────────────────────────
  // RENDER
  // ─────────────────────────────────────────────
  return (
    <div className="adm-admin-modern">
      <AdminUserManagementSection
        usersAdmin={usersAdmin}
        usersBusy={usersBusy}
        usersQ={usersQ}
        setUsersQ={setUsersQ}
        stopImpersonate={stopImpersonate}
        selectedUserIds={selectedUserIds}
        toggleAllUsers={toggleAllUsers}
        toggleUserSelection={toggleUserSelection}
        changeRole={changeRole}
        onRateHourlyBlur={onRateHourlyBlur}
        onRatePerSessionBlur={onRatePerSessionBlur}
        sendReset={sendReset}
        impersonate={impersonate}
        toggleDisabled={toggleDisabled}
        onOpenPackages={openPackagesForUser}
        onOpenAttendance={openAttendanceForUser}
      />

      <AdminPackagesModal
        open={showPackagesModal}
        modalRef={modalRef}
        selectedUser={selectedUser}
        packagesLoading={packagesLoading}
        packages={packages}
        onClose={() => setShowPackagesModal(false)}
        toDateInput={toDateInput}
        fmt={fmt}
      />

      <AdminAttendanceModal
        open={showAttendanceModal}
        attendanceModalRef={attendanceModalRef}
        attendanceUser={attendanceUser}
        attendanceLoading={attendanceLoading}
        attendanceData={attendanceData}
        onClose={() => setShowAttendanceModal(false)}
      />

      <AdminBulkActionBar
        selectedUserIds={selectedUserIds}
        selectedSessionIds={NO_SESSIONS_SELECTED}
        bulkActionLoading={bulkActionLoading}
        bulkEnableUsers={bulkEnableUsers}
        bulkDisableUsers={bulkDisableUsers}
        bulkChangeUserRole={bulkChangeUserRole}
        bulkResetPasswords={bulkResetPasswords}
        teachers={[]}
        clearAllSelections={clearAllSelections}
      />
    </div>
  );
}
