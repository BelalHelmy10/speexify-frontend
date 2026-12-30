// Trainer–learner messages (the Messages dock and page). Separate from the
// classroom chat, which belongs to one lesson.
import api from "@/lib/api";

export const CHAT_MAX_LENGTH = 5000;

export const chatApi = {
  unread: () => api.get("/chat/unread").then((r) => r.data),
  conversations: () => api.get("/chat/conversations").then((r) => r.data),
  open: (body) => api.post("/chat/conversations", body).then((r) => r.data.conversation),
  messages: (id, params = {}) => api.get(`/chat/conversations/${id}/messages`, { params }).then((r) => r.data),
  send: (id, body) => api.post(`/chat/conversations/${id}/messages`, body).then((r) => r.data.message),
  /** `upTo`: the newest message this screen has shown, so nothing unseen is marked read. */
  read: (id, upTo) => api.post(`/chat/conversations/${id}/read`, { upTo }).then((r) => r.data),
  upload: (id, { file, width, height }, { onProgress, signal } = {}) => {
    const form = new FormData();
    if (width) form.append("width", String(width));
    if (height) form.append("height", String(height));
    form.append("file", file);
    return api
      .post(`/chat/conversations/${id}/attachments`, form, {
        timeout: 180000,
        signal,
        onUploadProgress: (event) => event.total && onProgress?.(Math.round((event.loaded / event.total) * 100)),
      })
      .then((r) => r.data.attachment);
  },
  discard: (attachmentId) => api.delete(`/chat/attachments/${attachmentId}`),
  adminConversations: (params = {}) => api.get("/admin/chat/conversations", { params }).then((r) => r.data),
  adminMessages: (id, params = {}) => api.get(`/admin/chat/conversations/${id}/messages`, { params }).then((r) => r.data),
};

/** Where the browser loads an attachment from (it sends the sign-in cookie along). */
export function attachmentUrl(attachment, { download = false } = {}) {
  return `${api.defaults.baseURL || "/api"}${attachment.path}${download ? "?download=1" : ""}`;
}

/** Lets a message re-sent after a dropped connection be stored once. */
export function newClientId() {
  if (typeof crypto !== "undefined" && crypto.randomUUID) return crypto.randomUUID();
  return `c${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`;
}

export function messagesHref(locale, query = {}) {
  const prefix = locale === "ar" ? "/ar" : "";
  const params = new URLSearchParams(Object.entries(query).filter(([, v]) => v != null && v !== ""));
  const qs = params.toString();
  return `${prefix}/dashboard/messages${qs ? `?${qs}` : ""}`;
}

