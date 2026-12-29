"use client";

// Files in a conversation: pictures open large on the page, audio plays in
// place, PDFs open in a new tab, documents download.
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Download, FileText, FileType2, Headphones, ImageOff, X } from "lucide-react";
import { attachmentUrl, chatCopy } from "@/lib/chat";
import { fileSize } from "@/lib/chatFiles.mjs";

export function FileIcon({ kind, size = 20 }) {
  const Icon = kind === "audio" ? Headphones : kind === "pdf" ? FileText : FileType2;
  return <Icon size={size} aria-hidden="true" />;
}

function Lightbox({ attachment, locale, onClose }) {
  const t = chatCopy(locale);
  const closeRef = useRef(null);

  useEffect(() => {
    const before = document.activeElement;
    closeRef.current?.focus();
    const onKey = (event) => {
      if (event.key === "Escape") {
        // The chat window underneath also closes on Escape.
        event.stopPropagation();
        onClose();
      } else if (event.key === "Tab") {
        // Two controls: keep the keyboard inside.
        const controls = [...closeRef.current.parentElement.querySelectorAll("a, button")];
        const next = controls[(controls.indexOf(document.activeElement) + 1) % controls.length];
        event.preventDefault();
        next?.focus();
      }
    };
    document.addEventListener("keydown", onKey, true);
    return () => {
      document.removeEventListener("keydown", onKey, true);
      before?.focus?.({ preventScroll: true });
    };
  }, [onClose]);

  return createPortal(
    <div className="spx-chat-lightbox" role="dialog" aria-modal="true" aria-label={attachment.name} onClick={onClose}>
      <div className="spx-chat-lightbox__bar" onClick={(event) => event.stopPropagation()}>
        <span dir="auto">{attachment.name}</span>
        <a href={attachmentUrl(attachment, { download: true })} download={attachment.name} aria-label={t.download} title={t.download}>
          <Download size={20} aria-hidden="true" />
        </a>
        <button type="button" ref={closeRef} onClick={onClose} aria-label={t.close} title={t.close}>
          <X size={22} aria-hidden="true" />
        </button>
      </div>
      <img src={attachmentUrl(attachment)} alt={attachment.name} onClick={(event) => event.stopPropagation()} />
    </div>,
    document.body
  );
}

function Picture({ attachment, locale, onOpen, alone }) {
  const t = chatCopy(locale);
  const [failed, setFailed] = useState(false);
  const { width, height } = attachment;
  if (failed) {
    return (
      <span className="spx-chat-files__broken">
        <ImageOff size={18} aria-hidden="true" /> {t.unavailableImage}
      </span>
    );
  }
  return (
    <button type="button" className="spx-chat-files__picture" onClick={() => onOpen(attachment)} aria-label={`${t.photo}: ${attachment.name}`}>
      <img
        src={attachmentUrl(attachment)}
        alt=""
        loading="lazy"
        onError={() => setFailed(true)}
        // Its place is kept while it loads, so the conversation doesn't jump.
        style={alone && width && height ? { aspectRatio: `${width} / ${height}`, width: Math.min(260, width, Math.round((300 * width) / height)) } : undefined}
      />
    </button>
  );
}

export default function Attachments({ items, locale = "en" }) {
  const t = chatCopy(locale);
  const [open, setOpen] = useState(null);
  if (!items?.length) return null;
  const pictures = items.filter((a) => a.kind === "image");
  const files = items.filter((a) => a.kind !== "image");

  return (
    <div className="spx-chat-files">
      {pictures.length > 0 && (
        <div className={`spx-chat-files__pictures${pictures.length > 1 ? " is-grid" : ""}`}>
          {pictures.map((a) => <Picture key={a.id} attachment={a} locale={locale} onOpen={setOpen} alone={pictures.length === 1} />)}
        </div>
      )}
      {files.map((a) => (a.kind === "audio" ? (
        <div key={a.id} className="spx-chat-files__audio">
          <span className="spx-chat-files__name">
            <Headphones size={15} aria-hidden="true" /> <span dir="auto">{a.name}</span>
            <a href={attachmentUrl(a, { download: true })} download={a.name} aria-label={`${t.download}: ${a.name}`} title={t.download}>
              <Download size={15} aria-hidden="true" />
            </a>
          </span>
          <audio controls preload="metadata" src={attachmentUrl(a)} aria-label={a.name} />
        </div>
      ) : (
        <a
          key={a.id}
          className="spx-chat-files__file"
          href={attachmentUrl(a)}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`${a.kind === "pdf" ? t.openFile : t.download}: ${a.name}`}
        >
          <span className="spx-chat-files__icon"><FileIcon kind={a.kind} /></span>
          <span className="spx-chat-files__label">
            <strong dir="auto">{a.name}</strong>
            <span>{fileSize(a.size, locale)}</span>
          </span>
          {a.kind !== "pdf" && <Download size={16} aria-hidden="true" />}
        </a>
      )))}
      {open && <Lightbox attachment={open} locale={locale} onClose={() => setOpen(null)} />}
    </div>
  );
}
