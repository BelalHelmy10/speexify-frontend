"use client";

// The learner's feedback: every session on one line, each with its own page,
// and everything their coaches corrected, gathered from all of them.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useParams, usePathname } from "next/navigation";
import { ArrowLeft, ArrowRight } from "lucide-react";
import api from "@/lib/api";
import useAuth from "@/hooks/useAuth";
import { formatNumber, getIntlLocale } from "@/utils/locale";
import { feedbackCopy } from "./feedbackCopy";
import useFeedbackLibrary, { isUnread } from "./useFeedbackLibrary";
import FeedbackHero, { firstSentence } from "./FeedbackHero";
import FeedbackArticle from "./FeedbackArticle";
import FeedbackStory from "./FeedbackStory";
import { FixRow, SoundCard, WordRow } from "./FeedbackPieces";
import { createDot } from "./dotMotion";

const VIEWS = ["sessions", "fixes", "words", "sounds"];
const FIRST_SHOWN = 12;

function useDates(locale, timezone) {
  return useCallback(
    (value) => {
      const date = new Date(value);
      const format = (options) => date.toLocaleString(getIntlLocale(locale), { timeZone: timezone || undefined, ...options });
      return {
        short: format({ weekday: "short", day: "numeric", month: "short" }),
        day: format({ weekday: "long" }),
        dayNumber: date.toLocaleString("en-US", { timeZone: timezone || undefined, day: "numeric" }),
        full: format({ weekday: "long", day: "numeric", month: "long", hour: "numeric", minute: "2-digit" }),
      };
    },
    [locale, timezone]
  );
}

function Thread({ entries, selectedId, c, dates, prefix }) {
  const [all, setAll] = useState(false);
  const at = entries.findIndex((e) => e.id === selectedId);
  const shown = all || at >= FIRST_SHOWN ? entries : entries.slice(0, FIRST_SHOWN);
  return (
    <div className="fsp-threadbox">
      <ol className="fsp-thread">
        {shown.map((entry) => (
          <li key={entry.id} className={`${isUnread(entry) ? "is-new" : ""}${entry.id === selectedId ? " is-on" : ""}`}>
            <Link href={`${prefix}/dashboard/feedback/${entry.id}`} scroll={false} aria-current={entry.id === selectedId ? "page" : undefined}>
              <small>{dates(entry.startAt).short}{isUnread(entry) && <span className="fsp-sr"> · {c.unread}</span>}</small>
              <b dir="auto">{entry.title}</b>
              {entry.message && <span dir="auto">{firstSentence(entry.message)}</span>}
            </Link>
          </li>
        ))}
      </ol>
      {shown.length < entries.length && <button type="button" className="fsp-quiet" onClick={() => setAll(true)}>{c.earlier}</button>}
    </div>
  );
}

function Shelf({ view, entries, c, dates, prefix }) {
  const [open, setOpen] = useState(false);
  const dot = useRef(null);
  useEffect(() => {
    dot.current = createDot();
    return () => dot.current?.remove();
  }, []);
  const from = (entry) => <Link className="fsp-from" href={`${prefix}/dashboard/feedback/${entry.id}`}>{dates(entry.startAt).short}</Link>;
  const items = entries.flatMap((entry) => entry[view].map((item) => ({ entry, item, key: `${entry.id}-${item.id}` })));
  const empty = { fixes: c.noFixes, words: c.noWords, sounds: c.noSounds }[view];
  if (!items.length) return <p className="fsp-intro">{empty}</p>;
  return (
    <section className="fsp-shelf">
      <div className="fsp-shelf__top">
        <p className="fsp-intro">{{ fixes: c.fixesIntro, words: c.wordsIntro, sounds: c.soundsIntro }[view]}</p>
        {view === "fixes" && <button type="button" className="fsp-quiet" onClick={() => setOpen((v) => !v)}>{open ? c.hideFixes : c.showFixes}</button>}
      </div>
      <div className={`fsp-${view} is-wide`}>
        {items.map(({ entry, item, key }) =>
          view === "fixes" ? (
            <FixRow key={`${key}-${open}`} fix={item} c={c} startDone={open} getDot={() => dot.current}>{from(entry)}</FixRow>
          ) : view === "words" ? (
            <WordRow key={key} item={item} />
          ) : (
            <SoundCard key={key} item={item} c={c} />
          )
        )}
      </div>
    </section>
  );
}

