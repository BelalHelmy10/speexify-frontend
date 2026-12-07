import { noIndexMetadata } from "@/app/seo";
import PracticeRoom from "@/components/practice/PracticeRoom";
import "@/styles/pronunciation-practice.css";

export const metadata = {
  ...noIndexMetadata("تدريب النُطق", "/ar/practice", "ar"),
  description: "سجّل محاولتك، واسمعها، وخد ملاحظات تساعدك من مدرّبك. تدريب بسيط ونُطق أوضح.",
  referrer: "no-referrer",
};
export default function Page() {
  return <div className="spx-practice-page"><PracticeRoom initialLocale="ar" /></div>;
}
