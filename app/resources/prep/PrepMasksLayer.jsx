// app/resources/prep/PrepMasksLayer.jsx

import { useClassroomText } from "@/app/classroom/[sessionId]/classroomText";
import { getZIndexFromId } from "./prepAnnotationUtils";
import { onPage } from "./trayModel.mjs";

/** Covers over parts of the page. Masks from older lessons stay white. */
export default function PrepMasksLayer({ masks, page, size, selected, canLift }) {
  const ct = useClassroomText();
  return masks.filter((mask) => onPage(mask, page)).map((mask) => {
    const width = mask.width * size.width;
    const height = mask.height * size.height;
    const picked = selected.some((mark) => mark.type === "mask" && mark.id === mask.id);
    return (
      <div
        key={mask.id}
        className={`prep-mask-block${mask.cover ? " prep-mask-block--cover" : ""}${picked ? " is-selected" : ""}`}
        style={{
          left: `${mask.x * 100}%`, top: `${mask.y * 100}%`, width: `${mask.width * 100}%`, height: `${mask.height * 100}%`,
          zIndex: getZIndexFromId(mask.id),
          fontSize: Math.max(10, Math.min(16, size.width * 0.02)),
        }}
      >
        {mask.cover && canLift && width > 90 && height > 22 && <span>{ct("cr_tray_tap_to_lift")}</span>}
      </div>
    );
  });
}
