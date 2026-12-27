// app/resources/prep/PdfAudioButtons.jsx
"use client";

import { useEffect, useState } from "react";
import { useClassroomText } from "@/app/classroom/[sessionId]/classroomText";
import { findPlayingButton } from "./pageAudio.mjs";

/** Real buttons over the listening buttons drawn on a slide (see pageAudio.mjs). */
export default function PdfAudioButtons({ buttons, player }) {
  const ct = useClassroomText();
  const { tracks, trackId, audioRef, isPlaying, canControl, onPlay } = player;
  const [litId, setLitId] = useState(null);

  useEffect(() => {
    const update = () => {
      const time = audioRef.current?.currentTime || 0;
      setLitId(isPlaying ? findPlayingButton(buttons, { track: trackId, time })?.id || null : null);
    };
    update();
    if (!isPlaying) return undefined;
    const timer = setInterval(update, 80);
    return () => clearInterval(timer);
  }, [buttons, trackId, audioRef, isPlaying]);

  const ready = buttons.filter((button) => tracks.some((track) => track.id === button.track));
  if (!ready.length) return null;

  return (
    <div className="pdf-audio">
      {ready.map((button) => (
        <button
          key={button.id}
          type="button"
          className={`pdf-audio__button${button.id === litId ? " is-playing" : ""}`}
          style={{
            left: `${button.x * 100}%`,
            top: `${button.y * 100}%`,
            width: `${button.width * 100}%`,
            height: `${button.height * 100}%`,
          }}
          disabled={!canControl}
          title={canControl ? undefined : ct("cr_audio_teacher_controls")}
          aria-label={`${ct(button.id === litId ? "cr_audio_pause" : "cr_audio_play")}: ${tracks.find((track) => track.id === button.track).label}`}
          onClick={() => onPlay(button)}
        />
      ))}
    </div>
  );
}
