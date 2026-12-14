import "@/styles/policy.scss";

// Public page explaining how to delete a Speexify account. Google Play links
// to it from the app's Data safety section, so it must work without signing in.
const COPY = {
  en: {
    title: "Delete your Speexify account",
    meta: "For the Speexify website and the Speexify app (Android and iPhone).",
    intro:
      "You can ask us to delete your Speexify account and the personal data in it at any time. Choose whichever way is easiest:",
    waysTitle: "How to ask",
    ways: [
      ["In the app:", "open the Me tab, tap “Delete my account”, then “Ask to delete my account”."],
      ["On the website:", "sign in at speexify.com, open Settings › Privacy & Data, and choose “Request account deletion”."],
      ["By email:", "write to support@speexify.com from the email address of your account and ask us to delete it."],
    ],
    whenTitle: "What happens next",
    when: "Our team deletes the account within 30 days and confirms by email. Until then you can change your mind by contacting us. Sessions left in a plan can’t be used after the account is deleted.",
    deletedTitle: "What we delete",
    deleted: [
      "Your profile: name, email, phone number, photo, time zone and language.",
      "Your sessions, homework and answers, coach feedback, level reports and messages.",
      "Your sign-ins, app notification settings and Face ID / fingerprint sign-in keys.",
    ],
    keptTitle: "What we keep, and for how long",
    kept: [
      "Payment and invoice records: 7 years, because tax and accounting law requires it. They are kept without the rest of your account.",
      "Session recordings, if a session was recorded: deleted within 90 days of the session.",
      "Anonymous totals (for example, how many sessions took place) that can’t identify you.",
    ],
    more: "Read the full privacy policy",
    moreHref: "/privacy",
    help: "Questions? Email support@speexify.com.",
  },
  ar: {
    title: "حذف حسابك",
    meta: "للموقع وللتطبيق على أندرويد وآيفون.",
    intro: "يمكنك أن تطلب منا حذف حسابك وبياناتك الشخصية في أي وقت، بالطريقة الأسهل لك:",
    waysTitle: "كيف تطلب الحذف",
    ways: [
      ["من التطبيق:", "افتح تبويب «حسابي»، واضغط «حذف حسابي»، ثم «اطلب حذف حسابي»."],
      ["من الموقع:", "سجّل الدخول إلى الموقع، وافتح الإعدادات › الخصوصية والبيانات، واختر «اطلب حذف الحساب»."],
      ["بالبريد الإلكتروني:", "راسلنا على support@speexify.com من البريد المسجّل في حسابك واطلب حذفه."],
    ],
    whenTitle: "ماذا يحدث بعد ذلك",
    when: "يحذف فريقنا الحساب خلال ٣٠ يومًا ويؤكد لك ذلك بالبريد الإلكتروني. ويمكنك العدول عن طلبك قبل ذلك بالتواصل معنا. الجلسات المتبقية في باقتك لا يمكن استخدامها بعد حذف الحساب.",
    deletedTitle: "ما الذي نحذفه",
    deleted: [
      "ملفك الشخصي: الاسم والبريد الإلكتروني ورقم الهاتف والصورة والمنطقة الزمنية واللغة.",
      "جلساتك وواجباتك وإجاباتك وملاحظات مدرّبك وتقارير مستواك ورسائلك.",
      "بيانات تسجيل دخولك وإعدادات إشعارات التطبيق ومفاتيح الدخول ببصمة الوجه أو الإصبع.",
    ],
    keptTitle: "ما الذي نحتفظ به ولأي مدة",
    kept: [
      "سجلات الدفع والفواتير: ٧ سنوات، لأن قوانين الضرائب والمحاسبة تفرض ذلك، وتُحفظ منفصلة عن بقية حسابك.",
      "تسجيلات الجلسات إن وُجدت: تُحذف خلال ٩٠ يومًا من الجلسة.",
      "أرقام إجمالية لا تدل عليك، مثل عدد الجلسات التي جرت.",
    ],
    more: "اقرأ سياسة الخصوصية كاملة",
    moreHref: "/ar/privacy",
    help: "لديك سؤال؟ راسلنا على support@speexify.com",
  },
};

export default function DeleteAccountPage({ locale = "en" } = {}) {
  const c = COPY[locale === "ar" ? "ar" : "en"];
  return (
    <main className="policy" dir={locale === "ar" ? "rtl" : "ltr"}>
      <div className="container">
        <article className="policy__card">
          <header className="policy__header">
            <h1 className="policy__title">{c.title}</h1>
            <p className="policy__meta">{c.meta}</p>
          </header>
          <div className="policy__content">
            <section className="policy__section">
              <p>{c.intro}</p>
              <h2>{c.waysTitle}</h2>
              <ul>
                {c.ways.map(([label, body]) => (
                  <li key={label}>
                    <strong>{label}</strong> {body}
                  </li>
                ))}
              </ul>
            </section>
            <section className="policy__section">
              <h2>{c.whenTitle}</h2>
              <p>{c.when}</p>
            </section>
            <section className="policy__section">
              <h2>{c.deletedTitle}</h2>
              <ul>
                {c.deleted.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            </section>
            <section className="policy__section">
              <h2>{c.keptTitle}</h2>
              <ul>
                {c.kept.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
              <p>
                <a href={c.moreHref}>{c.more}</a>
              </p>
              <p>{c.help}</p>
            </section>
          </div>
        </article>
      </div>
    </main>
  );
}
