// app/resources/ResourcesPicker.jsx
"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import MaterialsBook from "@/components/materials/MaterialsBook";
import MaterialsFilters from "@/components/materials/MaterialsFilters";
import MaterialsResults from "@/components/materials/MaterialsResults";
import MaterialsShelf from "@/components/materials/MaterialsShelf";
import { LearnerFace, MiniBook } from "@/components/materials/bookStyle";
import useMaterialsBrowser from "@/components/materials/useMaterialsBrowser";
import useMaterialsText from "@/components/materials/materialsText";
import { buildShelf, lookUp } from "@/lib/materialsShelf.mjs";
import { getDictionary, t } from "@/app/i18n";
import useLearnerPlaces from "./useLearnerPlaces";
import useSavedFiles from "./useSavedFiles";

const useBrowserLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

function originalUrl(resource) {
  return resource.googleSlidesUrl || resource.youtubeUrl || resource.externalUrl || resource.fileUrl || null;
}

// "B1.1, Unit 08", or the book when it has no band.
function placeName(shelf, place, words) {
  const at = lookUp(shelf, place);
  if (!at) return "";
  const { book, part, unit } = at;
  const start = book.series === "general" || book.series === "business" ? part.label : book.title;
  return `${start}${words.comma}${words.unitLabel(unit)}`;
}

function NextLesson({ shelf, next, words, onOpen }) {
  const { text } = words;
  return (
    <div className="bs-next">
      <LearnerFace name={next.name} id={next.id} />
      <p>
        <b>{next.title}</b>
        <span>
          {next.place ? text("last_time", { place: placeName(shelf, next.place, words) }) : text("first_time")}
        </span>
      </p>
      {next.place && (
        <button type="button" className="bs-button bs-button--coral" onClick={() => onOpen(next.place)}>
          {text("open_unit")}
        </button>
      )}
    </div>
  );
}

// Recent, starred, last lesson and prepared: four lists, one row.
function Shortcuts({ shelf, tabs, words, onOpen }) {
  const { text, number, fileName } = words;
  const [chosen, setChosen] = useState(null);
  const tab = tabs.find((item) => item.id === chosen) || tabs.find((item) => item.places.length) || tabs[0];

  return (
    <section className="bs-desk" aria-label={text("tabs")}>
      <div className="bs-tabs" role="group" aria-label={text("tabs")}>
        {tabs.map((item) => (
          <button key={item.id} type="button" aria-pressed={item.id === tab.id} onClick={() => setChosen(item.id)}>
            {text(`tab_${item.id}`)}
            <i>{number(item.places.length)}</i>
          </button>
        ))}
      </div>
      {tab.places.length ? (
        <div className="bs-cards" key={tab.id}>
          {tab.places.map((place) => {
            const { book, part, unit, file } = lookUp(shelf, place);
            return (
              <button key={file.id} type="button" className="bs-card" onClick={() => onOpen(place)}>
                <MiniBook book={book} label={book.series === "trial" ? undefined : part.label} />
                <span className="bs-lines">
                  <b dir="auto">{unit.name}</b>
                  <span dir="auto">{words.arabic ? fileName(file) : `${fileName(file)}, ${book.title}`}</span>
                </span>
              </button>
            );
          })}
        </div>
      ) : (
        <p className="bs-desk__empty">{text(`empty_${tab.id}`)}</p>
      )}
    </section>
  );
}

