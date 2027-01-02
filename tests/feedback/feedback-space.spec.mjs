// The learner's feedback space: every session on one line, each with its own
// page, sentences that correct themselves, and what was read remembered.
import { test, expect } from "@playwright/test";
import { buildFeedbackHarness } from "./support/buildFeedbackHarness.mjs";

const harness = buildFeedbackHarness({ entry: "tests/feedback/support/feedbackSpaceEntry.jsx" });
const daysAgo = (n) => new Date(Date.now() - n * 86_400_000).toISOString();
const report = (data) =>
  `Structured session recap\n[[SPEEXIFY_FEEDBACK_REPORT_V1]]\n${JSON.stringify({ version: 1, ...data })}\n[[/SPEEXIFY_FEEDBACK_REPORT_V1]]`;

const FEEDBACKS = [
  {
    id: 2, title: "Job interview", startAt: daysAgo(2), reviewedAt: null, teacher: { name: "Mona" },
    feedback: {
      commentsOnSession: report({
        summary: "You answered every question.",
        futureSteps: "Record a one-minute answer.",
        items: [
          { id: "a", type: "grammar", prompt: "He *said* me to wait.", response: "He *told* me to wait.", note: "Tell needs a person." },
          { id: "b", type: "vocabulary", prompt: "deadline", response: "The last day something can be finished" },
          { id: "c", type: "pronunciation", prompt: "experience", response: "/ɪkˈspɪr.i.əns/" },
        ],
      }),
    },
  },
  {
    id: 1, title: "First session", startAt: daysAgo(9), reviewedAt: daysAgo(8), teacher: { name: "Mona" },
    feedback: { messageToLearner: "Good first session.", commentsOnSession: "We talked about work.", futureSteps: "" },
  },
];

async function mount(page, { feedbacks = FEEDBACKS, pathname = "/dashboard/feedback", sessionId, fail = false } = {}) {
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.route("http://feedback.test/**", (route) =>
    route.fulfill({
      contentType: "text/html",
      body: '<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"></head><body style="margin:0"><div id="root"></div></body></html>',
    })
  );
  await page.addInitScript(
    ({ feedbacks, pathname, sessionId, fail }) => {
      window.feedbackTest = {
        role: "learner", props: {}, posts: [], toasts: [], navigations: [], session: {}, pathname, fail,
        params: sessionId ? { sessionId: String(sessionId) } : {},
        handle(method, url) {
          if (url === "/me/feedback") {
            if (this.fail) throw new Error("offline");
            return { feedbacks, total: feedbacks.length, hasMore: false };
          }
          if (url === "/me/summary") return { nextSession: null };
          return undefined;
        },
      };
    },
    { feedbacks, pathname, sessionId, fail }
  );
  await page.goto("http://feedback.test/");
  await page.addStyleTag({ content: harness.css });
  await page.addScriptTag({ content: harness.script });
  return errors;
}

const reads = (page) => page.evaluate(() => window.feedbackTest.posts.map((post) => `${post.url} ${post.body.step}`));
const primary = (page) => page.locator(".fsp-foot .fsp-cta");

test("each session links to its own feedback page", async ({ page }) => {
  const errors = await mount(page);
  const links = page.locator(".fsp-thread a");
  await expect(links).toHaveCount(2);
  await expect(links.nth(0)).toHaveAttribute("href", "/dashboard/feedback/2");
  await expect(links.nth(1)).toHaveAttribute("href", "/dashboard/feedback/1");
  await expect(page.locator(".fsp-thread .is-new")).toHaveCount(1);
  expect(errors).toEqual([]);
});

test("a session's page shows only that session, older plain feedback included", async ({ page }) => {
  await mount(page, { pathname: "/dashboard/feedback/1", sessionId: 1 });
  const article = page.locator(".fsp-article");
  await expect(article).toContainText("Good first session");
  await expect(article).toContainText("We talked about work.");
  await expect(article).not.toContainText("deadline");
  await expect(article).not.toContainText("SPEEXIFY_FEEDBACK_REPORT");
});

