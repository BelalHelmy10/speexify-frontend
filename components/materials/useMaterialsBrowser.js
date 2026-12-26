// components/materials/useMaterialsBrowser.js
"use client";

import { useCallback, useDeferredValue, useMemo, useRef, useState } from "react";
import { firstFile, matchingBooks, searchShelf } from "@/lib/materialsShelf.mjs";

/**
 * What the teacher is doing at the shelf: typing, filtering, reading a book.
 * `place` is the open book, unit and file ({ book, part, unit, file }); a file
 * of -1 means the unit is open with nothing picked.
 */
export default function useMaterialsBrowser(shelf, people = []) {
  const [query, setQuery] = useState("");
  const [level, setLevel] = useState("");
  const [type, setType] = useState("");
  const [place, setPlace] = useState(null);
  // Phones show one page of the book at a time: "units" or "files".
  const [page, setPage] = useState("files");

  const searching = query.trim().length > 0;
  const deferredQuery = useDeferredValue(query);
  const found = useMemo(
    () => (searching && deferredQuery.trim() ? searchShelf(shelf, deferredQuery, { level, type }) : null),
    [shelf, searching, deferredQuery, level, type]
  );
  const hits = useMemo(() => {
    if (found) return found.books;
    return level || type ? matchingBooks(shelf, { level, type }) : null;
  }, [shelf, found, level, type]);

  // Choosing a search result removes it from the page, so the keyboard has to
  // continue at the file it opened.
  const focusFile = useRef(false);
  const takeFocus = useCallback(() => {
    const wanted = focusFile.current;
    focusFile.current = false;
    return wanted;
  }, []);

  // A search result or a shortcut: go straight to that file.
  const openPlace = useCallback((next) => {
    focusFile.current = searching;
    setQuery("");
    setPlace(next);
    setPage("files");
  }, [searching]);

  // Enter in the search box opens the best match.
  const openBest = useCallback(() => {
    if (!query.trim()) return;
    const [best] = searchShelf(shelf, query, { level, type }).hits;
    if (best) openPlace({ book: best.book, part: best.part, unit: best.unit, file: best.files[0] });
  }, [shelf, query, level, type, openPlace]);

  // A spine: open where a learner is, else at the chosen level, else page one.
  const openBook = useCallback(
    (index) => {
      const book = shelf.books[index];
      if (!book) return;
      const reader = people.find((person) => person.place?.book === index);
      if (reader) {
        const { part, unit } = reader.place;
        openPlace({ book: index, part, unit, file: firstFile(book.parts[part].units[unit], type) });
        setPage("units");
        return;
      }
      const part = Math.max(0, book.parts.findIndex((item) => level && item.label.slice(0, 2) === level));
      openPlace({ book: index, part, unit: 0, file: firstFile(book.parts[part].units[0], type) });
      setPage("units");
    },
    [shelf, people, level, type, openPlace]
  );

  const closeBook = useCallback(() => setPlace(null), []);
  const reset = useCallback(() => {
    setQuery("");
    setLevel("");
    setType("");
    setPlace(null);
  }, []);

  return {
    query, setQuery, level, setLevel, type, setType, searching, found, hits,
    place, setPlace, page, setPage, openPlace, openBook, openBest, takeFocus, closeBook, reset,
  };
}
