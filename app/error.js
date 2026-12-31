"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import "@/styles/lost.scss";

const COPY = {
  en: { title: "Say that again?", body: "Something went wrong on our side. Try once more, or come back in a minute.", retry: "Try again" },
  ar: { title: "ممكن تقولها تاني؟", body: "حصلت مشكلة عندنا. جرّب مرة كمان، أو ارجع بعد دقيقة.", retry: "جرّب تاني" },
};

export default function GlobalError({ error, reset }) {
  const copy = COPY[usePathname()?.startsWith("/ar") ? "ar" : "en"];
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="dx lost">
      <div className="dx-wrap">
        <h1 className="dx-h1">{copy.title}</h1>
        <p className="dx-lead">{copy.body}</p>
        <div className="dx-cta"><button type="button" className="spx-btn spx-btn--primary" onClick={() => reset()}>{copy.retry}</button></div>
      </div>
    </div>
  );
}