function useNextSession(userId, format) {
  const [at, setAt] = useState(null);
  useEffect(() => {
    if (!userId) return undefined;
    let cancelled = false;
    api
      .get("/me/summary")
      .then(({ data }) => {
        const next = data?.nextSession;
        if (!cancelled && next?.startAt && next.status !== "canceled") setAt(next.startAt);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [userId]);
  return at ? format(at).full : "";
}

export default function FeedbackSpace() {
  const pathname = usePathname();
  const params = useParams();
  const locale = pathname?.startsWith("/ar") ? "ar" : "en";
  const prefix = locale === "ar" ? "/ar" : "";
  const c = feedbackCopy(locale);
  const { user, checking } = useAuth();
  const { status, entries, markRead, retry } = useFeedbackLibrary(checking ? null : user?.id);
  const dates = useDates(locale, user?.timezone);
  const nextSession = useNextSession(checking ? null : user?.id, dates);
  const [view, setView] = useState("sessions");
  const [playing, setPlaying] = useState(null);

  const openId = params?.sessionId ? Number(params.sessionId) : null;
  const selected = openId ? entries.find((e) => e.id === openId) : entries[0];
  const newest = entries[0] && isUnread(entries[0]) ? entries[0] : null;
  const story = playing ? entries.find((e) => e.id === playing) : null;

  useEffect(() => {
    if (openId) setView("sessions");
  }, [openId]);

  const read = useCallback(
    (entry) => {
      if (entry && !entry.reviewedAt) markRead(entry.id);
    },
    [markRead]
  );
  const counts = useMemo(
    () => ({
      sessions: entries.length,
      ...Object.fromEntries(["fixes", "words", "sounds"].map((key) => [key, entries.reduce((sum, e) => sum + e[key].length, 0)])),
    }),
    [entries]
  );
  const Back = locale === "ar" ? ArrowRight : ArrowLeft;

  return (
    <div className={`fsp fsp-page${openId ? " has-session" : ""}`}>
      <div className="fsp-wrap">
        <header className="fsp-top">
          <h1>{c.title}</h1>
          {entries.length > 0 && (
            <div className="fsp-views" role="group" aria-label={c.viewsLabel}>
              {VIEWS.map((key) => (
                <button key={key} type="button" aria-pressed={view === key} onClick={() => setView(key)}>
                  {c.views[key]} <span>{formatNumber(counts[key], locale)}</span>
                </button>
              ))}
            </div>
          )}
        </header>

        {status === "error" ? (
          <div className="fsp-empty" role="alert">
            <p>{c.error}</p>
            <button type="button" className="fsp-dark" onClick={retry}>{c.retry}</button>
          </div>
        ) : status === "loading" ? (
          <div className="fsp-loading" role="status"><i className="fsp-dot" aria-hidden="true" /><span className="fsp-sr">{c.loading}</span></div>
        ) : !entries.length && !openId ? (
          <div className="fsp-empty">
            <h2>{c.emptyTitle}</h2>
            <p>{c.emptyBody}</p>
            <Link className="fsp-dark" href={`${prefix}/dashboard`}>{c.toDashboard}</Link>
          </div>
        ) : view !== "sessions" ? (
          <Shelf key={view} view={view} entries={entries} c={c} dates={dates} prefix={prefix} />
        ) : (
          <div className="fsp-cols">
            <aside>
              {newest && <FeedbackHero entry={newest} c={c} when={dates(newest.startAt)} onPlay={() => setPlaying(newest.id)} />}
              <Thread entries={entries} selectedId={selected?.id} c={c} dates={dates} prefix={prefix} />
            </aside>
            <div className="fsp-main">
              <Link className="fsp-quiet fsp-back" href={`${prefix}/dashboard/feedback`}><Back size={18} aria-hidden="true" />{c.toAll}</Link>
              {selected ? (
                <FeedbackArticle
                  key={selected.id}
                  entry={selected}
                  c={c}
                  locale={locale}
                  prefix={prefix}
                  when={dates(selected.startAt)}
                  onPlay={() => setPlaying(selected.id)}
                  onRead={() => read(selected)}
                />
              ) : (
                <div className="fsp-empty">
                  <h2>{c.missingTitle}</h2>
                  <p>{c.missingBody}</p>
                  <Link className="fsp-dark" href={`${prefix}/dashboard/sessions/${openId}`}>{c.toSession}</Link>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
      {story && (
        <FeedbackStory
          key={story.id}
          entry={story}
          c={c}
          locale={locale}
          prefix={prefix}
          when={dates(story.startAt)}
          nextSession={nextSession}
          onClose={() => setPlaying(null)}
          onFinish={() => read(story)}
        />
      )}
    </div>
  );
}
