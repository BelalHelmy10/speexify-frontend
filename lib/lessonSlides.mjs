// Draws and measures the slides made by the lesson maker (/admin/lesson-maker).
//
// New lessons have the look of the Speaking Placement (lessonLook.mjs). The rest
// of this file draws the older ones, each slide with a design of its own.
//
// A slide is HTML written by AI, so it is never trusted: scripts, links,
// outside files and form controls are removed, and it is drawn inside its own
// shadow root. Its colors are kept in Speexify's palette, and the logo is added
// here, never by the AI. Styles go in as style sheet objects, because the live
// site's security policy blocks <style> tags.

import { LOOK_CSS, fitPage, lookPage, watchPhotos } from "./lessonLook.mjs";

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
  const color = light ? "#ffffff" : "#0d1b2a";
  return `<svg viewBox="0 0 1700 512" role="img" aria-label="Speexify"><rect x="18" y="18" width="476" height="476" rx="108" fill="${color}"/><path d="M256 82 C435 82 438 253 256 256 C74 259 76 430 256 430" fill="none" stroke="#f25c2e" stroke-width="88" stroke-linecap="round"/><text x="575" y="338" fill="${color}" font-family="Outfit" font-size="252" font-weight="800" letter-spacing="-4">Speexify</text></svg>`;
};
const CORNERS = { tl: "left:40px;top:34px", tr: "right:40px;top:34px", bl: "left:40px;bottom:34px", br: "right:40px;bottom:34px" };
const BASE = `:host{display:block}
.stage{position:relative;width:1280px;height:720px;transform-origin:0 0;overflow:hidden;background:#fefcfa;color:#0d1b2a;font:24px/1.35 Inter,system-ui,sans-serif;text-align:left;direction:ltr;letter-spacing:normal}
.stage *{box-sizing:border-box}
.stage :where(h1,h2,h3,h4,p,ul,ol,li,figure,blockquote){margin:0;padding:0;list-style:none}
.logo{position:absolute;z-index:99;pointer-events:none}.logo svg{height:46px;display:block}`;

const FORBIDDEN = ["form", "input", "button", "textarea", "select", "img", "image", "a", "video", "audio", "picture", "source", "dialog", "iframe", "object", "embed"];

/** Draws a slide in a host element's shadow root, at its full size of 1280 by 720. */
export function drawSlide(host, slide, purify) {
  const root = host.shadowRoot || host.attachShadow({ mode: "open" });
  if (slide.look) {
    const page = lookPage(slide);
    const stage = document.createElement("div");
    stage.className = `stage look ${page.color}${page.cover ? " cover" : ""}`;
    stage.innerHTML = page.html; // only our own drawing: the AI's words were escaped
    root.adoptedStyleSheets = [BASE, LOOK_CSS].map((text) => { const sheet = new CSSStyleSheet(); sheet.replaceSync(text); return sheet; });
    root.replaceChildren(stage);
    watchPhotos(stage);
    fitPage(stage);
    document.fonts?.ready.then(() => { if (stage.isConnected) fitPage(stage); });
    return stage;
  }
  const body = purify.sanitize(keepPalette(slide.html), {
    FORCE_BODY: true,
    USE_PROFILES: { html: true, svg: true, svgFilters: true },
    ADD_TAGS: ["style"],
    FORBID_TAGS: FORBIDDEN,
    RETURN_DOM_FRAGMENT: true,
  });
  const css = [...body.querySelectorAll("style")].map((el) => { el.remove(); return el.textContent; });
  const stage = document.createElement("div");
  stage.className = "stage";
  const content = document.createElement("div");
  content.className = "content";
  content.append(body);
  const logo = document.createElement("div");
  logo.className = "logo";
  logo.style.cssText = CORNERS[slide.logo] || CORNERS.tl;
  logo.innerHTML = LOGO(slide.tone === "light");
  stage.append(content, logo);
  root.adoptedStyleSheets = [BASE, ...css].map((text) => { const sheet = new CSSStyleSheet(); sheet.replaceSync(text); return sheet; });
  root.replaceChildren(stage);
  return stage;
}

const cut = (text) => (text.length > 46 ? `${text.slice(0, 45)}…` : text);

/** What doesn't fit on a drawn slide, in words the AI can act on. `texts` are measured boxes in slide pixels. */
export function layoutProblems(texts, corner) {
  const out = [];
  for (const a of texts) {
    if (a.left < 6 || a.top < 4 || a.right > 1274 || a.bottom > 716) out.push(`"${cut(a.text)}" runs off the slide (left ${Math.round(a.left)}, top ${Math.round(a.top)}, right ${Math.round(a.right)}, bottom ${Math.round(a.bottom)})`);
    if (a.size < 16.5) out.push(`"${cut(a.text)}" is only ${Math.round(a.size)}px`);
  }
  texts.forEach((a, i) => texts.slice(i + 1).forEach((b) => {
    if (a.near?.(b)) return;
    const wide = Math.min(a.right, b.right) - Math.max(a.left, b.left);
    // Line boxes are taller than the letters, so a fifth of each side is ignored.
    const high = Math.min(a.bottom - a.size * 0.2, b.bottom - b.size * 0.2) - Math.max(a.top + a.size * 0.2, b.top + b.size * 0.2);
    if (wide > 6 && high > 0.3 * Math.min(a.bottom - a.top, b.bottom - b.top)) out.push(`"${cut(a.text)}" overlaps "${cut(b.text)}"`);
  }));
  const left = corner[1] === "l" ? 30 : 1040;
  const top = corner[0] === "t" ? 26 : 632;
  if (texts.some((a) => a.left < left + 210 && a.right > left && a.top < top + 62 && a.bottom > top)) out.push(`Words sit where the logo goes (${corner})`);
  return [...new Set(out)].slice(0, 12).map((x) => x.slice(0, 240));
}

/** Draws a slide out of sight and measures it. */
export async function measureSlide(slide, purify) {
  const host = document.createElement("div");
  host.style.cssText = "position:fixed;left:-3000px;top:0;width:1280px;height:720px";
  document.body.append(host);
  try {
    const stage = drawSlide(host, slide, purify);
    await document.fonts.ready;
    await new Promise((done) => setTimeout(done, 60));
    const origin = stage.getBoundingClientRect();
    const walker = document.createTreeWalker(stage.querySelector(".content"), NodeFilter.SHOW_TEXT);
    const texts = [];
    while (walker.nextNode()) {
      const node = walker.currentNode;
      const text = node.textContent.trim();
      const el = node.parentElement;
      if (text.length < 2 || el.closest("title,desc,[aria-hidden=true]") || (slide.look && el.closest("svg, .photo"))) continue; // a sign on a drawing isn't text to read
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
    if (slide.look && !fitPage(stage)) return ["There are too many words for this layout. Shorten the longest ones."];
    return layoutProblems(texts, slide.look ? "tl" : slide.logo);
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
