"use client";

import { usePathname } from "next/navigation";
import Stop from "@/components/dot/Stop";
import { AskMark } from "@/components/site/Sections";

const LINES = {
  login: { en: ["Where", "were we", true], ar: ["كنا بنقول", "إيه", true] },
  register: { en: ["Let’s", "hear it"], ar: ["عايزين", "نسمعك"] },
  forgot: { en: ["It’s on the tip", "of your tongue"], ar: ["الكلمة", "على طرف لسانك"] },
};

/** The conversation continues beside every sign-in form. */
export default function AuthAside({ page }) {
  const locale = usePathname()?.startsWith("/ar") ? "ar" : "en";
  const [quiet, loud, asks] = LINES[page][locale];
  return (
    <aside className="auth-aside" aria-hidden="true">
      <p><span>{quiet}</span> {loud}{asks ? <AskMark /> : <Stop />}</p>
    </aside>
  );
}
