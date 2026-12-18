import { noIndexMetadata } from "@/app/seo";

export const metadata = { ...noIndexMetadata("ادخل جلستك", "/join", "ar"), referrer: "no-referrer" };

export default function ArabicJoinSessionLayout({ children }) {
  return children;
}
