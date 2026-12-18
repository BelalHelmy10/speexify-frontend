export const APP_ROUTES = Object.freeze({
  home: "/",
  individualTraining: "/individual-training",
  corporateTraining: "/corporate-training",
  kidsTraining: "/kids",
  packages: "/packages",
  programs: "/programs",
  whySpeexify: "/why-speexify",
  assessment: "/assessment",
  memberStories: "/member-stories",
  businessEnglish: "/business-english-training-companies",
  presentationCoaching: "/english-presentation-coaching",
  conversationPractice: "/online-english-conversation-practice",
  corporateEnglishEgypt: "/corporate-english-training-egypt",
  about: "/about",
  contact: "/contact",
  careers: "/careers",
  blog: "/blog",
  guides: "/guides",
  helpCenter: "/help-center",
  privacy: "/privacy",
  terms: "/terms",
  refundPolicy: "/refund-policy",
  login: "/login",
  register: "/register",
  forgotPassword: "/forgot-password",
  dashboard: "/dashboard",
  settings: "/settings",
  completeProfile: "/complete-profile",
  onboarding: "/onboarding",
  // The old free session request form. No longer linked from the site, but kept live.
  starterSession: "/book-free-session",
  trialBooking: "/trial-booking",
  checkout: "/checkout",
});

export function getLocalePrefix(locale) {
  return locale === "ar" ? "/ar" : "";
}

export function localizePath(path, locale = "en") {
  if (!path || path === APP_ROUTES.home) {
    return locale === "ar" ? "/ar" : APP_ROUTES.home;
  }

  if (/^(https?:|mailto:|tel:|#)/.test(path)) {
    return path;
  }

  if (locale !== "ar") {
    return path === "/ar" ? APP_ROUTES.home : path;
  }

  if (path.startsWith("/ar")) {
    return path;
  }

  return `/ar${path.startsWith("/") ? path : `/${path}`}`;
}

export function routeHref(path, locale = "en", suffix = "") {
  return `${localizePath(path, locale)}${suffix}`;
}

// The primary public conversion path for individual learners: pick a time for
// the free session, which also creates the learner's account. Level assessment
// happens live with a coach before the learner chooses a package. A plan chosen
// beforehand is not needed there, so `planId` is accepted and ignored.
// eslint-disable-next-line no-unused-vars
export function getPrimaryConversionHref(locale = "en", { planId = "" } = {}) {
  return routeHref(APP_ROUTES.trialBooking, locale);
}

// Kept for audience-specific copy such as the kids programme.
export function getStarterSessionHref(locale = "en") {
  return getPrimaryConversionHref(locale);
}
