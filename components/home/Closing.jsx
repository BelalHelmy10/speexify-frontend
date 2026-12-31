import Link from "next/link";
import { t } from "@/app/i18n";
import { APP_ROUTES, routeHref } from "@/lib/routes";

/** Practice ground, app or classroom: a full, half or empty dot. */
export function Versus({ dict }) {
  const words = t(dict, "versus_words");
  return (
    <section className="dx-navy dx-pad">
      <div className="dx-wrap">
        <header className="dx-hd"><h2 className="dx-h2">{t(dict, "versus_title")}</h2><p>{t(dict, "versus_body")}</p></header>
        <table className="dx-table">
          <thead><tr>{t(dict, "versus_cols").map((name) => <th scope="col" key={name}>{name}</th>)}</tr></thead>
          <tbody>
            {t(dict, "versus_rows").map(([name, ...answers]) => (
              <tr key={name}><th scope="row">{name}</th>
                {answers.map((answer, i) => <td key={i}><span className={`is-${answer}`}><i /><b>{words[answer]}</b></span></td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

const DOORS = [
  ["teams", APP_ROUTES.corporateTraining, 24, 10],
  ["kids", APP_ROUTES.kidsTraining, 5, 2],
  ["programs", APP_ROUTES.programs, 6, 5],
];

export function Doors({ dict, locale }) {
  return (
    <section className="dx-pad">
      <div className="dx-wrap hm-doors">
        {t(dict, "doors").map(([name, text], i) => {
          const [id, path, count, me] = DOORS[i];
          return (
            <Link key={id} className={`is-${id}`} href={routeHref(path, locale)}>
              <span className="hm-doors__art" aria-hidden="true">
                {Array.from({ length: count }, (_, n) => <i key={n} style={{ "--i": n }} className={n === me ? "is-me" : undefined} />)}
              </span>
              <strong>{name}</strong><span>{text}</span>
            </Link>
          );
        })}
      </div>
    </section>
  );
}