/** Splits text into plain parts and web links, for safe clickable links. */
export function linkParts(text) {
  const parts = [];
  const re = /\bhttps?:\/\/[^\s<>"']+[^\s<>"'.,;:!?)\]}]/gi;
  let last = 0;
  let match;
  while ((match = re.exec(text))) {
    if (match.index > last) parts.push({ text: text.slice(last, match.index) });
    parts.push({ text: match[0], href: match[0] });
    last = match.index + match[0].length;
  }
  if (last < text.length) parts.push({ text: text.slice(last) });
  return parts;
}

export function initials(name) {
  const words = String(name || "").trim().split(/\s+/).filter(Boolean);
  if (!words.length) return "?";
  return (words[0][0] + (words.length > 1 ? words[words.length - 1][0] : "")).toUpperCase();
}

function intlLocale(locale) {
  return locale === "ar" ? "ar-EG" : "en-GB";
}

/** "14:05" today, "Mon" this week, "3 Jan" otherwise. */
export function listTime(iso, locale = "en") {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const now = new Date();
  const sameDay = date.toDateString() === now.toDateString();
  if (sameDay) return date.toLocaleTimeString(intlLocale(locale), { hour: "numeric", minute: "2-digit" });
  const days = (now - date) / 86400000;
  if (days < 6) return date.toLocaleDateString(intlLocale(locale), { weekday: "short" });
  return date.toLocaleDateString(intlLocale(locale), { day: "numeric", month: "short" });
}

export function messageTime(iso, locale = "en") {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleTimeString(intlLocale(locale), { hour: "numeric", minute: "2-digit" });
}

/** Day headings between messages: "Today", "Yesterday", "Mon 3 Jan". */
export function dayLabel(iso, locale = "en") {
  const date = new Date(iso);
  const t = chatCopy(locale);
  const today = new Date();
  const yesterday = new Date(Date.now() - 86400000);
  if (date.toDateString() === today.toDateString()) return t.today;
  if (date.toDateString() === yesterday.toDateString()) return t.yesterday;
  return date.toLocaleDateString(intlLocale(locale), { weekday: "short", day: "numeric", month: "short", ...(date.getFullYear() !== today.getFullYear() ? { year: "numeric" } : {}) });
}

/** "Active now", "Active 5 min ago", or "" when it was over a week ago. */
export function presenceLabel(person, locale = "en") {
  const t = chatCopy(locale);
  if (person?.online) return t.activeNow;
  const minutes = person?.lastSeenAt ? Math.max(1, Math.round((Date.now() - Date.parse(person.lastSeenAt)) / 60000)) : NaN;
  if (!Number.isFinite(minutes) || minutes > 7 * 1440) return "";
  const format = new Intl.RelativeTimeFormat(intlLocale(locale), { style: locale === "ar" ? "long" : "short", numeric: "always" });
  const ago = minutes < 60 ? format.format(-minutes, "minute")
    : minutes < 1440 ? format.format(-Math.round(minutes / 60), "hour")
      : format.format(-Math.round(minutes / 1440), "day");
  return t.activeAgo(ago);
}

/** What the list says about the newest message, in the reader's language. */
export function lastMessageLine(message, locale = "en") {
  const t = chatCopy(locale);
  const { file } = message;
  const text = file?.kind === "image" ? `📷 ${file.count > 1 ? t.photos(file.count) : t.photo}` : message.body;
  return `${message.fromMe ? `${t.you}: ` : ""}${text}`;
}

/** The same shape for a message this page already has (live events, own sends). */
export function toLastMessage(message) {
  const first = message.attachments?.[0];
  return {
    id: message.id,
    body: message.body || (first ? `${first.kind === "audio" ? "🎧" : "📎"} ${first.name}` : ""),
    file: !message.body && first ? { kind: first.kind, name: first.name, count: message.attachments.length } : null,
    fromMe: message.fromMe,
    createdAt: message.createdAt,
  };
}

export function sessionLabel(session, locale = "en") {
  if (!session?.startAt) return "";
  const date = new Date(session.startAt);
  const when = date.toLocaleString(intlLocale(locale), { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
  return session.title ? `${session.title} · ${when}` : when;
}

/** A readable reason from an API error. */
export function chatError(error, locale = "en") {
  const t = chatCopy(locale);
  const code = error?.response?.data?.code;
  if (code && t.errors[code]) return t.errors[code];
  if (error?.response?.status === 429) return t.errors.rate_limited;
  if (!error?.response) return t.errors.offline;
  return t.errors.generic;
}

const COPY = {
  en: {
    title: "Messages",
    iconLabel: (n) => (n > 0 ? `Messages, ${n} unread` : "Messages"),
    back: "Back",
    search: "Search by name",
    emptyTitle: "No conversations yet",
    emptyLearner: "Once you have a session booked, you can message your trainer here.",
    emptyTeacher: "Once a learner books a session with you, you can message them here.",
    activeNow: "Active now",
    activeAgo: (ago) => `Active ${ago}`,
    onlineCount: (n) => `${n} online`,
    photo: "Photo",
    photos: (n) => `${n} photos`,
    close: "Close",
    minimize: "Minimize",
    openAll: "Open full page",
    soundOn: "Message sound is on",
    soundOff: "Message sound is off",
    support: "Speexify support",
    supportHint: "Payments, bookings and technical help",
    alertsTitle: "Don't miss a message",
    alertsBody: "Get a notification on this device, even when Speexify is closed.",
    alertsOn: "Turn on",
    alertsLater: "Not now",
    alertsFailed: "Couldn't turn notifications on. You can try again in Settings.",
    attach: "Attach a file",
    dropHere: "Drop files to attach them",
    removeFile: (name) => `Remove ${name}`,
    uploading: "Uploading…",
    checking: "Checking the file…",
    download: "Download",
    openFile: "Open",
    unavailableImage: "Picture unavailable",
    overLimit: (n) => `${n} characters over the limit`,
    otherAccount: (name) => `This conversation belongs to another account. You're signed in as ${name}.`,
    pickTitle: "Pick a conversation",
    pickBody: "Choose someone on the left to read or send messages.",
    sayHello: "Say hello",
    startConversation: (name) => `Start your conversation with ${name}`,
    startHint: "Ask a question before class, share a link, or let them know you're running late.",
    nextSession: "Next session",
    lastSession: "Last session",
    yourTrainer: "Your trainer",
    yourLearner: "Learner",
    placeholder: "Write a message…",
    send: "Send",
    sending: "Sending…",
    failed: "Not sent. Tap to try again.",
    retry: "Try again",
    copy: "Copy message",
    copied: "Copied",
    copyFailed: "Couldn't copy. Select the text instead.",
    seen: "Seen",
    you: "You",
    today: "Today",
    yesterday: "Yesterday",
    loadOlder: "Load earlier messages",
    about: "About",
    removeAbout: "Don't mention the session",
    newMessageFrom: (name) => `New message from ${name}`,
    open: "Open",
    inactive: "This account is no longer active, so you can't send messages.",
    impersonating: "You're viewing as this person. Switch back to your own account to send messages.",
    charactersLeft: (n) => `${n} characters left`,
    reviewNote: "Messages are private between you and your trainer. The Speexify team may review them to keep everyone safe.",
    reviewNoteTeacher: "Messages are private between you and your learner. The Speexify team may review them to keep everyone safe.",
    loading: "Loading…",
    loadError: "Couldn't load messages.",
    message: "Message",
    errors: {
      not_linked: "You can message trainers and learners you have a booking with.",
      inactive: "This account is no longer active.",
      impersonating: "Switch back to your own account to send messages.",
      empty: "Write a message first.",
      too_long: `Messages can be up to ${CHAT_MAX_LENGTH} characters.`,
      invalid_message: `Messages can be up to ${CHAT_MAX_LENGTH} characters.`,
      rate_limited: "You're sending messages very fast. Wait a moment and try again.",
      not_found: "This conversation isn't available.",
      file_type: "Send a picture, PDF, audio, or Word, PowerPoint or Excel file.",
      file_too_large: "Files can be up to 10 MB.",
      file_rejected: "This file didn't pass our safety check.",
      file_scan: "We couldn't check this file for viruses right now. Try again later.",
      file_gone: "A file is no longer available. Attach it again.",
      files_off: "Files can't be sent right now. You can still write.",
      uploads_busy: "Many files are being sent. Try again in a few seconds.",
      too_many_files: "Send up to 10 files at a time.",
      no_file: "This file couldn't be read.",
      pick_learner: "Pick which learner to message.",
      chat_disabled: "Messages are not available right now.",
      offline: "You seem to be offline. Check your connection and try again.",
      generic: "Something went wrong. Please try again.",
    },
  },
  ar: {
    title: "الرسائل",
    iconLabel: (n) => (n > 0 ? `الرسائل، ${n} غير مقروءة` : "الرسائل"),
    back: "رجوع",
    search: "ابحث بالاسم",
    emptyTitle: "لا توجد محادثات بعد",
    emptyLearner: "بمجرد حجز جلسة، تقدر تراسل مدرّبك من هنا.",
    emptyTeacher: "بمجرد ما يحجز متعلّم جلسة معاك، تقدر تراسله من هنا.",
    activeNow: "متصل الآن",
    activeAgo: (ago) => `آخر ظهور ${ago}`,
    onlineCount: (n) => `${Number(n).toLocaleString("ar-EG")} متصل الآن`,
    photo: "صورة",
    photos: (n) => `${Number(n).toLocaleString("ar-EG")} صور`,
    close: "إغلاق",
    minimize: "تصغير",
    openAll: "افتح الصفحة الكاملة",
    soundOn: "صوت الرسائل يعمل",
    soundOff: "صوت الرسائل متوقف",
    support: "فريق الدعم",
    supportHint: "الدفع والحجز والمساعدة التقنية",
    alertsTitle: "لا تفوّت أي رسالة",
    alertsBody: "يصلك إشعار على هذا الجهاز حتى والموقع مغلق.",
    alertsOn: "تفعيل",
    alertsLater: "ليس الآن",
    alertsFailed: "تعذّر تفعيل الإشعارات. حاول مرة أخرى من الإعدادات.",
    attach: "أرفق ملفًا",
    dropHere: "أفلت الملفات هنا لإرفاقها",
    removeFile: () => "إزالة الملف",
    uploading: "جارٍ الرفع…",
    checking: "جارٍ فحص الملف…",
    download: "تنزيل",
    openFile: "فتح",
    unavailableImage: "الصورة غير متاحة",
    overLimit: (n) => `تجاوزت الحد بـ ${Number(n).toLocaleString("ar-EG")} حرف`,
    otherAccount: () => "هذه المحادثة تخص حسابًا آخر. سجّل الدخول بالحساب الذي وصلتك عليه الرسالة.",
    pickTitle: "اختر محادثة",
    pickBody: "اختر شخصًا من القائمة لقراءة الرسائل أو إرسالها.",
    sayHello: "ابدأ المحادثة",
    startConversation: (name) => `ابدأ محادثتك مع ${name}`,
    startHint: "اسأل سؤالًا قبل الجلسة، أو شارك رابطًا، أو بلّغه إنك هتتأخر.",
    nextSession: "الجلسة القادمة",
    lastSession: "آخر جلسة",
    yourTrainer: "مدرّبك",
    yourLearner: "متعلّم",
    placeholder: "اكتب رسالة…",
    send: "إرسال",
    sending: "جارٍ الإرسال…",
    failed: "لم تُرسل. اضغط للمحاولة مرة أخرى.",
    retry: "حاول مرة أخرى",
    copy: "نسخ الرسالة",
    copied: "تم النسخ",
    copyFailed: "تعذّر النسخ. حدّد النص بدلًا من ذلك.",
    seen: "تمت المشاهدة",
    you: "أنت",
    today: "اليوم",
    yesterday: "أمس",
    loadOlder: "عرض الرسائل الأقدم",
    about: "بخصوص",
    removeAbout: "بدون ذكر الجلسة",
    newMessageFrom: (name) => `رسالة جديدة من ${name}`,
    open: "افتح",
    inactive: "هذا الحساب لم يعد نشطًا، لذلك لا يمكنك إرسال رسائل.",
    impersonating: "أنت تتصفح كهذا الشخص. ارجع لحسابك لإرسال الرسائل.",
    charactersLeft: (n) => `متبقٍ ${n} حرف`,
    reviewNote: "الرسائل خاصة بينك وبين مدرّبك. قد يراجعها فريق Speexify للحفاظ على أمان الجميع.",
    reviewNoteTeacher: "الرسائل خاصة بينك وبين المتعلّم. قد يراجعها فريق Speexify للحفاظ على أمان الجميع.",
    loading: "جارٍ التحميل…",
    loadError: "تعذّر تحميل الرسائل.",
    message: "مراسلة",
    errors: {
      not_linked: "تقدر تراسل المدرّبين والمتعلّمين اللي عندك حجز معاهم.",
      inactive: "هذا الحساب لم يعد نشطًا.",
      impersonating: "ارجع لحسابك لإرسال الرسائل.",
      empty: "اكتب رسالة أولًا.",
      too_long: `الحد الأقصى للرسالة ${CHAT_MAX_LENGTH} حرف.`,
      invalid_message: `الحد الأقصى للرسالة ${CHAT_MAX_LENGTH} حرف.`,
      rate_limited: "أنت ترسل رسائل بسرعة كبيرة. انتظر لحظة وحاول مرة أخرى.",
      not_found: "هذه المحادثة غير متاحة.",
      file_type: "يمكنك إرسال صورة أو ملف صوتي أو مستند.",
      file_too_large: "الحد الأقصى للملف ١٠ ميجابايت.",
      file_rejected: "لم يجتز هذا الملف فحص الأمان.",
      file_scan: "تعذّر فحص الملف الآن. حاول مرة أخرى لاحقًا.",
      file_gone: "أحد الملفات لم يعد متاحًا. أرفقه مرة أخرى.",
      files_off: "لا يمكن إرسال الملفات الآن. يمكنك الكتابة.",
      uploads_busy: "يتم إرسال ملفات كثيرة الآن. حاول بعد ثوانٍ.",
      too_many_files: "الحد الأقصى ١٠ ملفات في المرة الواحدة.",
      no_file: "تعذّرت قراءة هذا الملف.",
      pick_learner: "اختر المتعلّم اللي عايز تراسله.",
      chat_disabled: "الرسائل غير متاحة حاليًا.",
      offline: "يبدو إنك غير متصل. تأكد من الاتصال وحاول مرة أخرى.",
      generic: "حدث خطأ. حاول مرة أخرى.",
    },
  },
};

export function chatCopy(locale = "en") {
  return locale === "ar" ? COPY.ar : COPY.en;
}