test("a sentence corrects itself on the page", async ({ page }) => {
  await mount(page);
  const fix = page.locator(".fsp-article .fsp-fix");
  await fix.scrollIntoViewIfNeeded();
  await expect(fix).toHaveClass(/is-done/);
  await expect(fix.locator(".fsp-said")).toContainText("He said me to wait.");
  await expect(fix.locator(".fsp-note")).toHaveText("Tell needs a person.");
});

test("playing it back fixes the sentence, reaches the end and is remembered as read", async ({ page }) => {
  const errors = await mount(page, { pathname: "/dashboard/feedback/2", sessionId: 2 });
  await page.locator(".fsp-say .fsp-cta").click();
  const story = page.getByRole("dialog");
  await expect(story).toContainText("You answered every question");
  await primary(page).click();
  await expect(story).toHaveAttribute("data-kind", "fix");
  await expect(primary(page)).toHaveText("Fix it");
  await page.waitForTimeout(800);
  await primary(page).click();
  await expect(primary(page)).toHaveText("Next");
  await expect(story).toContainText("Now say");
  for (const kind of ["words", "sounds", "end"]) {
    await page.waitForTimeout(900);
    await primary(page).click();
    await expect(story).toHaveAttribute("data-kind", kind);
  }
  await expect(story).toContainText("Record a one-minute answer");
  expect(await reads(page)).toEqual(["/sessions/2/lesson-progress reviewed"]);
  await page.waitForTimeout(900);
  await primary(page).click();
  await expect(story).toHaveCount(0);
  await expect(page.locator(".fsp-thread .is-new")).toHaveCount(0);
  await expect(page.locator(".fsp-fly")).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("the keyboard moves through the story and Escape closes it", async ({ page }) => {
  await mount(page);
  await page.locator(".fsp-say .fsp-cta").click();
  const story = page.getByRole("dialog");
  await page.keyboard.press("ArrowRight");
  await expect(story).toHaveAttribute("data-kind", "fix");
  await page.waitForTimeout(800);
  await page.keyboard.press("ArrowLeft");
  await expect(story).toHaveAttribute("data-kind", "message");
  await page.keyboard.press("Escape");
  await expect(story).toHaveCount(0);
});

test("Fixes hides the answers until the learner tries", async ({ page }) => {
  await mount(page);
  await page.getByRole("button", { name: /^Fixes/ }).click();
  const fix = page.locator(".fsp-shelf .fsp-fix");
  await expect(fix).not.toHaveClass(/is-done/);
  await fix.locator("button.fsp-line").click();
  await expect(fix).toHaveClass(/is-done/);
  await page.getByRole("button", { name: "Show all fixes" }).click();
  await expect(page.getByRole("button", { name: "Hide the fixes" })).toBeVisible();
});

test("Arabic pages keep the learner's English and the links in Arabic", async ({ page }) => {
  await mount(page, { pathname: "/ar/dashboard/feedback" });
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("الملاحظات");
  await expect(page.locator(".fsp-thread a").first()).toHaveAttribute("href", "/ar/dashboard/feedback/2");
  await expect(page.locator(".fsp-article")).toContainText("deadline");
});

test("no feedback, none for this session, and a failed load each say so", async ({ page }) => {
  await mount(page, { feedbacks: [] });
  await expect(page.locator(".fsp-empty")).toContainText("Your feedback will live here");
  await mount(page, { pathname: "/dashboard/feedback/77", sessionId: 77 });
  await expect(page.locator(".fsp-empty")).toContainText("No feedback for this session yet");
  await mount(page, { fail: true });
  await expect(page.getByRole("alert")).toContainText("We couldn’t load your feedback.");
  await page.evaluate(() => (window.feedbackTest.fail = false));
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.locator(".fsp-thread a")).toHaveCount(2);
});

for (const pathname of ["/dashboard/feedback", "/dashboard/feedback/2"]) {
  test(`${pathname} fits a phone screen`, async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    await mount(page, { pathname, sessionId: pathname.endsWith("2") ? 2 : undefined });
    await expect(page.locator(pathname.endsWith("2") ? ".fsp-article" : ".fsp-hero")).toBeVisible();
    await expect(page.locator(pathname.endsWith("2") ? ".fsp-thread" : ".fsp-article")).toBeHidden();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  });
}
