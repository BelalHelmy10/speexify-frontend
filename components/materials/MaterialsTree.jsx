// components/materials/MaterialsTree.jsx
"use client";

import { useEffect, useState } from "react";
import { ChevronRight } from "lucide-react";
import { lookUp, samePlace } from "@/lib/materialsLibrary.mjs";
import MaterialsUnit from "./MaterialsUnit";
import useTreeMotion from "./useTreeMotion";

const RESULTS = 40;

// "A2+ Speakout A2+" and "B1.1 Independent I": what is left once the series
// and the code are said.
function levelRow(book) {
  const name = book.name.replace(book.seriesName, "").trim();
  if (!book.code || name === book.code || !name) return { name: book.code || book.name };
  // "Independent I" never leaves its "I" alone on a line.
  return { code: book.code, name: name.replace(/ (I+)$/, "\u00a0$1") };
}

function buildColumns({ library, browser, words, lists, marks, results, showMore }) {
  const { path, place, hits, searching, go, openPlace, openHit } = browser;
  const { text, number, fileName } = words;

  if (searching) {
    const shown = hits.slice(0, results);
    let label = text("none");
    if (hits.length > shown.length) label = text("found_first", { n: number(shown.length), total: number(hits.length) });
    else if (hits.length) label = words.count("found", hits.length);
    return [{
      id: "results",
      key: `results ${browser.query}`,
      label,
      status: true,
      rows: shown.map((hit) => {
        const at = lookUp(library, hit);
        return {
          key: at.unit.id,
          code: at.unit.no,
          name: at.unit.name,
          note: [at.book.seriesName, at.part.label].filter(Boolean).join(", "),
          on: samePlace(place, hit),
          open: () => openHit(hit),
        };
      }),
      more: hits.length > shown.length ? { label: text("more"), open: showMore } : null,
    }];
  }

  // A learner's next unit is marked on the way to it, until the teacher is there.
  const markOn = (on, fits) => (on ? null : marks.find((mark) => mark.next && fits(mark.place)));
  const mine = lists.filter((list) => list.items.length);
  // Series that share a row show once, where the first of them would be.
  const groups = new Set();
  const seriesRows = library.series.flatMap(({ id, name, group }) => {
    if (!group) {
      return [{ key: id, name, on: path.series === id && !path.list, open: () => go({ series: id }) }];
    }
    if (groups.has(group.id)) return [];
    groups.add(group.id);
    return [{ key: group.id, name: group.name, on: path.group === group.id && !path.list, open: () => go({ group: group.id }) }];
  });
  const columns = [{
    id: "series",
    key: "series",
    label: text("series"),
    rows: [
      ...seriesRows,
      ...mine.map((list, index) => ({
        key: list.id,
        heading: index === 0 ? text("mine") : "",
        name: list.name,
        text: true,
        on: path.list === list.id,
        open: () => go({ list: list.id }),
      })),
    ],
  }];

  const list = path.list && mine.find((item) => item.id === path.list);
  if (list) {
    columns.push({
      id: "files",
      key: list.id,
      label: list.name,
      rows: list.items.map(({ id, place: at, name, note, open }) => {
        const found = at && lookUp(library, at);
        return {
          key: id,
          code: found?.unit.no,
          name: found ? found.unit.name : name,
          note: found ? [fileName(found.file), note].filter(Boolean).join(words.comma) : note,
          on: Boolean(at) && samePlace(place, at) && path.file === at.file,
          open: open || (() => openPlace(at, list.id)),
        };
      }),
    });
    return columns;
  }

  if (path.group) {
    columns.push({
      id: "book",
      key: path.group,
      label: text("book"),
      rows: library.series.filter((series) => series.group?.id === path.group).map(({ id, name }) => {
        const on = path.series === id;
        const mark = markOn(on, (at) => library.books[at.book].series === id);
        return { key: id, name, note: mark?.text, next: Boolean(mark), on, open: () => go({ series: id }) };
      }),
    });
  }

  const books = library.books.filter((book) => book.series === path.series);
  if (books.length > 1) {
    columns.push({
      id: "level",
      key: path.series,
      label: text(path.series === "coaches" ? "purpose" : "level"),
      rows: books.map((book) => {
        const on = path.book === book.index;
        const mark = markOn(on, (at) => at.book === book.index);
        return { key: book.key, ...levelRow(book), note: mark?.text, next: Boolean(mark), on, open: () => go({ series: path.series, book: book.index }) };
      }),
    });
  }

  const parts = library.books[path.book]?.parts || [];
  if (parts.length > 1) {
    columns.push({
      id: "part",
      key: `${path.book}`,
      label: text("part"),
      rows: parts.map((part, index) => {
        const on = path.part === index;
        const mark = markOn(on, (at) => at.book === path.book && at.part === index);
        return { key: part.label, name: part.label, note: mark?.text, next: Boolean(mark), on, open: () => go({ series: path.series, book: path.book, part: index }) };
      }),
    });
  }

  const units = parts[path.part]?.units || [];
  if (units.length > 1) {
    columns.push({
      id: "unit",
      key: `${path.book} ${path.part}`,
      label: text(path.series === "coaches" ? "lessons" : "units"),
      rows: units.map((unit, index) => {
        const here = { book: path.book, part: path.part, unit: index };
        const mark = marks.find((item) => samePlace(item.place, here));
        return {
          key: unit.id,
          code: unit.no,
          name: unit.name,
          note: mark?.text || (unit.opener ? text("opener") : "") || words.coachNote(unit),
          next: Boolean(mark?.next),
          on: path.unit === index,
          open: () => go({ series: path.series, ...here }),
        };
      }),
    });
  }
  return columns;
}

