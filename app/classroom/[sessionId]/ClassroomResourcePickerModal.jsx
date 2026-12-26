"use client";

import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { FileUp, Lock, X } from "lucide-react";
import MaterialsSearch from "@/components/materials/MaterialsSearch";
import MaterialsTree from "@/components/materials/MaterialsTree";
import learnerMarks from "@/components/materials/learnerMarks";
import useMaterialsBrowser from "@/components/materials/useMaterialsBrowser";
import useMaterialsText from "@/components/materials/materialsText";
import useSavedFiles from "@/components/materials/useSavedFiles";
import { firstName } from "@/lib/learnerPlaces.mjs";
import { buildLibrary, lookUp, suggestFiles } from "@/lib/materialsLibrary.mjs";
import { savedFor } from "@/lib/savedFiles.mjs";
import { SHARE_UNDO_MS } from "./classroomHelpers";
import ClassroomPrivateLook from "./ClassroomPrivateLook";
import { loadRecentResourceIds, pushRecentResourceId } from "./classroomRecentMaterials";
import { useClassroomLocale, useClassroomText } from "./classroomText";
import useClassroomStage from "./useClassroomStage";
import useLessonPlace from "./useLessonPlace";

const LEAVE_MS = 480;
const MAX_READY = 6;
const NO_TRACKS = [];
const NO_FILES = [];

const px = (box) => (box ? { left: box.x, top: box.y, width: box.w, height: box.h } : undefined);
const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * The picker inside a live lesson. The lesson shrinks but stays on screen,
 * and nothing chosen here reaches the learner until the teacher presses Show.
 */
