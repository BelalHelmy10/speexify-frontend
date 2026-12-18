import { noIndexMetadata } from "@/app/seo";

export const metadata = { ...noIndexMetadata("Join your session", "/join", "en"), referrer: "no-referrer" };

export default function JoinSessionLayout({ children }) {
  return children;
}
