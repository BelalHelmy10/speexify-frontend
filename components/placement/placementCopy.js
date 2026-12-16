// Wording for the placement report sheet and the pages around it.
// The report itself is shown in the language the learner picks, which can
// differ from the site language, so its labels live here per language.

export const BANDS = ["A0", "A1.1", "A1.2", "A2.1", "A2.2", "B1.1", "B1.2", "B2.1", "B2.2", "C1.1", "C1.2", "C2.1", "C2.2"];
export const SKILLS = ["speaking", "listening", "reading", "writing", "grammar"];
export const CEFR_ROWS = ["A0", "A1", "A2", "B1", "B2", "C1", "C2"];

export const SHEET_COPY = {
  en: {
    dir: "ltr",
    tagline: "English coaching for work and life",
    title: "PLACEMENT REPORT",
    number: "No.",
    kicker: "YOUR ENGLISH LEVEL",
    levelOf: (n, total) => `LEVEL ${n} OF ${total}`,
    stageIn: (cefr) => `YOUR STAGE IN ${cefr}`,
    here: "you are here",
    next: "next",
    nextStop: "Next stop:",
    topLevel: "Top level reached",
    skills: "Your skills",
    overall: "Overall level:",
    skillNames: {
      speaking: "Speaking",
      listening: "Listening",
      reading: "Reading",
      writing: "Writing",
      grammar: "Grammar & vocabulary",
    },
    canDo: "What you can do now",
    strengths: "Your strengths",
    focus: "Focus next",
    path: "Your learning path",
    start: "START",
    practise: "PRACTISE",
    goal: "GOAL",
    coach: "Coach:",
    footer:
      "Speexify levels run from A0 to C2.2, with two stages in each level of the Common European Framework of Reference (CEFR). This report is based on your Speexify placement test and a coach's review.",
    dateLocale: "en-GB",
  },
  ar: {
    dir: "rtl",
    tagline: "تدريب على الإنجليزية للعمل والحياة",
    title: "تقرير تحديد المستوى",
    number: "رقم",
    kicker: "مستواك في اللغة الإنجليزية",
    levelOf: (n, total) => `المستوى ${n} من ${total}`,
    stageIn: (cefr) => `مرحلتك داخل المستوى ${cefr}`,
    here: "أنت هنا",
    next: "التالية",
    nextStop: "المحطة التالية:",
    topLevel: "وصلت إلى أعلى مستوى",
    skills: "مهاراتك",
    overall: "المستوى العام:",
    skillNames: {
      speaking: "التحدث",
      listening: "الاستماع",
      reading: "القراءة",
      writing: "الكتابة",
      grammar: "القواعد والمفردات",
    },
    canDo: "ما يمكنك فعله الآن",
    strengths: "نقاط قوتك",
    focus: "ما سنركز عليه",
    path: "خطتك للتعلّم",
    start: "البداية",
    practise: "التمرين",
    goal: "الهدف",
    coach: "المدرّب:",
    footer:
      "تتبع مستوياتنا الإطار الأوروبي المرجعي المشترك للغات، وكل مستوى فيه مرحلتان. يعتمد هذا التقرير على اختبار تحديد المستوى ومراجعة مدرّبك.",
    dateLocale: "ar-EG-u-nu-latn",
  },
};

export const PAGE_COPY = {
  en: {
    title: "Your placement report",
    subtitle: "Your level, your skills and your learning path, from your coach.",
    language: "Report language",
    download: "Download PDF",
    downloadHint: "In the print window, choose “Save as PDF”.",
    loading: "Loading your report…",
    loadError: "We couldn't load your report. Please try again.",
    emptyTitle: "Your report isn't ready yet",
    reportNotification: "You’ll get a notification when your report is ready.",
    emptyBody: "After your placement test, your coach reviews your answers and publishes your report here. You'll get a notification when it's ready.",
    reviewTitle: "Your test is being reviewed",
    reviewBody: "We have your placement test, so there's nothing else to do. Your report will appear here, and you'll get a notification when it's ready.",
    preparingTitle: "Your report is being prepared",
    preparingBody: "Your placement test has been reviewed. Your report will appear here, and you'll get a notification when it's ready.",
    tryAgain: "Try again",
    emptyCta: "Take the placement test",
    back: "Back to dashboard",
    dashboardLink: "Your placement report",
  },
  ar: {
    title: "تقرير تحديد مستواك",
    subtitle: "مستواك ومهاراتك وخطتك للتعلّم، من مدرّبك.",
    language: "لغة التقرير",
    download: "تحميل PDF",
    downloadHint: "في نافذة الطباعة، يُرجى اختيار «حفظ بتنسيق PDF».",
    loading: "جارٍ تحميل تقريرك…",
    loadError: "تعذّر تحميل تقريرك. يُرجى المحاولة مرة أخرى.",
    reviewTitle: "اختبارك قيد المراجعة",
    reviewBody: "وصلنا اختبار تحديد المستوى، ولا توجد خطوات أخرى مطلوبة. سيظهر تقريرك هنا، وسيصلك إشعار عندما يصبح جاهزًا.",
    preparingTitle: "تقريرك قيد الإعداد",
    preparingBody: "تمت مراجعة اختبار تحديد المستوى. سيظهر تقريرك هنا، وسيصلك إشعار عندما يصبح جاهزًا.",
    tryAgain: "إعادة المحاولة",
    emptyTitle: "تقريرك ليس جاهزًا بعد",
    reportNotification: "سيصلك إشعار عندما يصبح تقريرك جاهزًا.",
    emptyBody: "بعد اختبار تحديد المستوى، يراجع مدرّبك إجاباتك وينشر تقريرك هنا. سيصلك إشعار عندما يصبح جاهزًا.",
    emptyCta: "بدء اختبار تحديد المستوى",
    back: "العودة إلى لوحة التحكم",
    dashboardLink: "تقرير تحديد مستواك",
  },
};

export function bandParts(band) {
  const [cefr, stage] = String(band || "").split(".");
  return { cefr, stage: stage || null };
}

/** Bar height in px on a 7-row chart (A0 … C2), 28px a row; .1 = half a row, .2 = a full row. */
export function bandHeight(band, rowHeight = 28) {
  const { cefr, stage } = bandParts(band);
  const row = CEFR_ROWS.indexOf(cefr);
  if (row < 0) return 0;
  if (!stage) return rowHeight * 0.7;
  return row * rowHeight + (stage === "2" ? rowHeight : rowHeight / 2);
}

export function formatReportDate(value, lang) {
  if (!value) return "";
  try {
    return new Intl.DateTimeFormat(SHEET_COPY[lang].dateLocale, { day: "numeric", month: "long", year: "numeric" }).format(new Date(value));
  } catch {
    return "";
  }
}
