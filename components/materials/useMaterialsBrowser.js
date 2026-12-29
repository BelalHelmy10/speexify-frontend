// components/materials/useMaterialsBrowser.js
"use client";

import { useCallback, useDeferredValue, useMemo, useRef, useState } from "react";
import { fillPath, pathTo, searchLibrary, stepBack } from "@/lib/materialsLibrary.mjs";

const NOWHERE = {};

/**
 * Where the teacher is in the tree. `path` holds what is picked in every
 * list, left to right ({ group, series, book, part, unit, file }); a list of the
 * teacher's own files is `{ list }` instead of a series. `place` is the unit
 * open at the end of it, or null.
 */
export default function useMaterialsBrowser(library) {
  const [path, setPath] = useState(NOWHERE);
  const [query, setQueryText] = useState("");
  // While searching, the results stay on the left and one may be open.
  const [resultOpen, setResultOpen] = useState(false);

  const searching = query.trim().length > 0;
  const deferredQuery = useDeferredValue(query);
  const hits = useMemo(
    () => (searching ? searchLibrary(library, deferredQuery) : null),
    [library, searching, deferredQuery]
  );

  // Enter in the search box moves the keyboard on to the unit it opens.
  const wantsFocus = useRef(false);
  const takeFocus = useCallback(() => {
    const wanted = wantsFocus.current;
    wantsFocus.current = false;
    return wanted;
  }, []);

  const setQuery = useCallback((next) => {
    setQueryText(next);
    setResultOpen(false);
  }, []);
  const go = useCallback((next) => setPath(fillPath(library, next)), [library]);
  const openPlace = useCallback((place, list) => {
    setQuery("");
    setPath({ ...pathTo(library, place), list });
  }, [library, setQuery]);
  const openHit = useCallback((hit) => {
    setPath(pathTo(library, { ...hit, file: hit.files[0] }));
    setResultOpen(true);
  }, [library]);
  const openBest = useCallback(() => {
    const [best] = searchLibrary(library, query);
    if (!best) return;
    wantsFocus.current = true;
    openHit(best);
  }, [library, query, openHit]);

  const back = useCallback(() => {
    if (searching) setQuery("");
    else if (path.list) setPath(path.unit == null ? NOWHERE : { list: path.list });
    else setPath(stepBack(library, path));
  }, [searching, setQuery, path, library]);
  const reset = useCallback(() => {
    setQuery("");
    setPath(NOWHERE);
  }, [setQuery]);

  const { book, part, unit, file = 0 } = path;
  const place = useMemo(
    () => (unit == null || (searching && !resultOpen) ? null : { book, part, unit, file }),
    [book, part, unit, file, searching, resultOpen]
  );

  return {
    path, place, query, searching, hits,
    setQuery, go, openPlace, openHit, openBest, takeFocus, back, reset,
    atStart: !searching && !path.group && !path.series && !path.list,
  };
}
