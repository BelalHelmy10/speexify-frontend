import { BANDS } from "@/lib/learnerProfiles.mjs";

/** The 13 stages from A0 to C2.2, with theirs marked. */
export default function LevelPath({ band }) {
  const here = BANDS.indexOf(band);
  return (
    <div className="lp-path">
      <ol aria-label={`Stage ${here + 1} of ${BANDS.length}`}>
        {BANDS.map((b, i) => <li key={b} className={i < here ? "is-done" : i === here ? "is-here" : ""} aria-current={i === here ? "step" : undefined}><i aria-hidden="true" /><span>{b}</span></li>)}
      </ol>
      <p className="lp-soft">Stage {here + 1} of {BANDS.length}{BANDS[here + 1] ? `. Next: ${BANDS[here + 1]}` : ""}</p>
    </div>
  );
}
