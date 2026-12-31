import { t } from "@/app/i18n";
import Stop from "@/components/dot/Stop";

export default function WhyCards({ dict }) {
  const art = [
    <div className="hm-avoid" key="avoid">
      {t(dict, "why_avoid").map((text, i) => <b key={text}><i style={{ "--i": i }} />{text}</b>)}
    </div>,
    <div className="hm-streak" key="streak" aria-hidden="true">{Array.from({ length: 8 }, (_, i) => <i key={i} />)}</div>,
    <div className="hm-week" key="week" aria-hidden="true">{t(dict, "why_days").map((day, i) => <b key={i}>{day}</b>)}<i /></div>,
    <svg className="hm-orbit" key="orbit" viewBox="0 0 320 260" aria-hidden="true">
      <circle cx="160" cy="130" r="98" fill="none" stroke="#e8e0d5" strokeWidth="2" />
      <circle cx="160" cy="130" r="34" fill="#f25c2e" />
      <g>
        {t(dict, "why_orbit").map((text, i) => {
          const x = 160 + 98 * [0.7648, 0.6442, -0.7648, -0.6442][i];
          const y = 130 + 98 * [-0.6442, 0.7648, 0.6442, -0.7648][i];
          const width = Math.max(74, text.length * 9 + 30);
          return (
            <g key={text}>
              <rect x={x - width / 2} y={y - 19} width={width} height="38" rx="19" fill="#fdf0eb" />
              <text x={x} y={y + 5} textAnchor="middle">{text}</text>
            </g>
          );
        })}
      </g>
    </svg>,
  ];
  return (
    <section className="hm-why dx-pad">
      <div className="dx-wrap">
        <header className="dx-hd"><h2 className="dx-h2">{t(dict, "why_title")}<Stop /></h2><p>{t(dict, "why_body")}</p></header>
        <div className="hm-bento">
          {t(dict, "why_cards").map(([title, text], i) => (
            <article className="dx-card" key={title}><div><h3 className="dx-h3">{title}</h3><p>{text}</p></div>{art[i]}</article>
          ))}
        </div>
      </div>
    </section>
  );
}
