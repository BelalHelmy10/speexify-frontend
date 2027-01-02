import { BANDS } from "@/lib/learnerProfiles.mjs";

/** The 13 stages from A0 to C2.2, with theirs marked. */
export default function LevelPath({ band, words }) {
  const here = BANDS.indexOf(band);
  const place = words ? words.stage(here + 1, BANDS.length) : `Stage ${here + 1} of ${BANDS.length}`;
  return (
    <div className="lp-path">
      <ol aria-label={place}>
        {BANDS.map((b, i) => <li key={b} className={i < here ? "is-done" : i === here ? "is-here" : ""} aria-current={i === here ? "step" : undefined}><i aria-hidden="true" /><span dir="ltr">{b}</span></li>)}
      </ol>
      <p className="lp-soft">{place}{BANDS[here + 1] ? <>. {words?.nextStage || "Next"}: <bdi>{BANDS[here + 1]}</bdi></> : null}</p>
    </div>
  );
}
