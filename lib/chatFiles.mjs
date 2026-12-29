// Files in Messages, before they are sent: what may be attached, how a paste is
// read, and making big photos smaller. The server checks everything again.

export const CHAT_FILE_ACCEPT = [
  "image/jpeg", "image/png", "image/gif", "image/webp", "image/heic", "image/heif",
  "application/pdf", "audio/*",
  ".mp3", ".m4a", ".wav", ".ogg", ".aac", ".docx", ".pptx", ".xlsx",
].join(",");

const BY_ENDING = {
  image: ["jpg", "jpeg", "png", "gif", "webp", "heic", "heif"],
  pdf: ["pdf"],
  audio: ["mp3", "m4a", "wav", "ogg", "aac", "weba", "webm"],
  document: ["docx", "pptx", "xlsx"],
};

/** image | pdf | audio | document, or null when it can't be sent. */
export function chatFileKind(file) {
  const ending = String(file?.name || "").toLowerCase().split(".").pop();
  const type = String(file?.type || "");
  for (const [kind, endings] of Object.entries(BY_ENDING)) {
    if (endings.includes(ending)) return type.startsWith("video/") && ending !== "webm" ? null : kind;
  }
  if (/^image\/(jpeg|png|gif|webp|heic|heif)$/.test(type)) return "image";
  if (type === "application/pdf") return "pdf";
  return null;
}

/**
 * The files in a paste, or [] when it should paste as text. Copying from Word
 * or Excel puts a picture of the text beside the text: the text wins.
 */
export function filesFromPaste(data) {
  const files = [...(data?.files || [])];
  if (!files.length) return [];
  return String(data.getData?.("text/plain") || "").trim() ? [] : files;
}

export function fileSize(bytes, locale = "en") {
  const mb = bytes / (1024 * 1024);
  const [value, unit] = mb >= 1 ? [mb, "megabyte"] : [Math.max(1, bytes / 1024), "kilobyte"];
  return new Intl.NumberFormat(locale === "ar" ? "ar-EG" : "en-GB", {
    style: "unit", unit, unitDisplay: "short", maximumFractionDigits: mb >= 1 && mb < 10 ? 1 : 0,
  }).format(value);
}

/** The size to draw a picture at so its longer side is at most `max`. */
export function fitWithin(width, height, max) {
  const scale = Math.min(1, max / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

const MAX_SIDE = 2560;
const SHRINK_OVER_BYTES = 1.5 * 1024 * 1024;

/**
 * Reads a picture's size and, for a big photo (or an iPhone's HEIC, which most
 * browsers can't show), returns a smaller JPEG. Anything that can't be read is
 * passed on as it is, for the server to judge.
 */
export async function preparePicture(file) {
  if (typeof createImageBitmap !== "function") return { file };
  let bitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    return { file };
  }
  try {
    const heic = /hei[cf]/i.test(`${file.type} ${file.name}`);
    const small = file.size <= SHRINK_OVER_BYTES && Math.max(bitmap.width, bitmap.height) <= MAX_SIDE;
    // Drawing a GIF would keep only its first frame.
    if (file.type === "image/gif" || (small && !heic)) return { file, width: bitmap.width, height: bitmap.height };
    const size = fitWithin(bitmap.width, bitmap.height, MAX_SIDE);
    const canvas = document.createElement("canvas");
    canvas.width = size.width;
    canvas.height = size.height;
    const context = canvas.getContext("2d");
    context.fillStyle = "#fff"; // where a PNG is see-through
    context.fillRect(0, 0, size.width, size.height);
    context.drawImage(bitmap, 0, 0, size.width, size.height);
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.86));
    if (!blob || (!heic && blob.size >= file.size)) return { file, width: bitmap.width, height: bitmap.height };
    const name = `${String(file.name || "photo").replace(/\.[^.]*$/, "") || "photo"}.jpg`;
    return { file: new File([blob], name, { type: "image/jpeg" }), ...size };
  } finally {
    bitmap.close?.();
  }
}
