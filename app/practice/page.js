import { noIndexMetadata } from "@/app/seo";
import PracticeRoom from "@/components/practice/PracticeRoom";
import "@/styles/pronunciation-practice.css";

export const metadata = {
  ...noIndexMetadata("Pronunciation practice", "/practice", "en"),
  description: "Record your pronunciation, listen back and get personal feedback from your coach.",
  referrer: "no-referrer",
};
export default function Page() {
  return <div className="spx-practice-page"><PracticeRoom initialLocale="en" /></div>;
}
