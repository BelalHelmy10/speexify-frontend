// components/materials/MaterialsShelf.jsx
"use client";

import { useEffect, useImperativeHandle, useMemo, useRef, useState } from "react";
import ShelfEngine from "./shelfEngine.mjs";
import { coverOf, LearnerFace } from "./bookStyle";

const MAX_FACES = 3;

/**
 * The shelf itself. The books are real buttons; the engine only moves them.
 * `hits` is the set of books that stand up, or null when nothing is filtered.
 */
export default function MaterialsShelf({
  shelf,
  hits = null,
  openIndex = null,
  people = [],
  words,
  showPlanned = false,
  className = "",
  onOpen,
  onClose,
  onPerson,
  ref,
}) {
  const { text, count } = words;
  const boxRef = useRef(null);
  const waveRef = useRef(null);
  const spineRefs = useRef([]);
  const labelRefs = useRef({});
  const engineRef = useRef(null);
  const [focused, setFocused] = useState(null);

  // Planned books keep their place with an empty spine, after their series.
  const spines = useMemo(() => {
    const list = shelf.books.map((book, index) => ({
      book,
      index,
      group: book.series,
      wide: book.series === "general",
      label: book.name,
      code: book.series === "trial" || book.series === "extras" ? "" : book.code.replace("C1-C2", "C1+"),
      rise: 0.84 + ((index * 37) % 11) / 90,
    }));
    if (showPlanned && shelf.planned) {
      const after = list.findLastIndex((item) => item.group === shelf.planned.series);
      list.splice(after + 1, 0, {
        book: null, index: -1, group: shelf.planned.series, wide: true,
        label: text("on_its_way", { name: shelf.planned.name }), code: "", rise: 0.86,
      });
    }
    return list;
  }, [shelf, showPlanned, text]);

  const reader = people.find((person) => person.place);
  const homeBook = openIndex ?? focused ?? reader?.place.book ?? 0;
  const home = Math.max(0, spines.findIndex((item) => item.index === homeBook));

  // The engine reads the latest values on every frame, without re-rendering.
  const latest = useRef(null);
  latest.current = {
    books: spines,
    hits: hits && new Set(spines.flatMap((item, i) => (hits.has(item.index) ? [i] : []))),
    home,
    spines: spineRefs.current,
    labels: labelRefs.current,
  };

  useEffect(() => {
    const engine = new ShelfEngine({ box: boxRef.current, wave: waveRef.current, read: () => latest.current });
    engineRef.current = engine;
    return () => engine.destroy();
  }, []);

  useEffect(() => {
    engineRef.current?.ripple();
  }, [hits, openIndex]);

  // On phones, bring the learner's book (or the one just opened) into view.
  useEffect(() => {
    const engine = engineRef.current;
    engine?.wake(400);
    const timer = window.setTimeout(() => engine?.center(home), 120);
    return () => window.clearTimeout(timer);
    // Only when a book opens or the learners arrive, not on every focus.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openIndex, reader?.id]);

  useImperativeHandle(ref, () => ({
    spineRect(index) {
      const at = spines.findIndex((item) => item.index === index);
      return spineRefs.current[at]?.getBoundingClientRect() || null;
    },
    focusBook(index) {
      const at = spines.findIndex((item) => item.index === index);
      spineRefs.current[at]?.querySelector("button")?.focus({ preventScroll: true });
    },
  }), [spines]);

  const moveFocus = (event, at) => {
    const by = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
    const end = { Home: 0, End: spines.length - 1 }[event.key];
    if (by === undefined && end === undefined) return;
    event.preventDefault();
    let next = end ?? at + by;
    while (spines[next] && !spines[next].book) next += by || 1;
    spineRefs.current[next]?.querySelector("button")?.focus({ preventScroll: true });
  };

  return (
    // The books are English and stand in reading order on both sites.
    <section className={`bs-shelf ${className}`} aria-label={text("aria")} dir="ltr">
      <div
        className="bs-shelf__box"
        ref={boxRef}
        onPointerMove={(event) => {
          if (event.pointerType === "touch") return;
          engineRef.current?.point(event.clientX - event.currentTarget.getBoundingClientRect().left);
        }}
        onPointerLeave={() => engineRef.current?.point(null)}
      >
        {spines.map((item, i) => {
          if (!item.book) {
            return (
              <div key="planned" className="bs-spine bs-spine--planned" ref={(node) => { spineRefs.current[i] = node; }}>
                <span className="bs-spine__body"><span className="bs-spine__name">{item.label}</span></span>
              </div>
            );
          }
          const { spine, ink } = coverOf(item.book);
          const open = openIndex === item.index;
          const readers = people.filter((person) => person.place?.book === item.index).slice(0, MAX_FACES);
          return (
            <div
              key={item.book.key}
              className={`bs-spine${open ? " is-open" : ""}`}
              ref={(node) => { spineRefs.current[i] = node; }}
            >
              <button
                type="button"
                className="bs-spine__body"
                style={{ background: spine, color: ink }}
                tabIndex={i === home ? 0 : -1}
                aria-expanded={open}
                aria-label={`${item.book.title}${words.comma}${count("units", item.book.unitCount)}`}
                onClick={() => (open ? onClose?.() : onOpen(item.index))}
                onFocus={() => setFocused(item.index)}
                onKeyDown={(event) => moveFocus(event, i)}
              >
                <span className="bs-spine__name">{item.label}</span>
                <span className="bs-spine__title">{item.label}</span>
                <span className="bs-spine__count" dir={words.dir}>{count("units", item.book.unitCount)}</span>
                <b>{item.code}</b>
              </button>
              {readers.map((person) => (
                <button
                  key={person.id}
                  type="button"
                  className="bs-spine__reader"
                  aria-label={person.openLabel}
                  onClick={() => onPerson(person)}
                >
                  <LearnerFace name={person.name} id={person.id} />
                  <em dir={words.dir}>{person.label}</em>
                </button>
              ))}
            </div>
          );
        })}
        <svg className="bs-shelf__wave" fill="none" strokeLinecap="round" aria-hidden="true">
          <path ref={waveRef} stroke="#f25c2e" strokeWidth="5" />
        </svg>
        {shelf.series.map((series) => (
          <span
            key={series.id}
            className="bs-shelf__label"
            ref={(node) => { labelRefs.current[series.id] = node; }}
            aria-hidden="true"
          >
            {series.name}
          </span>
        ))}
      </div>
    </section>
  );
}
