// app/resources/prep/PrepMoveFrame.jsx

import { Move } from "lucide-react";
import { useClassroomText } from "@/app/classroom/[sessionId]/classroomText";

/**
 * Around text that is being written: a handle and four edges that move it.
 * The writing keeps the keyboard, so the next letter goes where it left off.
 */
export default function PrepMoveFrame({ onPointerDown }) {
  const ct = useClassroomText();
  const drag = { onPointerDown, onMouseDown: (event) => event.preventDefault() };
  return (
    <>
      {["top", "right", "bottom", "left"].map((side) => (
        <span key={side} className={`prep-move-edge prep-move-edge--${side}`} aria-hidden="true" {...drag} />
      ))}
      <span className="prep-move-handle" title={ct("cr_tray_drag_to_move")} {...drag}>
        <Move size={15} aria-hidden="true" />{ct("cr_tbx_move")}
      </span>
    </>
  );
}
