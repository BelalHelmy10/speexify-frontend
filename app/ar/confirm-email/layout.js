import { noIndexMetadata } from "@/app/seo";

export const metadata = noIndexMetadata("أكّد بريدك الإلكتروني", "/confirm-email", "ar");

export default function ArabicConfirmEmailLayout({ children }) {
  return children;
}
