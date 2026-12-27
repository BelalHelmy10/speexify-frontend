import TeacherCalendar from "@/components/teacher-availability/TeacherCalendar";

export const metadata = {
  title: "توافر المدرّسين",
  robots: { index: false, follow: false },
};

export default function Page() {
  return <TeacherCalendar locale="ar" />;
}
