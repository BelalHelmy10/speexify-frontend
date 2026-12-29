// app/resources/prep/PrepStickyNotesLayer.jsx

import { useEffect, useRef } from "react";
import { getZIndexFromId } from "./prepAnnotationUtils";
import { noteColors, onPage } from "./trayModel.mjs";
import PrepMoveFrame from "./PrepMoveFrame";

function NoteEditor({ note, placeholder, onText }) {
  const ref = useRef(null);
  // Ready to write at once, with the cursor after the last letter.
  useEffect(() => {
    const element = ref.current;
    element.focus({ preventScroll: true });
    element.setSelectionRange(element.value.length, element.value.length);
  }, []);
  useEffect(() => {
    const element = ref.current;
    element.style.height = "auto";
    element.style.height = `${element.scrollHeight}px`;
  }, [note.text]);
  return (
    <textarea ref={ref} className="prep-sticky-note__text" dir="auto" rows={1} placeholder={placeholder}
      value={note.text} onChange={(event) => onText(note.id, event.target.value)} />
  );
}

export default function PrepStickyNotesLayer({ stickyNotes, page, scale, selected, activeNoteId, onText, onMoveStart, placeholder, readOnly = false }) {
  return stickyNotes.filter((note) => onPage(note, page)).map((note) => {
    const editing = !readOnly && note.id === activeNoteId;
    const picked = selected.some((mark) => mark.type === "note" && mark.id === note.id);
    const { background, text } = noteColors(note.color);
    return (
      <div
        key={note.id}
        data-mark={`note:${note.id}`}
        className={`prep-sticky-note${picked ? " is-selected" : ""}${editing ? " is-editing" : ""}`}
        style={{ left: `${note.x * 100}%`, top: `${note.y * 100}%`, zIndex: getZIndexFromId(note.id), background, color: text, "--note-scale": scale }}
      >
        {editing
          ? <><PrepMoveFrame onPointerDown={(event) => onMoveStart(event, "note", note.id)} /><NoteEditor note={note} placeholder={placeholder} onText={onText} /></>
          : <div className="prep-sticky-note__text" dir="auto">{note.text || <span className="prep-sticky-note__empty">{readOnly ? "" : placeholder}</span>}</div>}
      </div>
    );
  });
}
