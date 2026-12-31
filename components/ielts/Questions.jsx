"use client";
// One group of IELTS questions, as on the test screen. With `keys` (the right
// answers) it is read only and shows what was right.
import { gapsIn } from "@/lib/ieltsTest.mjs";

function Mark({ n, answers, keys, marks }) {
  if (!keys) return null;
  const given = answers[`q${n}`];
  if (marks?.[`q${n}`]) return <span className="it-mark is-right">✓</span>;
  return <span className="it-mark">{given ? <i>✗ </i> : null}{keys[n]?.join(" / ")}</span>;
}

function Gap({ n, answers, onAnswer, keys, marks }) {
  return (
    <span className="it-gap" id={`it-q${n}`}>
      <label><b>{n}</b><input type="text" value={answers[`q${n}`] || ""} readOnly={Boolean(keys)} onChange={(e) => onAnswer(`q${n}`, e.target.value)} autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck={false} maxLength={80} aria-label={`Question ${n}`} /></label>
      <Mark n={n} answers={answers} keys={keys} marks={marks} />
    </span>
  );
}
const Line = ({ text, ...rest }) => <>{gapsIn(text).map((piece, i) => (typeof piece === "number" ? <Gap key={i} n={piece} {...rest} /> : <span key={i}>{piece}</span>))}</>;

function Gaps({ group, ...rest }) {
  if (group.kind === "table") {
    const rows = group.lines.map((l) => l.split("|").map((c) => c.trim()));
    return (
      <div className="it-scroll"><table className="it-table">
        <thead><tr>{rows[0].map((c, i) => <th key={i} scope="col"><Line text={c} {...rest} /></th>)}</tr></thead>
        <tbody>{rows.slice(1).map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j}><Line text={c} {...rest} /></td>)}</tr>)}</tbody>
      </table></div>
    );
  }
  return <div className={`it-lines it-lines--${group.kind}`}>{group.lines.map((l, i) => <p key={i} className={/\[\[|[.:?]/.test(l) ? undefined : "is-heading"}><Line text={l} {...rest} /></p>)}</div>;
}

const CLAIMS = { tfng: ["TRUE", "FALSE", "NOT GIVEN"], ynng: ["YES", "NO", "NOT GIVEN"] };

function Choice({ n, options, answers, onAnswer, keys, marks, children }) {
  return (
    <fieldset className="it-choice" id={`it-q${n}`} disabled={Boolean(keys)}>
      <legend><b>{n}</b> {children}</legend>
      {options.map((o) => (
        <label key={o.key} className={keys?.[n]?.includes(o.key) ? "is-key" : undefined}>
          <input type="radio" name={`it-${n}`} checked={answers[`q${n}`] === o.key} onChange={() => onAnswer(`q${n}`, o.key)} />
          <span>{o.text === o.key ? null : <b>{o.key}</b>} {o.text}</span>
        </label>
      ))}
      <Mark n={n} answers={answers} keys={keys} marks={marks} />
    </fieldset>
  );
}

function ChooseTwo({ group, answers, onAnswer, keys, marks }) {
  const { from, to } = group;
  const chosen = [answers[`q${from}`], answers[`q${to}`]];
  const right = keys ? [keys[from]?.[0], keys[to]?.[0]] : [];
  const toggle = (key) => {
    const at = chosen.indexOf(key);
    if (at >= 0) onAnswer(`q${at ? to : from}`, "");
    else if (!chosen[0]) onAnswer(`q${from}`, key);
    else if (!chosen[1]) onAnswer(`q${to}`, key);
  };
  return (
    <fieldset className="it-choice" id={`it-q${from}`} disabled={Boolean(keys)}>
      <legend><b id={`it-q${to}`}>{from}–{to}</b> {group.questions[0]?.text}</legend>
      {group.options.map((o) => (
        <label key={o.key} className={right.includes(o.key) ? "is-key" : undefined}>
          <input type="checkbox" checked={chosen.includes(o.key)} disabled={Boolean(keys) || (!chosen.includes(o.key) && chosen.every(Boolean))} onChange={() => toggle(o.key)} />
          <span><b>{o.key}</b> {o.text}</span>
        </label>
      ))}
      {keys ? <span className="it-mark">{[from, to].filter((n) => marks?.[`q${n}`]).length} of 2 right</span> : null}
    </fieldset>
  );
}

export default function Questions({ group, ...rest }) {
  const { answers, onAnswer, keys, marks } = rest;
  const { range, lines } = group.rubric;
  const claims = CLAIMS[group.kind];
  const gaps = group.lines.length > 0;
  return (
    <section className="it-group" aria-label={range}>
      <h3>{range}</h3>
      {lines.map((l, i) => {
        const word = claims?.find((c) => l.startsWith(`${c} if`));
        return <p key={i} className="it-rubric">{word ? <><b>{word}</b>{l.slice(word.length)}</> : l.split(/((?:ONE|TWO|THREE|FOUR|FIVE|SIX|SEVEN|EIGHT|NINE|TEN|NO MORE|WORDS?|ONLY|NUMBER|AND\/OR|A NUMBER|THAN)(?:\s(?:ONE|TWO|THREE|MORE|THAN|WORDS?|ONLY|AND\/OR|A|NUMBER))*)/).map((x, j) => (j % 2 ? <b key={j}>{x}</b> : x))}</p>;
      })}
      {group.title ? <h4>{group.title}</h4> : null}
      {gaps ? <Gaps group={group} {...rest} /> : null}
      {group.kind === "choice" ? group.questions.map((q) => <Choice key={q.n} n={q.n} options={q.options} {...rest}>{q.text}</Choice>) : null}
      {claims ? group.questions.map((q) => <Choice key={q.n} n={q.n} options={claims.map((c) => ({ key: c, text: c }))} {...rest}>{q.text}</Choice>) : null}
      {group.kind === "choose_two" ? <ChooseTwo group={group} {...rest} /> : null}
      {!gaps && !claims && !["choice", "choose_two"].includes(group.kind) ? (
        <>
          {group.kind === "information" ? null : <ul className="it-box">{group.options.map((o) => <li key={o.key}><b>{o.key}</b> {o.text}</li>)}</ul>}
          {group.questions.map((q) => (
            <p key={q.n} className="it-match" id={`it-q${q.n}`}>
              <label><b>{q.n}</b> <span>{q.text}</span>
                <select value={answers[`q${q.n}`] || ""} disabled={Boolean(keys)} onChange={(e) => onAnswer(`q${q.n}`, e.target.value)} aria-label={`Question ${q.n}`}>
                  <option value="" />
                  {group.options.map((o) => <option key={o.key}>{o.key}</option>)}
                </select>
              </label>
              <Mark n={q.n} answers={answers} keys={keys} marks={marks} />
            </p>
          ))}
        </>
      ) : null}
    </section>
  );
}
