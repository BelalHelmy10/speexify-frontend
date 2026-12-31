// The look every lesson has: the Speaking Placement slides Belal loves
// (materials/trial-session/new-version). The AI only chooses a layout, the
// words and drawings from our own set. This file draws everything else, so the
// background, the logo, the page number, the cards and the coral line are the
// same in every lesson. The rules the AI's part must pass are on the server
// (services/lessonMaker/look.js).
import { ART_DEFS, drawing, person, scene } from "./lessonArt.mjs";

const STAGES = ["amber", "teal", "peach", "sand"];
const esc = (text) => String(text ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const gaps = (text) => esc(text).replace(/_{3,}/g, '<span class="gap"></span>').replace(/(\w)&#39;(\w)|(\w)'(\w)/g, "$1$3’$2$4");

const LOGO = (dark) => `<svg viewBox="0 0 1700 512" role="img" aria-label="Speexify"><rect x="18" y="18" width="476" height="476" rx="108" fill="${dark ? "#fff" : "#0d1b2a"}"/><path d="M256 82 C435 82 438 253 256 256 C74 259 76 430 256 430" fill="none" stroke="#f25c2e" stroke-width="88" stroke-linecap="round"/><text x="575" y="338" fill="${dark ? "#fff" : "#0d1b2a"}" font-family="Outfit" font-size="252" font-weight="800" letter-spacing="-4">Speexify</text></svg>`;
const WAVE = `M0 10${Array.from({ length: 161 }, (_, i) => ` L${i * 8} ${(10 + 6 * Math.sin(((i * 8) / 1280) * Math.PI * 8)).toFixed(1)}`).join("")}`;

// ─── What the AI wrote → plain pieces. Nothing of its code is ever drawn. ───
const kids = (el, tag) => [...(el?.children || [])].filter((c) => c.localName === tag);
const words = (el) => {
  if (!el) return "";
  return [...el.childNodes].map((n) => (n.nodeType === 3 ? gaps(n.data) : n.localName === "b" ? `<b>${gaps(n.textContent)}</b>` : "")).join("").replace(/\s+/g, " ").trim();
};
const attr = (el, name) => el?.getAttribute(name)?.trim().toLowerCase() || "";
const num = (n) => `<i class="num">${n}</i>`;

// Photos found for this slide (Pixabay, our own copies), by the words the AI asked for. The
// drawing is always there too, for when a photo can't load.
let photos = {};
const PHOTO_URL = /^\/api\/lesson-maker\/[a-z0-9]{10,40}\/photo\/\d+$/;
function real(el, drawn) {
  const found = photos[attr(el, "photo")];
  if (!found || !PHOTO_URL.test(found.src)) return drawn;
  return `<span class="photo"><img src="${esc(found.src)}" alt="${esc(attr(el, "photo"))}"><small>${esc(found.by ? `${found.by}, Pixabay` : "Pixabay")}</small><span class="drawn" hidden>${drawn}</span></span>`;
}
function picture(el, i = 0) {
  return real(el, person(attr(el, "who"), i) || drawing(attr(el, "art")));
}
/** Two people and an object together, for places we have no finished scene for. */
function together(el) {
  return real(el, scenery(el));
}
function scenery(el) {
  const ready = scene(attr(el, "scene"));
  if (ready) return ready.replace("<svg", '<svg preserveAspectRatio="xMidYMax slice"');
  const people = attr(el, "who").split(/[\s,]+/).map((w, i) => person(w, i)).filter(Boolean).slice(0, 2);
  return `<div class="mix">${drawing(attr(el, "art"))}<div>${people.join("")}</div></div>`;
}
const asks = (el, from = 1) => `<ol class="rows">${kids(el, "ask").map((a, i) => `<li>${num(i + from)}<span>${words(a)}</span></li>`).join("")}</ol>`;

const BLOCKS = {
  cover(el, at) {
    return `<div class="l"><div class="step">${esc([at.level, at.minutes ? `${at.minutes} minutes` : ""].filter(Boolean).join(" · "))}</div><h1>${gaps(at.title)}</h1><p>${words(kids(el, "p")[0])}</p><ul class="points">${kids(el, "point").map((p) => `<li>${words(p)}</li>`).join("")}</ul>${kids(el, "first").map((f) => `<div class="first">${words(f)}</div>`).join("")}</div><div class="r">${together(el)}</div>`;
  },
  cards(el) {
    const cards = kids(el, "card");
    const cols = cards.length === 2 ? "big" : attr(el, "cols") === "3" || cards.length === 3 ? "three" : "four";
    return `<div class="cards ${cols} n${cards.length}">${cards.map((c, i) => {
      const small = kids(c, "small").map((s) => `<small>${words(s)}</small>`).join("");
      const text = `<p>${words(c)}</p>${small}`;
      return cols === "four" ? `<div><div>${num(i + 1)}${text}</div>${picture(c, i)}</div>` : `<div>${picture(c, i)}<div>${text}</div></div>`;
    }).join("")}</div>`;
  },
  role(el) {
    return `<div class="role"><div class="set"><div class="pic">${picture(el)}</div><div><small>You</small><p>${words(kids(el, "you")[0])}</p></div><div><small>Me</small><p>${words(kids(el, "me")[0])}</p></div></div><div class="do"><h3>Do these ${["", "", "two", "three", "four", "five"][kids(el, "do").length] || ""} things</h3><ol>${kids(el, "do").map((d, i) => `<li>${num(i + 1)}<span>${words(d)}</span></li>`).join("")}</ol><div class="twist">Listen carefully. There’s a small surprise!</div></div></div>`;
  },
  look: (el) => `<div class="look"><div class="scene">${together(el)}</div>${asks(el)}</div>`,
  story(el) {
    const steps = kids(el, "step");
    return `<div class="story">${steps.map((s, i) => `<div><div class="pic c${i % 4}">${num(i + 1)}${picture(s, i)}</div><p>${words(s)}</p></div>`).join("")}</div>${kids(el, "ask").length ? `<p class="after">${words(kids(el, "ask")[0])}</p>` : ""}`;
  },
  drill(el) {
    const cues = kids(el, "cue");
    const cols = cues.length <= 6 ? 3 : cues.length <= 8 ? 4 : 5;
    return `<div class="say">${kids(el, "say").map((s) => `<p>${words(s)}</p>`).join("")}</div><div class="cues" style="grid-template-columns:repeat(${cols},1fr)">${cues.map((c, i) => `<div>${picture(c, i)}<b>${words(c)}</b></div>`).join("")}</div>`;
  },
  talk(el) {
    const lines = kids(el, "line");
    const sides = [...new Set(lines.map((l) => attr(l, "who")))];
    return `<div class="talk">${lines.map((l) => { const side = sides.indexOf(attr(l, "who")) % 2; return `<div class="${side ? "me" : ""}">${person(attr(l, "who"), side)}<p>${words(l)}</p></div>`; }).join("")}</div>`;
  },
  reading(el) {
    const from = kids(el, "from")[0];
    return `<div class="reading"><article>${from ? `<header>${picture(el)}<h3>${words(from)}</h3></header>` : ""}${kids(el, "p").map((p) => `<p>${words(p)}</p>`).join("")}</article>${asks(el)}</div>`;
  },
  bars(el) {
    const bars = kids(el, "bar").map((b) => ({ text: words(b), value: Math.max(0, Number(attr(b, "value")) || 0) }));
    const top = Math.max(1, ...bars.map((b) => b.value));
    const unit = esc(el.getAttribute("unit") || "");
    return `<div class="bars"><div class="card">${bars.map((b, i) => `<div><p><span>${b.text}</span><span>${b.value}${unit === "%" ? "%" : unit ? ` ${unit}` : ""}</span></p><i class="b${i % 4}"><u style="width:${Math.round((b.value / top) * 100)}%"></u></i></div>`).join("")}</div><div class="think"><h3>Think about…</h3>${kids(el, "think").map((t) => `<p>${words(t)}</p>`).join("")}</div></div>`;
  },
  fill: (el) => `<div class="cards three fill n${kids(el, "line").length}">${kids(el, "line").map((l, i) => `<div>${picture(l, i)}<div><p>${words(l)}</p><hr><hr><hr></div></div>`).join("")}</div>`,
};
export const LAYOUTS = Object.keys(BLOCKS);

/** One slide's page: background, logo, page number, title, content and the coral line. */
export function lookPage(slide, parse = (html) => new DOMParser().parseFromString(html, "text/html").body) {
  const at = slide.at || { n: 1, total: 1 };
  photos = slide.photos || {};
  const body = parse(String(slide.html || ""));
  const block = [...body.children].find((c) => BLOCKS[c.localName]);
  const layout = block?.localName;
  const cover = layout === "cover";
  const last = at.total > 2 && at.n === at.total;
  const color = last ? "navy" : cover ? "peach" : STAGES[(Math.max(1, slide.stage || 1) - 1) % 4];
  const rounds = kids(body, "rounds").concat(kids(block, "rounds")).flatMap((r) => kids(r, "round")).slice(0, 3);
  const content = block ? BLOCKS[layout](block, at) : "";
  const stage = at.stages?.[(slide.stage || 1) - 1];
  const head = cover ? "" : `<header>${stage && !last ? `<div class="tabs"><b>Stage ${slide.stage}</b><span>${esc(stage)}</span></div>` : ""}<h2>${gaps(slide.title)}</h2>${slide.sub ? `<p class="sub">${gaps(slide.sub)}</p>` : ""}</header>`;
  return {
    color, layout, cover,
    html: `${ART_DEFS}<div class="brand">${LOGO(color === "navy")}</div>${cover ? "" : `<div class="where">${esc(at.title || "")}${at.title ? " · " : ""}${at.n} of ${at.total}</div>`}${head}<div class="content">${content}${rounds.length && !cover ? `<ol class="rounds">${rounds.map((r, i) => `<li><b>Round ${i + 1}</b> ${words(r)}</li>`).join("")}</ol>` : ""}</div><svg class="wave" viewBox="0 0 1280 20" preserveAspectRatio="none" aria-hidden="true"><path d="${WAVE}"/><path class="hot" d="${WAVE}" pathLength="100" stroke-dasharray="${((at.n / at.total) * 100).toFixed(1)} 200"/></svg>`,
  };
}

/** A photo that can't be loaded gives its place back to the drawing. */
export function watchPhotos(stage) {
  for (const img of stage.querySelectorAll(".photo img")) {
    img.addEventListener("error", () => { const drawn = img.parentElement.querySelector(".drawn"); const inner = [...drawn.childNodes]; img.parentElement.replaceWith(...inner); }, { once: true });
  }
}

/** Long words get a little smaller together until everything has its place. */
export function fitPage(stage) {
  const over = () => [...stage.querySelectorAll(".content, .content *")].some((el) => el.clientHeight > 0 && !(el instanceof SVGElement) && (el.scrollHeight > el.clientHeight + 3 + (el.children.length ? 0 : parseFloat(getComputedStyle(el).fontSize) * 0.3) || el.scrollWidth > el.clientWidth + 3) && getComputedStyle(el).display !== "inline") || (stage.querySelector(".content")?.getBoundingClientRect().height || 0) < 1;
  for (const k of [1, 0.94, 0.88, 0.83]) {
    stage.style.setProperty("--k", k);
    if (!over()) return true;
  }
  return false;
}

const f = (weight, size, line, family = "d") => `font:${weight} calc(${size}px*var(--k,1))/${line} var(--${family})`;
export const LOOK_CSS = `
.stage.look{box-sizing:border-box;--ink:#0d1b2a;--coral:#f25c2e;--teal:#0f766e;--amber:#eeba52;--mut:#51606f;--d:Outfit,system-ui,sans-serif;--b:Inter,system-ui,sans-serif;padding:96px 72px 62px;display:flex;flex-direction:column;color:var(--ink);font-family:var(--b)}
.look.amber{background:#fbf2dd}.look.teal{background:#e7f3f1}.look.peach{background:#fdf0eb}.look.sand{background:#f5f0ea}.look.navy{background:#0d1b2a}
.look svg{display:block}.look i{font-style:normal}.look small{display:block}
.brand{position:absolute;top:30px;left:72px;z-index:3}.brand svg{height:36px}
.where{position:absolute;top:38px;right:72px;font:500 15px var(--b);color:var(--mut)}.navy .where{color:#b9c6d3}
.wave{position:absolute;z-index:2;left:0;bottom:24px;width:100%;height:20px}.wave path{fill:none;stroke:#0d1b2a22;stroke-width:3}.navy .wave path{stroke:#ffffff2e}.wave .hot,.navy .wave .hot{stroke:var(--coral);stroke-width:4}
.look header{flex:none}.tabs{display:flex;gap:8px;align-items:center;margin-bottom:8px;font:600 17px var(--d)}.tabs b{background:var(--ink);color:#fff;border-radius:999px;padding:5px 18px;font-weight:700}.tabs span{border-radius:999px;padding:5px 18px;background:var(--coral);color:#fff}
.look h2{font:700 42px/1.08 var(--d);letter-spacing:-.015em}.navy h2{color:#fff}.sub{font:400 20px/1.4 var(--b);color:var(--mut);margin-top:8px;max-width:84ch}.navy .sub{color:#b9c6d3}
.content{flex:1;min-height:0;display:flex;flex-direction:column;gap:14px;padding-top:18px}.content>*{min-height:0}
.num{flex:none;width:40px;height:40px;border-radius:50%;background:var(--ink);color:#fff;display:grid;place-items:center;font:700 19px var(--d)}
.gap{display:inline-block;min-width:112px;border-bottom:3px solid var(--coral);height:.95em;margin:0 4px}
.rounds{flex:none;display:flex;flex-wrap:wrap;gap:10px}.rounds li{flex:1 1 0;background:#fff;border-radius:16px;padding:11px 20px;${f(500, 20, 1.3)}}.rounds b{margin-right:6px;color:var(--coral);font-weight:700}
.cards{flex:1;display:grid;gap:16px}.cards>div{background:#fff;border-radius:24px;min-height:0}
.four{grid-template-columns:1fr 1fr;grid-auto-rows:1fr}.four>div{display:grid;grid-template-columns:1fr 158px;gap:14px;align-items:center;padding:12px 20px 12px 28px}.four>div>svg{width:158px;height:132px}.four .num{margin-bottom:10px}.four p{${f(600, 28, 1.26)};letter-spacing:-.005em}.four small{${f(400, 20, 1.35, "b")};color:var(--mut);margin-top:4px}
.four.n5,.four.n6{gap:12px}.four.n5>div,.four.n6>div{grid-template-columns:1fr 110px;padding:8px 16px 8px 22px}.four.n5>div>div,.four.n6>div>div{display:grid;grid-template-columns:40px 1fr;gap:2px 14px;align-items:center}.four.n5 .num,.four.n6 .num{margin:0}.four.n5 small,.four.n6 small{grid-column:2}.four.n5 p,.four.n6 p{font-size:calc(24px*var(--k,1))}.four.n5>div>svg,.four.n6>div>svg{width:110px;height:92px}
.three,.big{grid-template-columns:repeat(3,1fr);grid-auto-rows:1fr}.big{grid-template-columns:1fr 1fr}.three>div,.big>div{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;padding:18px 22px;text-align:center}.three>div>svg{width:190px;height:158px;flex:0 1 158px;min-height:80px}.big>div>svg{width:220px;height:184px;flex:0 1 184px;min-height:90px}.three p{${f(600, 27, 1.24)}}.big p{${f(600, 34, 1.24)}}.three b{display:block}.three small{${f(400, 20, 1.4, "b")};color:var(--mut);margin-top:6px}.big small{${f(400, 22, 1.4, "b")};color:var(--mut);margin-top:6px}
.three.n6>div{gap:6px;padding:10px 16px}.three.n6>div>svg{height:96px;flex-basis:96px;min-height:60px}.three.n6 p{font-size:calc(23px*var(--k,1))}
.fill>div{color:var(--ink);align-items:stretch;text-align:left}.fill>div>svg{align-self:flex-start;height:100px;flex-basis:100px;width:120px}.fill hr{border:0;border-bottom:2px solid #cdbfae;margin:34px 0 0}
.role{flex:1;display:grid;grid-template-columns:430px 1fr;gap:24px}.set{background:var(--ink);color:#fff;border-radius:26px;padding:20px 26px;display:flex;flex-direction:column;gap:10px;min-height:0}.set .pic{background:#fdf0eb;border-radius:20px;display:grid;place-items:center;flex:1;min-height:0;overflow:hidden}.set .pic svg{height:168px;max-height:100%;width:100%}.set p{${f(500, 22, 1.34)}}.set small{font:600 17px var(--d);color:var(--amber)}
.do{background:#fff;border-radius:26px;padding:20px 32px;display:flex;flex-direction:column;min-height:0}.do h3{font:700 25px var(--d);margin-bottom:4px;color:var(--ink)}.do ol{flex:1;display:grid;align-content:space-evenly;min-height:0}.do li{display:grid;grid-template-columns:44px 1fr;gap:16px;align-items:center;${f(600, 25, 1.26)};color:var(--ink)}.twist{background:#fbf2dd;border-radius:16px;padding:11px 20px;font:600 19px/1.35 var(--d);margin-top:8px;color:var(--ink)}
.look>.content>.look,.reading{flex:1;display:grid;grid-template-columns:1.06fr 1fr;gap:20px;min-height:0}.scene{border-radius:26px;overflow:hidden;min-height:0;background:#fff}.scene>svg{width:100%;height:100%}
.mix{height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;padding:16px;background:linear-gradient(#cfe6f4,#f4f8fb)}.mix>svg{flex:1 1 0;min-height:0;width:80%}.mix>div{display:flex;gap:26px;justify-content:center}.mix>div svg{width:138px;height:138px}
.rows{display:grid;grid-auto-rows:1fr;gap:12px;min-height:0}.rows li{background:#fff;border-radius:20px;padding:8px 22px;display:grid;grid-template-columns:40px 1fr;gap:16px;align-items:center;${f(600, 23, 1.28)};color:var(--ink)}
.story{flex:1;display:grid;grid-template-columns:repeat(4,1fr);gap:16px}.story>div{background:#fff;border-radius:24px;padding:12px;display:flex;flex-direction:column;gap:10px;min-height:0}.story .pic{position:relative;flex:1;min-height:0;border-radius:16px;display:grid;place-items:center;padding:12px}.story .pic svg{width:100%;height:100%;max-height:190px}.story .num{position:absolute;top:10px;left:10px}.c0{background:#cfe6f4}.c1{background:#fbe6c4}.c2{background:#e7f3f1}.c3{background:#fdf0eb}.story p{${f(600, 22, 1.28)};padding:2px 6px 6px;color:var(--ink)}.after{${f(600, 24, 1.3)};text-align:center}.navy .after{color:#fff}
.say{flex:none;background:var(--ink);color:#fff;border-radius:24px;padding:16px 28px;display:grid;gap:4px}.navy .say{background:#1b3047}.say p{${f(600, 31, 1.25)}}.say .gap{border-color:var(--amber)}
.cues{flex:1;display:grid;grid-auto-rows:1fr;gap:12px}.cues>div{background:#fff;border-radius:20px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;padding:10px 12px;text-align:center;min-height:0;color:var(--ink)}.cues svg{height:96px;width:100%;flex:0 1 96px;min-height:46px}.cues b{${f(600, 22, 1.22)}}
.talk{flex:1;display:flex;flex-direction:column;justify-content:space-evenly;gap:10px}.talk>div{display:flex;align-items:center;gap:18px;max-width:84%}.talk .me{align-self:flex-end;flex-direction:row-reverse}.talk svg{flex:none;width:84px;height:84px}.talk p{background:#fff;border-radius:24px;padding:14px 26px;${f(600, 25, 1.28)};color:var(--ink)}.talk .me p{background:var(--ink);color:#fff}.navy .talk .me p{background:var(--coral)}
.reading article{background:#fff;border-radius:24px;padding:22px 30px;display:flex;flex-direction:column;justify-content:center;gap:12px;min-height:0;color:var(--ink)}.reading header{display:flex;gap:14px;align-items:center}.reading header svg{width:64px;height:64px}.reading h3{font:700 23px var(--d)}.reading article p{${f(400, 23, 1.48, "b")}}
.bars{flex:1;display:grid;grid-template-columns:1fr 340px;gap:22px}.bars .card{background:#fff;border-radius:24px;padding:22px 32px;display:grid;align-content:space-evenly;color:var(--ink)}.bars p{display:flex;justify-content:space-between;gap:20px;${f(600, 23, 1.3)};margin-bottom:8px}.bars i{display:block;height:34px;border-radius:10px;background:#f5f0ea}.bars u{display:block;height:100%;border-radius:10px;background:linear-gradient(#ff835b,#dc4a1c)}.bars .b1 u{background:linear-gradient(#23a396,#0b5a53)}.bars .b2 u{background:linear-gradient(#f9cf72,#dd9d2b)}.bars .b3 u{background:linear-gradient(#24405c,#0d1b2a)}.think{background:var(--ink);color:#fff;border-radius:24px;padding:24px 28px;display:flex;flex-direction:column;justify-content:center}.think h3{font:700 25px var(--d);margin-bottom:12px}.think p{display:block;${f(500, 22, 1.35)};margin-bottom:10px}
.photo{position:relative;display:block;overflow:hidden;border-radius:18px;background:#e8e0d5}.photo img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;display:block}.photo>small{position:absolute;right:8px;bottom:8px;padding:2px 9px;border-radius:999px;background:#0d1b2ab8;color:#fff!important;font:500 12px/1.5 var(--b)!important;margin:0!important}.photo .drawn{display:none}
.three>div>.photo,.big>div>.photo{flex:1 1 0;width:100%;min-height:90px}.three>div:has(.photo),.big>div:has(.photo){padding:12px 12px 16px;justify-content:flex-start}
.scene>.photo,.cover .r>.photo{width:100%;height:100%;border-radius:0}.story .pic:has(.photo){padding:0;overflow:hidden}.story .pic .photo{width:100%;height:100%;border-radius:16px}.story .num{z-index:1}.set .pic:has(.photo){place-items:stretch}.set .pic .photo{border-radius:20px;width:100%;height:100%}
.stage.cover{padding:0}.cover .content{flex-direction:row;gap:0;padding:0}.cover .l{width:640px;height:720px;padding:92px 40px 58px 72px;display:flex;flex-direction:column;justify-content:center;gap:18px;min-height:0}.cover .r{flex:1;height:720px;background:#fff}.cover .r>svg{width:100%;height:720px}.cover .mix>div svg{width:200px;height:200px}.step{font:600 19px var(--d);color:var(--teal)}.cover h1{${f(800, 62, 1.02)};letter-spacing:-.03em}.cover .l p{${f(400, 22, 1.45, "b")};color:var(--mut)}.points li{${f(500, 21, 1.3)};padding:6px 0 6px 36px;position:relative}.points li:before{content:"";position:absolute;left:0;top:10px;width:20px;height:20px;border-radius:50%;background:var(--coral)}.points li:after{content:"";position:absolute;left:6px;top:15px;width:8px;height:5px;border:solid #fff;border-width:0 0 2.5px 2.5px;transform:rotate(-45deg)}.first{background:var(--ink);color:#fff;border-radius:24px 24px 24px 6px;padding:18px 26px;${f(600, 26, 1.28)}}
`;
