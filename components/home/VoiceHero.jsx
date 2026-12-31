"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { t } from "@/app/i18n";
import { clamp, mix, onFrame, prefersStill } from "@/lib/frame.mjs";
import { APP_ROUTES, getPrimaryConversionHref, routeHref } from "@/lib/routes";
import { addRep, countForm, rememberVoice, sentenceBeats, sentenceLevel, voice } from "@/lib/voice.mjs";

// What a learner would say. Always English, in both versions of the site.
const SENTENCES = [
  "I’ll take this one.",
  "Can I jump in here?",
  "Let me walk you through it.",
  "That’s not what I ordered.",
  "Here’s what I think.",
  "I’d like to talk about my salary.",
];

export default function VoiceHero({ dict, locale }) {
  const root = useRef(null);
  const canvas = useRef(null);
  const mic = useRef(null);
  const quiet = useRef(null);
  const repTitle = useRef(null);
  const engine = useRef(null);

  const [sentence, setSentence] = useState(0);
  const [spoken, setSpoken] = useState(0); // words said so far
  const [hint, setHint] = useState("tap");
  const [rep, setRep] = useState(null); // { count, heard, x, y, open }

  useEffect(() => {
    const still = prefersStill();
    const letters = [...root.current.querySelectorAll(".hm-loud i")];
    const ctx = canvas.current.getContext("2d");
    const state = {
      mode: "show", // show | ask | listen | follow | done
      index: 0,
      startsAt: performance.now() + 500,
      ...sentenceBeats(SENTENCES[0]),
      words: 0,
      ears: null,
      voiced: 0,
      hush: 0,
      since: 0,
      width: 0,
      height: 0,
    };

    const say = (index, full = false) => {
      state.index = index % SENTENCES.length;
      Object.assign(state, sentenceBeats(SENTENCES[state.index]));
      state.words = full ? 99 : 0;
      setSentence(state.index);
      setSpoken(state.words);
    };
    const closeEars = () => {
      if (!state.ears) return;
      state.ears.stream.getTracks().forEach((track) => track.stop());
      void state.ears.context.close();
      state.ears = null;
    };
    // The visitor stopped waiting, or left the page while the browser asked.
    const unwanted = () => state.mode !== "ask";
    const finish = (heard) => {
      closeEars();
      state.mode = "done";
      const dot = mic.current.getBoundingClientRect();
      const box = root.current.getBoundingClientRect();
      setRep({
        count: addRep(),
        heard,
        open: false,
        x: dot.left - box.left + dot.width / 2,
        y: dot.top - box.top + dot.height / 2,
      });
      setHint("tap");
      requestAnimationFrame(() => requestAnimationFrame(() => {
        setRep((current) => current && { ...current, open: true });
        repTitle.current?.focus({ preventScroll: true });
      }));
    };

    const tap = async () => {
      if (["listen", "ask", "follow"].includes(state.mode)) {
        closeEars();
        state.mode = "show";
        state.startsAt = performance.now() + 900;
        say(state.index);
        setHint("tap");
        return;
      }
      say(state.index, true);
      state.mode = "ask";
      setHint("ask");
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw new Error("no microphone");
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        if (unwanted()) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        const context = new (window.AudioContext || window.webkitAudioContext)();
        await context.resume();
        if (unwanted()) {
          stream.getTracks().forEach((track) => track.stop());
          void context.close();
          return;
        }
        const analyser = context.createAnalyser();
        analyser.fftSize = 1024;
        context.createMediaStreamSource(stream).connect(analyser);
        state.ears = { stream, context, analyser, samples: new Float32Array(1024), floor: 0.01 };
        state.voiced = 0;
        state.hush = 0;
        state.since = performance.now();
        state.mode = "listen";
        setHint("listen");
      } catch {
        if (unwanted()) return;
        // No microphone: the dot says the line and the visitor says it along.
        state.mode = "follow";
        say(state.index);
        state.startsAt = performance.now() + 700;
        setHint("nomic");
      }
    };

    const again = () => {
      setRep((current) => current && { ...current, open: false });
      window.setTimeout(() => setRep(null), still ? 0 : 900);
      say(state.index + 1, true);
      state.mode = "show";
      mic.current?.focus({ preventScroll: true });
      void tap();
    };
    engine.current = { tap, again };

    const listen = (now, elapsed) => {
      let level = 0;
      if (state.mode === "listen" && state.ears) {
        const { analyser, samples } = state.ears;
        analyser.getFloatTimeDomainData(samples);
        let sum = 0;
        for (const s of samples) sum += s * s;
        const loudness = Math.sqrt(sum / samples.length);
        if (loudness < state.ears.floor * 1.5) {
          state.ears.floor = mix(state.ears.floor, Math.max(loudness, 0.002), 0.05);
        }
        level = clamp((loudness - state.ears.floor * 1.6) * 9);
        if (level > 0.09) {
          state.voiced += elapsed;
          state.hush = 0;
        } else {
          state.hush += elapsed;
        }
        const waited = now - state.since;
        if ((state.voiced > 450 && state.hush > 850) || (waited > 8000 && state.voiced > 300)) finish(true);
        else if (waited > 9000) {
          closeEars();
          state.mode = "show";
          state.startsAt = now + 2600;
          say(state.index);
          setHint("quiet");
        }
      } else if (state.mode === "show" || state.mode === "follow") {
        if (still && state.mode === "show") {
          if (state.words !== 99) {
            state.words = 99;
            setSpoken(99);
          }
          return;
        }
        const time = now - state.startsAt;
        level = sentenceLevel(state.beats, time);
        const words = state.beats.filter((beat) => time >= beat.start).length;
        if (words !== state.words) {
          state.words = words;
          setSpoken(words);
        }
        if (state.mode === "follow") {
          if (time > state.total + 900) finish(false);
        } else if (time > state.total + 1500) {
          say(state.index + 1);
          state.startsAt = now + 260;
        }
      }
      voice.level = mix(voice.level, level, 1 - Math.exp(-elapsed / (level > voice.level ? 28 : 85)));
    };

    const draw = (now) => {
      const box = root.current.getBoundingClientRect();
      const dot = mic.current.getBoundingClientRect();
      const source = dot.left + dot.width / 2;
      const wide = window.innerWidth;
      if (!still) {
        for (const letter of letters) {
          const r = letter.getBoundingClientRect();
          const delay = Math.round((Math.abs(source - r.left - r.width / 2) / wide) * 44);
          const loud = voice.past[Math.min(150, delay)];
          letter.style.fontWeight = String(Math.round(540 + loud * 360));
          letter.style.transform = `scaleY(${(1 + loud * 0.12).toFixed(3)})`;
        }
      }
      // The site's coral underline, carrying the voice across the page.
      const { width: W, height: H } = state;
      const words = quiet.current.getBoundingClientRect();
      const left = words.left - box.left;
      const right = words.right - box.left;
      const rtl = locale === "ar";
      const line = ctx.createLinearGradient(0, 0, W, 0);
      const stop = (at, alpha) => line.addColorStop(clamp(at / W), `rgba(242,92,46,${alpha})`);
      if (rtl) {
        stop(0, 0.4); stop(left - 60, 0.4); stop(left, 1); stop(right, 1); stop(right + 14, 0);
      } else {
        stop(left - 14, 0); stop(left, 1); stop(right, 1); stop(right + 60, 0.4); stop(W, 0.4);
      }
      ctx.clearRect(0, 0, W, H);
      ctx.strokeStyle = line;
      ctx.lineCap = "round";
      const base = words.bottom - box.top + 2;
      const origin = source - box.left;
      for (const [pitch, thickness, alpha] of [[1, 5, 1], [1.7, 1.6, 0.7]]) {
        ctx.beginPath();
        ctx.lineWidth = thickness;
        ctx.globalAlpha = alpha;
        for (let x = 0; x <= W + 4; x += 4) {
          const back = Math.min(149, (Math.abs(x - origin) / W) * 42);
          const n = Math.floor(back);
          const loud = still ? 0.25 : mix(voice.past[n], voice.past[n + 1], back - n);
          const beyond = clamp((rtl ? left - x : x - right) / 200);
          const y = base + loud * mix(15, H * 0.15, beyond) *
            (Math.sin(x * 0.0135 * pitch - now * 0.007) * 0.72 + Math.sin(x * 0.031 * pitch + now * 0.01) * 0.28);
          if (x) ctx.lineTo(x, y);
          else ctx.moveTo(x, y);
        }
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    };

    const resize = () => {
      if (!canvas.current) return;
      const r = canvas.current.getBoundingClientRect();
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      state.width = r.width;
      state.height = r.height;
      canvas.current.width = r.width * ratio;
      canvas.current.height = r.height * ratio;
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(root.current);

    const stopFrames = onFrame((now, elapsed) => {
      if (!root.current) return;
      if (root.current.getBoundingClientRect().bottom < 0) {
        if (state.mode === "listen") {
          closeEars();
          state.mode = "show";
          setHint("tap");
        }
        voice.level = 0;
        return;
      }
      listen(now, elapsed);
      rememberVoice(elapsed);
      draw(now);
    });
    return () => {
      stopFrames();
      observer.disconnect();
      state.mode = "gone";
      closeEars();
      voice.level = 0;
    };
  }, [locale]);

  const loud = t(dict, "title_big");
  const words = SENTENCES[sentence].split(" ");
  const busy = hint !== "tap" && hint !== "quiet";

  return (
    <section className="hm-hero" ref={root}>
      <canvas ref={canvas} className="hm-hero__wave" aria-hidden="true" />
      <div className="dx-wrap hm-hero__grid">
        <div>
          <p className="dx-badge">{t(dict, "badge")}</p>
          <h1 className="hm-title" aria-label={`${loud}. ${t(dict, "title_quiet")}`}>
            <span className="hm-title__line">
              <span className="hm-loud" aria-hidden="true">
                {locale === "ar"
                  ? <i>{loud}</i>
                  : loud.split(" ").map((word, w) => (
                    <span key={word}>{w ? " " : ""}{[...word].map((letter, i) => <i key={i}>{letter}</i>)}</span>
                  ))}
              </span>
              <button type="button" className="dot-seat hm-mic" data-dot="mic" ref={mic} aria-label={t(dict, "mic_label")} onClick={() => engine.current?.tap()} />
            </span>
            <span className="hm-quiet" ref={quiet} aria-hidden="true">{t(dict, "title_quiet")}</span>
          </h1>
          <p className="hm-hint" aria-live="polite">
            <b>{t(dict, `hint_${hint}`)}</b>
            <span>{busy ? <span lang="en" dir="ltr">“{SENTENCES[sentence]}”</span> : t(dict, "hint_private")}</span>
          </p>
          <p className="dx-lead">{t(dict, "lead")}</p>
          <div className="dx-cta">
            <Link className="spx-btn spx-btn--primary" href={getPrimaryConversionHref(locale)}>{t(dict, "cta_book")}</Link>
            <a className="spx-btn spx-btn--ghost-navy" href={routeHref(APP_ROUTES.home, locale, "#home-pricing")}>{t(dict, "cta_packages")}</a>
          </div>
          <dl className="dx-facts">
            {t(dict, "facts").map(([value, label]) => <div key={value}><dt>{value}</dt><dd>{label}</dd></div>)}
          </dl>
        </div>
        <figure className="dx-photo hm-hero__photo">
          <Image src="/images/home-hero-clean.webp" alt={t(dict, "hero_alt")} width={1100} height={1100} priority sizes="(max-width: 900px) 92vw, 520px" />
          <p className="dx-chip dx-chip--ts"><i className="dx-pulse" />{t(dict, "chip_live")}</p>
          <p className="dx-bubble hm-hero__bubble" lang="en" dir="ltr" aria-hidden="true">
            {words.map((word, i) => <span key={`${sentence}-${i}`} className={i < spoken ? "is-said" : undefined}>{word}</span>)}
          </p>
        </figure>
      </div>

      {rep && (
        <div className={`hm-rep${rep.open ? " is-open" : ""}`} style={{ "--x": `${rep.x}px`, "--y": `${rep.y}px` }}>
          <div className="dx-wrap">
            <h2 ref={repTitle} tabIndex={-1}>{t(dict, `rep_${countForm(rep.count)}`, { n: rep.count })}</h2>
            <p>{t(dict, rep.heard ? "rep_body" : "rep_body_nomic")}</p>
            <div className="dx-cta">
              <Link className="spx-btn spx-btn--white" href={getPrimaryConversionHref(locale)}>{t(dict, "cta_book")}</Link>
              <button type="button" className="spx-btn spx-btn--ghost-white" onClick={() => engine.current?.again()}>{t(dict, "rep_again")}</button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
