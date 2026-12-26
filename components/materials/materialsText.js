// components/materials/materialsText.js
"use client";

import { useMemo } from "react";
import { getDictionary, t } from "@/app/i18n";
import { formatNumber } from "@/utils/locale";

/**
 * Everything the bookshelf says, in the page's language. File and unit names
 * come from English course books, so on the Arabic site a name is either all
 * Arabic ("كتاب الطالب") or all English ("Quick Quiz 1B"), never both.
 */
export function buildMaterialsText(locale) {
  const dict = getDictionary(locale, "resources");
  const arabic = locale === "ar";
  const text = (key, vars) => t(dict, `shelf_${key}`, vars);
  const number = (value) => formatNumber(value, locale);
  const count = (key, value) =>
    value === 1 ? text(`${key}_one`) : text(`${key}_many`, { n: number(value) });
  const comma = arabic ? "، " : ", ";

  const fileName = (file) => {
    const label = text(`file_${file.label}`);
    const name = file.named ? file.detail : arabic || !file.detail ? label : `${label}, ${file.detail}`;
    return file.number ? `${name} (${number(file.number)})` : name;
  };

  const fileMeta = (file) => {
    if (arabic && file.detail && !file.named) return file.detail;
    const parts = [];
    if (file.pages) parts.push(text(file.pages.includes("–") ? "pages" : "page", { p: file.pages }));
    if (file.recordings) parts.push(count("recordings", file.recordings));
    return parts.join(comma) || file.format || text("file_extra");
  };

  const unitLabel = (unit) => {
    if (!unit.no) return unit.name;
    return /^\d+$/.test(unit.no) ? text("unit", { no: unit.no }) : unit.no;
  };

  return { arabic, dir: arabic ? "rtl" : "ltr", text, number, count, comma, fileName, fileMeta, unitLabel };
}

export default function useMaterialsText(locale) {
  return useMemo(() => buildMaterialsText(locale), [locale]);
}
