// app/resources/ResourcesPicker.jsx
"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Plus } from "lucide-react";
import api from "@/lib/api";
import CoachLessonCover from "@/components/lesson-maker/CoachLessonCover";
import LearnerFace from "@/components/materials/LearnerFace";
import MaterialsSearch from "@/components/materials/MaterialsSearch";
import MaterialsTree from "@/components/materials/MaterialsTree";
import learnerMarks from "@/components/materials/learnerMarks";
import useMaterialsBrowser from "@/components/materials/useMaterialsBrowser";
import useMaterialsText from "@/components/materials/materialsText";
import useSavedFiles from "@/components/materials/useSavedFiles";
import { buildLibrary, lookUp, samePlace } from "@/lib/materialsLibrary.mjs";
import { isSaved } from "@/lib/savedFiles.mjs";
import useLearnerPlaces from "./useLearnerPlaces";

const useBrowserLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;
const LEARNER_KEY = "speexify:resources:learner:v1";
const NOTE_MS = 3200;

function originalUrl(resource) {
  return resource.googleSlidesUrl || resource.youtubeUrl || resource.externalUrl || resource.fileUrl || null;
}

function showInAddress(fileId) {
  const url = new URL(window.location.href);
  if (fileId) url.searchParams.set("file", fileId);
  else url.searchParams.delete("file");
  window.history.replaceState(window.history.state, "", url);
}

// The learners of the coming lessons, and the unit each one stopped at.
function LearnerCards({ library, people, person, words, onOpen }) {
  const { text } = words;
  if (!people.length) return null;
  return (
    <section className="mt-start" dir={words.dir} aria-label={text("learners")}>
      <p className="mt-label">{text(people[0].self ? "start_you" : "start")}</p>
      {people.map((item) => {
        const at = item.place && lookUp(library, item.place);
        return (
          <button key={item.id} type="button" className="mt-next" aria-pressed={item === person} onClick={() => onOpen(item)}>
            <LearnerFace name={item.face} id={item.id} />
            <span>
              <b dir="auto">{item.name}</b>
              {item.when && <small>{item.when}</small>}
            </span>
            <span className="mt-next__unit">
              {at && <b dir="auto">{at.unit.name}</b>}
              <small>{at ? text("last_time", { place: words.placeName(at) }) : text("first_time")}</small>
            </span>
          </button>
        );
      })}
    </section>
  );
}

