import TeacherCalendar from "@/components/teacher-availability/TeacherCalendar";

export const metadata = {
  title: "Teacher availability",
  robots: { index: false, follow: false },
};

export default function Page() {
  return <TeacherCalendar locale="en" />;
}
