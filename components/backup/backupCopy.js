// Plan B words shared by the dashboard, the lesson page and the classroom.
// Arabic says «الرابط البديل», never "Google Meet", and holds no Latin letters.
const BACKUP_COPY = {
  en: {
    move: "Continue on Google Meet",
    moving: "Opening Google Meet…",
    askCoach: "Tell my coach",
    asking: "Telling your coach…",
    open: "Open Google Meet",
    join: "Join on Google Meet",
    movedCoach: "The lesson is on Google Meet now, and your learner has been told.",
    movedLearner: "Your coach knows you're on Google Meet and will join you there.",
    requested: "We've told your coach. If they move the lesson, the join button shows up here.",
    blocked: "Your browser blocked the new tab. Use the button below.",
    noLink: "Paste your Google Meet link once. We'll keep it for next time.",
    linkLabel: "Your Google Meet link",
    linkPlaceholder: "meet.google.com/abc-defg-hij",
    linkHow: "On meet.google.com choose New meeting, then Create a meeting for later, and copy the link.",
    save: "Save link",
    saving: "Saving…",
    saved: "Saved. You're ready if a classroom ever has a problem.",
    failed: "Couldn't move the lesson. Try again.",
    saveFailed: "Couldn't save the link. Try again.",
    badLink: "That isn't a Google Meet link. It looks like meet.google.com/abc-defg-hij.",
    dismiss: "Not now",
    reminderTitle: "Add your backup link",
    reminderBody: "If a classroom stops working, one tap moves the lesson to your Google Meet. It needs your link first.",
    classroomTrouble: "Classroom not working?",
    // Lessons planned on Google Meet from the start.
    materials: "Open lesson materials",
    plannedJoin: "Join on Google Meet",
    iphoneTip: "Doesn't open? On an iPhone, use Safari.",
    copyLink: "Copy the link",
    linkCopied: "Copied. Paste it in Safari.",
    learnerLink: "Copy the learner's link",
    learnerLinkNote: "Send it by WhatsApp if they need it. We record when they open it.",
    learnerLinkCopied: "Copied. Send it to your learner.",
  },
  ar: {
    move: "المتابعة على الرابط البديل",
    moving: "جارٍ فتح الرابط البديل…",
    askCoach: "إبلاغ مدرّبي",
    asking: "جارٍ إبلاغ مدرّبك…",
    open: "فتح الرابط البديل",
    join: "ادخل إلى الرابط البديل",
    movedCoach: "انتقلت الجلسة إلى الرابط البديل، وأُبلغ المتعلّم.",
    movedLearner: "أبلغنا مدرّبك أنك على الرابط البديل، وسينضم إليك هناك.",
    requested: "أبلغنا مدرّبك. إذا نقل الجلسة، سيظهر زر الدخول هنا.",
    blocked: "منع المتصفح فتح علامة تبويب جديدة. استخدم الزر التالي.",
    noLink: "الصق رابط اجتماعك مرة واحدة، وسنحفظه للمرات القادمة.",
    linkLabel: "رابط اجتماعك",
    linkPlaceholder: "meet.google.com/abc-defg-hij",
    linkHow: "من موقع الاجتماعات اختر «اجتماع جديد» ثم «إنشاء اجتماع لاحقًا»، وانسخ الرابط.",
    save: "حفظ الرابط",
    saving: "جارٍ الحفظ…",
    saved: "تم الحفظ. أنت جاهز إذا حدثت مشكلة في أي جلسة.",
    failed: "تعذّر نقل الجلسة. حاول مرة أخرى.",
    saveFailed: "تعذّر حفظ الرابط. حاول مرة أخرى.",
    badLink: "هذا ليس رابط اجتماع صحيحًا. انسخه كاملًا والصقه هنا.",
    dismiss: "ليس الآن",
    reminderTitle: "أضف رابطك البديل",
    reminderBody: "إذا تعطّلت صفحة الجلسة، تنقلها ضغطة واحدة إلى رابطك البديل. نحتاج رابطك أولًا.",
    classroomTrouble: "صفحة الجلسة لا تعمل؟",
    materials: "افتح مواد الجلسة",
    // Nothing went wrong here, so this is the lesson itself, not "the other link".
    plannedJoin: "ادخل إلى الجلسة",
    iphoneTip: "لم يفتح الرابط؟ افتحه في متصفح هاتفك الأساسي.",
    copyLink: "انسخ الرابط",
    linkCopied: "تم النسخ. الصقه في المتصفح الأساسي.",
    learnerLink: "انسخ رابط المتعلّم",
    learnerLinkNote: "أرسله إلى المتعلّم في رسالة إذا احتاج إليه، وسنسجّل وقت فتحه.",
    learnerLinkCopied: "تم النسخ. أرسله إلى المتعلّم.",
  },
};

export function backupCopy(locale) {
  return BACKUP_COPY[locale] || BACKUP_COPY.en;
}

const MEET_URL = /^https:\/\/meet\.google\.com\/[a-z]{3}-[a-z]{4}-[a-z]{3}$/;

/** The link if it really is a Google Meet meeting, or "". */
export function safeMeetUrl(url) {
  return typeof url === "string" && MEET_URL.test(url) ? url : "";
}
