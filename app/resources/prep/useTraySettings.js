// app/resources/prep/useTraySettings.js

import { useCallback, useEffect, useState } from "react";
import { defaultTraySettings, readTraySettings } from "./trayModel.mjs";

const STORAGE_KEY = "spx_pencil_tray";
// On a phone the lesson gets the screen: the tools stay folded until asked for.
const SMALL_SCREEN = "(max-width: 640px), (max-height: 500px)";

/** Colours, sizes and whether the tray is folded. This person's own, on this device. */
export default function useTraySettings(isTeacher) {
  const [settings, setSettings] = useState(() => defaultTraySettings({ isTeacher }));
  const [folded, setFolded] = useState(false);

  // Read after the first paint: the server can't know them.
  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved) setSettings(readTraySettings(JSON.parse(saved), { isTeacher }));
    } catch { /* private browsing: the normal colours are fine */ }
  }, [isTeacher]);

  useEffect(() => {
    const query = window.matchMedia(SMALL_SCREEN);
    const follow = () => setFolded(query.matches);
    follow();
    query.addEventListener("change", follow);
    return () => query.removeEventListener("change", follow);
  }, []);

  const updateSettings = useCallback((part, key, value) => {
    setSettings((previous) => {
      const next = { ...previous, [part]: { ...previous[part], [key]: value } };
      try { window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next)); } catch { /* as above */ }
      return next;
    });
  }, []);

  return { settings, updateSettings, folded, setFolded };
}
