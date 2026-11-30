"use client";

// Dashboard card: the learner's placement report. Always shown to learners,
// so they know where their level report lives before it is published.
import Link from "next/link";
import "@/styles/placement-report.scss";

const COPY = {
  en: {
    kicker: "YOUR SPEEXIFY LEVEL",
    title: "Your placement report",
    ready: (name) => `${name}. Your skills, what you can do now and your learning path.`,
    open: "Open my report",
    nextStop: "Next stop:",
    reviewing: "Your coach is reviewing your placement test. Your report will appear here, and you'll get a notification.",
    notTaken: "Take the placement test, and your coach will send you a full level report you can download.",
    takeTest: "Take the test",
  },
  ar: {
    kicker: "مستواك في Speexify",
    title: "تقرير تحديد مستواك",
    ready: (name) => `${name}. مهاراتك، وما يمكنك فعله الآن، وخطتك للتعلّم.`,
    open: "عرض تقريري",
    nextStop: "المحطة التالية:",
    reviewing: "يراجع مدرّبك اختبار تحديد المستوى الآن. سيظهر تقريرك هنا، وسيصلك إشعار.",
    notTaken: "بعد اختبار تحديد المستوى، يرسل لك مدرّبك تقريرًا كاملًا عن مستواك يمكنك تحميله.",
    takeTest: "بدء الاختبار",
  },
};

export default function LevelCard({ report, testTaken, locale = "en", prefix = "" }) {
  const c = COPY[locale] || COPY.en;
  const band = report?.band || null;
  const levelName = report?.content?.[locale]?.levelName || report?.content?.en?.levelName || "";

  return (
    <section className="pr-level-card" aria-labelledby="pr-level-card-title" dir={locale === "ar" ? "rtl" : "ltr"}>
      <div className="pr-level-card__glow" aria-hidden="true" />
      <div className="pr-level-card__badge" aria-hidden={!band}>
        <svg viewBox="0 0 172 188" role="img" aria-label={band ? `${band} ${levelName}` : c.title}>
          <polygon
            points="86,10 158,52 158,136 86,178 14,136 14,52"
            fill={band ? "#f25c2e" : "rgba(255,255,255,0.08)"}
            stroke={band ? "#f25c2e" : "rgba(255,255,255,0.35)"}
            strokeWidth={band ? 14 : 3}
            strokeDasharray={band ? undefined : "8 7"}
            strokeLinejoin="round"
          />
          <text x="86" y={band && band.length > 2 ? 112 : 116} textAnchor="middle" className="pr-level-card__band" style={{ fontSize: band ? (band.length > 2 ? 54 : 66) : 64 }}>
            {band || "?"}
          </text>
        </svg>
      </div>
      <div className="pr-level-card__body">
        <div className="pr-level-card__kicker">{c.kicker}</div>
        <h3 id="pr-level-card-title" className="pr-level-card__title">{c.title}</h3>
        {band ? (
          <>
            <p className="pr-level-card__text">{c.ready(levelName ? `${band} · ${levelName}` : band)}</p>
            <div className="pr-level-card__actions">
              <Link href={`${prefix}/dashboard/level`} className="pr-download">
                {c.open}
              </Link>
            </div>
          </>
        ) : testTaken ? (
          <p className="pr-level-card__text">{c.reviewing}</p>
        ) : (
          <>
            <p className="pr-level-card__text">{c.notTaken}</p>
            <div className="pr-level-card__actions">
              <Link href={`${prefix}/assessment`} className="pr-download">
                {c.takeTest}
              </Link>
            </div>
          </>
        )}
      </div>
    </section>
  );
}
