import { noIndexMetadata } from "@/app/seo";

export const metadata = noIndexMetadata("Confirm your email", "/confirm-email", "en");

export default function ConfirmEmailLayout({ children }) {
  return children;
}
