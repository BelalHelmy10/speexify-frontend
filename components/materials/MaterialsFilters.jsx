// components/materials/MaterialsFilters.jsx
"use client";

import { Search } from "lucide-react";
import { FILE_TYPES, LEVELS } from "@/lib/materialsShelf.mjs";

function Choice({ label, options, value, onChange, className = "" }) {
  return (
    <div className={`bs-choice ${className}`} role="group" aria-label={label}>
      {options.map((option) => (
        <button
          key={option.id}
          type="button"
          aria-pressed={value === option.id}
          onClick={() => onChange(value === option.id ? "" : option.id)}
        >
          {option.name}
        </button>
      ))}
    </div>
  );
}

export default function MaterialsFilters({ browser, shelf, words, inputRef, inputId = "materials-search" }) {
  const { text, number } = words;
  return (
    <div className="bs-filters">
      <div className="bs-search">
        <Search size={21} strokeWidth={2.6} aria-hidden="true" />
        <label className="bs-hidden" htmlFor={inputId}>{text("search_label")}</label>
        <input
          ref={inputRef}
          id={inputId}
          type="text"
          autoComplete="off"
          spellCheck={false}
          enterKeyHint="search"
          placeholder={text("search_ph", { n: number(shelf.fileCount) })}
          value={browser.query}
          onChange={(event) => browser.setQuery(event.target.value)}
          onKeyDown={(event) => {
            if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
            event.preventDefault();
            browser.openBest();
          }}
        />
        {browser.query && (
          <button type="button" onClick={() => { browser.setQuery(""); inputRef?.current?.focus(); }}>
            {text("clear")}
          </button>
        )}
      </div>
      <Choice
        label={text("level")}
        options={LEVELS.map((id) => ({ id, name: id }))}
        value={browser.level}
        onChange={browser.setLevel}
      />
      <Choice
        className="bs-choice--types"
        label={text("type")}
        options={FILE_TYPES.map((id) => ({ id, name: text(`type_${id}`) }))}
        value={browser.type}
        onChange={browser.setType}
      />
    </div>
  );
}
