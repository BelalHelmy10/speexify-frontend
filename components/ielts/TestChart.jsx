// The visual of Academic Writing Task 1, drawn from its numbers so it is exact.
import { scale } from "@/lib/ieltsTest.mjs";

const COLORS = ["#0d1b2a", "#f25c2e", "#0f766e", "#eeba52"];
const W = 640, H = 340, L = 54, B = 46, T = 14;

function Pie({ values, labels, name }) {
  const total = values.reduce((a, b) => a + b, 0) || 1;
  const shades = ["#0d1b2a", "#f25c2e", "#0f766e", "#eeba52", "#7a8ba3", "#f6b39b", "#8cc3bd", "#5b4636"];
  const ends = values.map((_, i) => values.slice(0, i + 1).reduce((a, b) => a + b, 0) / total);
  const point = (x) => `${100 + 90 * Math.sin(2 * Math.PI * x)} ${100 - 90 * Math.cos(2 * Math.PI * x)}`;
  return (
    <figure>
      <svg viewBox="0 0 200 200" role="img" aria-label={`${name}: ${labels.map((l, i) => `${l} ${values[i]}%`).join(", ")}`}>
        {values.map((v, i) => (v >= total ? <circle key={i} cx="100" cy="100" r="90" fill={shades[i]} /> : <path key={i} d={`M100 100 L${point(ends[i - 1] || 0)} A90 90 0 ${v / total > 0.5 ? 1 : 0} 1 ${point(ends[i])} Z`} fill={shades[i % 8]} stroke="#fff" strokeWidth="2" />))}
      </svg>
      <figcaption>{name}</figcaption>
      <ul>{labels.map((l, i) => <li key={l}><i style={{ background: shades[i % 8] }} />{l} {values[i]}%</li>)}</ul>
    </figure>
  );
}

export default function TestChart({ chart }) {
  const { type, title, unit, labels, series } = chart;
  if (type === "table") {
    return (
      <figure className="it-chart"><figcaption>{title}{unit ? ` (${unit})` : ""}</figcaption>
        <div className="it-scroll"><table className="it-table"><thead><tr><th />{series.map((s) => <th key={s.name} scope="col">{s.name}</th>)}</tr></thead>
          <tbody>{labels.map((l, i) => <tr key={l}><th scope="row">{l}</th>{series.map((s) => <td key={s.name}>{s.values[i]}</td>)}</tr>)}</tbody></table></div>
      </figure>
    );
  }
  if (type === "pie") return <div className="it-chart it-pies"><p>{title}</p>{series.map((s) => <Pie key={s.name} name={s.name} values={s.values} labels={labels} />)}</div>;
  const steps = scale(series.flatMap((s) => s.values));
  const top = steps.at(-1);
  const y = (v) => T + (H - T - B) * (1 - v / top);
  const slot = (W - L - 10) / labels.length;
  const bar = Math.min(34, (slot * 0.78) / series.length);
  const mid = (i) => L + slot * (i + 0.5);
  return (
    <figure className="it-chart">
      <figcaption>{title}</figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${title}. ${series.map((s) => `${s.name}: ${labels.map((l, i) => `${l} ${s.values[i]}`).join(", ")}`).join(". ")}`}>
        {steps.map((s) => <g key={s}><line x1={L} x2={W - 10} y1={y(s)} y2={y(s)} stroke="#d8dce3" /><text x={L - 8} y={y(s) + 4} textAnchor="end">{s}</text></g>)}
        {labels.map((l, i) => <text key={l} x={mid(i)} y={H - B + 20} textAnchor="middle">{l}</text>)}
        {unit ? <text x={L} y={H - 4} className="is-unit">{unit}</text> : null}
        {series.map((s, k) => (type === "bar"
          ? s.values.map((v, i) => <rect key={`${k}-${i}`} x={mid(i) - (bar * series.length) / 2 + k * bar} y={y(v)} width={bar - 2} height={Math.max(0, y(0) - y(v))} fill={COLORS[k % 4]} />)
          : <g key={k}><polyline points={s.values.map((v, i) => `${mid(i)},${y(v)}`).join(" ")} fill="none" stroke={COLORS[k % 4]} strokeWidth="3" />{s.values.map((v, i) => <circle key={i} cx={mid(i)} cy={y(v)} r="4.5" fill={COLORS[k % 4]} />)}</g>))}
      </svg>
      <ul>{series.map((s, k) => <li key={s.name}><i style={{ background: COLORS[k % 4] }} />{s.name}</li>)}</ul>
    </figure>
  );
}
