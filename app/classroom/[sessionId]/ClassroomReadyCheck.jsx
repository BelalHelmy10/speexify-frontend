"use client";

// Before the lesson: see yourself, choose mic and camera, check the
// connection, then join. Modelled on the app's ready check.
//
// The page asks for the camera and microphone itself, on a screen that says
// why, instead of the video call asking by surprise. Once allowed, the call
// uses them without asking again. When something is wrong the exact cause
// and the steps for this browser are shown here, before the lesson starts,
// and joining stays possible with whatever works. The preview is released
// before the call takes the devices over, so a phone never sees two users of
// the camera at once.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { AlertTriangle, ArrowLeft, ArrowRight, Check, Mic, MicOff, Video, VideoOff, Wifi } from "lucide-react";
import api from "@/lib/api";
import { readMediaChoice, saveMediaChoice } from "@/lib/classroomCallSession.mjs";
import {
  currentEnvironment,
  groupProblems,
  openCameraAndMic,
  PERMISSION_CAUSES,
  stopStream,
  watchPermission,
} from "@/lib/mediaAccess.mjs";
import ClassroomDeviceGuide from "./ClassroomDeviceGuide";
import { useClassroomText } from "./classroomText";

const HEARTBEAT_MS = 20000;
// Show "waiting for you to allow it" only when the browser's question is
// really up, not for the instant an allowed device takes to open.
const ASKING_HINT_MS = 700;

async function measureConnection() {
  const times = [];
  for (let i = 0; i < 3; i += 1) {
    const started = performance.now();
    try {
      await api.get("/health", { params: { probe: Date.now() }, timeout: 5000 });
      times.push(performance.now() - started);
    } catch {
      // Counted as a failed try.
    }
  }
  if (!times.length) return "none";
  const best = Math.min(...times);
  return best < 350 ? "strong" : best < 900 ? "okay" : "weak";
}

