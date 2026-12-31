"use client";

import { useEffect, useRef } from "react";

/** Keeps the dot beside the section being read, in a legal page's contents list. */
export default function ReadingDot() {
  const seat = useRef(null);

  useEffect(() => {
    const list = seat.current.parentElement;
    const links = [...list.querySelectorAll('a[href^="#"]')];
    const sections = links.map((link) => document.getElementById(link.hash.slice(1)));
    let current = -1;
    const place = () => {
      let next = 0;
      sections.forEach((section, i) => {
        if (section && section.getBoundingClientRect().top < window.innerHeight * 0.35) next = i;
      });
      if (next === current) return;
      links[current]?.removeAttribute("aria-current");
      current = next;
      links[next]?.setAttribute("aria-current", "true");
      const link = links[next].getBoundingClientRect();
      seat.current.style.top = `${link.top - list.getBoundingClientRect().top + link.height / 2}px`;
    };
    place();
    window.addEventListener("scroll", place, { passive: true });
    window.addEventListener("resize", place);
    return () => {
      window.removeEventListener("scroll", place);
      window.removeEventListener("resize", place);
    };
  }, []);

  return <span ref={seat} className="dot-seat policy__dot" data-dot="" aria-hidden="true" />;
}
