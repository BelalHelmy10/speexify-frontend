// components/materials/MaterialsResults.jsx
"use client";

import { useEffect, useState } from "react";
import { lookUp } from "@/lib/materialsShelf.mjs";
import { MiniBook } from "./bookStyle";

const PAGE = 24;
const FILES_PER_UNIT = 4;

export default function MaterialsResults({ shelf, browser, words, children }) {
  const { text, count, fileName } = words;
  const { found, query, level, type, openPlace } = browser;
  const [shown, setShown] = useState(PAGE);

  useEffect(() => setShown(PAGE), [found]);
  if (!found) return null;

  return (
    <div className="bs-results">
      {children}
      <p className="bs-results__head" role="status">
        <b>
          {found.total
            ? text("found_in", { files: count("files", found.total), books: count("books", found.books.size) })
            : text("none", { q: query.trim() })}
        </b>
        <span>{text(!found.total ? "none_hint" : level || type ? "filters_on" : "found_hint")}</span>
      </p>
      <div className="bs-results__list" data-lenis-prevent>
        {found.hits.slice(0, shown).map((hit) => {
          const { book, part, unit } = lookUp(shelf, { ...hit, file: 0 });
          const open = (file) => openPlace({ book: hit.book, part: hit.part, unit: hit.unit, file });
          return (
            <div className="bs-result" key={unit.id}>
              <button type="button" className="bs-result__unit" onClick={() => open(hit.files[0])}>
                <MiniBook book={book} label={book.series === "trial" ? undefined : part.label} />
                <span className="bs-lines">
                  <b dir="auto">{unit.no ? `${unit.no}  ` : ""}{unit.name}</b>
                  <span dir="auto">{book.title}{unit.group ? `, ${unit.group}` : ""}</span>
                </span>
              </button>
              <span className="bs-result__files">
                {hit.files.slice(0, FILES_PER_UNIT).map((index) => (
                  <button type="button" key={index} dir="auto" onClick={() => open(index)}>
                    {fileName(unit.files[index])}
                  </button>
                ))}
              </span>
            </div>
          );
        })}
        {found.hits.length > shown && (
          <button type="button" className="bs-results__more" onClick={() => setShown((n) => n + PAGE)}>
            {text("more")}
          </button>
        )}
      </div>
    </div>
  );
}
