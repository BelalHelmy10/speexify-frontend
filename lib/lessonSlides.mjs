// Draws and measures the slides made by the lesson maker (/admin/lesson-maker).
//
// A slide is HTML written by AI, so it is never trusted: scripts, links,
// outside files and form controls are removed, and it is drawn inside its own
// shadow root. Its colors are kept in Speexify's palette. The base is drawn here,
// never by the AI: the same beige page, logo, page label and wave as the
// Speaking Placement (materials/new-a0/src/deck.js and theme.css). The AI fills
// the space inside it. Styles go in as style sheet objects, because the live
// site's security policy blocks <style> tags.

const BRAND = [["#0d1b2a", 211], ["#f25c2e", 14], ["#eeba52", 40], ["#0f766e", 175]];

function hueOf(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const max = Math.max(r, g, b);
  const spread = max - Math.min(r, g, b);
  if (spread < 0.13) return null; // gray enough to go with anything
  const part = max === r ? (g - b) / spread : max === g ? (b - r) / spread + 2 : (r - g) / spread + 4;
  return { hue: (part * 60 + 360) % 360, spread };
}

/** Any color far from the brand's becomes the nearest brand color. Tones of a brand color stay. */
export function keepPalette(html) {
  return html.replace(/(&?)#([0-9a-f]{6}|[0-9a-f]{3})\b/gi, (all, amp, digits) => {
    if (amp) return all; // an HTML entity such as &#039;
    const hex = `#${digits.length === 3 ? [...digits].map((c) => c + c).join("") : digits}`;
    const color = hueOf(hex);
    if (!color) return all;
    const [distance, nearest] = BRAND
      .map(([brand, hue]) => [Math.min(Math.abs(color.hue - hue), 360 - Math.abs(color.hue - hue)), brand])
      .sort((a, b) => a[0] - b[0])[0];
    const brightBlue = nearest === "#0d1b2a" && color.spread > 0.43;
    return distance > 24 || brightBlue ? nearest : all;
  });
}

const LOGO = (light) => {
  const color = light ? "#ffffff" : "#0D1B2A";
  return `<svg viewBox="0 0 1700 512" role="img" aria-label="Speexify"><rect x="18" y="18" width="476" height="476" rx="108" fill="${color}"/><path d="M256 82 C435 82 438 253 256 256 C74 259 76 430 256 430" fill="none" stroke="#F25C2E" stroke-width="88" stroke-linecap="round"/><text x="575" y="338" fill="${color}" font-family="Outfit" font-size="252" font-weight="800" letter-spacing="-4">Speexify</text></svg>`;
};
let line = "M0 10";
for (let x = 0; x <= 1280; x += 8) line += ` L${x} ${(10 + 6 * Math.sin((x / 1280) * Math.PI * 8)).toFixed(1)}`;
const WAVE = (part) => `<svg class="wave" viewBox="0 0 1280 20" preserveAspectRatio="none" aria-hidden="true"><path d="${line}"/><path class="hot" d="${line}" pathLength="100" stroke-dasharray="${(part * 100).toFixed(1)} 200"/></svg>`;

/** The space inside the base, where the AI's design goes. */
export const STAGE = { left: 72, top: 96, width: 1136, height: 558 };
const FULL = { left: 0, top: 0, width: 1280, height: 720 }; // slides made before the base
const CORNERS = { tl: "left:40px;top:34px", tr: "right:40px;top:34px", bl: "left:40px;bottom:34px", br: "right:40px;bottom:34px" };
const BASE = `:host{display:block}
.slide{position:relative;width:1280px;height:720px;transform-origin:0 0;overflow:hidden;background:#f5f0ea;color:#0d1b2a;direction:ltr}
.content{position:absolute;overflow:hidden;font:24px/1.35 Inter,system-ui,sans-serif;text-align:left;letter-spacing:normal}
.content *{box-sizing:border-box}
.content :where(h1,h2,h3,h4,p,ul,ol,li,figure,blockquote){margin:0;padding:0;list-style:none}
.base{position:absolute;z-index:99;pointer-events:none}
.logo{top:30px;left:72px}.logo svg{height:36px;display:block}
.where{top:38px;right:72px;max-width:800px;overflow:hidden;font:500 15px Inter,system-ui,sans-serif;color:#51606f;text-overflow:ellipsis;white-space:nowrap}
.wave{position:absolute;left:0;bottom:24px;width:100%;height:20px;pointer-events:none}.wave path{fill:none;stroke:#0d1b2a22;stroke-width:3}.wave .hot{stroke:#f25c2e;stroke-width:4}`;

