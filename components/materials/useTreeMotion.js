// components/materials/useTreeMotion.js
"use client";

import { useCallback, useEffect, useLayoutEffect, useRef } from "react";

const FOLLOW_MS = 620; // a little longer than the lists take to slide in
const stillPage = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const columnsOf = (tree) => [...tree.querySelectorAll("[data-column]")];
const listOf = (column) => column.querySelector("[data-list]");
const pickedIn = (column) => column.querySelector("[data-picked]");

// The picked row is never out of sight in its own list, and the list always
// starts with a whole row.
function reveal(column) {
  const list = listOf(column);
  const row = pickedIn(column);
  if (!list || !row) return;
  const topOf = (item) => item.offsetTop - list.offsetTop;
  const top = topOf(row);
  if (top >= list.scrollTop && top + row.offsetHeight <= list.scrollTop + list.clientHeight) return;
  const middle = top - (list.clientHeight - row.offsetHeight) / 2;
  const first = [...list.querySelectorAll("[data-end]")].find((item) => topOf(item) >= middle);
  list.scrollTop = topOf(first || row) - 3;
}

// Every list opens beside the row that was clicked, inside the height there is.
function settle(tree) {
  const style = window.getComputedStyle(tree);
  const room = tree.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom);
  let beside = null;
  columnsOf(tree).forEach((column) => {
    const height = column.offsetHeight + parseFloat(window.getComputedStyle(column).marginBottom);
    const top = beside === null ? 0 : Math.max(0, Math.min(room - height, beside - column.offsetHeight / 2));
    column.style.marginTop = `${Math.round(top)}px`;
    const row = pickedIn(column);
    beside = row ? top + row.offsetTop - listOf(column).scrollTop + row.offsetHeight / 2 : null;
  });
}

function draw(tree) {
  const origin = tree.getBoundingClientRect();
  const box = (element) => {
    const rect = element.getBoundingClientRect();
    const x = tree.scrollLeft - origin.left;
    return { left: rect.left + x, right: rect.right + x, top: rect.top - origin.top, bottom: rect.bottom - origin.top, y: (rect.top + rect.bottom) / 2 - origin.top };
  };
  const line = (from, x, y) => {
    const middle = ((from.right + x) / 2).toFixed(1);
    return `M${from.right.toFixed(1)} ${from.y.toFixed(1)}C${middle} ${from.y.toFixed(1)} ${middle} ${y.toFixed(1)} ${x.toFixed(1)} ${y.toFixed(1)}`;
  };

  const columns = columnsOf(tree);
  let quiet = "";
  tree.querySelectorAll("[data-wire]").forEach((wire, index) => {
    const [from, to] = [columns[index], columns[index + 1]];
    const row = from && to && pickedIn(from);
    let strong = "";
    if (row) {
      const start = box(row);
      const startList = box(listOf(from));
      const endList = box(listOf(to));
      const toFiles = to.hasAttribute("data-unit");
      if (start.y > startList.top && start.y < startList.bottom) {
        listOf(to).querySelectorAll("[data-end]").forEach((item) => {
          const end = box(item);
          if (end.y < endList.top || end.y > endList.bottom) return;
          if (toFiles) strong += line(start, box(to).left, end.y);
          else if (item.hasAttribute("data-picked")) strong += line(start, end.left, end.y);
          else quiet += line(start, end.left, end.y);
        });
      }
    }
    wire.setAttribute("d", strong || "M0 0");
  });
  tree.querySelector("[data-wires-quiet]").setAttribute("d", quiet || "M0 0");
}

/**
 * Places the lists and draws the lines between them. `change` is any value
 * that is different whenever something else is open or picked.
 */
export default function useTreeMotion(change) {
  const treeRef = useRef(null);
  const frame = useRef(0);
  const until = useRef(0);

  // The lines follow whatever is moving, for as long as it moves.
  const follow = useCallback((ms) => {
    until.current = Math.max(until.current, performance.now() + ms);
    window.cancelAnimationFrame(frame.current);
    const tick = () => {
      if (!treeRef.current) return;
      draw(treeRef.current);
      if (performance.now() < until.current) frame.current = window.requestAnimationFrame(tick);
    };
    frame.current = window.requestAnimationFrame(tick);
  }, []);

  useLayoutEffect(() => {
    const tree = treeRef.current;
    if (!tree) return;
    columnsOf(tree).forEach(reveal);
    settle(tree);
    // Narrow screens show one or two lists: move on to the newest one.
    if (columnsOf(tree).length > 1 && tree.scrollWidth > tree.clientWidth + 4) {
      tree.scrollTo({ left: tree.scrollWidth, behavior: stillPage() ? "auto" : "smooth" });
    }
    draw(tree);
    follow(FOLLOW_MS);
  }, [change, follow]);

  useEffect(() => {
    const tree = treeRef.current;
    if (!tree) return undefined;
    const onSize = () => {
      settle(tree);
      follow(200);
    };
    const onScroll = () => follow(0);
    const observer = new ResizeObserver(onSize);
    observer.observe(tree);
    document.fonts?.ready.then(() => treeRef.current && onSize());
    tree.addEventListener("scroll", onScroll, { capture: true, passive: true });
    return () => {
      observer.disconnect();
      tree.removeEventListener("scroll", onScroll, { capture: true });
      window.cancelAnimationFrame(frame.current);
    };
  }, [follow]);

  return treeRef;
}
