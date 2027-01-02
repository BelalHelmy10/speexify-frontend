"use client";

// One session's feedback, one thing at a time. The same coral dot travels
// from page to page and, at the end, opens up into the last one.
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { ArrowLeft, ArrowRight, ListChecks, X } from "lucide-react";
import { canFix, dropFullStop, messageSize } from "@/lib/feedbackSentences.mjs";
import { Dot, FixRow, SoundCard, WithDot, WordRow } from "./FeedbackPieces";
import { createDot, play } from "./dotMotion";

const MAX_FIXES = 6;
const MAX_WORDS = 8;
const MAX_SOUNDS = 4;

export function storyPages(entry) {
  const fixes = entry.fixes.slice(0, MAX_FIXES);
  const left =
    Math.max(0, entry.fixes.length - MAX_FIXES) + Math.max(0, entry.words.length - MAX_WORDS) + Math.max(0, entry.sounds.length - MAX_SOUNDS);
  return [
    entry.message && { kind: "message" },
    ...fixes.map((fix) => ({ kind: "fix", fix })),
    entry.words.length && { kind: "words", items: entry.words.slice(0, MAX_WORDS) },
    entry.sounds.length && { kind: "sounds", items: entry.sounds.slice(0, MAX_SOUNDS) },
    entry.about && { kind: "text", title: "about", items: [{ id: "about", title: "", text: entry.about }] },
    entry.notes.length && { kind: "text", title: "notes", items: entry.notes },
    { kind: "end", left },
  ]
    .filter(Boolean)
    .map((page, index) => ({ ...page, key: `${index}-${page.kind}` }));
}

function Voice({ text }) {
  const list = dropFullStop(text).split(/\s+/);
  // Word by word, as spoken, but never more than two seconds in all.
  const pace = `${Math.min(80, Math.round(1800 / list.length))}ms`;
  return list.map((word, index) => (
    <span key={`${index}-${word}`}>
      <span className="fsp-voice" style={{ "--i": index, "--pace": pace }}>
        {word}
        {index === list.length - 1 && <Dot />}
      </span>{" "}
    </span>
  ));
}

function Page({ page, entry, c, when, nextSession, fixRef, getDot, onFixed, fixed }) {
  if (page.kind === "message") {
    return (
      <>
        <p className="fsp-label">{c.from(entry.coach)} · {when.short}</p>
        <h2 className={`fsp-speech is-${messageSize(entry.message)}`} dir="auto"><Voice text={entry.message} /></h2>
        <p className="fsp-label" dir="auto">{entry.title}</p>
      </>
    );
  }
  if (page.kind === "fix") {
    return (
      <>
        <p className="fsp-label">{canFix(page.fix) && fixed ? c.nowSay : c.youSaid}</p>
        <FixRow ref={fixRef} fix={page.fix} c={c} getDot={getDot} onDone={onFixed} />
      </>
    );
  }
  if (page.kind === "words") {
    return (
      <>
        <h2><WithDot text={c.words} /></h2>
        <p className="fsp-label">{c.wordsHint}</p>
        <div className="fsp-words">{page.items.map((w, index) => <WordRow key={w.id} item={w} startOpen={index === 0} />)}</div>
      </>
    );
  }
  if (page.kind === "sounds") {
    const marked = page.items.some((s) => s.syllables.some((x) => x.stressed));
    return (
      <>
        <h2>{marked ? c.sounds : <WithDot text={c.sounds} />}</h2>
        <div className="fsp-sounds">{page.items.map((s) => <SoundCard key={s.id} item={s} c={c} />)}</div>
      </>
    );
  }
  if (page.kind === "text") {
    return (
      <>
        <h2><WithDot text={c[page.title]} /></h2>
        <div className="fsp-notes">
          {page.items.map((n) => (
            <div key={n.id}>
              {n.title && <b dir="auto">{n.title}</b>}
              {n.text && <p dir="auto">{n.text}</p>}
            </div>
          ))}
        </div>
      </>
    );
  }
  const closing = entry.nextSteps || c.allDone(when.day);
  return (
    <>
      {entry.nextSteps && <p className="fsp-label">{c.before}</p>}
      <h2 className={`fsp-speech is-${messageSize(closing)}`} dir="auto"><WithDot text={dropFullStop(closing)} /></h2>
      {page.left > 0 && <p className="fsp-label">{c.more(page.left)}</p>}
      {nextSession && <p className="fsp-label">{c.nextSession(nextSession)}</p>}
    </>
  );
}