export default function ResourcesPicker({ tracks, locale = "en", access = null }) {
  const words = useMaterialsText(locale);
  const { text } = words;
  const prefix = locale === "ar" ? "/ar" : "";
  const isLearner = access?.level === "learner";
  const canUsePrep = access?.canUsePrep !== false;
  const canOpenOriginal = access?.canOpenOriginal !== false;

  const router = useRouter();
  const library = useMemo(() => buildLibrary(tracks || []), [tracks]);
  const { people, lastFiles } = useLearnerPlaces(library, { isLearner, locale, words });
  const { lists: files, addRecent, toggle } = useSavedFiles();
  const browser = useMaterialsBrowser(library);
  const { place, searching, atStart, openPlace, back, reset } = browser;
  const rootRef = useRef(null);
  const searchRef = useRef(null);

  // The learner this visit is for: their next unit is marked, and files are
  // saved for their lesson.
  const [personId, setPersonId] = useState(null);
  const person = people.find((item) => item.id === personId) || null;
  const choosePerson = (id) => {
    setPersonId(id);
    try {
      if (id == null) window.sessionStorage.removeItem(LEARNER_KEY);
      else window.sessionStorage.setItem(LEARNER_KEY, JSON.stringify(id));
    } catch {
      // Private browsing: only Back from the Prep Room forgets the learner.
    }
  };
  const openPerson = (item) => {
    const alreadyThere = item === person && (item.place ? samePlace(place, item.place) : atStart);
    choosePerson(alreadyThere ? null : item.id);
    if (!alreadyThere && item.place) openPlace({ ...item.place, file: 0 });
    else reset();
  };

  // The page fills the window under the site header, whatever is in it.
  useBrowserLayoutEffect(() => {
    const root = rootRef.current;
    const measure = () => {
      const top = Math.round(root.getBoundingClientRect().top + window.scrollY);
      root.style.setProperty("--mt-top", `${Math.max(0, top)}px`);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(document.body);
    return () => observer.disconnect();
  }, []);

  // The open unit is in the address, so Back from the Prep Room (and a copied
  // link) opens the tree at the same place.
  const restored = useRef(false);
  useEffect(() => {
    if (restored.current) return;
    restored.current = true;
    const id = new URLSearchParams(window.location.search).get("file");
    if (!id || !library.places[id]) return;
    openPlace(library.places[id]);
    try {
      setPersonId(JSON.parse(window.sessionStorage.getItem(LEARNER_KEY)));
    } catch {
      // Without it the page simply opens for nobody in particular.
    }
  }, [library, openPlace]);

  const openFileId = (place && lookUp(library, place)?.file?.id) || "";
  const shownFileId = useRef("");
  useEffect(() => {
    if (openFileId === shownFileId.current) return;
    shownFileId.current = openFileId;
    showInAddress(openFileId);
  }, [openFileId]);

  // Escape goes one step back, but not out of a dialog on top of the page.
  useEffect(() => {
    if (atStart) return undefined;
    const onKeyDown = (event) => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      if (event.target instanceof Element && event.target.closest("[role='dialog']")) return;
      back();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [atStart, back]);

  const marks = useMemo(() => learnerMarks(library, person, words), [library, person, words]);
  const lists = useMemo(() => {
    const items = (ids, noteOf) => {
      const seen = new Set();
      return ids.flatMap((id) => {
        const at = library.places[id];
        const key = at && Object.values(at).join();
        if (!key || seen.has(key)) return [];
        seen.add(key);
        return [{ id, place: at, note: noteOf?.(id) }];
      });
    };
    const savedFor = (id) => {
      const { for: ids = [] } = files.saved.find((item) => item.id === id);
      const names = people.filter((item) => ids.some((other) => String(other) === String(item.id))).map((item) => item.name);
      return names.length ? text("for", { name: names.join(words.comma) }) : "";
    };
    return [
      { id: "saved", name: text("saved"), items: items(files.saved.map((item) => item.id), savedFor) },
      { id: "recent", name: text("recent"), items: items(files.recent.map((item) => item.id)) },
      { id: "last", name: text("last"), items: items(lastFiles) },
    ];
  }, [library, files, lastFiles, people, text, words.comma]);

  const [note, setNote] = useState({ text: "", on: false });
  useEffect(() => {
    if (!note.on) return undefined;
    const timer = window.setTimeout(() => setNote((current) => ({ ...current, on: false })), NOTE_MS);
    return () => window.clearTimeout(timer);
  }, [note]);

  // A lesson a teacher made: present it, read its notes, or start a copy.
  const [copying, setCopying] = useState(false);
  const copyLesson = async (id) => {
    if (copying) return;
    setCopying(true);
    try {
      const { data } = await api.post(`/lesson-maker/${id}/copy`);
      router.push(`${prefix}/lesson-maker?lesson=${data.lesson.id}`);
    } catch {
      setNote({ text: text("coach_copy_failed"), on: true });
      setCopying(false);
    }
  };
  const lessonAction = ({ lessonId, part, slideCount }) => {
    if (part === "make") return { href: `${prefix}/lesson-maker` };
    if (part === "copy") return { onClick: () => copyLesson(lessonId), disabled: copying };
    if (part === "notes") return { href: `${prefix}/lesson-maker?lesson=${lessonId}` };
    return { href: `${prefix}/lesson-maker/present?lesson=${lessonId}`, note: text("coach_slides", { n: words.number(slideCount) }) };
  };

  const fileAction = (file, { unit }) => {
    if (unit.coach) return lessonAction(file.resource);
    const remember = () => {
      addRecent(file);
      showInAddress(file.id);
    };
    if (canOpenOriginal && file.resource.sourceType === "speexify-interactive" &&
        file.resource.externalUrl?.startsWith("https://www.speexify.com/resources/journey/a0-01/")) {
      return { href: file.resource.externalUrl, newTab: true, onClick: remember };
    }
    if (canUsePrep) {
      const query = new URLSearchParams({ resourceId: file.id, unitId: unit.id });
      return { href: `${prefix}/resources/prep?${query}`, onClick: remember };
    }
    const url = canOpenOriginal && originalUrl(file.resource);
    return url ? { href: url, newTab: true, onClick: () => addRecent(file) } : { disabled: true };
  };

  const saver = person && !person.self ? person : null;
  const fileSide = (file, { unit }) => {
    if (unit.coach) return null;
    const saved = isSaved(files.saved, file.id, saver?.id);
    const say = (key) => text(saver ? `${key}_for` : key, { name: saver?.name });
    const label = say(saved ? "unsave" : "save");
    return (
      <button
        type="button"
        className="mt-file__save"
        aria-pressed={saved}
        aria-label={`${label}: ${words.fileName(file)}`}
        title={label}
        onClick={() => {
          toggle(file, saver?.id);
          setNote({ text: say(saved ? "did_unsave" : "did_save"), on: true });
        }}
      >
        {saved ? <Check size={21} strokeWidth={3} aria-hidden="true" /> : <Plus size={21} strokeWidth={3} aria-hidden="true" />}
      </button>
    );
  };

  return (
    <div className="mt mt-page" ref={rootRef}>
      <div className="mt-page__top">
        <h1>{text("title")}</h1>
        {!atStart && people.length > 0 && !isLearner && (
          <div className="mt-people" role="group" aria-label={text("learners")}>
            {people.map((item) => (
              <button key={item.id} type="button" aria-pressed={item === person} onClick={() => openPerson(item)}>
                <LearnerFace name={item.face} id={item.id} />
                <span dir="auto">{item.name}</span>
              </button>
            ))}
          </div>
        )}
        <MaterialsSearch browser={browser} words={words} inputRef={searchRef} />
      </div>
      <MaterialsTree
        library={library}
        browser={browser}
        words={words}
        lists={lists}
        marks={marks}
        fileAction={fileAction}
        fileSide={fileSide}
        unitTop={({ unit }) => (unit.coach && !unit.coach.empty ? <CoachLessonCover key={unit.id} id={unit.files[0].resource.lessonId} /> : null)}
        start={<LearnerCards library={library} people={people} person={person} words={words} onOpen={openPerson} />}
      />
      <p className={`mt-toast mt-page__note${note.on ? " is-on" : ""}`} role="status">
        <span dir="auto">{note.text}</span>
      </p>
    </div>
  );
}
