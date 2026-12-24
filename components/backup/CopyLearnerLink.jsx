"use client";

// The learner's own link into the lesson, for the coach to send by WhatsApp.
// Opening it takes them straight in, and Speexify records when they did.
import { useState } from "react";
import { Copy } from "lucide-react";
import { backupCopy } from "./backupCopy";

export default function CopyLearnerLink({ url, locale = "en" }) {
  const copy = backupCopy(locale);
  const [result, setResult] = useState("");
  if (!url) return null;
  async function copyLink() {
    try {
      await navigator.clipboard.writeText(url);
      setResult("copied");
    } catch {
      setResult("show");
    }
  }
  return (
    <div className="backup-move">
      <button type="button" className="btn btn--ghost" onClick={copyLink}><Copy size={16} aria-hidden="true" /> {copy.learnerLink}</button>
      <small className="backup-move__tip" role="status">
        {result === "copied" ? copy.learnerLinkCopied : result === "show" ? <bdi dir="ltr" className="backup-move__url">{url}</bdi> : copy.learnerLinkNote}
      </small>
    </div>
  );
}
