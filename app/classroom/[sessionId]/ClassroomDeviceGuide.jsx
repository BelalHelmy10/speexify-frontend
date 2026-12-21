"use client";

import { useState } from "react";
import {
  AppWindow,
  Ban,
  Check,
  Copy,
  ExternalLink,
  MicOff,
  RefreshCw,
  RotateCw,
  Settings,
  Smartphone,
  VideoOff,
} from "lucide-react";
import { androidBrowserIntent } from "@/lib/inAppBrowser.mjs";
import { fixStepsFor, SPEEXIFY_IOS_APP_URL } from "@/lib/mediaAccess.mjs";
import { useClassroomText } from "./classroomText";

const CAUSE_ICONS = {
  blocked: Ban,
  dismissed: Ban,
  system: Settings,
  in_use: AppWindow,
  inapp: Smartphone,
  unsupported: Smartphone,
};

function titleKey(cause, kind) {
  if (cause === "inapp" || cause === "unsupported") return `cr_fix_title_${cause}`;
  return `cr_fix_title_${cause}_${kind}`;
}

function canWatchPermissions() {
  return typeof navigator !== "undefined" && typeof navigator.permissions?.query === "function";
}

/**
 * What is wrong with the camera or microphone, and the exact steps that fix
 * it on this browser and device. Used on the ready check and from the
 * warning on the classroom's camera and microphone buttons.
 *
 *  problem   { cause, kind }   kind is "audio", "video" or "both"
 *  env       from describeEnvironment()
 *  onRetry   asks the browser again; the parent shows the outcome
 *  feedback  "still" | "fixed" | null, the outcome of the last try
 */
export default function ClassroomDeviceGuide({
  problem,
  env,
  onRetry,
  retrying = false,
  feedback = null,
  onClose,
  closeLabelKey = "cr_fix_action_close",
  headingId,
}) {
  const ct = useClassroomText();
  const [copied, setCopied] = useState(false);
  if (!problem) return null;

  const { cause, kind } = problem;
  const { steps, actions } = fixStepsFor(cause, env, kind);
  const Icon = CAUSE_ICONS[cause] || (kind === "audio" ? MicOff : VideoOff);
  const vars = { browser: env?.browserName || "" };
  // Only a browser setting is noticed by itself; a phone or computer
  // setting needs the browser restarted, which the steps say.
  const showAutoHint = (cause === "blocked" || cause === "dismissed") && actions.includes("retry") && canWatchPermissions();

  const copyLink = async () => {
    const href = window.location.href;
    try {
      await navigator.clipboard.writeText(href);
    } catch {
      // Older webviews: select a hidden field and copy from it.
      const field = document.createElement("textarea");
      field.value = href;
      field.setAttribute("readonly", "");
      field.style.position = "fixed";
      field.style.opacity = "0";
      document.body.appendChild(field);
      field.select();
      try {
        document.execCommand("copy");
      } catch {
        // Nothing more to try; the link stays in the address bar.
      }
      field.remove();
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2500);
  };

  return (
    <section className={`cr-fix cr-fix--${cause}`} aria-labelledby={headingId}>
      <div className="cr-fix__head">
        <span className="cr-fix__icon" aria-hidden="true">
          <Icon size={18} />
        </span>
        <div className="cr-fix__heading">
          <h2 id={headingId} className="cr-fix__title">{ct(titleKey(cause, kind))}</h2>
          {env?.label && (
            <span className="cr-fix__device" dir="ltr">{env.label}</span>
          )}
        </div>
      </div>

      <ol className="cr-fix__steps">
        {steps.map((key, index) => (
          <li key={key} className="cr-fix__step">
            <span className="cr-fix__step-number" aria-hidden="true">{index + 1}</span>
            <span>{ct(key, vars)}</span>
          </li>
        ))}
      </ol>

      {showAutoHint && <p className="cr-fix__hint">{ct("cr_fix_auto_hint")}</p>}

      <div className="cr-fix__feedback" role="status" aria-live="polite">
        {feedback === "still" && <span className="cr-fix__feedback-still">{ct("cr_fix_still")}</span>}
        {feedback === "fixed" && (
          <span className="cr-fix__feedback-fixed">
            <Check size={14} aria-hidden="true" /> {ct("cr_fix_fixed")}
          </span>
        )}
      </div>

      <div className="cr-fix__actions">
        {actions.includes("retry") && onRetry && (
          <button
            type="button"
            className={`cr-fix__btn ${actions[0] === "retry" ? "cr-fix__btn--primary" : ""}`}
            onClick={onRetry}
            disabled={retrying}
          >
            <RotateCw size={15} aria-hidden="true" className={retrying ? "cr-fix__spin" : ""} />
            {ct(retrying ? "cr_fix_action_trying" : "cr_fix_action_retry")}
          </button>
        )}
        {actions.includes("reload") && (
          <button
            type="button"
            className={`cr-fix__btn ${actions[0] === "reload" ? "cr-fix__btn--primary" : ""}`}
            onClick={() => window.location.reload()}
          >
            <RefreshCw size={15} aria-hidden="true" />
            {ct("cr_fix_action_reload")}
          </button>
        )}
        {actions.includes("chrome") && typeof window !== "undefined" && (
          <a className="cr-fix__btn cr-fix__btn--primary" href={androidBrowserIntent(window.location.href)}>
            <ExternalLink size={15} aria-hidden="true" />
            {ct("cr_fix_action_chrome")}
          </a>
        )}
        {actions.includes("copy") && (
          <button type="button" className="cr-fix__btn" onClick={copyLink}>
            {copied ? <Check size={15} aria-hidden="true" /> : <Copy size={15} aria-hidden="true" />}
            {ct(copied ? "cr_fix_action_copied" : "cr_fix_action_copy")}
          </button>
        )}
        {actions.includes("app") && (
          <a className="cr-fix__btn" href={SPEEXIFY_IOS_APP_URL} target="_blank" rel="noopener noreferrer">
            <Smartphone size={15} aria-hidden="true" />
            {ct("cr_fix_action_app")}
          </a>
        )}
        {onClose && (
          <button type="button" className="cr-fix__btn cr-fix__btn--ghost" onClick={onClose}>
            {ct(closeLabelKey)}
          </button>
        )}
      </div>
    </section>
  );
}
