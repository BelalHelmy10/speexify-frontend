// components/materials/MaterialsBook.jsx
"use client";

import { useEffect, useLayoutEffect, useRef } from "react";
import { Star, X } from "lucide-react";
import { firstFile } from "@/lib/materialsShelf.mjs";
import { codeInk, coverOf, FileIcon, LearnerFace } from "./bookStyle";

const TWO_COLUMNS_FROM = 14; // units
const OPEN_MS = 760;
const ONE_PAGE_UP_TO = 700; // px, as in _shelf.scss

function animate(element, frames, options) {
  if (!element?.animate || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  element.animate(frames, { easing: "cubic-bezier(.3,.8,.3,1)", ...options });
}

// The closed book flies from its spine to the middle, then its cover turns.
function playOpening({ book, cover, leftPage, leaf, from }) {
  if (!book || !from) return;
  const to = book.getBoundingClientRect();
  if (!to.width) return;
  const dx = Math.round(from.left + from.width / 2 - (to.left + to.width / 2));
  const dy = Math.round(from.top + from.height / 2 - (to.top + to.height / 2));
  const onePage = book.offsetWidth <= ONE_PAGE_UP_TO;
  const start = `translate(${onePage ? dx : Math.round(dx - to.width * 0.06)}px,${dy}px) scale(.22)`;

  animate(book, [
    { transform: start, opacity: 0.4 },
    { opacity: 1, offset: 0.25 },
    { transform: onePage ? "none" : "translate(-18%,0) scale(.96)", offset: 0.55 },
    { transform: "none" },
  ], { duration: OPEN_MS });

  const closed = { visibility: "visible", transform: "rotateY(0)" };
  if (onePage) {
    animate(leaf, [closed, { ...closed, offset: 0.45 }, { visibility: "visible", transform: "rotateY(-100deg)" }], { duration: OPEN_MS });
    return;
  }
  animate(leaf, [closed, { ...closed, offset: 0.34 }, { visibility: "visible", transform: "rotateY(-180deg)" }], { duration: OPEN_MS, easing: "linear" });
  animate(cover, [
    { clipPath: "inset(0 0 0 50%)" },
    { clipPath: "inset(0 0 0 50%)", offset: 0.985 },
    { clipPath: "inset(0)" },
  ], { duration: OPEN_MS, easing: "linear" });
  animate(leftPage, [{ opacity: 0 }, { opacity: 0, offset: 0.72 }, { opacity: 1 }], { duration: OPEN_MS + 180, easing: "linear" });
}

/**
 * A book, open: its units on the left page, the files of one unit on the
 * right. `actions(file)` draws the buttons of the file that is picked.
 */
export default function MaterialsBook({
  shelf,
  browser,
  people = [],
  words,
  actions,
  getSpineRect,
  stars = null,
  onStar,
  footerLink,
}) {
  const { place, setPlace, page, setPage, closeBook, type, takeFocus } = browser;
  const { text, count, comma, dir, fileName, fileMeta, unitLabel } = words;
  const bookRef = useRef(null);
  const coverRef = useRef(null);
  const leftRef = useRef(null);
  const leafRef = useRef(null);
  const turnRef = useRef(null);
  const unitRef = useRef(null);
  const listRef = useRef(null);
  const shown = useRef(null);

  const book = shelf.books[place.book];
  const part = book.parts[place.part];
  const units = part.units;
  const unit = units[place.unit];
  const cover = coverOf(book);

  useLayoutEffect(() => {
    const before = shown.current;
    shown.current = place;
    if (!before || before.book !== place.book) {
      playOpening({
        book: bookRef.current,
        cover: coverRef.current,
        leftPage: leftRef.current,
        leaf: leafRef.current,
        from: getSpineRect?.(place.book),
      });
    } else if (before.unit !== place.unit || before.part !== place.part) {
      animate(turnRef.current, [
        { visibility: "visible", transform: "rotateY(0)" },
        { visibility: "visible", transform: "rotateY(-102deg)" },
      ], { duration: 380, easing: "cubic-bezier(.5,0,.6,1)" });
      animate(unitRef.current, [
        { opacity: 0, transform: "translateX(18px)" },
        { opacity: 1, transform: "none" },
      ], { duration: 420, delay: 60, fill: "backwards" });
    }
  }, [place, getSpineRect]);

  useEffect(() => {
    if (!takeFocus()) return;
    const find = (selector) => bookRef.current?.querySelector(selector);
    (find(".bs-file__actions :is(a, button):not(:disabled)") || find(".bs-file__row"))?.focus({ preventScroll: true });
  }, [place, takeFocus]);

  // Keep the open unit in sight in its list, without scrolling the page.
  useEffect(() => {
    const list = listRef.current;
    const row = list?.querySelector("[aria-current='true']");
    if (!row) return;
    const top = row.offsetTop - list.offsetTop;
    if (top < list.scrollTop) list.scrollTop = top;
    else if (top + row.offsetHeight > list.scrollTop + list.clientHeight) {
      list.scrollTop = top - list.clientHeight + row.offsetHeight * 2;
    }
  }, [place.book, place.part, place.unit]);

  const openUnit = (partIndex, unitIndex) => {
    const next = book.parts[partIndex].units[unitIndex];
    setPlace({ book: place.book, part: partIndex, unit: unitIndex, file: firstFile(next, type) });
  };
  const step = (by) => {
    if (units[place.unit + by]) return () => openUnit(place.part, place.unit + by);
    const nextPart = book.parts[place.part + by];
    return nextPart ? () => openUnit(place.part + by, by > 0 ? 0 : nextPart.units.length - 1) : null;
  };
  const previous = step(-1);
  const next = step(1);
  const readersOf = (partIndex, unitIndex) =>
    people.filter(({ place: at }) => at && at.book === place.book && at.part === partIndex && at.unit === unitIndex);
  const reader = readersOf(place.part, place.unit)[0];
  const showsSeries = !book.name.includes(book.seriesName);

  return (
    <div className="bs-stage">
      <article className={`bs-book bs-book--${page}`} ref={bookRef} aria-label={book.title} dir="ltr">
        <div className="bs-book__cover" ref={coverRef} style={{ background: cover.background }} />

        <div className="bs-page bs-page--units" ref={leftRef}>
          {/* Not <header> and <footer>: the classroom hides those tags. */}
          <div className="bs-page__head">
            {book.code && <strong style={{ color: codeInk(book) }}>{book.code}</strong>}
            <div>
              <h2>{book.name}</h2>
              <p dir={dir}>
                {count("units", book.unitCount)}{comma}{count("files", book.fileCount)}
              </p>
              {showsSeries && <p>{book.seriesName}</p>}
            </div>
            <button type="button" className="bs-round" onClick={closeBook} aria-label={text("close_book")}>
              <X size={22} strokeWidth={2.8} aria-hidden="true" />
            </button>
          </div>
          {book.parts.length > 1 && (
            <div className="bs-parts" role="group" aria-label={text("parts")}>
              {book.parts.map((item, index) => (
                <button key={item.label} type="button" aria-pressed={index === place.part} onClick={() => openUnit(index, 0)}>
                  {item.label}
                </button>
              ))}
            </div>
          )}
          <div
            className={`bs-units${units.length >= TWO_COLUMNS_FROM ? " bs-units--two" : ""}`}
            style={{ "--rows": `repeat(${Math.ceil(units.length / 2)}, min-content)` }}
            ref={listRef}
            data-lenis-prevent
          >
            {units.map((item, index) => {
              const here = readersOf(place.part, index)[0];
              const lacksType = type && !item.files.some((file) => file.type === type);
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-current={index === place.unit}
                  className={lacksType ? "is-dim" : ""}
                  title={item.name}
                  onClick={() => { openUnit(place.part, index); setPage("files"); }}
                >
                  <i>{item.no}</i>
                  <span>{item.name}</span>
                  {here && <LearnerFace name={here.name} id={here.id} />}
                  {here && <span className="bs-hidden">{here.label}</span>}
                </button>
              );
            })}
          </div>
        </div>

        <div className="bs-page bs-page--files">
          <div className="bs-unit" ref={unitRef}>
            <span className="bs-unit__ghost" aria-hidden="true">{unit.no}</span>
            <button type="button" className="bs-unit__all" onClick={() => setPage("units")}>{text("all_units")}</button>
            <p className="bs-unit__group" dir={reader ? dir : "ltr"}>
              {reader ? reader.label : unit.group || (unit.no ? `${part.label ? `${part.label}, ` : ""}${unitLabel(unit)}` : part.label)}
            </p>
            <h3 dir="auto">{unit.name}</h3>
            <div className="bs-files" data-lenis-prevent>
              {unit.files.map((file, index) => {
                const picked = index === place.file;
                const starred = stars?.has(file.id);
                return (
                  <div className={`bs-file${picked ? " is-picked" : ""}`} key={file.id}>
                    <button
                      type="button"
                      className="bs-file__row"
                      aria-expanded={picked}
                      onClick={() => setPlace({ ...place, file: picked ? -1 : index })}
                    >
                      <FileIcon type={file.type} />
                      <span className="bs-lines">
                        <b dir="auto">{fileName(file)}</b>
                        <span dir="auto">{fileMeta(file)}</span>
                      </span>
                    </button>
                    {stars && (
                      <button
                        type="button"
                        className="bs-file__star"
                        aria-pressed={starred}
                        aria-label={text(starred ? "unstar" : "star")}
                        title={text(starred ? "unstar" : "star")}
                        onClick={() => onStar(file)}
                      >
                        <Star size={22} aria-hidden="true" />
                      </button>
                    )}
                    {picked && (
                      <div className="bs-file__actions">
                        {file.note && <p dir="auto">{file.note}</p>}
                        {actions(file, { book, part, unit })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
            <div className="bs-unit__foot">
              <button type="button" onClick={previous || undefined} disabled={!previous}>{text("prev_unit")}</button>
              <button type="button" onClick={next || undefined} disabled={!next}>{text("next_unit")}</button>
              {footerLink?.({ book, part, unit })}
            </div>
          </div>
        </div>

        <div className="bs-leaf" ref={leafRef} aria-hidden="true">
          <div className="bs-leaf__cover" style={{ background: cover.background, color: cover.ink }}>
            <b>{book.code}</b>
            <span>{book.name}</span>
          </div>
          <div className="bs-leaf__paper" />
        </div>
        <div className="bs-turn" ref={turnRef} aria-hidden="true" />
      </article>
    </div>
  );
}
