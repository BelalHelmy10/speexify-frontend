// app/admin/payments/page.jsx
"use client";
import { useEffect, useState } from "react";
import AdminPaymentsSection from "../components/AdminPaymentsSection";

const STATUSES = ["pending", "paid", "failed"];

export default function AdminPaymentsPage() {
  const [statusRequest, setStatusRequest] = useState(null);

  // ?paymentStatus=pending (or ?status=pending) opens the list filtered.
  // ?orderId=… is read by the payments section itself.
  useEffect(() => {
    const search = new URLSearchParams(window.location.search);
    const status = search.get("paymentStatus") || search.get("status");
    if (STATUSES.includes(status)) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- read once from the address on load
      setStatusRequest({ status, at: Date.now() });
    }
  }, []);

  return (
    <div className="adm-admin-modern">
      <AdminPaymentsSection statusRequest={statusRequest} />
    </div>
  );
}
