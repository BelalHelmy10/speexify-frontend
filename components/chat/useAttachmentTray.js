"use client";

// The files waiting beside the message being written. Each uploads as soon as
// it's added, so sending is instant once they're ready.
import { useCallback, useEffect, useRef, useState } from "react";
import { chatApi, chatCopy, chatError, newClientId } from "@/lib/chat";
import { chatFileKind, preparePicture } from "@/lib/chatFiles.mjs";

export default function useAttachmentTray({ config, locale, getConversationId }) {
  const t = chatCopy(locale);
  const [items, setItems] = useState([]);
  const [error, setError] = useState("");
  const itemsRef = useRef(items);
  itemsRef.current = items;
  const mounted = useRef(true);

  const patch = useCallback((key, change) => {
    if (mounted.current) setItems((current) => current.map((item) => (item.key === key ? { ...item, ...change } : item)));
  }, []);

  // Leaving with files attached but not sent: take them back.
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      for (const item of itemsRef.current) {
        item.controller.abort();
        if (item.preview) URL.revokeObjectURL(item.preview);
        if (item.attachment) chatApi.discard(item.attachment.id).catch(() => {});
      }
    };
  }, []);

  const upload = useCallback(async (item, file) => {
    try {
      const ready = item.kind === "image" ? await preparePicture(file) : { file };
      if (item.controller.signal.aborted) return;
      if (ready.file.size > config.maxBytes) throw Object.assign(new Error("too large"), { code: "file_too_large" });
      const conversationId = await getConversationId();
      const attachment = await chatApi.upload(conversationId, ready, {
        signal: item.controller.signal,
        onProgress: (progress) => patch(item.key, { progress }),
      });
      if (item.controller.signal.aborted) {
        chatApi.discard(attachment.id).catch(() => {});
        return;
      }
      patch(item.key, { status: "ready", attachment });
    } catch (err) {
      if (item.controller.signal.aborted) return;
      patch(item.key, { status: "failed" });
      if (mounted.current) setError(t.errors[err.code] || chatError(err, locale));
    }
  }, [config, getConversationId, locale, patch, t]);

  const add = useCallback((files) => {
    if (!config?.enabled || !files?.length) return;
    setError("");
    const room = config.maxPerMessage - itemsRef.current.length;
    const allowed = [...files].filter((file) => chatFileKind(file));
    if (allowed.length < files.length) setError(t.errors.file_type);
    if (allowed.length > room) setError(t.errors.too_many_files);
    const added = allowed.slice(0, Math.max(0, room)).map((file) => {
      const kind = chatFileKind(file);
      return {
        item: {
          key: newClientId(), name: file.name || "file", kind, size: file.size, status: "uploading", progress: 0, attachment: null,
          preview: kind === "image" ? URL.createObjectURL(file) : null,
          controller: new AbortController(),
        },
        file,
      };
    });
    if (!added.length) return;
    itemsRef.current = [...itemsRef.current, ...added.map((a) => a.item)];
    setItems(itemsRef.current);
    // One after another: a slow connection finishes the first instead of stalling on all.
    void (async () => {
      for (const { item, file } of added) await upload(item, file);
    })();
  }, [config, t, upload]);

  const remove = useCallback((key) => {
    const item = itemsRef.current.find((i) => i.key === key);
    if (!item) return;
    item.controller.abort();
    if (item.preview) URL.revokeObjectURL(item.preview);
    if (item.attachment) chatApi.discard(item.attachment.id).catch(() => {});
    setItems((current) => current.filter((i) => i.key !== key));
    setError("");
  }, []);

  /** Hands over the uploaded files for sending and empties the tray. */
  const take = useCallback(() => {
    const ready = itemsRef.current.filter((i) => i.status === "ready").map((i) => i.attachment);
    itemsRef.current.forEach((i) => i.preview && URL.revokeObjectURL(i.preview));
    itemsRef.current = [];
    setItems([]);
    setError("");
    return ready;
  }, []);

  return {
    items, error, add, remove, take,
    busy: items.some((i) => i.status === "uploading"),
    ready: items.filter((i) => i.status === "ready").length,
  };
}
