// components/materials/MaterialsUnit.jsx
"use client";

import Link from "next/link";

const MANY_FILES = 6;

function OpenFile({ action, children }) {
  const { href, newTab, ...props } = action;
  if (!href) return <button type="button" className="mt-file__open" {...props}>{children}</button>;
  if (newTab) {
    return <a className="mt-file__open" href={href} target="_blank" rel="noopener noreferrer" {...props}>{children}</a>;
  }
  // A unit can have twenty files: only the one that is clicked gets loaded.
  return <Link className="mt-file__open" href={href} prefetch={false} {...props}>{children}</Link>;
}

/** The end of the tree: a unit, and what is inside. */
export default function MaterialsUnit({ at, index, words, fileAction, fileSide, unitTop }) {
  const { unit } = at;
  const about = unit.about || unit.group;
  return (
    <article
      className={`mt-unit${unit.files.length >= MANY_FILES ? " mt-unit--many" : ""}`}
      data-column={index}
      data-unit=""
      aria-label={unit.name}
    >
      <span className="mt-unit__ghost" aria-hidden="true">{unit.no}</span>
      <p className="mt-unit__where" dir={words.dir}>{words.placeName(at)}</p>
      <h2 dir="auto" lang="en">{unit.name}</h2>
      {about && <p className="mt-unit__about" dir="auto" lang="en">{about}</p>}
      {unitTop?.(at)}
      <div className="mt-files" data-list="" data-lenis-prevent>
        {/* Before the first lesson there is nothing to open, only the words above. */}
        {(unit.coach?.empty ? [] : unit.files).map((file) => {
          const { note, ...action } = fileAction(file, at);
          const meta = note || words.fileMeta(file);
          return (
            <div key={file.id} className={`mt-file${file === at.file ? " is-lead" : ""}`} data-end="">
              <OpenFile action={action}>
                <span dir="auto">{words.fileName(file)}</span>
                {meta && <small dir="auto">{meta}</small>}
              </OpenFile>
              {fileSide?.(file, at)}
            </div>
          );
        })}
      </div>
    </article>
  );
}
