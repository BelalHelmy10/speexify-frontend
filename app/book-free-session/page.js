import { noIndexMetadata } from "@/app/seo";
import StarterSessionPage from "./StarterSessionPage";

export const metadata = noIndexMetadata("Request your free session", "/book-free-session", "en");

export default function BookFreeSessionPage() {
  return <StarterSessionPage locale="en" />;
}