function ClassroomResourcePickerModal({
  isOpen,
  setIsPickerOpen,
  isTeacher,
  tracks,
  mainRef,
  sheetOnly = false,
  uploadedMaterials = NO_FILES,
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
  const { text } = words;
  const open = Boolean(isOpen && isTeacher);
  const name = firstName({ name: learnerName });
  const say = useCallback(
    (key, vars) => ct(isGroup ? `${key}_all` : key, { name, ...vars }),
    [ct, isGroup, name]
  );

  // Thousands of files: only sorted once they are asked for.
  const [wasOpened, setWasOpened] = useState(false);
  useEffect(() => {
    if (open) setWasOpened(true);
  }, [open]);
  const libraryTracks = open || wasOpened ? tracks || NO_TRACKS : NO_TRACKS;
  const library = useMemo(() => buildLibrary(libraryTracks), [libraryTracks]);

  // A new lesson opens with the first file of the library, which says nothing
  // about this learner; their last lesson does.
  const livePlace = library.places[selectedResourceId] || null;
  const teacherChose = Boolean(livePlace) && selectedResourceId !== Object.keys(resourcesById)[0];
  const last = useLessonPlace({ library, learnerId, needed: open && !teacherChose });
  const learnerPlace = teacherChose ? livePlace : last.place || (last.pending ? null : livePlace);
  const marks = useMemo(() => {
    const onScreen = teacherChose ? [{ place: livePlace, text: ct("cr_pk_on_screen") }] : [];
    if (isGroup || !name) return onScreen;
    const found = learnerMarks(library, { name, place: learnerPlace }, words);
    // The unit being taught right now is not "last time".
    return teacherChose ? [...onScreen, ...found.filter((mark) => mark.next)] : found;
  }, [library, livePlace, learnerPlace, teacherChose, isGroup, name, words, ct]);

  const browser = useMaterialsBrowser(library);
  const { atStart, searching, query, setQuery, openPlace, reset } = browser;
  const { lists: files, reload: reloadFiles } = useSavedFiles();

  const [lookId, setLookId] = useState(null);
  const lookPageRef = useRef(null);
  const looked = lookId ? resourcesById[lookId] : null;

  const rootRef = useRef(null);
  const panelRef = useRef(null);
  const inputRef = useRef(null);
  const showRef = useRef(null);
  const stage = useClassroomStage({ mainRef, open, sheetOnly });
  const sheet = Boolean(stage?.sheet);

  const close = useCallback(() => setIsPickerOpen(false), [setIsPickerOpen]);
  const lookAt = useCallback((id) => {
    lookPageRef.current = null;
    setLookId(id);
  }, []);

  // ── Opening and closing ────────────────────────────────────────────────
  const [recentIds, setRecentIds] = useState(NO_FILES);
  // Stays on the page for a moment after closing, while the lesson grows back.
  const [present, setPresent] = useState(false);
  const leaving = present && !open;
  useEffect(() => {
    if (!open) return undefined;
    const opener = document.activeElement;
    setPresent(true);
    setRecentIds(loadRecentResourceIds(sessionId));
    reloadFiles();
    // On a phone this would throw the keyboard over the lists.
    if (window.matchMedia("(pointer: fine)").matches) inputRef.current?.focus({ preventScroll: true });
    return () => {
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true });
    };
  }, [open, sessionId, reloadFiles]);
  useEffect(() => {
    if (!leaving) return undefined;
    const timer = window.setTimeout(() => {
      setPresent(false);
      setLookId(null);
      reset();
    }, sheet || reducedMotion() ? 0 : LEAVE_MS);
    return () => window.clearTimeout(timer);
  }, [leaving, reset, sheet]);

  // Opens where this learner is, unless the teacher is already somewhere else.
  const placed = useRef(false);
  useEffect(() => {
    if (!open) placed.current = false;
    else if (!placed.current && learnerPlace) {
      placed.current = true;
      if (atStart) openPlace({ ...learnerPlace, file: 0 });
    }
  }, [open, learnerPlace, atStart, openPlace]);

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
        else close();
      } else if (target === document.body && event.key !== "Tab") {
        // The lesson behind has its own shortcuts (pen, delete, undo).
        event.stopPropagation();
      }
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [open, lookId, searching, setQuery, close]);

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
    const panel = panelRef.current;
    if (panel && stage?.panel && !reducedMotion()) {
      // The page the teacher was looking at becomes the lesson.
      const { panel: from, lesson: to } = stage;
      panel.style.transform = `translate(${to.x - from.x}px, ${to.y - from.y}px) scale(${to.w / from.w}, ${to.h / from.h})`;
    }
    pushRecentResourceId(sessionId, id);
    const page = lookPageRef.current;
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
  const preparing = upload.busy && upload.progress >= 100;
  let uploadLabel = ct("cr_pk_own");
  if (upload.busy) uploadLabel = preparing ? ct("cr_pk_preparing") : ct("cr_pk_uploading", { p: upload.progress });
  let uploadStatus = upload.error;
  if (upload.busy) uploadStatus = preparing ? ct("cr_pk_preparing_status") : ct("cr_pk_uploading_status", { p: upload.progress });

  // ── What is most likely wanted, and the teacher's own files ────────────
  const ready = useMemo(() => {
    if (!open) return NO_FILES;
    const list = new Map();
    const add = (id) => {
      if (!id || id === selectedResourceId || list.has(id) || !resourcesById[id]) return;
      const at = library.places[id] && lookUp(library, library.places[id]);
      list.set(id, at
        ? { id, name: words.fileName(at.file), note: words.unitLabel(at.unit) || at.unit.name }
        : { id, name: resourcesById[id].title });
    };
    uploadedMaterials.slice(-2).reverse().forEach((material) => add(material._id));
    if (!isGroup) savedFor(files.saved, learnerId).forEach(add);
    suggestFiles(library, learnerPlace).forEach(({ place }) => add(lookUp(library, place).file.id));
    return [...list.values()].slice(0, MAX_READY);
  }, [open, uploadedMaterials, files.saved, isGroup, learnerId, library, learnerPlace, selectedResourceId, resourcesById, words]);

  const lists = useMemo(() => {
    const items = (ids) => [...new Set(ids)]
      .filter((id) => library.places[id])
      .map((id) => ({ id, place: library.places[id] }));
    // A teacher's own PDF has no unit: it opens straight away.
    const uploads = [...uploadedMaterials].reverse().map((material) => ({
      id: material._id,
      name: material.title,
      open: () => lookAt(material._id),
    }));
    return [
      { id: "saved", name: text("saved"), items: items(files.saved.map((item) => item.id)) },
      { id: "recent", name: text("recent"), items: items([...recentIds, ...files.recent.map((item) => item.id)]) },
      { id: "uploads", name: text("uploads"), items: uploads },
    ];
  }, [library, files, recentIds, uploadedMaterials, lookAt, text]);

  const needle = query.trim().toLocaleLowerCase();
  const pills = needle
    ? uploadedMaterials
        .filter((material) => material.title.toLocaleLowerCase().includes(needle))
        .map((material) => ({ id: material._id, name: material.title }))
    : ready;

  const fileAction = (file) => {
    const live = file.id === selectedResourceId;
    return { onClick: () => lookAt(file.id), disabled: live, note: live ? ct("cr_pk_on_screen") : "" };
  };

  const lookedAt = lookId && library.places[lookId] ? lookUp(library, library.places[lookId]) : null;
  const tab = stage?.monitor && !leaving ? { left: stage.monitor.x, top: stage.monitor.y - 26, width: stage.monitor.w } : null;

  return (
    <>
      {(open || present) && (
        <div
          ref={rootRef}
          className={["mt mt-room", sheet ? "mt-room--sheet" : "", open ? "" : "is-leaving"].filter(Boolean).join(" ")}
          style={sheet ? undefined : px(stage?.around)}
          role="dialog"
          aria-label={ct("cr_pk_title")}
          inert={!open}
          // The lesson's own shortcuts listen on the document.
          onKeyDown={(event) => event.nativeEvent.stopImmediatePropagation()}
          data-lenis-prevent
        >
          {tab && (
            <>
              <span className="mt-room__tab" style={tab}>{say("cr_pk_sees")}</span>
              <button
                type="button"
                className="mt-room__lesson"
                style={px(stage.monitor)}
                onClick={close}
                aria-label={ct("cr_pk_back_lesson")}
                title={ct("cr_pk_back_lesson")}
              />
            </>
          )}

          <div className="mt-room__panel" ref={panelRef} style={sheet ? undefined : px(stage?.panel)}>
            <div className="mt-room__pick" inert={Boolean(looked)}>
              <div className="mt-room__top">
                {sheet && (
                  <div className="mt-room__bar">
                    <b>{ct("cr_resources")}</b>
                    <button type="button" className="mt-room__close" onClick={close} aria-label={ct("cr_pk_close")}>
                      <X size={24} aria-hidden="true" />
                    </button>
                  </div>
                )}
                {pills.length > 0 && (
                  <div className="mt-ready" data-lenis-prevent>
                    <b>{needle ? ct("cr_pk_uploaded") : say("cr_pk_ready")}</b>
                    {pills.map((pill) => (
                      <button key={pill.id} type="button" onClick={() => lookAt(pill.id)}>
                        <span dir="auto">{pill.name}</span>
                        {pill.note && <small dir="auto">{pill.note}</small>}
                      </button>
                    ))}
                  </div>
                )}
                <div className="mt-room__find">
                  <MaterialsSearch browser={browser} words={words} inputRef={inputRef} inputId="classroom-materials-search" />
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
                        className="mt-room__own"
                        disabled={upload.busy}
                        title={ct("cr_pk_own_hint", { mb: megabytes })}
                        onClick={() => fileInputRef.current?.click()}
                      >
                        <FileUp size={20} strokeWidth={2.6} aria-hidden="true" />
                        {uploadLabel}
                      </button>
                    </>
                  )}
                </div>
              </div>
              {canUploadPdf && (
                <p className={`mt-room__status${upload.error ? " is-error" : ""}`} role={upload.error ? "alert" : "status"}>
                  {uploadStatus}
                </p>
              )}
              <MaterialsTree library={library} browser={browser} words={words} lists={lists} marks={marks} fileAction={fileAction} />
            </div>

            {looked && (
              <div className="mt-look">
                <div className="mt-look__page" key={lookId}>
                  <ClassroomPrivateLook resource={looked} locale={locale} pageRef={lookPageRef} />
                </div>
                <div className="mt-look__bar">
                  <p>
                    <b><Lock size={18} strokeWidth={2.8} aria-hidden="true" />{ct("cr_pk_private")}</b>
                    <span dir="auto">
                      {lookedAt
                        ? [lookedAt.unit.name, words.arabic ? "" : words.fileName(lookedAt.file)].filter(Boolean).join(", ")
                        : looked.title}
                    </span>
                  </p>
                  <button type="button" className="mt-look__back" onClick={() => setLookId(null)}>
                    {ct("cr_pk_back")}
                  </button>
                  <button
                    type="button"
                    ref={showRef}
                    className="mt-look__show"
                    disabled={lookId === selectedResourceId}
                    onClick={() => show(lookId)}
                  >
                    {lookId === selectedResourceId ? ct("cr_pk_on_screen") : say("cr_pk_show")}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {isTeacher && (
        <div className={`mt mt-toast mt-undo${toast ? " is-on" : ""}`} role="status">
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
