// components/materials/MaterialsSearch.jsx
"use client";

import { Search } from "lucide-react";

export default function MaterialsSearch({ browser, words, inputRef, inputId = "materials-search" }) {
  const { text } = words;
  return (
    <div className="mt-search">
      <Search size={21} strokeWidth={2.6} aria-hidden="true" />
      <label className="mt-hidden" htmlFor={inputId}>{text("search")}</label>
      <input
        ref={inputRef}
        id={inputId}
        type="text"
        autoComplete="off"
        spellCheck={false}
        enterKeyHint="search"
        placeholder={text("search")}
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
  );
}