const FORBIDDEN = ["form", "input", "button", "textarea", "select", "img", "image", "a", "video", "audio", "picture", "source", "dialog", "iframe", "object", "embed"];

const part = (className, html = "") => {
  const el = document.createElement("div");
  el.className = className;
  el.innerHTML = html;
  return el;
};

/**
 * Draws a slide in a host element's shadow root, at its full size of 1280 by 720.
 * `place` is { title, n, total }, for the page label and the wave.
 */
export function drawSlide(host, slide, purify, place = {}) {
  const root = host.shadowRoot || host.attachShadow({ mode: "open" });
  const body = purify.sanitize(keepPalette(slide.html), {
    FORCE_BODY: true,
    USE_PROFILES: { html: true, svg: true, svgFilters: true },
    ADD_TAGS: ["style"],
    FORBID_TAGS: FORBIDDEN,
    RETURN_DOM_FRAGMENT: true,
  });
  const css = [...body.querySelectorAll("style")].map((el) => { el.remove(); return el.textContent; });
  const onBase = slide.base === 2;
  const box = onBase ? STAGE : FULL;
  const page = part("slide");
  const content = part("content");
  content.style.cssText = `left:${box.left}px;top:${box.top}px;width:${box.width}px;height:${box.height}px`;
  content.append(body);
  const logo = part("base logo", LOGO(!onBase && slide.tone === "light"));
  if (!onBase) logo.style.cssText = `left:auto;top:auto;${CORNERS[slide.logo] || CORNERS.tl}`;
  page.append(content, logo);
  if (onBase) {
    const { title = "", n = 1, total = 1 } = place;
    const where = part("base where");
    where.textContent = [title, `${n} of ${total}`].filter(Boolean).join(" · ");
    page.append(where);
    page.insertAdjacentHTML("beforeend", WAVE(n / total));
  }
  root.adoptedStyleSheets = [BASE, ...css].map((text) => { const sheet = new CSSStyleSheet(); sheet.replaceSync(text); return sheet; });
  root.replaceChildren(page);
  return page;
}

const cut = (text) => (text.length > 46 ? `${text.slice(0, 45)}…` : text);

const FEWEST_WORDS = 30;

/**
 * What is wrong with a slide on the base, in words the AI can act on. `texts` are
 * measured boxes in stage pixels; `areas` are its colored areas as { share, dark },
 * where share is how much of the stage they cover.
 */
export function layoutProblems(texts, areas = [], { first = false } = {}) {
  const out = [];
  if (areas.some((a) => a.share > 0.85)) out.push("A color or drawing covers the whole stage. Remove it, so the beige page shows, and make the words navy where they sit on the page.");
  else if (areas.some((a) => a.dark && a.share > 0.4)) out.push("A dark area covers too much of the slide. Keep dark areas under a third of the stage, so the beige page shows, and make the words around them navy.");
  const words = texts.reduce((sum, a) => sum + a.text.split(/\s+/).length, 0);
  if (!first && words < FEWEST_WORDS) out.push(`There are only ${words} words on the slide, so there isn't enough to practice with. Print more cues from this slide's task and a short instruction for each round.`);
  for (const a of texts) {
    const spare = 4 + a.size * 0.3; // the empty part of a line box, above and below the letters
    if (a.left < -3 || a.top < -spare || a.right > STAGE.width + 3 || a.bottom > STAGE.height + spare) out.push(`"${cut(a.text)}" runs off the stage (left ${Math.round(a.left)}, top ${Math.round(a.top)}, right ${Math.round(a.right)}, bottom ${Math.round(a.bottom)})`);
    if (a.size < 16.5) out.push(`"${cut(a.text)}" is only ${Math.round(a.size)}px`);
  }
  texts.forEach((a, i) => texts.slice(i + 1).forEach((b) => {
    if (a.near?.(b)) return;
    const wide = Math.min(a.right, b.right) - Math.max(a.left, b.left);
    // Line boxes are taller than the letters, so a fifth of each side is ignored.
    const high = Math.min(a.bottom - a.size * 0.2, b.bottom - b.size * 0.2) - Math.max(a.top + a.size * 0.2, b.top + b.size * 0.2);
    if (wide > 6 && high > 0.3 * Math.min(a.bottom - a.top, b.bottom - b.top)) out.push(`"${cut(a.text)}" overlaps "${cut(b.text)}"`);
  }));
  return [...new Set(out)].slice(0, 12).map((x) => x.slice(0, 240));
}

