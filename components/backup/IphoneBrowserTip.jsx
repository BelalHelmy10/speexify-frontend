"use client";

// Google supports joining from an iPhone's browser in Safari. In Chrome there,
// the same link failed on a real phone, so other iPhone browsers get this tip.
import { useState, useSyncExternalStore } from "react";
import { backupCopy } from "./backupCopy";

const never = () => () => {};
export const otherIphoneBrowser = () => /iPhone|iPad/.test(navigator.userAgent) && /CriOS|FxiOS|EdgiOS|GSA\//.test(navigator.userAgent);

export default function IphoneBrowserTip({ url, sessionId, locale = "en" }) {
  const copy = backupCopy(locale);
  const [result, setResult] = useState("");
  const needed = useSyncExternalStore(never, otherIphoneBrowser, () => false);
  if (!needed || !url) return null;
  async function copyLink() {
    try {
      await navigator.clipboard.writeText(url);
      setResult("copied");
    } catch {
      setResult("show");
    }
  }
  return (
    <small className="backup-move__tip">
      {copy.iphoneTip}{" "}
      {result === "show"
        ? <bdi dir="ltr">{url.replace("https://", "")}</bdi>
        // Copied to open in Safari, so it is this person on their way in.
        : <button type="button" onClick={copyLink} data-session-join={sessionId}>{result === "copied" ? copy.linkCopied : copy.copyLink}</button>}
    </small>
  );
}
