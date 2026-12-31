"use client";

import { useId, useState } from "react";
import "@/styles/team-programs.scss";
import { t } from "@/app/i18n";
import { corporatePlans } from "@/lib/plans";
import { formatNumber } from "@/utils/locale";

// Each number points to a feature in `plan_<id>_features`, so the table groups
// the published benefits without repeating or inventing any.
const ROWS = ["team", "delivery", "guidance", "reporting", "operations"];
const FEATURE_GROUPS = {
  "corp-pilot": [[0], [1, 3], [2, 4], [5, 6], []],
  "corp-team": [[0], [1], [2, 4], [3, 5], [6, 7]],
  "corp-enterprise": [[0], [1], [2, 8], [3, 6, 7, 9], [4, 5]],
  "global-enterprise": [[0], [1], [2, 3, 9], [4, 7, 8], [5, 6]],
};
const ESTIMATE_USD_PER_PERSON = 60;

export default function TeamPrograms({ dict, locale }) {
  const [seats, setSeats] = useState(15);
  const seatsId = useId();

  return (
    <div className={`team-programs team-programs--${locale}`}>
      <details className="team-programs__compare">
        <summary>{t(dict, "plans_compare")}</summary>
        <div className="team-programs__scroll" tabIndex={0} role="region" aria-label={t(dict, "plans_compare")}>
          <table>
            <thead>
              <tr>
                <th scope="col">{t(dict, "compare_detail")}</th>
                {corporatePlans.map((plan) => (
                  <th scope="col" key={plan.id}>{t(dict, `plan_${plan.id}_title`)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {ROWS.map((row, rowIndex) => (
                <tr key={row}>
                  <th scope="row">{t(dict, `compare_${row}`)}</th>
                  {corporatePlans.map((plan) => {
                    const features = t(dict, `plan_${plan.id}_features`).split(";");
                    const items = FEATURE_GROUPS[plan.id][rowIndex];
                    return (
                      <td key={plan.id}>
                        {items.length
                          ? items.map((index) => <span key={index}>{features[index]}</span>)
                          : t(dict, "compare_ask")}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>

      <div className="team-programs__estimate">
        <div>
          <h3>{t(dict, "estimator_title")}</h3>
          <p>{t(dict, "estimator_text")}</p>
        </div>
        <div className="team-programs__seats">
          <label htmlFor={seatsId}>
            {t(dict, "estimator_label_team_size")}
            <output htmlFor={seatsId}>
              {formatNumber(seats, "en")} {t(dict, "estimator_employees")}
            </output>
          </label>
          <input
            id={seatsId}
            type="range"
            min="5"
            max="100"
            step="5"
            value={seats}
            onChange={(event) => setSeats(Number(event.target.value))}
          />
          <div className="team-programs__people" aria-hidden="true">
            {Array.from({ length: 100 }, (_, i) => <i key={i} className={i < seats ? "is-in" : undefined} />)}
          </div>
        </div>
        <div className="team-programs__result">
          <strong aria-live="polite">
            {t(dict, "estimator_result", {
              amount: formatNumber(seats * ESTIMATE_USD_PER_PERSON, "en"),
            })}
          </strong>
          <a href="#rfp" className="spx-btn spx-btn--primary">{t(dict, "estimator_cta")}</a>
        </div>
        <p className="team-programs__note">{t(dict, "estimator_disclaimer")}</p>
      </div>
    </div>
  );
}
