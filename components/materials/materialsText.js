// components/materials/materialsText.js
"use client";

import { useMemo } from "react";
import { getDictionary, t } from "@/app/i18n";
import { formatNumber } from "@/utils/locale";

const ORDINARY_FORMATS = new Set(["PDF", "MP4", "YouTube"]);

/**
 * Everything the picker says, in the page's language. File and unit names
 * come from English course books, so on the Arabic site a name is either all
 * Arabic ("كتاب الطالب") or all English ("Quick Quiz 1B"), never both.
 */
export function buildMaterialsText(locale) {
  const dict = getDictionary(locale, "resources");
  const arabic = locale === "ar";
  const text = (key, vars) => t(dict, `pick_${key}`, vars);
  const number = (value) => formatNumber(value, locale);
  const count = (key, value) =>
    value === 1 ? text(`${key}_one`) : text(`${key}_many`, { n: number(value) });
  const comma = arabic ? "، " : ", ";

  const fileName = (file) => {
    const label = text(`file_${file.label}`);
    let name = label;
    if (file.named) name = file.detail;
    else if (file.detail && !arabic) {
      name = file.label === "worksheet"
        ? text("worksheet_of", { name: file.detail.charAt(0).toUpperCase() + file.detail.slice(1) })
        : `${label}, ${file.detail}`;
    }
    return file.number ? `${name} (${number(file.number)})` : name;
  };

  const fileMeta = (file) => {
    if (arabic && file.detail && !file.named) return file.detail;
    const parts = [];
    if (file.pages) parts.push(text(file.pages.includes("–") ? "pages" : "page", { p: file.pages }));
    if (file.recordings) parts.push(count("recordings", file.recordings));
    return parts.join(comma) || (ORDINARY_FORMATS.has(file.format) ? "" : file.format);
  };

  const unitLabel = (unit) => {
    if (!unit.no) return "";
    return /^\d+$/.test(unit.no) ? text("unit", { no: Number(unit.no) }) : unit.no;
  };

  // "B1.1, Unit 8" in our own books, "English File B1.1, 3A" in the others.
  // "B1, only you": whose lesson it is, in the Made by coaches series.
  const coachNote = ({ coach }) => coach && !coach.empty
    ? [coach.level, text(coach.sharing === "shared" ? "coach_all" : coach.sharing === "waiting" ? "coach_waiting" : "coach_me")].filter(Boolean).join(comma)
    : "";

  const placeName = ({ book, part, unit }) => {
    if (unit.coach) return [book.name, coachNote(unit)].filter(Boolean).join(comma);
    const ours = book.series === "general" || book.series === "business";
    const start = ours ? part.label : [book.seriesName, part.label].filter(Boolean).join(" ");
    return [start, unitLabel(unit)].filter(Boolean).join(comma);
  };

  return { arabic, dir: arabic ? "rtl" : "ltr", text, number, count, comma, fileName, fileMeta, unitLabel, placeName, coachNote };
}

export default function useMaterialsText(locale) {
  return useMemo(() => buildMaterialsText(locale), [locale]);
}
