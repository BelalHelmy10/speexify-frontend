"use client";

import { useLayoutEffect, useRef, useState } from "react";

// Space left for the top of the next item, so it's clear the list goes on.
const PEEK_PX = 36;

/**
 * Shows the first `visible` items of the list inside it at full height; past
 * that the list scrolls in place, so nothing moves to another page.
 * The only child must be the list element (ul/ol) whose children are the items.
 */
export default function ScrollAfter({ visible = 15, moreLabel, children }) {
  const box = useRef(null);
  const [maxHeight, setMaxHeight] = useState(null);
  const [hidden, setHidden] = useState(0);
  const [atEnd, setAtEnd] = useState(false);
  const onScroll = (e) => {
    const el = e.currentTarget;
    setAtEnd(el.scrollTop + el.clientHeight >= el.scrollHeight - 4);
  };

  useLayoutEffect(() => {
    const el = box.current;
    const list = el?.firstElementChild;
    if (!el || !list) return undefined;

    const measure = () => {
      const items = list.children;
      if (items.length <= visible) {
        setMaxHeight(null);
        setHidden(0);
        return;
      }
      // Item offsets are measured from this box (it is position: relative).
      setMaxHeight(items[visible].offsetTop + PEEK_PX);
      setHidden(items.length - visible);
    };

    measure();
    const observer = typeof ResizeObserver !== "undefined" ? new ResizeObserver(measure) : null;
    observer?.observe(list);
    const mutations = new MutationObserver(measure);
    mutations.observe(list, { childList: true });
    return () => {
      observer?.disconnect();
      mutations.disconnect();
    };
  }, [visible]);

  return (
    <>
      <div
        ref={box}
        className={`scroll-after${maxHeight ? " is-scrolling" : ""}${atEnd ? " is-at-end" : ""}`}
        onScroll={maxHeight ? onScroll : undefined}
        style={maxHeight ? { maxHeight } : undefined}
        data-lenis-prevent={maxHeight ? "" : undefined}
        // At either end of the list, the wheel goes on to scroll the page.
        data-scroll-chain={maxHeight ? "page" : undefined}
        tabIndex={maxHeight ? 0 : undefined}
      >
        {children}
      </div>
      {hidden > 0 && moreLabel && <p className="scroll-after__more">{moreLabel(hidden)}</p>}
    </>
  );
}
