"use client";

import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { FileUp, Lock, X } from "lucide-react";
import MaterialsBook from "@/components/materials/MaterialsBook";
import MaterialsFilters from "@/components/materials/MaterialsFilters";
import MaterialsResults from "@/components/materials/MaterialsResults";
import MaterialsShelf from "@/components/materials/MaterialsShelf";
import { MiniBook } from "@/components/materials/bookStyle";
import useMaterialsBrowser from "@/components/materials/useMaterialsBrowser";
import useMaterialsText from "@/components/materials/materialsText";
import { firstName } from "@/lib/learnerPlaces.mjs";
import { buildShelf, lookUp, suggestFiles } from "@/lib/materialsShelf.mjs";
import { SHARE_UNDO_MS } from "./classroomHelpers";
import ClassroomPrivateLook from "./ClassroomPrivateLook";
import { loadRecentResourceIds, pushRecentResourceId } from "./classroomRecentMaterials";
import { useClassroomLocale, useClassroomText } from "./classroomText";
import useClassroomStage from "./useClassroomStage";
import useLessonPlace from "./useLessonPlace";

const LEAVE_MS = 480;
const MAX_CARDS = 8;
const NO_TRACKS = [];

function preparedIds() {
  try {
    const list = JSON.parse(window.localStorage.getItem("speexify:resources:prepared:v1") || "[]");
    return Array.isArray(list) ? list.map((item) => item?.id).filter(Boolean) : [];
  } catch {
    return [];
  }
}

const px = (box) => (box ? { left: box.x, top: box.y, width: box.w, height: box.h } : undefined);
const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * The bookshelf inside a live lesson. The lesson shrinks but stays on screen,
 * and nothing chosen here reaches the learner until the teacher presses Show.
 */
