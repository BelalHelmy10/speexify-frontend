"use client";

import { useEffect, useRef, useState } from "react";
import { Mic, Square, Play, Trash2, Check } from "lucide-react";

export function useJourneyMedia(hw) {
  const [media, setMedia] = useState(null);
  const [retry, setRetry] = useState(0);
  const pack = hw.content?.pack;
  // Sets from the CMS bring their own pictures and sounds.
  const own = hw.content?.media;
  const id = hw.id;
  useEffect(() => {
    if (!pack || own) return;
    const controller = new AbortController();
    fetch(`/resources/journey/a0-01/homework-${pack}?mediaFor=${encodeURIComponent(id)}`,
      { signal: controller.signal, cache: "no-store" })
      .then((r) => r.ok ? r.json() : Promise.reject())
      .then((data) => { if (!controller.signal.aborted) setMedia(data); })
      .catch(() => { if (!controller.signal.aborted) setMedia({ error: true }); });
    return () => controller.abort();
  }, [id, pack, own, retry]);
  if (own) return { pictures: own.pictures || {}, sounds: own.sounds || {} };
  return { ...media, retry: () => { setMedia(null); setRetry((x) => x + 1); } };
}

function Scene({ name, pictures, alt }) {
  if (alt !== undefined) {
    return (
      <figure className="jh-art jh-own">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img alt={alt} src={pictures[name]} />
      </figure>
    );
  }
  const tile = ["cup","phone","call","badges"].includes(name);
  const portrait = ["Salma","Daniel","Maya","Omar"].includes(name);
  const key = tile || ["Maya","Omar"].includes(name) ? "story" : portrait ? "desk" : name;
  return (
    <figure className={`jh-art jh-${name} ${tile ? "jh-tile" : portrait ? "jh-face" : ""}`}>
      {/* Original lesson art includes a single four-scene contact sheet. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img alt={portrait ? name : ""} src={pictures[key]} />
    </figure>
  );
}

/** A Listen button. The sound is a file, or one part of it: { url, from, to } in seconds. */
function Sound({ src: sound, label }) {
  const part = typeof sound === "object" && sound ? sound : { url: sound, from: 0, to: null };
  const src = part.url;
  const ref = useRef(null);
  const [playing, setPlaying] = useState(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!playing || part.to == null) return undefined;
    const timer = setInterval(() => {
      const audio = ref.current;
      if (audio && !audio.seeking && audio.currentTime >= part.to) audio.pause();
    }, 40);
    return () => clearInterval(timer);
  }, [playing, part.to]);
  return (
    <>
      <audio ref={ref} src={src} preload={part.to == null ? "none" : "metadata"} onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} />
      <button className="hw-btn hw-btn--soft" type="button" onClick={async () => {
        const audio = ref.current;
        if (playing) { audio.pause(); return; }
        try {
          setFailed(false);
          const start = part.from || 0;
          document.querySelectorAll(".hw-player audio").forEach((other) => other !== audio && other.pause());
          if (audio.readyState < 1 && start) {
            audio.addEventListener("loadedmetadata", () => { audio.currentTime = start; }, { once: true });
          }
          audio.currentTime = start;
          await audio.play();
        } catch { setFailed(true); }
      }}>
        {playing ? <Square size={15} /> : <Play size={15} />} {playing ? "Stop" : label}
      </button>
      {failed && <span role="alert">Could not play. Try again.</span>}
    </>
  );
}

