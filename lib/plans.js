// frontend/lib/plans.js
// Editorial package content. Prices, regional offers and numeric IDs come from the backend.
// English text here is the canonical fallback / backend identifier.
// Localized display strings live in locales/{en,ar}/packages.json under
// `plan_{id}_title`, `plan_{id}_desc`, `plan_{id}_features` (semicolon-separated).

export const oneOnOnePlans = [
  {
    id: "1on1-4",
    title: "Starter",
    description: "About 2 weeks at 2 sessions a week",
    durationMin: 60,
    sessionsPerPack: 4,
    priceType: "BUNDLE",
    featuresRaw:
      "A coach matched to your level and goals;A plan for your next step;Live speaking practice at your level;Feedback on what to improve next;Support throughout your pack",
    isPopular: false,
  },
  {
    id: "1on1-12",
    title: "Professional",
    description: "About 6 weeks at 2 sessions a week",
    durationMin: 60,
    sessionsPerPack: 12,
    priceType: "BUNDLE",
    featuresRaw:
      "A coach matched to your level and goals;A plan for your next step;Live speaking practice at your level;Feedback on what to improve next;Support throughout your pack",
    isPopular: false,
  },
  {
    id: "1on1-24",
    title: "Intensive",
    description: "About 12 weeks at 2 sessions a week",
    durationMin: 60,
    sessionsPerPack: 24,
    priceType: "BUNDLE",
    featuresRaw:
      "A coach matched to your level and goals;A plan for your next step;Live speaking practice at your level;Feedback on what to improve next;Support throughout your pack",
    isPopular: true,
  },
  {
    id: "1on1-48",
    title: "Master",
    description: "About 24 weeks at 2 sessions a week",
    durationMin: 60,
    sessionsPerPack: 48,
    priceType: "BUNDLE",
    featuresRaw:
      "A coach matched to your level and goals;A plan for your next step;Live speaking practice at your level;Feedback on what to improve next;Support throughout your pack",
    isPopular: false,
  },
];

export const groupPlans = [
  {
    id: "group-4",
    title: "Group Starter",
    description: "About 2 weeks at 2 sessions a week",
    durationMin: 90,
    sessionsPerPack: 4,
    priceType: "BUNDLE",
    featuresRaw:
      "2–5 learners in total, at a similar level;A coach who guides your next steps;Live speaking practice at your level;Feedback on what to improve next;Support throughout your pack",
    isPopular: false,
  },
  {
    id: "group-12",
    title: "Group Professional",
    description: "About 6 weeks at 2 sessions a week",
    durationMin: 90,
    sessionsPerPack: 12,
    priceType: "BUNDLE",
    featuresRaw:
      "2–5 learners in total, at a similar level;A coach who guides your next steps;Live speaking practice at your level;Feedback on what to improve next;Support throughout your pack",
    isPopular: true,
  },
  {
    id: "group-24",
    title: "Group Intensive",
    description: "About 12 weeks at 2 sessions a week",
    durationMin: 90,
    sessionsPerPack: 24,
    priceType: "BUNDLE",
    featuresRaw:
      "2–5 learners in total, at a similar level;A coach who guides your next steps;Live speaking practice at your level;Feedback on what to improve next;Support throughout your pack",
    isPopular: false,
  },
  {
    id: "group-48",
    title: "Group Master",
    description: "About 24 weeks at 2 sessions a week",
    durationMin: 90,
    sessionsPerPack: 48,
    priceType: "BUNDLE",
    featuresRaw:
      "2–5 learners in total, at a similar level;A coach who guides your next steps;Live speaking practice at your level;Feedback on what to improve next;Support throughout your pack",
    isPopular: false,
  },
];

export const corporatePlans = [
  {
    id: "corp-pilot",
    title: "Pilot",
    description: "A small cohort. Before-and-after measures. A clear answer before you commit further.",
    priceType: "CUSTOM",
    startingAtUSD: null,
    featuresRaw:
      "5–15 members;1:1 and group practice, mixed;Needs assessment before kickoff;8–12 week program;Kickoff workshop with leadership;Impact report at the end;Briefings for line managers",
    isPopular: false,
  },
  {
    id: "corp-team",
    title: "Team Program",
    description: "The full practice ground for a growing team. 1:1, group, workshops, and reporting your leadership can act on.",
    priceType: "CUSTOM",
    startingAtUSD: null,
    featuresRaw:
      "15–50 members;Mix of 1:1, group, and workshops;A practice plan built per role;Quarterly assessments;A program manager you'll know by name;Monthly reporting your leadership will read;Invoicing and PO handled;SSO needs reviewed before launch",
    isPopular: true,
  },
  {
    id: "corp-enterprise",
    title: "Enterprise",
    description: "Full rollout, executive reporting, and a Success Manager you'll know by name. We review your security and privacy needs before launch.",
    priceType: "CUSTOM",
    startingAtUSD: null,
    featuresRaw:
      "50+ members;Rollout across locations;A dedicated Success Manager;Executive-level reporting;Integration needs reviewed before launch;Security and privacy needs reviewed before launch;Tailored reporting;Quarterly business reviews;Priority support;ROI analysis",
    isPopular: false,
  },
  {
    id: "global-enterprise",
    title: "Global Enterprise",
    description:
      "Speexify across your regions, with a Success Director and executive reporting. We review your integration needs before launch.",
    priceType: "CUSTOM",
    startingAtUSD: null,
    featuresRaw:
      "100+ members;Deployment across regions;Support languages and hours agreed in your plan;A dedicated Success Director;Advanced analytics;HRIS, LMS and SSO needs reviewed before launch;Data protection needs reviewed before launch;ROI and performance benchmarking;Annual partnership review;Tailored workshops for executives",
    isPopular: false,
  },
];
