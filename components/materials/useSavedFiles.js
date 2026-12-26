// components/materials/useSavedFiles.js
"use client";

import { useCallback, useEffect, useState } from "react";
import { toggleSaved } from "@/lib/savedFiles.mjs";

// Same keys and shape as in the earlier pickers, so nobody loses their files.
const KEYS = {
  saved: "speexify:resources:favorites:v1",
  recent: "speexify:resources:recent:v1",
};
const OLD_PREPARED = "speexify:resources:prepared:v1";
const LIMITS = { saved: 200, recent: 24 };
const EMPTY = { saved: [], recent: [] };

function read(key) {
  try {
    const value = JSON.parse(window.localStorage.getItem(key) || "[]");
    return Array.isArray(value) ? value.filter((item) => item?.id) : [];
  } catch {
    return [];
  }
}

// Files opened in the Prep Room used to be a list of their own.
function withPrepared(recent) {
  return [...recent, ...read(OLD_PREPARED).filter((item) => !recent.some(({ id }) => id === item.id))];
}

const entry = (file) => ({ id: file.id, title: file.title, savedAt: new Date().toISOString() });

/** Saved and recently opened files, kept on this device. */
export default function useSavedFiles() {
  const [lists, setLists] = useState(EMPTY);

  const reload = useCallback(
    () => setLists({ saved: read(KEYS.saved), recent: withPrepared(read(KEYS.recent)) }),
    []
  );
  useEffect(() => {
    reload();
    // Saved in another tab, while a lesson is open in this one.
    const onStorage = (event) => {
      if (!event.key || Object.values(KEYS).includes(event.key)) reload();
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [reload]);

  const write = useCallback((name, change) => {
    // Read again first: another tab may have added something meanwhile.
    const next = change(read(KEYS[name])).slice(0, LIMITS[name]);
    try {
      window.localStorage.setItem(KEYS[name], JSON.stringify(next));
    } catch {
      // Private browsing: the list still works until the page closes.
    }
    setLists((current) => ({ ...current, [name]: name === "recent" ? withPrepared(next) : next }));
  }, []);

  const addRecent = useCallback(
    (file) => write("recent", (list) => [entry(file), ...list.filter((item) => item.id !== file.id)]),
    [write]
  );
  const toggle = useCallback(
    (file, learnerId = null) => write("saved", (list) => toggleSaved(list, entry(file), learnerId)),
    [write]
  );

  return { lists, reload, addRecent, toggle };
}