function Row({ row, reachable }) {
  return (
    <button
      type="button"
      className={["mt-row", row.on ? "is-on" : "", row.next ? "is-next" : "", row.text ? "mt-row--text" : ""].filter(Boolean).join(" ")}
      data-end=""
      data-picked={row.on ? "" : undefined}
      aria-expanded={row.on}
      tabIndex={reachable ? 0 : -1}
      onClick={row.open}
    >
      {row.code && <b>{row.code}</b>}
      <span className="mt-row__name">
        <span dir="auto" lang={row.text ? undefined : "en"}>{row.name}</span>
        {row.note && <small dir="auto">{row.note}</small>}
      </span>
      <ChevronRight size={18} strokeWidth={3} aria-hidden="true" />
    </button>
  );
}

function Column({ column, index, dir }) {
  const { rows, more } = column;
  const picked = rows.findIndex((row) => row.on);
  return (
    <section className={`mt-column mt-column--${column.id}`} data-column={index} aria-label={column.label}>
      <p className="mt-label" dir={dir} role={column.status ? "status" : undefined}>{column.label}</p>
      <div className="mt-list" data-list="" data-lenis-prevent>
        {rows.map((row, at) => (
          <div className="mt-list__item" key={row.key}>
            {row.heading && <p className="mt-label mt-label--inner" dir={dir}>{row.heading}</p>}
            <Row row={row} reachable={at === Math.max(0, picked)} />
          </div>
        ))}
        {more && <button type="button" className="mt-more" onClick={more.open}>{more.label}</button>}
      </div>
    </section>
  );
}

// Up and down inside a list, right to open or move on, left to go back.
function onArrows(event) {
  const target = event.target.closest(".mt-row, .mt-file__open");
  if (!target || !event.key.startsWith("Arrow")) return;
  const column = target.closest("[data-column]");
  const items = [...column.querySelectorAll(".mt-row, .mt-file__open")];
  const beside = (by) => {
    const next = event.currentTarget.querySelector(`[data-column="${Number(column.dataset.column) + by}"]`);
    return next?.querySelector(".mt-row.is-on, .is-lead .mt-file__open") || next?.querySelector(".mt-row, .mt-file__open");
  };
  let next = null;
  if (event.key === "ArrowDown") next = items[items.indexOf(target) + 1];
  else if (event.key === "ArrowUp") next = items[items.indexOf(target) - 1];
  else if (event.key === "ArrowLeft") next = beside(-1);
  else if (target.matches(".mt-row:not(.is-on)")) target.click();
  else next = beside(1);
  event.preventDefault();
  next?.focus();
}

/**
 * The picker: every list stays on the left, and what is clicked opens the
 * next list to its right, until the unit with its files.
 *
 * lists      the teacher's own files: [{ id, name, items: [{ id, place, note }] }]
 *            (an item without a place has a name and its own open())
 * marks      units to point out: [{ place, text, next }]
 * fileAction what a file does: (file, at) => props for its button or link
 * fileSide   an extra button beside it: (file, at) => element
 * unitTop    something above the files: (at) => element
 * start      shown on the right while nothing is open yet
 */
export default function MaterialsTree({ library, browser, words, lists = [], marks = [], fileAction, fileSide, unitTop, start = null }) {
  const { path, place, hits, takeFocus } = browser;
  const [more, setMore] = useState({ hits: null, count: RESULTS });
  const results = more.hits === hits ? more.count : RESULTS;

  const columns = buildColumns({
    library, browser, words, lists, marks, results,
    showMore: () => setMore({ hits, count: results + RESULTS }),
  });
  const at = place && lookUp(library, place);
  const unitKey = place && [place.book, place.part, place.unit].join(" ");
  const change = JSON.stringify([columns.map((column) => [column.key, column.rows.length]), path, unitKey]);
  const treeRef = useTreeMotion(change);

  useEffect(() => {
    if (place && takeFocus()) treeRef.current?.querySelector(".is-lead .mt-file__open")?.focus({ preventScroll: true });
  }, [place, takeFocus, treeRef]);

  const opened = [...columns.slice(1).map((column) => column.key), ...(at ? [unitKey] : [])];
  return (
    // English books, so the tree grows to the right in Arabic too.
    <div className="mt-frame" dir="ltr">
      <div className="mt-tree" ref={treeRef} onKeyDown={onArrows}>
        <svg className="mt-wires" aria-hidden="true">
          <path data-wires-quiet="" d="M0 0" />
          {opened.map((key, index) => (
            <path key={`${index} ${key}`} data-wire="" pathLength="1" d="M0 0" />
          ))}
        </svg>
        {columns.map((column, index) => (
          <Column key={`${column.id} ${column.key}`} column={column} index={index} dir={words.dir} />
        ))}
        {at && (
          <MaterialsUnit
            key={unitKey}
            at={at}
            index={columns.length}
            words={words}
            fileAction={fileAction}
            fileSide={fileSide}
            unitTop={unitTop}
          />
        )}
        {browser.atStart && start}
      </div>
    </div>
  );
}
