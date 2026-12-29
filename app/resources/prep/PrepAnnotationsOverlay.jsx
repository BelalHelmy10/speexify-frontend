// app/resources/prep/PrepAnnotationsOverlay.jsx

import { TOOL_SELECT, COVER_COLOR, onPage } from "./trayModel.mjs";
import { colorForId } from "./prepAnnotationUtils";
import { trayCursor } from "./TrayIcons";
import PrepSvgAnnotationsLayer from "./PrepSvgAnnotationsLayer";
import PrepTextBoxesLayer from "./PrepTextBoxesLayer";
import PrepStickyNotesLayer from "./PrepStickyNotesLayer";
import PrepMasksLayer from "./PrepMasksLayer";
import PrepLaserPointerLayer from "./PrepLaserPointerLayer";
import { ColorRing, MarkBar } from "./PrepMarkTools";

export default function PrepAnnotationsOverlay({ ctx }) {
  const {
    layerRef, canvasRef, measureSpanRef, isPdf, page, size, tool, color, shape, darkPage, readOnly, canCover,
    marks, input, bar, onTouch, onRingColor, ringColor, highlighting,
    activeTextId, activeNoteId, pendingEdit, resizeState, widthResizeState, annotationScale, blurDebounceRef,
    startWidthResize, startFontSizeResize, textAreaRefs, updateTextBoxText, handleTextBoxBlur, autoResizeTextarea,
    textPlaceholder, updateNoteText, notePlaceholder, teacherPointerByPage, learnerPointersByPage,
  } = ctx;
  const { strokes, lines, boxes, textBoxes, stickyNotes, masks } = marks;
  const { selected, draft, ring } = input;

  // With nothing drawn, Move leaves a video or website inside the page usable.
  const holding = tool !== TOOL_SELECT;
  const hasMarks = Object.values(marks).some((list) => list.some((item) => onPage(item, page)));
  const listens = !readOnly && (isPdf || holding || hasMarks);
  // Move scrolls the page with a finger, until a mark is picked to be moved.
  const touchAction = !listens ? "auto" : holding || selected.length ? "none" : "pan-x pan-y";

  return (
    <div
      ref={layerRef}
      className={`prep-annotate-layer tool-${tool}`}
      data-read-only={readOnly ? "true" : undefined}
      style={{ position: "absolute", inset: 0, pointerEvents: listens ? "auto" : "none", touchAction, cursor: readOnly ? undefined : trayCursor(tool, color || COVER_COLOR) }}
      {...(readOnly ? {} : input.handlers)}
      {...(readOnly ? {} : onTouch)}
    >
      <span ref={measureSpanRef} style={{ position: "absolute", left: -99999, top: -99999, visibility: "hidden", whiteSpace: "pre", pointerEvents: "none" }} />
      {/* Holds only drawings saved as one picture, by very old lessons. */}
      <canvas ref={canvasRef} className="prep-annotate-canvas" />

      <PrepSvgAnnotationsLayer strokes={strokes} lines={lines} boxes={boxes} page={page} size={size} darkPage={darkPage}
        selected={selected} draft={draft} shape={shape} color={color} />

      <PrepTextBoxesLayer textBoxes={textBoxes} isPdf={isPdf} pdfCurrentPage={page} activeTextId={activeTextId}
        resizeState={resizeState} widthResizeState={widthResizeState} selected={selected} annotationScale={annotationScale}
        darkPage={darkPage} onMoveStart={input.startHandleDrag} pendingEdit={pendingEdit} blurDebounceRef={blurDebounceRef}
        startWidthResize={startWidthResize} textAreaRefs={textAreaRefs} updateTextBoxText={updateTextBoxText}
        handleTextBoxBlur={handleTextBoxBlur} autoResizeTextarea={autoResizeTextarea} startFontSizeResize={startFontSizeResize}
        textPlaceholder={textPlaceholder} readOnly={readOnly} />

      <PrepStickyNotesLayer stickyNotes={stickyNotes} page={page} scale={annotationScale} selected={selected} activeNoteId={activeNoteId}
        onText={updateNoteText} onMoveStart={input.startHandleDrag} placeholder={notePlaceholder} readOnly={readOnly} />

      <PrepMasksLayer masks={masks} page={page} size={size} selected={selected} canLift={canCover && !readOnly} />

      {bar && <MarkBar {...bar} />}
      {ring && <ColorRing at={ring} current={ringColor} highlighting={highlighting} onPick={onRingColor} onClose={input.closeRing} isRelease={input.isRelease} />}

      <PrepLaserPointerLayer menusOpen={false} teacherPointer={teacherPointerByPage[page] || null}
        learnerPointers={learnerPointersByPage[page] || {}} colorForId={colorForId} />
    </div>
  );
}
