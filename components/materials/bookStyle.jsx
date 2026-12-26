// components/materials/bookStyle.jsx
import {
  BookOpen,
  ClipboardCheck,
  FileText,
  House,
  NotebookPen,
  Play,
  Presentation,
  StickyNote,
} from "lucide-react";

// Cover, second cover (books alternate) and ink of each series.
const COVERS = {
  general: ["#f25c2e", "#ff7a4f", "#0d1b2a"],
  business: ["#7a4a6d", "#8b5a7e", "#ffffff"],
  "english-file": ["#0f766e", "#14857c", "#ffffff"],
  speakout: ["#e9dfd0", "#f7f1e8", "#0d1b2a"],
  "business-result": ["#eeba52", "#f5cf80", "#0d1b2a"],
  "business-partner": ["#2f6699", "#3874aa", "#ffffff"],
  trial: ["#ffd9cb", "#ffd9cb", "#0d1b2a"],
  extras: ["#94a3b8", "#94a3b8", "#0d1b2a"],
  more: ["#b8c4d6", "#cbd5e2", "#0d1b2a"],
};

export function coverOf(book) {
  const [first, second, ink] = COVERS[book.series] || COVERS.more;
  return { background: first, spine: book.index % 2 ? second : first, ink };
}

// Light covers can't carry a big number on paper, so those use navy.
export function codeInk(book) {
  return ["general", "business", "english-file", "business-partner"].includes(book.series)
    ? coverOf(book).background
    : "#0d1b2a";
}

const ICONS = {
  slides: Presentation,
  student: BookOpen,
  workbook: NotebookPen,
  notes: StickyNote,
  video: Play,
  test: ClipboardCheck,
  homework: House,
  extra: FileText,
};

export function FileIcon({ type, size = 22 }) {
  const Icon = ICONS[type] || FileText;
  return (
    <span className={`bs-icon bs-icon--${type}`} aria-hidden="true">
      <Icon size={size} strokeWidth={2.1} />
    </span>
  );
}

// A small closed book, with the band it opens at.
export function MiniBook({ book, label }) {
  const { background, ink } = coverOf(book);
  const code = label ?? (book.series === "trial" ? "Kit" : book.parts[0]?.label || "");
  return (
    <span className="bs-mini" style={{ background, color: ink }} aria-hidden="true">
      {code.length > 5 ? "" : code}
    </span>
  );
}

const FACES = [
  ["#cfe9e5", "#0b4f4a"],
  ["#fbe6bb", "#5c3d00"],
  ["#d9e2ee", "#1a3a5c"],
  ["#f3d9e4", "#6b2445"],
  ["#ffd9cb", "#7a2a10"],
  ["#e2f0d5", "#2f4d16"],
];

// Learners have no photo yet, so a letter on their own colour stands in.
export function LearnerFace({ name, id }) {
  const seed = Number(id) || String(id || name || "").length;
  const [background, color] = FACES[Math.abs(seed) % FACES.length];
  return (
    <span className="bs-face" style={{ background, color }} aria-hidden="true">
      {(Array.from(String(name || "").trim())[0] || "?").toUpperCase()}
    </span>
  );
}