function newClientId() {
  return globalThis.crypto?.randomUUID?.() || `ready-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

/** Reports what happens on the ready check, for the admin Live classrooms page. */
function useReadyCheckReporter(sessionId, environment) {
  const attempt = useRef({ id: newClientId(), sequence: 0 });
  return useCallback(
    (event, details = {}) => {
      if (!sessionId || typeof window === "undefined") return;
      const payload = {
        event,
        details: { ...details, device: environment.label, stage: "ready_check" },
        clientId: attempt.current.id,
        sequence: ++attempt.current.sequence,
        userAgent: window.navigator?.userAgent || "",
        viewport: { width: window.innerWidth, height: window.innerHeight, devicePixelRatio: window.devicePixelRatio || 1 },
        online: window.navigator?.onLine !== false,
        visibility: document.visibilityState,
        occurredAt: new Date().toISOString(),
      };
      void api.post(`/sessions/${sessionId}/classroom-event`, payload).catch(() => {
        // Best effort: reporting must never stop anyone joining.
      });
    },
    [sessionId, environment.label]
  );
}

/** A live microphone level, written straight to an element (no re-renders). */
function useMicLevel(stream, enabled, meterRef) {
  useEffect(() => {
    const track = stream?.getAudioTracks?.()[0];
    const AudioContextImpl = typeof window !== "undefined" ? window.AudioContext || window.webkitAudioContext : null;
    if (!track || !enabled || !AudioContextImpl) return undefined;
    let context;
    let frame = 0;
    let stopped = false;
    try {
      context = new AudioContextImpl();
      const source = context.createMediaStreamSource(new MediaStream([track]));
      const analyser = context.createAnalyser();
      analyser.fftSize = 512;
      source.connect(analyser);
      const samples = new Uint8Array(analyser.fftSize);
      let smoothed = 0;
      const draw = () => {
        if (stopped) return;
        analyser.getByteTimeDomainData(samples);
        let sum = 0;
        for (const value of samples) {
          const centred = (value - 128) / 128;
          sum += centred * centred;
        }
        const level = Math.min(1, Math.sqrt(sum / samples.length) * 4.5);
        smoothed = level > smoothed ? level : smoothed * 0.86 + level * 0.14;
        const meter = meterRef.current;
        if (meter) {
          meter.style.setProperty("--cr-level", smoothed.toFixed(3));
          meter.dataset.live = context.state === "running" ? "true" : "false";
        }
        frame = requestAnimationFrame(draw);
      };
      draw();
      // Safari starts sound suspended until the person touches the page.
      const resume = () => context?.resume?.().catch(() => { });
      resume();
      window.addEventListener("pointerdown", resume, { once: true });
      return () => {
        stopped = true;
        cancelAnimationFrame(frame);
        window.removeEventListener("pointerdown", resume);
        context?.close?.().catch(() => { });
      };
    } catch {
      context?.close?.().catch(() => { });
      return undefined;
    }
  }, [stream, enabled, meterRef]);
}

function StatusRow({ icon, label, value, tone = "good", children, last = false }) {
  return (
    <li className={`cr-ready__row${last ? "" : " cr-ready__row--line"}`}>
      <span className={`cr-ready__row-icon cr-ready__row-icon--${tone}`} aria-hidden="true">{icon}</span>
      <span className="cr-ready__row-label">{label}</span>
      {children}
      <span className="cr-ready__row-value">{value}</span>
    </li>
  );
}

export default function ClassroomReadyCheck({
  sessionId,
  sessionTitle = "",
  startAt = null,
  userName = "",
  locale = "en",
  prefix = "",
  onJoin,
}) {
  const ct = useClassroomText();
  const isRTL = locale === "ar";
  const environment = useMemo(() => currentEnvironment(), []);
  const report = useReadyCheckReporter(sessionId, environment);

  const savedChoice = useMemo(() => readMediaChoice(sessionId), [sessionId]);
  const [micOn, setMicOn] = useState(savedChoice.audio !== true);
  const [camOn, setCamOn] = useState(savedChoice.video !== true);
  const [stream, setStream] = useState(null);
  const streamRef = useRef(null);
  const [devices, setDevices] = useState({ audio: null, video: null });
  const [checking, setChecking] = useState(true);
  const [asking, setAsking] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const [feedback, setFeedback] = useState(null);
  const [net, setNet] = useState("checking");
  const videoRef = useRef(null);
  const meterRef = useRef(null);
  const requestRef = useRef(0);
  const joiningRef = useRef(false);
  const lastDevicesRef = useRef({ audio: null, video: null });

  const problems = {
    audio: devices.audio && !devices.audio.ok ? devices.audio.cause : null,
    video: devices.video && !devices.video.ok ? devices.video.cause : null,
  };
  const groups = groupProblems(problems);
  const hasProblem = groups.length > 0;

  const releaseStream = useCallback(() => {
    stopStream(streamRef.current);
    streamRef.current = null;
    setStream(null);
  }, []);

  // Ask for both devices (again). Each answer replaces the last one.
  const requestDevices = useCallback(async () => {
    const request = ++requestRef.current;
    releaseStream();
    setChecking(true);
    const askingTimer = window.setTimeout(() => {
      if (request === requestRef.current) setAsking(true);
    }, ASKING_HINT_MS);
    const found = await openCameraAndMic({ audio: true, video: true }, { environment });
    window.clearTimeout(askingTimer);
    if (request !== requestRef.current || joiningRef.current) {
      stopStream(found.stream);
      return null;
    }
    streamRef.current = found.stream;
    setStream(found.stream);
    setDevices({ audio: found.audio, video: found.video });
    setAsking(false);
    setChecking(false);
    for (const [kind, name] of [["video", "camera"], ["audio", "microphone"]]) {
      const result = found[kind];
      const before = lastDevicesRef.current[kind];
      if (result && !result.ok) report(`${name}_error`, { reason: result.cause, name: result.errorName });
      else if (result?.ok && before && !before.ok) report(`${name}_recovered`);
    }
    lastDevicesRef.current = { audio: found.audio, video: found.video };
    return found;
  }, [environment, releaseStream, report]);

  useEffect(() => {
    report("ready_check_opened");
    void requestDevices();
    let cancelled = false;
    measureConnection().then((result) => {
      if (!cancelled) setNet(result);
    });
    const heartbeat = window.setInterval(() => report("ready_check_heartbeat"), HEARTBEAT_MS);
    return () => {
      cancelled = true;
      requestRef.current += 1;
      window.clearInterval(heartbeat);
      stopStream(streamRef.current);
      streamRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // The preview follows the stream and the camera switch.
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    if (video.srcObject !== stream) video.srcObject = stream || null;
    if (stream) video.play?.().catch(() => { });
  }, [stream, camOn]);

  // The switches act on the live preview at once.
  useEffect(() => {
    for (const track of stream?.getAudioTracks?.() || []) track.enabled = micOn;
  }, [stream, micOn]);
  useEffect(() => {
    for (const track of stream?.getVideoTracks?.() || []) track.enabled = camOn;
  }, [stream, camOn]);

  useMicLevel(stream, micOn && devices.audio?.ok === true, meterRef);

  const retry = useCallback(async () => {
    setRetrying(true);
    setFeedback(null);
    const found = await requestDevices();
    setRetrying(false);
    if (!found) return;
    const fixed = [found.audio, found.video].every((result) => result?.ok);
    setFeedback(fixed ? "fixed" : "still");
  }, [requestDevices]);

  // Allowing access in the browser's settings is noticed by itself.
  const watchedKinds = ["audio", "video"].filter((kind) => PERMISSION_CAUSES.includes(problems[kind]));
  const watchedKey = watchedKinds.join(",");
  useEffect(() => {
    if (!watchedKey) return undefined;
    const stops = watchedKey.split(",").map((kind) => watchPermission(kind, () => void retry()));
    return () => stops.forEach((stop) => stop());
  }, [watchedKey, retry]);

  const join = () => {
    if (joiningRef.current) return;
    joiningRef.current = true;
    requestRef.current += 1;
    // Hand the camera and mic back before the call asks for them.
    stopStream(streamRef.current);
    streamRef.current = null;
    // Only a working device carries an on/off choice into the lesson; a
    // broken one is tried again by the call once it's fixed.
    const choice = readMediaChoice(sessionId);
    if (devices.audio?.ok) choice.audio = !micOn;
    if (devices.video?.ok) choice.video = !camOn;
    saveMediaChoice(sessionId, choice);
    report("ready_check_join", {
      audioMuted: devices.audio?.ok ? !micOn : null,
      videoMuted: devices.video?.ok ? !camOn : null,
      reason: groups.map((group) => `${group.kind}:${group.cause}`).join(",") || "ok",
    });
    onJoin?.({ problems });
  };

  const time = startAt
    ? new Intl.DateTimeFormat(locale === "ar" ? "ar-EG" : "en-US", { hour: "numeric", minute: "2-digit" }).format(new Date(startAt))
    : "";
  const initial = (userName || "?").trim().charAt(0).toUpperCase() || "?";
  const Back = isRTL ? ArrowRight : ArrowLeft;
  const netLabel = { checking: "cr_ready_checking", strong: "cr_ready_strong", okay: "cr_ready_okay", weak: "cr_ready_weak", none: "cr_ready_none" }[net];
  const netWeak = net === "weak" || net === "none";
  const showVideo = Boolean(stream?.getVideoTracks?.().length) && camOn && devices.video?.ok;

  const rowFor = (kind) => {
    const result = devices[kind];
    const on = kind === "audio" ? micOn : camOn;
    if (checking && !result) {
      return { tone: "wait", value: ct(asking ? "cr_ready_asking" : "cr_ready_checking") };
    }
    if (result && !result.ok) return { tone: "warn", value: ct(`cr_ready_status_${result.cause}`) };
    return { tone: "good", value: ct(on ? "cr_ready_on" : "cr_ready_off") };
  };
  const cameraRow = rowFor("video");
  const micRow = rowFor("audio");
  const rowIcon = (tone, fallback) =>
    tone === "warn" ? <AlertTriangle size={15} /> : tone === "wait" ? <span className="cr-ready__dot" /> : fallback;

  const toggle = (kind) => {
    const result = devices[kind];
    // A device that isn't working: the button asks again.
    if (result && !result.ok) {
      void retry();
      return;
    }
    if (kind === "audio") setMicOn((value) => !value);
    else setCamOn((value) => !value);
  };

  const mediaButton = (kind) => {
    const failed = devices[kind] && !devices[kind].ok;
    const on = kind === "audio" ? micOn : camOn;
    const OnIcon = kind === "audio" ? Mic : Video;
    const OffIcon = kind === "audio" ? MicOff : VideoOff;
    const label = failed
      ? ct(kind === "audio" ? "cr_mic_unavailable" : "cr_cam_unavailable")
      : ct(kind === "audio" ? (on ? "cr_mic_mute" : "cr_mic_unmute") : on ? "cr_cam_off" : "cr_cam_on");
    return (
      <button
        type="button"
        className={`cr-ready__control${!on || failed ? " cr-ready__control--off" : ""}${failed ? " cr-ready__control--failed" : ""}`}
        onClick={() => toggle(kind)}
        aria-pressed={!failed && on}
        aria-label={label}
        title={label}
        disabled={checking && !devices[kind]}
      >
        {on && !failed ? <OnIcon size={22} aria-hidden="true" /> : <OffIcon size={22} aria-hidden="true" />}
        {failed && <AlertTriangle className="cr-ready__control-alert" size={13} aria-hidden="true" />}
      </button>
    );
  };

  return (
    <div className="cr-ready" dir={isRTL ? "rtl" : "ltr"} lang={locale}>
      <div className="cr-ready__glow" aria-hidden="true" />
      <div className="cr-ready__inner">
        <header className="cr-ready__header">
          <Link href={`${prefix}/dashboard`} className="cr-ready__back" aria-label={ct("cr_ready_back")}>
            <Back size={22} aria-hidden="true" />
          </Link>
          <div className="cr-ready__heading">
            <h1 className="cr-ready__title">{ct("cr_ready_title")}</h1>
            {(sessionTitle || time) && (
              <p className="cr-ready__subtitle">
                {sessionTitle && <bdi>{sessionTitle}</bdi>}
                {sessionTitle && time ? " · " : ""}
                {time}
              </p>
            )}
          </div>
        </header>

        <div className="cr-ready__body">
          <div className="cr-ready__preview">
            <video
              ref={videoRef}
              className={`cr-ready__video${showVideo ? "" : " cr-ready__video--hidden"}`}
              autoPlay
              playsInline
              muted
              aria-hidden="true"
            />
            {!showVideo && (
              <div className="cr-ready__camera-off">
                <span className="cr-ready__avatar" aria-hidden="true">{initial}</span>
                <span className="cr-ready__camera-off-text">
                  {checking && !devices.video
                    ? ct(asking ? "cr_ready_allow_hint" : "cr_ready_checking")
                    : devices.video && !devices.video.ok
                      ? ct("cr_ready_camera_not_working")
                      : ct("cr_ready_camera_off")}
                </span>
              </div>
            )}
            <span className="cr-ready__you">{ct("cr_ready_you")}</span>
            <div className="cr-ready__controls">
              {mediaButton("audio")}
              {mediaButton("video")}
            </div>
          </div>

          <div className="cr-ready__side">
            <ul className="cr-ready__list">
              <StatusRow icon={rowIcon(cameraRow.tone, <Check size={15} strokeWidth={3} />)} tone={cameraRow.tone} label={ct("cr_ready_camera")} value={cameraRow.value} />
              <StatusRow icon={rowIcon(micRow.tone, <Check size={15} strokeWidth={3} />)} tone={micRow.tone} label={ct("cr_ready_mic")} value={micRow.value}>
                {devices.audio?.ok && micOn && (
                  <span ref={meterRef} className="cr-ready__meter" role="img" aria-label={ct("cr_ready_mic_level")}>
                    <span className="cr-ready__meter-fill" />
                  </span>
                )}
              </StatusRow>
              <StatusRow
                icon={net === "checking" ? <span className="cr-ready__dot" /> : <Wifi size={15} />}
                tone={net === "checking" ? "wait" : netWeak ? "warn" : "good"}
                label={ct("cr_ready_connection")}
                value={ct(netLabel)}
                last
              />
            </ul>

            {groups.map((group, index) => (
              <ClassroomDeviceGuide
                key={`${group.cause}-${group.kind}`}
                problem={group}
                env={environment}
                onRetry={retry}
                retrying={retrying}
                feedback={index === 0 ? feedback : null}
                headingId={`cr-ready-fix-${index}`}
              />
            ))}

            <div className="cr-ready__footer">
              <button type="button" className="cr-ready__join" onClick={join} disabled={checking && !asking && !devices.audio && !devices.video}>
                {ct("cr_ready_join")}
              </button>
              {hasProblem && <p className="cr-ready__join-hint">{ct("cr_ready_join_hint")}</p>}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
