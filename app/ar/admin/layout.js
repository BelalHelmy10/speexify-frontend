import { noIndexMetadata } from "../../seo";
import AdminShell from "@/app/admin/components/AdminShell";
import "@/styles/admin.scss";
import "@/styles/admin-availability.scss";
import "@/styles/admin-shell.scss";

export const metadata = noIndexMetadata("الإدارة", "/admin", "ar");

export default function ArabicAdminLayout({ children }) {
  return <AdminShell>{children}</AdminShell>;
}
