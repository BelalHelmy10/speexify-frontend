// The last words of each public page, spoken by the dot. Pages that are a task
// of their own (sign in, booking, legal text) and the app itself have none.
// `to` and `also` are [route, suffix, footer text key]; `short` pins for less long.
const CLOSINGS = {
  "/": { id: "home" },
  "/individual-training": { id: "individual" },
  "/corporate-training": {
    id: "corporate",
    to: ["/corporate-training", "#rfp", "closingPlan"],
    also: ["/contact", "", "closingTalk"],
  },
  "/kids": { id: "kids", also: ["/contact", "", "closingTalk"] },
  "/packages": { id: "packages", also: ["/programs", "", "closingPrograms"] },
  "/programs": { id: "programs" },
  "/about": { id: "about" },
  "/why-speexify": { id: "why" },
  "/member-stories": { id: "stories" },
  "/careers": {
    id: "careers",
    to: ["/contact", "", "closingWrite"],
    also: ["/about", "", "closingAbout"],
  },
};
const SHORT = new Set([
  "/blog",
  "/guides",
  "/help-center",
  "/business-english-training-companies",
  "/corporate-english-training-egypt",
  "/english-presentation-coaching",
  "/english-speaking-coach-egypt",
  "/online-english-conversation-practice",
]);

export function closingFor(path) {
  if (CLOSINGS[path]) return CLOSINGS[path];
  if (path.startsWith("/member-stories/")) return { id: "stories", short: true };
  if (SHORT.has(path)) return { id: "short", short: true };
  return null;
}
