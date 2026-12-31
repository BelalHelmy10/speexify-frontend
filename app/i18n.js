// app/i18n.js
import enHome from "@/locales/en/home.json";
import arHome from "@/locales/ar/home.json";

import enKids from "@/locales/en/kids.json";
import arKids from "@/locales/ar/kids.json";

import enNav from "@/locales/en/nav.json";
import arNav from "@/locales/ar/nav.json";

import enAbout from "@/locales/en/about.json";
import arAbout from "@/locales/ar/about.json";

import enPackages from "@/locales/en/packages.json";
import arPackages from "@/locales/ar/packages.json";

import enPrograms from "@/locales/en/programs.json";
import arPrograms from "@/locales/ar/programs.json";

import enContact from "@/locales/en/contact.json";
import arContact from "@/locales/ar/contact.json";

import enCorporate from "@/locales/en/corporate.json";
import arCorporate from "@/locales/ar/corporate.json";

import enIndividual from "@/locales/en/individual.json";
import arIndividual from "@/locales/ar/individual.json";

import enRegister from "@/locales/en/register.json";
import arRegister from "@/locales/ar/register.json";

import enLogin from "@/locales/en/login.json";
import arLogin from "@/locales/ar/login.json";

import enForgotPassword from "@/locales/en/forgot-password.json";
import arForgotPassword from "@/locales/ar/forgot-password.json";

import enCareers from "@/locales/en/careers.json";
import arCareers from "@/locales/ar/careers.json";

import enDashboard from "@/locales/en/dashboard.json";
import arDashboard from "@/locales/ar/dashboard.json";

import enCalendar from "@/locales/en/calendar.json";
import arCalendar from "@/locales/ar/calendar.json";

import enProgress from "@/locales/en/progress.json";
import arProgress from "@/locales/ar/progress.json";

import enSession from "@/locales/en/session.json";
import arSession from "@/locales/ar/session.json";

import enSettings from "@/locales/en/settings.json";
import arSettings from "@/locales/ar/settings.json";

import enOnboarding from "@/locales/en/onboarding.json";
import arOnboarding from "@/locales/ar/onboarding.json";

/* 🔹 NEW */
import enResources from "@/locales/en/resources.json";
import arResources from "@/locales/ar/resources.json";

import enFooter from "@/locales/en/footer.json";
import arFooter from "@/locales/ar/footer.json";

import enCheckout from "@/locales/en/checkout.json";
import arCheckout from "@/locales/ar/checkout.json";

import enTerms from "@/locales/en/terms.json";
import arTerms from "@/locales/ar/terms.json";

import enPrivacy from "@/locales/en/privacy.json";
import arPrivacy from "@/locales/ar/privacy.json";

import enRefundPolicy from "@/locales/en/refund-policy.json";
import arRefundPolicy from "@/locales/ar/refund-policy.json";

import enWhySpeexify from "@/locales/en/why-speexify.json";
import arWhySpeexify from "@/locales/ar/why-speexify.json";
import enPayment from "@/locales/en/payment.json";
import arPayment from "@/locales/ar/payment.json";

import enFeedback from "@/locales/en/feedback.json";
import arFeedback from "@/locales/ar/feedback.json";

import enClassroom from "@/locales/en/classroom.json";
import arClassroom from "@/locales/ar/classroom.json";
import enEarnings from "@/locales/en/earnings.json";
import arEarnings from "@/locales/ar/earnings.json";

import enMemberStories from "@/locales/en/member-stories.json";
import arMemberStories from "@/locales/ar/member-stories.json";
import enAdmin from "@/locales/en/admin.json";
import arAdmin from "@/locales/ar/admin.json";

const dictionaries = {
  en: {
    home: enHome,
    kids: enKids,
    nav: enNav,
    about: enAbout,
    packages: enPackages,
    programs: enPrograms,
    contact: enContact,
    corporate: enCorporate,
    individual: enIndividual,
    register: enRegister,
    login: enLogin,
    forgotPassword: enForgotPassword,
    careers: enCareers,
    dashboard: enDashboard,
    calendar: enCalendar,
    progress: enProgress,
    session: enSession,
    settings: enSettings,
    onboarding: enOnboarding,
    resources: enResources,
    footer: enFooter,
    checkout: enCheckout,
    terms: enTerms,
    privacy: enPrivacy,
    refundPolicy: enRefundPolicy,
    "why-speexify": enWhySpeexify,
    payment: enPayment,
    "payment-result": enPayment,
    feedback: enFeedback,
    classroom: enClassroom,
    earnings: enEarnings,
    "member-stories": enMemberStories,
    admin: enAdmin,
  },
  ar: {
    home: arHome,
    kids: arKids,
    nav: arNav,
    about: arAbout,
    packages: arPackages,
    programs: arPrograms,
    contact: arContact,
    corporate: arCorporate,
    individual: arIndividual,
    register: arRegister,
    login: arLogin,
    forgotPassword: arForgotPassword,
    careers: arCareers,
    dashboard: arDashboard,
    calendar: arCalendar,
    progress: arProgress,
    session: arSession,
    settings: arSettings,
    onboarding: arOnboarding,
    resources: arResources,
    footer: arFooter,
    checkout: arCheckout,
    terms: arTerms,
    privacy: arPrivacy,
    refundPolicy: arRefundPolicy,
    "why-speexify": arWhySpeexify,
    payment: arPayment,
    "payment-result": arPayment,
    feedback: arFeedback,
    classroom: arClassroom,
    earnings: arEarnings,
    "member-stories": arMemberStories,
    admin: arAdmin,
  },
};

export function getDictionary(locale = "en", section) {
  const lang = locale === "ar" ? dictionaries.ar : dictionaries.en;
  return lang[section] || {};
}

// Safe placeholder replacement
export function t(dict, key, vars) {
  let value =
    dict && Object.prototype.hasOwnProperty.call(dict, key)
      ? dict[key]
      : `__${key}__`;

  if (vars && typeof value === "string") {
    Object.entries(vars).forEach(([k, v]) => {
      const token = `{${k}}`;
      value = value.split(token).join(String(v));
    });
  }

  return value;
}