export default function ResourcesPicker({ tracks, locale = "en", access = null }) {
  const words = useMaterialsText(locale);
  const { text } = words;
  const dict = getDictionary(locale, "resources");
  const prefix = locale === "ar" ? "/ar" : "";
  const isLearner = access?.level === "learner";
  const canUsePrep = access?.canUsePrep !== false;
  const canOpenOriginal = access?.canOpenOriginal !== false;

  const shelf = useMemo(() => buildShelf(tracks || []), [tracks]);
  const { next, people, lastFiles } = useLearnerPlaces(shelf, { isLearner, locale, words });
  const { lists, add, toggleStar } = useSavedFiles();
  const browser = useMaterialsBrowser(shelf, people);
  const { place, openPlace, closeBook, searching } = browser;
  const rootRef = useRef(null);
  const shelfRef = useRef(null);
  const searchRef = useRef(null);

  // The page fills the window under the site header, whatever is in it.
  useBrowserLayoutEffect(() => {
    const root = rootRef.current;
    const measure = () => {
      const top = Math.round(root.getBoundingClientRect().top + window.scrollY);
      root.style.setProperty("--bs-top", `${Math.max(0, top)}px`);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(document.body);
    return () => observer.disconnect();
  }, []);

  // The open file is in the address, so Back from the Prep Room (and a copied
  // link) opens the book at the same page.
  const restored = useRef(false);
  useEffect(() => {
    if (restored.current) return;
    restored.current = true;
    const id = new URLSearchParams(window.location.search).get("file");
    if (id && shelf.places[id]) openPlace(shelf.places[id]);
  }, [shelf, openPlace]);

  const openFile = place ? lookUp(shelf, { ...place, file: Math.max(0, place.file) })?.file : null;
  const openFileId = openFile?.id || "";
  const wasOpen = useRef("");
  useEffect(() => {
    if (openFileId === wasOpen.current) return;
    wasOpen.current = openFileId;
    const url = new URL(window.location.href);
    if (openFileId) url.searchParams.set("file", openFileId);
    else url.searchParams.delete("file");
    window.history.replaceState(window.history.state, "", url);
  }, [openFileId]);

  const starredIds = useMemo(() => new Set(lists.starred.map((item) => item.id)), [lists.starred]);
  const tabs = useMemo(() => {
    const placesOf = (ids) => {
      const seen = new Set();
      return ids.map((id) => shelf.places[id]).filter((at) => {
        const key = at && Object.values(at).join();
        return key && !seen.has(key) && seen.add(key);
      });
    };
    return [
      { id: "recent", places: placesOf(lists.recent.map((item) => item.id)) },
      { id: "starred", places: placesOf(lists.starred.map((item) => item.id)) },
      { id: "last", places: placesOf(lastFiles) },
      ...(canUsePrep ? [{ id: "prepared", places: placesOf(lists.prepared.map((item) => item.id)) }] : []),
    ];
  }, [shelf, lists, lastFiles, canUsePrep]);

  const leaveBook = useCallback(() => {
    const index = place?.book;
    closeBook();
    if (index != null) shelfRef.current?.focusBook(index);
  }, [place?.book, closeBook]);

  // Escape steps back from anywhere on the page, but not out of a dialog
  // that is open on top of it.
  const { setQuery } = browser;
  useEffect(() => {
    if (!searching && !place) return undefined;
    const onKeyDown = (event) => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      if (event.target instanceof Element && event.target.closest("[role='dialog']")) return;
      if (searching) setQuery("");
      else leaveBook();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [searching, place, leaveBook, setQuery]);

  const spineRect = useCallback((index) => shelfRef.current?.spineRect(index), []);
  const noBooks = !searching && browser.hits && browser.hits.size === 0;

  const actions = (file, { unit }) => {
    const url = originalUrl(file.resource);
    return (
      <>
        {canUsePrep && (
          <Link
            className="bs-button bs-button--coral"
            href={{ pathname: `${prefix}/resources/prep`, query: { resourceId: file.id, unitId: unit.id } }}
            onClick={() => { add("prepared", file); add("recent", file); }}
          >
            {t(dict, "resources_btn_open_prep")}
          </Link>
        )}
        {canOpenOriginal && url && (
          <a
            className={`bs-button ${canUsePrep ? "bs-button--line" : "bs-button--coral"}`}
            href={url}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => add("recent", file)}
          >
            {t(dict, "resources_btn_open_original")}
          </a>
        )}
      </>
    );
  };

  const mode = searching ? "searching" : place ? "reading" : "idle";
  return (
    <div className={`bs bs-library is-${mode}`} ref={rootRef}>
      <div className="bs-library__top">
        <h1>{text("title_start")} <em>{text("title_end")}</em></h1>
        {next && <NextLesson shelf={shelf} next={next} words={words} onOpen={openPlace} />}
      </div>

      <MaterialsFilters browser={browser} shelf={shelf} words={words} inputRef={searchRef} />

      <MaterialsShelf
        ref={shelfRef}
        shelf={shelf}
        hits={browser.hits}
        openIndex={searching ? null : place?.book ?? null}
        people={people}
        words={words}
        showPlanned={!isLearner}
        className={mode === "idle" ? "" : "bs-shelf--small"}
        onOpen={browser.openBook}
        onClose={leaveBook}
        onPerson={(person) => openPlace(person.place)}
      />

      <div className="bs-library__below">
        {searching ? (
          <MaterialsResults shelf={shelf} browser={browser} words={words} />
        ) : place ? (
          <MaterialsBook
            shelf={shelf}
            browser={{ ...browser, closeBook: leaveBook }}
            people={people}
            words={words}
            actions={actions}
            getSpineRect={spineRect}
            stars={starredIds}
            onStar={toggleStar}
            footerLink={({ unit }) =>
              unit.slug && (
                <Link href={`${prefix}/resources/units/${unit.slug}`}>{t(dict, "resources_btn_open_unit")}</Link>
              )
            }
          />
        ) : noBooks ? (
          <p className="bs-desk__empty" role="status">{text("no_books")}</p>
        ) : (
          <Shortcuts shelf={shelf} tabs={tabs} words={words} onOpen={openPlace} />
        )}
      </div>
    </div>
  );
}
