// app/admin/teacher-pay/page.jsx
"use client";
import { useEffect, useState } from "react";
import api from "@/lib/api";
import { useToast } from "@/components/ToastProvider";
import AdminTeacherWorkloadSection from "../components/AdminTeacherWorkloadSection";

export default function AdminTeacherPayPage() {
  const { toast } = useToast();
  const [teachers, setTeachers] = useState([]);
  const [teacherId, setTeacherId] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");

  useEffect(() => {
    let active = true;
    api
      .get("/teachers?active=1")
      .then(({ data }) => {
        if (active) setTeachers(data || []);
      })
      .catch((e) => {
        if (active) toast.error(e.response?.data?.error || "Failed to load teachers");
      });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="adm-admin-modern">
      <AdminTeacherWorkloadSection
        teacherIdFilter={teacherId}
        setTeacherIdFilter={setTeacherId}
        teachers={teachers}
        from={from}
        setFrom={setFrom}
        to={to}
        setTo={setTo}
      />
    </div>
  );
}
