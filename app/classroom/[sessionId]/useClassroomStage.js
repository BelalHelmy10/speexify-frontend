"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";

const GLIDE = "transform 0.55s cubic-bezier(0.25, 0.9, 0.25, 1)";
const GLIDE_MS = 600;
const EDGE = 20;
const GAP = 18;
const TAB = 34; // room above the lesson for "… sees this"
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
 * Where everything stands while the teacher looks for material: the lesson
 * and the video small on one side, never off the screen, the picker beside them.
 */
function arrange({ width, height, video, lesson, rtl }) {
  const column = clamp(width * 0.17, 200, 250);
  const columnX = rtl ? width - EDGE - column : EDGE;
  const lessonScale = Math.min(column / lesson.w, (height * 0.42) / lesson.h);
  const under = TAB + lesson.h * lessonScale + GAP;
  const left = height - EDGE - under;
  const videoScale = Math.max(0.02, Math.min(column / video.w, left / video.h));
  const center = (box, scale) => columnX + (column - box.w * scale) / 2;
  return {
    lesson: { x: center(lesson, lessonScale), y: TAB, scale: lessonScale },
    video: { x: center(video, videoScale), y: under, scale: videoScale, hidden: left < 70 },
    panel: {
      x: rtl ? EDGE : EDGE + column + GAP,
      y: EDGE / 2,
      w: width - column - 2 * EDGE - GAP,
      h: height - EDGE,
    },
  };
}

/**
 * Moves the live classroom aside while the picker is open. Only transforms
 * are used, so the video call and the PDF keep their real size and nothing
 * changes for the learner.
 */
export default function useClassroomStage({ mainRef, open, sheetOnly }) {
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
    const rtl = window.getComputedStyle(main).direction === "rtl";
    const next = arrange({ width, height, video, lesson, rtl });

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
      panel: next.panel,
      monitor: { x: next.lesson.x, y: next.lesson.y, w: lesson.w * next.lesson.scale, h: lesson.h * next.lesson.scale },
      lesson,
    };
    setStage((current) => (JSON.stringify(current) === JSON.stringify(shown) ? current : shown));
  }, [mainRef, sheetOnly, release]);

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
    return () => observer.disconnect();
  }, [open, place, mainRef]);

  useEffect(() => {
    if (!open) return undefined;
    const main = mainRef.current;
    return () => release(main);
  }, [open, mainRef, release]);

  return stage;
}
