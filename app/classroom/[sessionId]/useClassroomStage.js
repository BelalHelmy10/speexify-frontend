"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";

const GLIDE = "transform 0.55s cubic-bezier(0.25, 0.9, 0.25, 1)";
const GLIDE_MS = 600;
const EDGE = 24;
const TAB = 38; // room above the lesson for "… sees this"
const MIN_WIDTH = 1000;
const MIN_HEIGHT = 520;

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const stillPage = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function panelsOf(main) {
  const find = (name) => main.querySelector(`:scope > .${name}`);
  return { video: find("cr-panel--left"), lesson: find("cr-panel--right"), divider: find("cr-divider") };
}

// The panel's own place, whatever transform it has at the moment.
const boxOf = (element) => ({
  x: element.offsetLeft,
  y: element.offsetTop,
  w: Math.max(1, element.offsetWidth),
  h: Math.max(1, element.offsetHeight),
});

/**
 * Where everything stands while the teacher looks for material. The lesson
 * and the video only shrink, they never leave the screen.
 */
function arrange({ mode, width, height, dockHeight, actionsHeight, video, lesson, rtl }) {
  if (mode === "shelving") {
    const scale = clamp((height - dockHeight - TAB - 10) / height, 0.2, 1);
    const left = (width - width * scale) / 2;
    const place = (box) => ({ x: left + box.x * scale, y: TAB + box.y * scale, scale });
    return { video: place(video), lesson: place(lesson), frame: null };
  }
  const column = clamp(width * 0.25, 240, 400);
  const columnX = rtl ? EDGE : width - EDGE - column;
  const bottom = mode === "checking" ? height - actionsHeight - EDGE - 12 : height - dockHeight - 12;
  const lessonScale = Math.min(column / lesson.w, Math.max(80, (bottom - TAB) * 0.6) / lesson.h);
  const under = TAB + lesson.h * lessonScale + 12;
  const videoScale = Math.max(0.02, Math.min(column / video.w, (bottom - under) / video.h));
  const center = (box, scale) => columnX + (column - box.w * scale) / 2;
  const frameHeight = (mode === "checking" ? height - EDGE : height - dockHeight - 14) - (mode === "checking" ? TAB + 8 : 22);
  return {
    lesson: { x: center(lesson, lessonScale), y: TAB, scale: lessonScale },
    video: { x: center(video, videoScale), y: under, scale: videoScale, hidden: bottom - under < 70 },
    frame: {
      x: rtl ? column + 2 * EDGE + 10 : EDGE + 10,
      y: mode === "checking" ? TAB + 8 : 22,
      w: width - column - 3 * EDGE - 20,
      h: Math.max(160, frameHeight),
    },
    column: { x: columnX, w: column },
  };
}

/**
 * Moves the live classroom aside while the picker is open. Only transforms
 * are used, so the video call and the PDF keep their real size and nothing
 * changes for the learner.
 */
export default function useClassroomStage({ mainRef, dockRef, actionsRef, open, mode, sheetOnly }) {
  const [stage, setStage] = useState(null);
  const cleanupTimer = useRef(0);

  const release = useCallback((main) => {
    if (!main) return;
    const panels = Object.values(panelsOf(main)).filter(Boolean);
    panels.forEach((panel) => {
      panel.style.transform = "";
      panel.style.visibility = "";
      panel.inert = false;
    });
    window.clearTimeout(cleanupTimer.current);
    const finish = () => {
      delete main.dataset.picking;
      panels.forEach((panel) => {
        panel.style.transition = "";
        panel.style.transformOrigin = "";
      });
    };
    if (stillPage()) finish();
    else cleanupTimer.current = window.setTimeout(finish, GLIDE_MS);
  }, []);

  const place = useCallback(() => {
    const main = mainRef.current;
    if (!main) return;
    const width = main.clientWidth;
    const height = main.clientHeight;
    const around = { x: main.offsetLeft, y: main.offsetTop, w: width, h: height };
    const panels = panelsOf(main);
    if (sheetOnly || width < MIN_WIDTH || height < MIN_HEIGHT || !panels.video || !panels.lesson) {
      if (main.dataset.picking) release(main);
      setStage((current) => (current?.sheet ? current : { sheet: true }));
      return;
    }
    const video = boxOf(panels.video);
    const lesson = boxOf(panels.lesson);
    const next = arrange({
      mode,
      width,
      height,
      dockHeight: dockRef.current?.offsetHeight || 0,
      actionsHeight: actionsRef.current?.offsetHeight || 0,
      video,
      lesson,
      rtl: window.getComputedStyle(main).direction === "rtl",
    });

    window.clearTimeout(cleanupTimer.current);
    main.dataset.picking = "true";
    const move = (panel, from, to) => {
      panel.inert = true;
      panel.style.transformOrigin = "0 0";
      panel.style.transition = stillPage() ? "none" : GLIDE;
      panel.style.visibility = to.hidden ? "hidden" : "";
      panel.style.transform = `translate(${(to.x - from.x).toFixed(1)}px, ${(to.y - from.y).toFixed(1)}px) scale(${to.scale.toFixed(4)})`;
    };
    move(panels.video, video, next.video);
    move(panels.lesson, lesson, next.lesson);
    if (panels.divider) {
      panels.divider.inert = true;
      panels.divider.style.visibility = "hidden";
    }
    const shown = {
      sheet: false,
      around,
      frame: next.frame,
      column: next.column || null,
      monitor: { x: next.lesson.x, y: next.lesson.y, w: lesson.w * next.lesson.scale, h: lesson.h * next.lesson.scale },
      lesson,
    };
    setStage((current) => (JSON.stringify(current) === JSON.stringify(shown) ? current : shown));
  }, [mainRef, dockRef, actionsRef, mode, sheetOnly, release]);

  useLayoutEffect(() => {
    if (open) place();
  }, [open, place]);

  useEffect(() => {
    const main = mainRef.current;
    if (!open || !main) return undefined;
    const observer = new ResizeObserver(place);
    observer.observe(main);
    const { video } = panelsOf(main);
    if (video) observer.observe(video);
    if (dockRef.current) observer.observe(dockRef.current);
    if (actionsRef.current) observer.observe(actionsRef.current);
    return () => observer.disconnect();
  }, [open, place, mainRef, dockRef, actionsRef]);

  useEffect(() => {
    if (!open) return undefined;
    const main = mainRef.current;
    return () => release(main);
  }, [open, mainRef, release]);

  return stage;
}