function Voice({ value, change, saveVoice, setLocked, playback, limit = 30 }) {
  const recorder = useRef(null);
  const alive = useRef(false);
  const timer = useRef(null);
  const [seconds, setSeconds] = useState(0);
  const [mode, setMode] = useState("ready");
  const [preview, setPreview] = useState(null);
  const [message, setMessage] = useState("");
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      clearInterval(timer.current);
      recorder.current?.stream.getTracks().forEach((t) => t.stop());
    };
  }, []);
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview.url); }, [preview]);

  function reset() {
    setPreview(null);
    setMode("ready");
    setLocked(false);
    setMessage("");
  }

  async function start() {
    let stream;
    setMode("asking");
    setLocked(true);
    setMessage("");
    document.querySelectorAll(".hw-player audio").forEach((a) => a.pause());
    try {
      if (!window.MediaRecorder) throw Error();
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!alive.current) { stream.getTracks().forEach((t) => t.stop()); return; }
      const mimeType = ["audio/webm;codecs=opus","audio/mp4","audio/ogg;codecs=opus"].find((m) => MediaRecorder.isTypeSupported(m));
      const rec = new MediaRecorder(stream, { ...(mimeType ? { mimeType } : {}), audioBitsPerSecond: 48000 });
      recorder.current = rec;
      const chunks = [];
      let failed = false;
      rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
      rec.onerror = () => { failed = true; };
      rec.onstop = () => {
        clearInterval(timer.current);
        stream.getTracks().forEach((t) => t.stop());
        if (!alive.current) return;
        const blob = new Blob(chunks, { type: rec.mimeType || chunks[0]?.type });
        if (failed || blob.size < 32 || blob.size > 1048576) {
          reset(); setMessage("Please try a new, short recording."); return;
        }
        setPreview({ blob, url: URL.createObjectURL(blob) });
        setMode("preview");
      };
      rec.start();
      setMode("recording");
      setSeconds(0);
      const began = Date.now();
      timer.current = setInterval(() => {
        const s = Math.floor((Date.now() - began) / 1000);
        setSeconds(s);
        if (s >= limit && rec.state === "recording") rec.stop();
      }, 250);
    } catch {
      stream?.getTracks().forEach((t) => t.stop());
      if (alive.current) {
        reset();
        setMessage("Microphone unavailable. Allow access and try again, or choose “I said it aloud”.");
      }
    }
  }

  async function store(remove) {
    setMode("saving");
    setLocked(true);
    setMessage("");
    try {
      await saveVoice(remove ? null : preview.blob);
      reset();
      setMessage(remove ? "Recording removed." : "Recording saved. Your coach can listen after you submit.");
    } catch (e) {
      setMode(remove ? "ready" : "preview");
      setLocked(!remove);
      setMessage(e.response?.data?.error || "Save failed. Please try again before leaving.");
    }
  }

  return (
    <div className="jh-voice">
      {mode === "ready" && <>
        {value.recording && playback}
        <div className="jh-actions">
          <button type="button" className="hw-btn hw-btn--primary" onClick={start}>
            <Mic size={17} /> {value.recording ? "Record again" : "Record"}
          </button>
          {value.recording ?
            <button type="button" className="hw-btn hw-btn--ghost" onClick={() => { if (window.confirm("Delete this saved take?")) store(true); }}>
              <Trash2 size={16} /> Delete
            </button> :
            <button type="button" className="hw-btn hw-btn--soft" aria-pressed={value.reply === "aloud"} onClick={() => change("reply","aloud")}>
              {value.reply === "aloud" && <Check size={16} />} I said it aloud
            </button>}
        </div>
        <small>{value.reply === "aloud" ? "No recording attached." : `Up to ${limit} seconds. Listen before saving.`}</small>
      </>}
      {mode === "asking" && <p>Allow microphone access to start.</p>}
      {mode === "recording" && <button type="button" className="hw-btn hw-btn--danger" onClick={() => {
        if (recorder.current?.state === "recording") recorder.current.stop();
      }}><Square size={14} /> Stop · {seconds}s / {limit}s</button>}
      {preview && <audio aria-label="Preview your reply" controls src={preview.url} />}
      {mode === "preview" && <div className="jh-actions">
        <button type="button" className="hw-btn hw-btn--primary" onClick={() => store(false)}>Save take</button>
        <button type="button" className="hw-btn hw-btn--ghost" onClick={reset}>Discard take</button>
      </div>}
      {mode === "saving" && <span role="status">Saving…</span>}
      {message && <span role="status">{message}</span>}
    </div>
  );
}

