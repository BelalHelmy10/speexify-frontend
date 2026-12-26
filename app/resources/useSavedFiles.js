// app/resources/useSavedFiles.js
"use client";

import { useCallback, useEffect, useState } from "react";

// Same keys and shape as before the bookshelf, so nobody loses their stars.
const KEYS = {
  recent: "speexify:resources:recent:v1",
  starred: "speexify:resources:favorites:v1",
  prepared: "speexify:resources:prepared:v1",
};
const LIMITS = { recent: 12, starred: 200, prepared: 24 };

function read(key) {
  try {
    const value = JSON.parse(window.localStorage.getItem(key) || "[]");
    return Array.isArray(value) ? value.filter((item) => item?.id) : [];
  } catch {
    return [];
  }
}

/** Recent, starred and prepared files, kept on this device. */
export default function useSavedFiles() {
  const [lists, setLists] = useState({ recent: [], starred: [], prepared: [] });

  useEffect(() => {
    setLists(Object.fromEntries(Object.entries(KEYS).map(([name, key]) => [name, read(key)])));
  }, []);

  const save = useCallback((name, change) => {
    // Read again first: another tab may have added something meanwhile.
    const next = change(read(KEYS[name])).slice(0, LIMITS[name]);
    try {
      window.localStorage.setItem(KEYS[name], JSON.stringify(next));
    } catch {
      // Private browsing: the list still works until the page closes.
    }
    setLists((current) => ({ ...current, [name]: next }));
  }, []);

  const entry = (file) => ({ id: file.id, title: file.title, savedAt: new Date().toISOString() });
  const add = useCallback(
    (name, file) => save(name, (list) => [entry(file), ...list.filter((item) => item.id !== file.id)]),
    [save]
  );
  const toggleStar = useCallback(
    (file) =>
      save("starred", (list) =>
        list.some((item) => item.id === file.id)
          ? list.filter((item) => item.id !== file.id)
          : [entry(file), ...list]
      ),
    [save]
  );

  return { lists, add, toggleStar };
}