function ClassroomResourcePickerModal({
  isOpen,
  setIsPickerOpen,
  isTeacher,
  tracks,
  mainRef,
  sheetOnly = false,
  uploadedMaterials = [],
  maxPdfBytes = 25 * 1024 * 1024,
  onUploadPdf,
  canUploadPdf = true,
  selectedResourceId,
  resourcesById = {},
  onShare,
  onUndoShare,
  isGroup = false,
  learnerName = "",
  learnerId = null,
  sessionId,
}) {
  const ct = useClassroomText();
  const locale = useClassroomLocale();
  const words = useMaterialsText(locale);
  const open = Boolean(isOpen && isTeacher);
  const name = firstName({ name: learnerName });
  const say = useCallback(
    (key, vars) => ct(isGroup ? `${key}_all` : key, { name, ...vars }),
    [ct, isGroup, name]
  );

  // Thousands of files: only sorted onto the shelf once it is asked for.
  const [wasOpened, setWasOpened] = useState(false);
  useEffect(() => {
    if (open) setWasOpened(true);
  }, [open]);
  const shelfTracks = open || wasOpened ? tracks || NO_TRACKS : NO_TRACKS;
  const shelf = useMemo(() => buildShelf(shelfTracks), [shelfTracks]);

  // A new lesson opens with the first file of the library, which says nothing
  // about this learner; their last lesson does.
  const livePlace = shelf.places[selectedResourceId] || null;
  const teacherChose = Boolean(livePlace) && selectedResourceId !== Object.keys(resourcesById)[0];
  const last = useLessonPlace({ shelf, learnerId, needed: open && !teacherChose });
  const learnerPlace = teacherChose ? livePlace : last.place || (last.pending ? null : livePlace);
  const people = useMemo(
    () => (learnerPlace && !isGroup && name
      ? [{ id: learnerId, name, place: learnerPlace, label: words.text("was_here", { name }), openLabel: words.text("open_unit_of", { name }) }]
      : []),
    [learnerPlace, isGroup, name, learnerId, words]
  );
  const browser = useMaterialsBrowser(shelf, people);
  const { place, searching, reset, closeBook, setQuery, openPlace } = browser;

  const [lookId, setLookId] = useState(null);
  const lookPageRef = useRef(null);
  const looked = lookId ? resourcesById[lookId] : null;
  const mode = looked ? "checking" : searching ? "searching" : place ? "reading" : "shelving";

  const rootRef = useRef(null);
  const dockRef = useRef(null);
  const actionsRef = useRef(null);
  const frameRef = useRef(null);
  const inputRef = useRef(null);
  const showRef = useRef(null);
  const shelfRef = useRef(null);
  const stage = useClassroomStage({ mainRef, dockRef, actionsRef, open, mode, sheetOnly });
  const sheet = Boolean(stage?.sheet);

  const close = useCallback(() => setIsPickerOpen(false), [setIsPickerOpen]);
  const lookAt = useCallback((id) => {
    lookPageRef.current = null;
    setLookId(id);
  }, []);
  const leaveBook = useCallback(() => {
    const index = place?.book;
    closeBook();
    if (index != null) shelfRef.current?.focusBook(index);
  }, [place?.book, closeBook]);
  const spineRect = useCallback((index) => shelfRef.current?.spineRect(index), []);

  // ── Opening and closing ────────────────────────────────────────────────
  const [recentIds, setRecentIds] = useState([]);
  // Stays on the page for a moment after closing, while the lesson grows back.
  const [present, setPresent] = useState(false);
  const leaving = present && !open;
  useEffect(() => {
    if (!open) return undefined;
    const opener = document.activeElement;
    setPresent(true);
    setRecentIds([...loadRecentResourceIds(sessionId), ...preparedIds()]);
    // On a phone this would throw the keyboard over the books.
    if (window.matchMedia("(pointer: fine)").matches) inputRef.current?.focus({ preventScroll: true });
    return () => {
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true });
    };
  }, [open, sessionId]);
  useEffect(() => {
    if (!leaving) return undefined;
    const timer = window.setTimeout(() => {
      setPresent(false);
      setLookId(null);
      reset();
    }, sheet || reducedMotion() ? 0 : LEAVE_MS);
    return () => window.clearTimeout(timer);
  }, [leaving, reset, sheet]);

  // ── Keyboard ───────────────────────────────────────────────────────────
  useEffect(() => {
    if (!open) return undefined;
    const onKeyDown = (event) => {
      const target = event.target instanceof Element ? event.target : document.body;
      const dialog = target.closest("[role='dialog'], .cr-chat-drawer");
      if (dialog && dialog !== rootRef.current) return;
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        if (lookId) setLookId(null);
        else if (searching) setQuery("");
        else if (place) leaveBook();
        else close();
      } else if (target === document.body && event.key !== "Tab") {
        // The lesson behind has its own shortcuts (pen, delete, undo).
        event.stopPropagation();
      }
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [open, lookId, searching, place, setQuery, leaveBook, close]);

  useEffect(() => {
    if (lookId) showRef.current?.focus({ preventScroll: true });
  }, [lookId]);

  // ── Showing a file, and taking it back ─────────────────────────────────
  const [toast, setToast] = useState(null);
  useEffect(() => {
    if (!toast) return undefined;
    const timer = window.setTimeout(() => setToast(null), toast.before ? SHARE_UNDO_MS : 2500);
    return () => window.clearTimeout(timer);
  }, [toast]);
  // The teacher moved on to another tab: there is nothing to undo any more.
  useEffect(() => {
    setToast((current) => (current?.before && current.id !== selectedResourceId ? null : current));
  }, [selectedResourceId]);

  const show = (id) => {
    if (!id || id === selectedResourceId) return;
    const frame = frameRef.current;
    if (frame && stage?.frame && stage.lesson && id === lookId && !reducedMotion()) {
      const { frame: from, lesson: to } = stage;
      frame.style.transform = `translate(${to.x - from.x}px, ${to.y - from.y}px) scale(${to.w / from.w}, ${to.h / from.h})`;
    }
    pushRecentResourceId(sessionId, id);
    const page = id === lookId ? lookPageRef.current : null;
    const before = onShare(id, page?.resourceId === id ? page : null);
    const title = resourcesById[id]?.title || "";
    setToast({ id, before, text: say("cr_pk_now_sees", { title }) });
  };
  const undo = () => {
    const { before } = toast;
    onUndoShare(before);
    setToast({ id: before.id, before: null, text: ct("cr_pk_undone") });
  };

  // ── Your own PDF ───────────────────────────────────────────────────────
  const fileInputRef = useRef(null);
  const [upload, setUpload] = useState({ busy: false, progress: 0, error: "" });
  const megabytes = Math.floor(maxPdfBytes / (1024 * 1024));
  const handleFile = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    const refuse = (error) => setUpload({ busy: false, progress: 0, error });
    if (!/\.pdf$/i.test(file.name) || file.size === 0) return refuse(ct("cr_pk_invalid_pdf"));
    if (file.size > maxPdfBytes) return refuse(ct("cr_pk_pdf_too_big", { mb: megabytes }));
    setUpload({ busy: true, progress: 0, error: "" });
    try {
      const material = await onUploadPdf(file, (progress) => setUpload((now) => ({ ...now, progress })));
      setUpload({ busy: false, progress: 0, error: "" });
      lookAt(material._id);
    } catch {
      refuse(ct("cr_pk_upload_failed"));
    }
  };
  const uploadLabel = !upload.busy
    ? ct("cr_pk_own")
    : upload.progress >= 100
      ? ct("cr_pk_preparing")
      : ct("cr_pk_uploading", { p: upload.progress });

  // ── The row of likely files ────────────────────────────────────────────
  const cards = useMemo(() => {
    if (!open) return [];
    const list = new Map();
    const add = (id, note, at) => {
      if (!id || list.has(id) || !resourcesById[id]) return;
      list.set(id, { id, at, note: id === selectedResourceId ? ct("cr_pk_on_screen") : note });
    };
    uploadedMaterials.slice(-3).reverse().forEach((material) => add(material._id, ct("cr_pk_card_file"), null));
    suggestFiles(shelf, learnerPlace).forEach(({ reason, place: at }) =>
      add(lookUp(shelf, at).file.id, ct(`cr_pk_card_${reason}`), at));
    recentIds.forEach((id) => shelf.places[id] && add(id, ct("cr_pk_card_recent"), shelf.places[id]));
    return [...list.values()].slice(0, MAX_CARDS);
  }, [open, uploadedMaterials, shelf, learnerPlace, recentIds, selectedResourceId, resourcesById, ct]);

  const needle = browser.query.trim().toLocaleLowerCase();
  const matchingUploads = needle
    ? uploadedMaterials.filter((material) => material.title.toLocaleLowerCase().includes(needle))
    : [];

  const actions = (file) => {
    const live = file.id === selectedResourceId;
    return (
      <>
        <button type="button" className="bs-button bs-button--coral" disabled={live} onClick={() => show(file.id)}>
          {live ? ct("cr_pk_on_screen") : say("cr_pk_show")}
        </button>
        {!live && (
          <button type="button" className="bs-button bs-button--line" onClick={() => lookAt(file.id)}>
            {ct("cr_pk_look")}
          </button>
        )}
      </>
    );
  };

  const lookedAt = lookId && shelf.places[lookId] ? lookUp(shelf, shelf.places[lookId]) : null;
  const tab = stage?.monitor && !leaving ? { left: stage.monitor.x, top: stage.monitor.y - 30 } : null;

  return (
    <>
      {(open || present) && (
        <div
          ref={rootRef}
          className={[
            "bs bs-room",
            `is-${mode}`,
            sheet ? "bs-room--sheet" : "",
            open ? "" : "is-leaving",
          ].filter(Boolean).join(" ")}
          style={sheet ? undefined : px(stage?.around)}
          role="dialog"
          aria-label={ct("cr_pk_title")}
          inert={!open}
          // The lesson's own shortcuts listen on the document.
          onKeyDown={(event) => event.nativeEvent.stopImmediatePropagation()}
          data-lenis-prevent
        >
          {sheet && (
            <div className="bs-room__bar">
              {looked ? (
                <button type="button" onClick={() => setLookId(null)}>{ct("cr_pk_back")}</button>
              ) : (
                <b>{ct("cr_resources")}</b>
              )}
              <button type="button" className="bs-room__close" onClick={close} aria-label={ct("cr_pk_close")}>
                <X size={24} aria-hidden="true" />
              </button>
            </div>
          )}
          {tab && (
            <>
              <span className="bs-room__tab" style={tab}>{say("cr_pk_sees")}</span>
              <button
                type="button"
                className="bs-room__lesson"
                style={px(stage.monitor)}
                onClick={close}
                aria-label={ct("cr_pk_back_lesson")}
                title={ct("cr_pk_back_lesson")}
              />
            </>
          )}

          <div className="bs-room__open" style={!sheet && !looked && stage?.frame ? px(stage.frame) : undefined}>
            {searching ? (
              <MaterialsResults shelf={shelf} browser={browser} words={words}>
                {matchingUploads.length > 0 && (
                  <div className="bs-room__uploads">
                    <b>{ct("cr_pk_uploaded")}</b>
                    {matchingUploads.map((material) => (
                      <button key={material._id} type="button" dir="auto" onClick={() => lookAt(material._id)}>
                        {material.title}
                      </button>
                    ))}
                  </div>
                )}
              </MaterialsResults>
            ) : place ? (
              <MaterialsBook
                shelf={shelf}
                browser={{ ...browser, closeBook: leaveBook }}
                people={people}
                words={words}
                actions={actions}
                getSpineRect={spineRect}
              />
            ) : null}
          </div>

          <div className="bs-room__dock" ref={dockRef} inert={Boolean(looked)}>
            <MaterialsFilters browser={browser} shelf={shelf} words={words} inputRef={inputRef} inputId="classroom-materials-search" />
            <MaterialsShelf
              ref={shelfRef}
              shelf={shelf}
              hits={browser.hits}
              openIndex={searching ? null : place?.book ?? null}
              people={people}
              words={words}
              className="bs-shelf--small"
              onOpen={browser.openBook}
              onClose={leaveBook}
              onPerson={(person) => openPlace(person.place)}
            />
            <div className="bs-quick">
              {cards.length > 0 && <span className="bs-quick__title">{say("cr_pk_ready")}</span>}
              <div className="bs-quick__cards">
                {cards.map((card) => {
                  const at = card.at && lookUp(shelf, card.at);
                  return (
                    <button key={card.id} type="button" className="bs-card" onClick={() => lookAt(card.id)}>
                      {at ? (
                        <MiniBook book={at.book} label={at.book.series === "trial" ? undefined : at.part.label} />
                      ) : (
                        <span className="bs-mini bs-mini--file" aria-hidden="true">PDF</span>
                      )}
                      <span className="bs-lines">
                        <b>{card.note}</b>
                        <span dir="auto">{at ? at.unit.name : resourcesById[card.id].title}</span>
                      </span>
                    </button>
                  );
                })}
              </div>
              {canUploadPdf && (
                <>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".pdf,application/pdf"
                    onChange={handleFile}
                    hidden
                    aria-label={ct("cr_pk_choose_pdf")}
                  />
                  <button
                    type="button"
                    className="bs-quick__own"
                    disabled={upload.busy}
                    title={ct("cr_pk_own_hint", { mb: megabytes })}
                    onClick={() => fileInputRef.current?.click()}
                  >
                    <FileUp size={22} strokeWidth={2.4} aria-hidden="true" />
                    <b>{uploadLabel}</b>
                  </button>
                </>
              )}
            </div>
            {canUploadPdf && (
              <p className={`bs-quick__status${upload.error ? " is-error" : ""}`} role={upload.error ? "alert" : "status"}>
                {upload.error || (upload.busy
                  ? upload.progress >= 100
                    ? ct("cr_pk_preparing_status")
                    : ct("cr_pk_uploading_status", { p: upload.progress })
                  : "")}
              </p>
            )}
          </div>

          {looked && (
            <>
              <div className="bs-look" ref={frameRef} style={sheet ? undefined : px(stage?.frame)}>
                <span className="bs-look__tab">
                  <Lock size={17} strokeWidth={2.6} aria-hidden="true" />
                  {ct("cr_pk_private")}
                </span>
                <div className="bs-look__page" key={lookId}>
                  <ClassroomPrivateLook resource={looked} locale={locale} pageRef={lookPageRef} />
                </div>
              </div>
              <div
                className="bs-look__actions"
                ref={actionsRef}
                style={!sheet && stage?.column ? { left: stage.column.x, width: stage.column.w } : undefined}
              >
                <p>
                  <b dir="auto">{lookedAt ? lookedAt.unit.name : looked.title}</b>
                  {lookedAt && (
                    <span dir="auto">
                      {words.arabic
                        ? words.fileName(lookedAt.file)
                        : `${words.fileName(lookedAt.file)}, ${lookedAt.book.title}`}
                    </span>
                  )}
                </p>
                <button
                  type="button"
                  ref={showRef}
                  className="bs-button bs-button--coral"
                  disabled={lookId === selectedResourceId}
                  onClick={() => show(lookId)}
                >
                  {lookId === selectedResourceId ? ct("cr_pk_on_screen") : say("cr_pk_show")}
                </button>
                {!sheet && (
                  <button type="button" className="bs-button bs-button--ghost" onClick={() => setLookId(null)}>
                    {ct("cr_pk_back")}
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      )}

      {isTeacher && (
        <div className={`bs bs-undo${toast ? " is-on" : ""}`} role="status">
          {toast && (
            <>
              <span dir="auto">{toast.text}</span>
              {toast.before && <button type="button" onClick={undo}>{ct("cr_pk_undo")}</button>}
            </>
          )}
        </div>
      )}
    </>
  );
}

export default memo(ClassroomResourcePickerModal);
