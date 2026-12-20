import { noIndexMetadata } from "../seo";
import AdminShell from "./components/AdminShell";
import "@/styles/admin.scss";
import "@/styles/admin-availability.scss";
import "@/styles/admin-shell.scss";

export const metadata = noIndexMetadata("Admin", "/admin", "en");

export default function AdminLayout({ children }) {
  return <AdminShell>{children}</AdminShell>;
}