/** "rgb(13, 27, 42)" → is it a dark color? null when it is see-through or not a color. */
export function isDark(color) {
  const [r, g, b, alpha = 1] = (color.match(/[\d.]+/g) || []).map(Number);
  if (!/^rgb/.test(color) || alpha < 0.6) return null;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b < 110;
}

/** Draws a slide out of sight and measures it. Slides made before the base are left alone. */
export async function measureSlide(slide, purify, { first = false } = {}) {
  if (slide.base !== 2) return [];
  const host = document.createElement("div");
  host.style.cssText = "position:fixed;left:-3000px;top:0;width:1280px;height:720px";
  document.body.append(host);
  try {
    const content = drawSlide(host, slide, purify).querySelector(".content");
    await document.fonts.ready;
    await new Promise((done) => setTimeout(done, 60));
    const origin = content.getBoundingClientRect();
    const walker = document.createTreeWalker(content, NodeFilter.SHOW_TEXT);
    const texts = [];
    while (walker.nextNode()) {
      const node = walker.currentNode;
      const text = node.textContent.trim();
      const el = node.parentElement;
      if (text.length < 2 || el.closest("title,desc,[aria-hidden=true]")) continue;
      const range = document.createRange();
      range.selectNodeContents(node);
      const box = range.getBoundingClientRect();
      const style = getComputedStyle(el);
      if (!box.width || Number(style.opacity) < 0.35) continue;
      const scale = el.closest("svg")?.getScreenCTM?.()?.a || 1;
      const inline = style.display === "inline";
      texts.push({
        text, el, inline, size: parseFloat(style.fontSize) * scale,
        left: box.left - origin.left, top: box.top - origin.top, right: box.right - origin.left, bottom: box.bottom - origin.top,
        // Words of one paragraph share a line, so they are never compared.
        near: (b) => el.contains(b.el) || b.el.contains(el) || (el.parentElement === b.el.parentElement && (inline || b.inline)),
      });
    }
    const areas = [];
    for (const el of content.querySelectorAll("*")) {
      const drawn = el.tagName.toLowerCase() === "rect";
      if (!drawn && el instanceof SVGElement) continue;
      const style = getComputedStyle(el);
      if (Number(style.opacity) < 0.6) continue;
      const image = !drawn && style.backgroundImage !== "none";
      const dark = isDark(drawn ? style.fill : style.backgroundColor);
      if (dark === null && !image) continue;
      const box = el.getBoundingClientRect();
      const width = Math.min(box.right, origin.right) - Math.max(box.left, origin.left);
      const height = Math.min(box.bottom, origin.bottom) - Math.max(box.top, origin.top);
      if (width > 0 && height > 0) areas.push({ dark: Boolean(dark), share: (width * height) / (STAGE.width * STAGE.height) });
    }
    return layoutProblems(texts, areas, { first });
  } finally {
    host.remove();
  }
}

/** A coach note as its labelled lines: "Do: …" → { label: "Do", text: "…" }. */
export function noteLines(note = "") {
  const lines = [];
  for (const line of note.split("\n").map((l) => l.trim()).filter(Boolean)) {
    const found = line.match(/^(Do|Rounds|Listen for|Answers|Surprise):\s*(.*)$/i);
    if (found) lines.push({ label: found[1], text: found[2] });
    else if (lines.length) lines.at(-1).text += ` ${line}`;
    else lines.push({ label: "", text: line });
  }
  return lines.filter((l) => l.text);
}