export default function FeedbackStory({ entry, c, locale, prefix, when, nextSession, onClose, onFinish }) {
  const pages = useMemo(() => storyPages(entry), [entry]);
  const [index, setIndex] = useState(0);
  const [leaving, setLeaving] = useState(null);
  const [fixed, setFixed] = useState(false);
  const shell = useRef(null);
  const primary = useRef(null);
  const fixRow = useRef(null);
  const dot = useRef(null);
  const busy = useRef(false);
  const swipe = useRef(null);
  const page = pages[index];
  const isLast = index === pages.length - 1;
  const needsFix = page.kind === "fix" && canFix(page.fix) && !fixed;

  useEffect(() => {
    dot.current = createDot();
    const before = document.activeElement;
    const overflow = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
    primary.current?.focus({ preventScroll: true });
    return () => {
      dot.current?.remove();
      document.documentElement.style.overflow = overflow;
      window.speechSynthesis?.cancel();
      before?.focus?.({ preventScroll: true });
    };
  }, []);

  useEffect(() => {
    if (isLast) onFinish?.();
    // Once, when the last page is reached.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isLast]);

  const go = useCallback(
    async (step) => {
      if (busy.current) return;
      if (step > 0 && needsFix) {
        if (!fixRow.current || fixRow.current.isBusy()) return;
        busy.current = true;
        await fixRow.current.run(true);
        busy.current = false;
        return;
      }
      if (fixRow.current?.isBusy()) return;
      const next = index + step;
      if (next < 0) return;
      if (next >= pages.length) {
        onClose();
        return;
      }
      busy.current = true;
      const seat = shell.current?.querySelector(".fsp-leaf .fsp-dot");
      if (step > 0 && seat) dot.current.lift(seat);
      setLeaving({ page, fixed, step, from: step > 0 && seat ? { ...dot.current.position } : null });
      setFixed(false);
      setIndex(next);
    },
    [fixed, index, needsFix, onClose, page, pages.length]
  );

  // The new page is in place over the old one: bring it in.
  useLayoutEffect(() => {
    if (!leaving) return;
    const leaf = shell.current.querySelector(".fsp-leaf:not(.is-leaving)");
    const seat = leaf.querySelector(".fsp-dot");
    (async () => {
      if (leaving.from && page.kind === "end") {
        dot.current.hide();
        const box = leaf.getBoundingClientRect();
        const at = `${leaving.from.x - box.left}px ${leaving.from.y - box.top}px`;
        const reach = Math.hypot(box.width, box.height);
        await play(leaf, [{ clipPath: `circle(6px at ${at})` }, { clipPath: `circle(${reach}px at ${at})` }], 760, "cubic-bezier(.7,0,.2,1)", "none");
      } else if (leaving.from && seat) {
        play(leaf, [{ opacity: 0 }, { opacity: 1 }], 280, "ease", "none");
        await dot.current.land(seat, 600, 46);
      } else {
        dot.current.hide();
        await play(leaf, [{ opacity: 0 }, { opacity: 1 }], 240, "ease", "none");
      }
      busy.current = false;
      setLeaving(null);
    })();
    // Runs once for each page change, which is when `leaving` is set.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index]);

  useEffect(() => {
    const onKey = (event) => {
      const forward = locale === "ar" ? "ArrowLeft" : "ArrowRight";
      const back = locale === "ar" ? "ArrowRight" : "ArrowLeft";
      if (event.key === "Escape") onClose();
      else if (event.key === forward) go(1);
      else if (event.key === back) go(-1);
      else if (event.key === "Tab") {
        const all = [...shell.current.querySelectorAll("button:not(:disabled), a[href]")].filter((el) => !el.closest(".is-leaving"));
        const at = all.indexOf(document.activeElement);
        event.preventDefault();
        all[(at + (event.shiftKey ? -1 : 1) + all.length) % all.length]?.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [go, locale, onClose]);

  const Back = locale === "ar" ? ArrowRight : ArrowLeft;
  const leaves = leaving ? [{ page: leaving.page, fixed: leaving.fixed, old: true }, { page, fixed }] : [{ page, fixed }];

  return createPortal(
    <div
      ref={shell}
      className="fsp fsp-story"
      data-kind={page.kind}
      dir={locale === "ar" ? "rtl" : "ltr"}
      role="dialog"
      aria-modal="true"
      aria-label={c.title}
      onPointerDown={(event) => {
        swipe.current = event.pointerType === "mouse" ? null : event.clientX;
      }}
      onPointerUp={(event) => {
        if (swipe.current === null) return;
        const moved = event.clientX - swipe.current;
        swipe.current = null;
        if (Math.abs(moved) > 60) go(moved < 0 === (locale !== "ar") ? 1 : -1);
      }}
    >
      <div className="fsp-leaves" aria-live="polite">
        {leaves.map((leaf) => (
          <div key={leaf.page.key} className={`fsp-leaf is-${leaf.page.kind}${leaf.old ? " is-leaving" : ""}`} aria-hidden={leaf.old || undefined}>
            <div>
              <Page
                page={leaf.page}
                entry={entry}
                c={c}
                when={when}
                nextSession={nextSession}
                fixRef={leaf.old ? undefined : fixRow}
                getDot={() => dot.current}
                fixed={leaf.fixed}
                onFixed={() => setFixed(true)}
              />
            </div>
          </div>
        ))}
      </div>
      <div className="fsp-bars" aria-hidden="true">
        {pages.map((p, i) => <i key={p.key} className={i <= index ? "is-on" : undefined}><b /></i>)}
      </div>
      <div className="fsp-controls">
        <button type="button" className="fsp-round" onClick={onClose} aria-label={c.close}><X size={22} aria-hidden="true" /></button>
        <Link href={`${prefix}/dashboard/feedback/${entry.id}`} className="fsp-quiet" onClick={onClose}>
          <ListChecks size={18} aria-hidden="true" />
          {c.onePage}
        </Link>
      </div>
      <div className="fsp-foot">
        <button type="button" className="fsp-round" onClick={() => go(-1)} disabled={index === 0} aria-label={c.back}><Back size={22} aria-hidden="true" /></button>
        <button type="button" ref={primary} className="fsp-cta" onClick={() => go(1)}>{isLast ? c.done : needsFix ? c.fixIt : c.next}</button>
      </div>
    </div>,
    document.body
  );
}