function WordOrder({ task, value, change }) {
  const [words, setWords] = useState(() => value.reply?.split(" ") || []);
  function build(next) {
    setWords(next);
    change("reply", next.length === task.options.length ? next.join(" ") : "");
  }
  return <>
    <div className="jh-built" aria-live="polite">{words.join(" ") || "Your sentence"}</div>
    <div className="jh-actions">
      {task.options.map((word) => <button key={word} type="button" className="hw-btn hw-btn--soft" disabled={words.includes(word)} onClick={() => build([...words, word])}>{word}</button>)}
      <button className="hw-btn hw-btn--ghost" type="button" disabled={!words.length} onClick={() => build(words.slice(0,-1))}>Undo</button>
    </div>
  </>;
}

export default function JourneyTask({ hw, media, task, value = {}, onChange, readOnly, marks, showKey, saveVoice, setLocked }) {
  const speaking = task.mode === "say";
  const playback = value.recording && (
    <audio controls preload="none" aria-label={"Recorded reply · " + task.title}
      src={`/api/homework/${encodeURIComponent(hw.id)}/voice/${task.id}?v=${encodeURIComponent(value.recording)}`} />
  );
  return <div className={"jh-activity" + (readOnly ? " jh-compact" : "") + (hw.content?.media ? " jh-cms" : "")} dir="ltr" lang="en">
    {task.picture ? media?.pictures?.[task.picture] && <Scene name={task.picture} pictures={media.pictures} alt={task.pictureAlt || ""} /> :
      media?.pictures && !hw.content?.media && <Scene name={task.art} pictures={media.pictures} />}
    <div className="jh-body">
      {media?.error ? <button className="hw-btn hw-btn--soft" type="button" onClick={media.retry}>Retry loading pictures and sound</button> :
        !media?.sounds ? <span role="status">Loading activity…</span> :
          task.sound && <div className="jh-listen"><Sound src={media.sounds[task.sound]} label="Listen" /></div>}
      {readOnly ? <>
        {speaking ? playback || <span>{value.reply ? "Practised aloud · No recording" : "No reply"}</span> :
          <span className={marks?.reply ? "hw-ok" : "hw-warn"}>{value.reply || "No answer"} {value.reply && (marks?.reply ? "✓" : "✗")}</span>}
        {!speaking && showKey && !marks?.reply && <p>Answer · {task.solution}</p>}
        {value.help && <strong className="hw-warn">Help requested</strong>}
        {value.question && <p dir="auto">{value.question}</p>}
      </> : speaking ?
        <Voice value={value} change={onChange} limit={task.seconds} playback={playback} saveVoice={saveVoice} setLocked={setLocked} /> :
        task.mode === "order" ? <WordOrder task={task} value={value} change={onChange} /> :
        <div className="jh-actions jh-options">{task.options.map((word) => <button key={word} type="button"
          className="hw-btn hw-btn--soft" aria-pressed={value.reply === word}
          onClick={() => onChange("reply", word)}>{word}</button>)}</div>}
      {speaking && (value.reply || showKey || task.showModel) && <div className="jh-model">
        <small>{task.showModel ? "Say this" : "One way to say it"}</small><strong>{task.example}</strong>
        {task.modelSound && media?.sounds && <Sound src={media.sounds[task.modelSound]} label="Hear it" />}
        {!readOnly && <p>{task.selfCheck}</p>}
      </div>}
      {!readOnly && <>
        {task.tip && <details><summary>Hint</summary>{task.tip}</details>}
        <label><input type="checkbox" checked={!!value.help} onChange={(e) => onChange("help", e.target.checked)} /> Ask my coach for help</label>
        {(value.help || value.question) && <label>My question (optional)
          <textarea className="hw-textarea" dir="auto" rows={2} maxLength={400} value={value.question || ""} onChange={(e) => onChange("question", e.target.value)} />
        </label>}
      </>}
    </div>
  </div>;
}
