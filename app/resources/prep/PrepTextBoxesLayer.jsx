// app/resources/prep/PrepTextBoxesLayer.jsx

import { useLayoutEffect } from "react";
import { syncPrepTextEditor } from "./prepTextEditorDOM";
import { getZIndexFromId } from "./prepAnnotationUtils";
import { BLACK, WHITE } from "./trayModel.mjs";
import PrepMoveFrame from "./PrepMoveFrame";

import { getPrepTextColorSegments } from "./prepTextBoxLogic";
import { useClassroomText } from "@/app/classroom/[sessionId]/classroomText";

/** Writing sits on paper it can be read on, whatever colour it is and whatever the page. */
function needsNight(color, darkPage) {
  return color === WHITE || (darkPage && color !== BLACK);
}

export default function PrepTextBoxesLayer({
  textBoxes,
  isPdf,
  pdfCurrentPage,
  activeTextId,
  resizeState,
  widthResizeState,
  selected,
  annotationScale,
  darkPage,
  onMoveStart,
  pendingEdit,
  blurDebounceRef,
  startWidthResize,
  textAreaRefs,
  updateTextBoxText,
  handleTextBoxBlur,
  autoResizeTextarea,
  startFontSizeResize,
  textPlaceholder,
  readOnly = false,
}) {
  const ct = useClassroomText();
  useLayoutEffect(() => {
    const textarea = textAreaRefs.current[activeTextId];
    if (!textarea) return;
    autoResizeTextarea(activeTextId);
    const pending = pendingEdit.current;
    if (pending?.id === activeTextId) {
      const offset = pending.offset ?? textarea.value.length;
      textarea.focus({ preventScroll: true });
      textarea.setSelectionRange(offset, offset);
      textarea.scrollTop = pending.scrollTop || 0;
      textarea.scrollLeft = pending.scrollLeft || 0;
      pendingEdit.current = null;
    }
    const sync = () => syncPrepTextEditor(textarea);
    sync();
    const observer = new ResizeObserver(sync);
    observer.observe(textarea);
    document.fonts?.addEventListener("loadingdone", sync);
    return () => {
      observer.disconnect();
      document.fonts?.removeEventListener("loadingdone", sync);
    };
  }, [activeTextId, textBoxes, annotationScale, autoResizeTextarea, textAreaRefs, pendingEdit]);
  return (
    <>
      {textBoxes
        .filter((box) => !isPdf || box.page === pdfCurrentPage || !box.page)
        .map((box) => {
          const isEditing = !readOnly && activeTextId === box.id;
          const isResizing = resizeState?.id === box.id;
          const isWidthResizing = widthResizeState?.id === box.id;
          const isSelected = selected.some(
            (i) => i.type === "text" && i.id === box.id
          );

          const baseFontSize = box.fontSize || 16;
          const baseWidth = box.width || 150;
          const baseHeight = box.height || null;
          const fontSize = Math.round(baseFontSize * annotationScale);
          const boxWidth = Math.round(baseWidth * annotationScale);
          const boxHeight = baseHeight
            ? Math.round(baseHeight * annotationScale)
            : null;
          const hasManualLineBreaks = /[\r\n]/.test(box.text || "");
          const shouldPreserveLineBreaks = hasManualLineBreaks || !box.autoWidth;
          const normalizedTextLength = String(box.text || "")
            .replace(/\s+/g, " ")
            .trim().length;
          const textLines = String(box.text || "").split(/\r\n|\r|\n/);
          const longestLineChars = textLines.reduce(
            (max, line) => Math.max(max, line.length),
            0
          );
          const isLargeTextBlock =
            !box.autoWidth &&
            (normalizedTextLength > 260 || longestLineChars > 95);
          const colorSegments = getPrepTextColorSegments(
            box.text || "",
            box.colorRuns,
            box.color || "#111111"
          );
          const richTextContent = colorSegments.map((segment, index) => (
            <span
              key={`${box.id}-color-${index}`}
              style={{ color: segment.color }}
            >
              {segment.text}
            </span>
          ));
          const textStyle = {
            fontSize: `${fontSize}px`,
            whiteSpace: shouldPreserveLineBreaks ? "pre-wrap" : "pre",
            overflowWrap: shouldPreserveLineBreaks ? "break-word" : "normal",
            wordBreak: "normal",
          };
          const viewportStyle = {
            ...textStyle,
            width: `${boxWidth}px`,
            height: boxHeight ? `${boxHeight}px` : undefined,
            maxHeight: isLargeTextBlock && !boxHeight ? "min(70vh, 620px)" : undefined,
            overflow: "auto",
          };
          // Only a box with a set or capped height can hold more than it
          // shows; every other box grows to fit, so it must never scroll.
          const labelCanScroll = Boolean(boxHeight) || isLargeTextBlock;
          const labelStyle = {
            ...viewportStyle,
            overflow: labelCanScroll ? "auto" : "visible",
            color: box.color,
          };
          // A div needs a final line marker to match a textarea's trailing newline.
          const trailingLine = !box.text || /[\r\n]$/.test(box.text) ? "\u200b" : null;

          return (
            <div
              key={box.id}
              data-mark={`text:${box.id}`}
              className={
                "prep-text-box" +
                (isEditing ? " prep-text-box--editing is-editing" : "") +
                (isEditing && needsNight(box.color, darkPage) ? " prep-text-box--night" : "") +
                (isResizing ? " prep-text-box--resizing" : "") +
                (isWidthResizing ? " prep-text-box--width-resizing" : "") +
                (isLargeTextBlock ? " prep-text-box--text-block" : "") +
                (isSelected ? " is-selected" : "")
              }
              style={{
                position: "absolute",
                left: `${box.x * 100}%`,
                top: `${box.y * 100}%`,
                transform: "translate(-50%, -50%)",
                zIndex: getZIndexFromId(box.id),
              }}
            >
              {isEditing ? (
                <>
                  <PrepMoveFrame onPointerDown={(event) => onMoveStart(event, "text", box.id)} />

                  <div className="prep-text-box__container">
                    <span
                      className="prep-text-box__side-handle prep-text-box__side-handle--left"
                      onMouseDown={(e) => e.preventDefault()}
                      onPointerDown={(e) => {
                        if (blurDebounceRef.current) {
                          clearTimeout(blurDebounceRef.current);
                        }
                        startWidthResize(e, box, "left");
                      }}
                    />

                    <div
                      className="prep-text-box__input-area"
                      style={{ width: `${boxWidth}px`, height: boxHeight ? `${boxHeight}px` : undefined }}
                    >
                      {box.text ? (
                        <div
                          className="prep-text-box__rich-preview"
                          aria-hidden="true"
                          dir="auto"
                          style={textStyle}
                        >
                          {richTextContent}{trailingLine}
                        </div>
                      ) : null}

                      <textarea
                        ref={(el) => {
                          if (el) textAreaRefs.current[box.id] = el;
                          else delete textAreaRefs.current[box.id];
                        }}
                        data-textbox-id={box.id}
                        className="prep-text-box__textarea"
                        dir="auto"
                        rows={1}
                        wrap={shouldPreserveLineBreaks ? "soft" : "off"}
                        style={{
                          ...viewportStyle,
                          width: "100%",
                          height: boxHeight ? "100%" : undefined,
                          color: box.text ? "transparent" : box.color,
                          caretColor: box.color,
                        }}
                        placeholder={textPlaceholder}
                        value={box.text}
                        onChange={(e) => updateTextBoxText(box.id, e.target.value)}
                        onBlur={() => handleTextBoxBlur(box.id)}
                        onFocus={() => {
                          if (blurDebounceRef.current) {
                            clearTimeout(blurDebounceRef.current);
                          }
                        }}
                        onMouseDown={(e) => {
                          e.stopPropagation();
                          if (blurDebounceRef.current) {
                            clearTimeout(blurDebounceRef.current);
                          }
                        }}
                        onPointerDown={(e) => e.stopPropagation()}
                        onTouchStart={(e) => e.stopPropagation()}
                        onWheel={(e) => {
                          // The annotation layer sits inside the board/PDF
                          // scroller. Keep wheel input on the focused editor;
                          // otherwise the parent consumes it for board scroll
                          // or zoom before the textarea can move its content.
                          e.stopPropagation();
                          e.preventDefault();
                          const textarea = e.currentTarget;
                          textarea.scrollTop += e.deltaY;
                          textarea.scrollLeft += e.deltaX;
                          syncPrepTextEditor(textarea);
                        }}
                        onScroll={(e) => syncPrepTextEditor(e.currentTarget)}
                        onInput={() => autoResizeTextarea(box.id)}
                      />

                      <span
                        className="prep-text-box__fontsize-handle"
                        onMouseDown={(e) => e.preventDefault()}
                        onPointerDown={(e) => {
                          if (blurDebounceRef.current) {
                            clearTimeout(blurDebounceRef.current);
                          }
                          startFontSizeResize(e, box);
                        }}
                        title={ct("cr_tbx_resize")}
                      />

                    </div>

                    <span
                      className="prep-text-box__side-handle prep-text-box__side-handle--right"
                      onMouseDown={(e) => e.preventDefault()}
                      onPointerDown={(e) => {
                        if (blurDebounceRef.current) {
                          clearTimeout(blurDebounceRef.current);
                        }
                        startWidthResize(e, box, "right");
                      }}
                    />
                  </div>
                </>
              ) : (
                <>
                <div
                  className="prep-text-box__label"
                  dir="auto"
                  style={labelStyle}
                >
                  {richTextContent.length ? richTextContent : box.text}{trailingLine}
                </div>
                {isSelected && !readOnly && <span
                  className="prep-text-box__resize-handle"
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    startFontSizeResize(e, box);
                  }}
                />}
                </>
              )}
            </div>
          );
        })}
    </>
  );
}
