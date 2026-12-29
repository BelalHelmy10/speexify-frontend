// app/resources/prep/PencilTray.jsx
//
// The drawing tools, open under the page: every tool with its name, every
// colour in sight, nothing behind a menu.

import { useEffect, useRef, useState } from "react";
import { ChevronDown, Download, Redo2, Trash2, Undo2, WifiOff } from "lucide-react";
import { useClassroomText } from "@/app/classroom/[sessionId]/classroomText";
import { TRAY_COLORS, TRAY_OPTIONS, TRAY_TOOLS, TOOL_MASK, canUseColor, toolColor } from "./trayModel.mjs";
import { TRAY_OPTION_ICONS, TrayToolIcon } from "./TrayIcons";

// Pressing a button must not take the keyboard away from text being written.
const keepFocus = (event) => event.preventDefault();

/** The colours, used in the tray, the ring and beside a picked mark. */
export function TrayColors({ className, current, highlighting = false, onPick, style }) {
  const ct = useClassroomText();
  return TRAY_COLORS.map((color, index) => {
    const name = ct(`cr_tray_color_${color.key}`);
    return (
      <button
        key={color.key}
        type="button"
        className={`${className}${color.value === current ? " is-active" : ""}${color.key === "black" ? " is-dark" : ""}`}
        style={{ "--ink": color.value, ...style?.(index) }}
        disabled={highlighting && !canUseColor("highlighter", color.value)}
        aria-pressed={color.value === current}
        aria-label={name}
        title={name}
        onMouseDown={keepFocus}
        onClick={() => onPick(color.value)}
      >
        <i aria-hidden="true" />
      </button>
    );
  });
}

function SaveButton({ onSave, labels }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const close = (event) => { if (!ref.current?.contains(event.target)) setOpen(false); };
    const onKey = (event) => { if (event.key === "Escape") setOpen(false); };
    document.addEventListener("pointerdown", close, true);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", close, true);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);
  const save = (format) => { setOpen(false); onSave(format); };
  return (
    <span className="pencil-tray__save" ref={ref}>
      <button type="button" onClick={() => setOpen((value) => !value)} aria-expanded={open} aria-label={labels.save} title={labels.save}>
        <Download size={17} aria-hidden="true" />
      </button>
      {open && (
        <span className="pencil-tray__save-as">
          <button type="button" onClick={() => save("png")}>{labels.png}</button>
          <button type="button" onClick={() => save("pdf")}>{labels.pdf}</button>
        </span>
      )}
    </span>
  );
}

export default function PencilTray({
  tool, settings, currentColor, highlighting, canCover, covers, folded, hint, offline = false,
  onTool, onColor, onOption, onToggleCovers, onFold, onUndo, onRedo, canUndo, canRedo, onClear, onSave, saveLabels,
  onResetZoom, children,
}) {
  const ct = useClassroomText();
  const options = TRAY_OPTIONS[tool];
  const held = TRAY_TOOLS.find((item) => item.id === tool) || TRAY_TOOLS[0];
  const foldLabel = ct(folded ? "cr_tray_show" : "cr_tray_hide");

  return (
    <div className={`pencil-tray${folded ? " is-folded" : ""}`} data-tool={tool}>
      {/* Phones on their side: one button until the tools are wanted. */}
      <button type="button" className="pencil-tray__open" onClick={onFold} aria-expanded={!folded} aria-label={foldLabel} title={foldLabel}>
        <TrayToolIcon name={held.name} color={toolColor(held.id, settings)} />
      </button>
      {children && <div className="pencil-tray__audio">{children}</div>}
      <div className="pencil-tray__space" aria-hidden="true" />
      <div className="pencil-tray__aside">
        <p className={`pencil-tray__hint${hint ? " is-in" : ""}`} aria-live="polite">{hint}</p>
        <div className="pencil-tray__bar" role="toolbar" aria-label={ct("cr_tool_draw")}>
          <div className="pencil-tray__tools">
            {TRAY_TOOLS.filter((item) => canCover || item.id !== TOOL_MASK).map((item) => {
              const name = ct(`cr_tray_tool_${item.name}`);
              return (
                <button
                  key={item.id}
                  type="button"
                  className={`pencil-tray__tool${item.id === tool ? " is-active" : ""}`}
                  aria-pressed={item.id === tool}
                  title={`${name} (${item.shortcut})`}
                  data-tray-tool={item.id}
                  onClick={() => onTool(item.id)}
                >
                  <TrayToolIcon name={item.name} color={toolColor(item.id, settings)} />
                  <span>{name}</span>
                </button>
              );
            })}
          </div>

          <div className="pencil-tray__ink">
            <div className="pencil-tray__colors" role="group" aria-label={ct("cr_tray_colors")}>
              <TrayColors className="pencil-tray__color" current={currentColor} highlighting={highlighting} onPick={onColor} />
            </div>
            <div className="pencil-tray__options" role="group" aria-label={ct("cr_tray_options")}>
              {options?.map((option) => {
                const name = ct(`cr_tray_option_${option.id}`);
                const active = settings.options[tool] === option.id;
                return (
                  <button key={option.id} type="button" className={active ? "is-active" : ""} aria-pressed={active}
                    aria-label={name} title={name} onMouseDown={keepFocus} onClick={() => onOption(tool, option.id)}>
                    {TRAY_OPTION_ICONS[tool][option.id]}
                  </button>
                );
              })}
              {tool === TOOL_MASK && covers && (
                <button type="button" className="pencil-tray__covers" onClick={onToggleCovers}>
                  {ct(covers === "down" ? "cr_tray_lift_all" : "cr_tray_cover_all")}
                </button>
              )}
            </div>
          </div>

          <div className="pencil-tray__actions">
            {offline && <span className="pencil-tray__offline" title={ct("cr_tb_offline")} aria-label={ct("cr_tb_offline")} role="img"><WifiOff size={17} /></span>}
            <button type="button" onMouseDown={keepFocus} onClick={onUndo} disabled={!canUndo} aria-label={ct("cr_tb_undo_hint")} title={ct("cr_tb_undo_hint")}><Undo2 size={17} aria-hidden="true" /></button>
            <button type="button" onMouseDown={keepFocus} onClick={onRedo} disabled={!canRedo} aria-label={ct("cr_tb_redo_hint")} title={ct("cr_tb_redo_hint")}><Redo2 size={17} aria-hidden="true" /></button>
            <SaveButton onSave={onSave} labels={saveLabels} />
            <button type="button" onClick={onClear} aria-label={ct("cr_tray_clear")} title={ct("cr_tray_clear")}><Trash2 size={17} aria-hidden="true" /></button>
            <button type="button" className="pencil-tray__fold" onClick={onFold} aria-expanded={!folded} aria-label={foldLabel} title={foldLabel}><ChevronDown size={18} aria-hidden="true" /></button>
          </div>
          {onResetZoom && <button type="button" className="pencil-tray__zoom" onClick={onResetZoom}>{ct("cr_tool_reset_zoom")}</button>}
        </div>
      </div>
    </div>
  );
}
