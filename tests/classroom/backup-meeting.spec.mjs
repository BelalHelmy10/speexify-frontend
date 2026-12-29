// Plan B: when the classroom has a problem the lesson goes on in Google Meet.
// One tap for the coach, a button for a learner whose call stays down, the
// call always hung up first, and nothing covered on a phone.
import { test, expect } from "@playwright/test";
import { buildClassroomHarness } from "./support/buildClassroomHarness.mjs";

const MEET = "https://meet.google.com/abc-defg-hij";
const classroom = buildClassroomHarness({ realPrep: true });
const pages = buildClassroomHarness({ entry: "scripts/fixtures/backupMeetingHarness.jsx" });

async function open(page, harness, { role = "learner", locale = "en", size, backup, session } = {}) {
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  if (size) await page.setViewportSize(size);
  await page.route("https://example.com/**", (route) => route.fulfill({ status: 404, body: "" }));
  await page.route("http://classroom.test/**", (route) => route.fulfill({
    contentType: "text/html",
    body: '<!doctype html><html class="classroom-active"><head><meta name="viewport" content="width=device-width,initial-scale=1"></head><body class="classroom-active"><div id="root"></div></body></html>',
  }));
  await page.clock.install();
  await page.goto(`http://classroom.test/?role=${role}&locale=${locale}`);
  await page.evaluate(([state, extra]) => {
    window.testSessionExtra = extra;
    // New tabs are recorded instead of opened.
    window.tabs = [];
    window.open = () => {
      if (window.testBlockTabs) return null;
      const tab = { closed: false, location: { href: "" }, close() { this.closed = true; } };
      window.tabs.push(tab);
      return tab;
    };
    window.testBackupMeeting = state;
  }, [backup || { active: false, canMove: true }, session]);
  await page.addStyleTag({ content: harness.css });
  await page.addScriptTag({ content: harness.script });
  return errors;
}

async function openClassroom(page, options = {}) {
  const errors = await open(page, classroom, options);
  await expect(page.locator("iframe")).toHaveCount(1);
  await page.evaluate(() => {
    window.callCommands = [];
    window.calls.at(-1).executeCommand = (...args) => window.callCommands.push(args[0]);
  });
  return errors;
}

const join = (page) => page.evaluate(() => window.calls.at(-1).emit("videoConferenceJoined", { id: "local" }));
const hungUp = (page) => page.evaluate(() => window.callCommands.includes("hangup") || window.calls.every((call) => call.disposed));
const offer = (page) => page.locator(".cr-backup-strip--offer");

/** The server's answer to a tap; the state is what the page reads afterwards. */
const answer = (page, data) => page.evaluate((reply) => {
  window.testBackupReply = () => { window.testBackupMeeting = reply; return { data: reply }; };
}, data);

test("a learner whose call stays down for a minute moves the lesson with one tap", async ({ page }) => {
  const errors = await openClassroom(page);
  await answer(page, { active: true, url: MEET, startedBy: "learner", teacherName: "Mona Adel" });
  await page.clock.runFor(50_000);
  await expect(offer(page)).toHaveCount(0);
  await page.clock.runFor(12_000);
  await expect(offer(page)).toContainText("Still can't connect?");
  await offer(page).getByRole("button", { name: "Continue on Google Meet" }).click();
  await expect.poll(() => page.evaluate(() => window.tabs.map((tab) => tab.location.href))).toEqual([MEET]);
  await expect.poll(() => hungUp(page)).toBe(true);
  const card = page.locator(".cr-backup-banner__card");
  await expect(card).toContainText("We've told Mona Adel. They'll join you there.");
  await expect(card.getByRole("link", { name: "Join on Google Meet" })).toHaveAttribute("href", MEET);
  await expect(offer(page)).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("a learner waiting alone in a working call isn't told that something is wrong", async ({ page }) => {
  await openClassroom(page);
  await page.clock.runFor(20_000);
  await join(page);
  await page.clock.runFor(120_000);
  await expect(offer(page)).toHaveCount(0);
});

test("a short drop starts the minute again, and a long one brings the button", async ({ page }) => {
  await openClassroom(page);
  await join(page);
  await page.clock.runFor(5_000);
  const emit = (name, data) => page.evaluate(([event, payload]) => window.calls.at(-1).emit(event, payload), [name, data]);
  await emit("videoConferenceLeft");
  await page.clock.runFor(400);
  await emit("videoConferenceJoined", { id: "local" });
  await page.clock.runFor(70_000);
  await expect(offer(page)).toHaveCount(0);
  await emit("errorOccurred", { error: { name: "conference.max_users", type: "CONFERENCE", isFatal: false } });
  await emit("videoConferenceLeft");
  await page.clock.runFor(50_000);
  await expect(offer(page)).toHaveCount(0);
  await page.clock.runFor(12_000);
  await expect(offer(page)).toBeVisible();
});

test("in a group the learner's tap tells the coach and opens nothing", async ({ page }) => {
  await openClassroom(page, { backup: { active: false, canMove: false } });
  await answer(page, { active: false, canMove: false, requested: true });
  await page.clock.runFor(62_000);
  await offer(page).getByRole("button", { name: "Tell my coach" }).click();
  await expect(page.locator(".cr-backup-strip")).toContainText("We've told your coach.");
  expect(await page.evaluate(() => window.tabs.length)).toBe(0);
  expect(await hungUp(page)).toBe(false);
});

test("a call open on another device is left alone", async ({ page }) => {
  await openClassroom(page);
  await join(page);
  await page.evaluate(() => {
    const call = window.calls.at(-1);
    call.emit("participantKickedOut", { kicked: { id: "local", local: true }, kicker: { id: "x" } });
    call.emit("videoConferenceLeft");
  });
  await expect(page.getByRole("button", { name: "Join from here" })).toBeVisible();
  await page.clock.runFor(70_000);
  await expect(offer(page)).toHaveCount(0);
});

test("coach: one tap while the call is down, and the reason is asked afterwards", async ({ page }) => {
  const errors = await openClassroom(page, { role: "teacher", size: { width: 1280, height: 800 }, backup: { active: false, teacherLink: MEET } });
  await answer(page, { active: true, url: MEET, startedBy: "coach", teacherLink: MEET, message: "Join here", notified: { learners: 1, whatsapp: 0 } });
  await page.clock.runFor(1_000);
  await page.getByRole("button", { name: "Classroom not working? Continue on Google Meet" }).click();
  await expect.poll(() => page.evaluate(() => window.tabs.map((tab) => tab.location.href))).toEqual([MEET]);
  await expect.poll(() => hungUp(page)).toBe(true);
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("Your learner was told");
  await dialog.getByRole("radio", { name: "Slow internet" }).click();
  await expect(dialog).toContainText("Saved, thank you.");
  expect(await page.evaluate(() => window.backupPatches.map((body) => body.reason))).toEqual(["slow_internet"]);
  expect(await page.evaluate(() => window.testState.messages.filter((m) => m.type === "BACKUP_MEETING").length)).toBe(1);
  expect(errors).toEqual([]);
});

test("coach: a running call asks once more, so a slip doesn't move the lesson", async ({ page }) => {
  await openClassroom(page, { role: "teacher", size: { width: 1280, height: 800 }, backup: { active: false, teacherLink: MEET } });
  await join(page);
  await page.clock.runFor(1_000);
  await page.getByRole("button", { name: "Classroom not working? Continue on Google Meet" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("Move this lesson to Google Meet?");
  expect(await page.evaluate(() => window.backupPosts)).toBeUndefined();
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(dialog).toHaveCount(0);
});

test("coach: with no saved link the dialog takes one, and says when it isn't a meeting", async ({ page }) => {
  await openClassroom(page, { role: "teacher", size: { width: 1280, height: 800 }, backup: { active: false, teacherLink: null } });
  await page.clock.runFor(1_000);
  await page.getByRole("button", { name: "Classroom not working? Continue on Google Meet" }).click();
  const dialog = page.getByRole("dialog");
  const go = dialog.getByRole("button", { name: "Continue on Google Meet" });
  await expect(go).toBeDisabled();
  await page.evaluate(() => { window.testBackupReply = () => { throw Object.assign(new Error("bad"), { response: { status: 400, data: { error: "Paste a link" } } }); }; });
  await dialog.getByRole("textbox").fill("zoom.us/j/1");
  await go.click();
  await expect(dialog.getByRole("alert")).toContainText("That isn't a Google Meet link");
  expect(await page.evaluate(() => window.tabs.every((tab) => tab.closed))).toBe(true);
});

test("coach: the learner went first, so the strip says who is waiting and joining hangs up", async ({ page }) => {
  await openClassroom(page, { role: "teacher", size: { width: 1280, height: 800 }, backup: { active: true, url: MEET, startedBy: "learner", teacherLink: MEET } });
  await join(page);
  await page.clock.runFor(1_000);
  const strip = page.locator(".cr-backup-strip");
  await expect(strip).toContainText("Your learner is waiting for you on Google Meet.");
  const link = strip.getByRole("link", { name: "Open Meet" });
  await link.evaluate((element) => element.addEventListener("click", (event) => event.preventDefault()));
  await link.click();
  await expect.poll(() => hungUp(page)).toBe(true);
});

for (const locale of ["en", "ar"]) {
  for (const size of [{ width: 360, height: 560 }, { width: 390, height: 844 }]) {
    test(`phone ${size.width}x${size.height} (${locale}): the offer, Retry and the tabs are all in reach`, async ({ page }) => {
      const errors = await openClassroom(page, { locale, size });
      await page.evaluate((dir) => { document.documentElement.dir = dir; }, locale === "ar" ? "rtl" : "ltr");
      await page.clock.runFor(62_000);
      await expect(offer(page)).toBeVisible();
      for (const index of [0, 1, 2]) {
        await page.locator(".cr-mobile-tabs__tab").nth(index).click();
        await page.clock.runFor(1_000);
        const problems = await page.evaluate(() => {
          const wanted = [".cr-backup-strip__move", ".cr-video__retry", ".cr-mobile-tabs__tab"];
          return wanted.flatMap((selector) => [...document.querySelectorAll(selector)].flatMap((element) => {
            const box = element.getBoundingClientRect();
            const inside = box.left >= 0 && box.right <= innerWidth + 1 && box.top >= 0 && box.bottom <= innerHeight + 1;
            const points = [[0.5, 0.5], [0.1, 0.3], [0.9, 0.3], [0.1, 0.8], [0.9, 0.8]];
            const covered = points.some(([x, y]) => {
              const top = document.elementFromPoint(box.left + box.width * x, box.top + box.height * y);
              return !top || !(element.contains(top) || top.contains(element) && top === element);
            });
            return !box.width || !inside || covered ? [`${selector} ${inside ? "covered" : "outside"}`] : [];
          }));
        });
        expect(problems).toEqual([]);
      }
      expect(await page.locator(".cr-video__retry").count()).toBe(1);
      expect(errors).toEqual([]);
    });
  }
}

// ── Outside the classroom ──────────────────────────────────────────────────

// A notice sent before the page listens for them would be lost.
const listening = (page) => expect.poll(async () => {
  await page.clock.runFor(50);
  return page.evaluate(() => window.streams.some((stream) => stream.listeners.notification?.length));
}).toBe(true);

const waiting = {
  id: 1, type: "learner_on_backup", title: "Omar is waiting on Google Meet", body: "They couldn't connect in the classroom. Join them now.",
  data: { sessionId: 42, learnerName: "Omar Adel", joinUrl: MEET },
};

test("the coach's alert: who is waiting, one Join button, and it can be closed", async ({ page }) => {
  const errors = await open(page, pages);
  await page.clock.runFor(100);
  await listening(page);
  await page.evaluate((notice) => window.receiveNotice(notice), waiting);
  const alert = page.getByRole("alertdialog");
  await expect(alert).toContainText("Omar is waiting on Google Meet");
  await expect(alert.getByRole("link", { name: "Join on Google Meet" })).toHaveAttribute("href", MEET);
  const box = await alert.boundingBox();
  const { width } = page.viewportSize();
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(width + 1);
  await alert.getByRole("button", { name: "Not now" }).click();
  await expect(alert).toHaveCount(0);

  await page.evaluate((notice) => window.receiveNotice({ ...notice, id: 2, data: { ...notice.data, joinUrl: "https://evil.test/x" } }), waiting);
  await expect(alert).toBeVisible();
  await expect(alert.getByRole("link")).toHaveCount(0);
  await page.evaluate(() => window.receiveNotice({ id: 3, type: "homework_submitted", title: "Homework", data: { sessionId: 42 } }));
  await expect(alert).toContainText("Omar is waiting");
  expect(errors).toEqual([]);
});

test("a stuck learner in a group: the coach moves everyone from the alert", async ({ page }) => {
  await open(page, pages);
  await answer(page, { active: true, url: MEET });
  await page.clock.runFor(100);
  await listening(page);
  await page.evaluate(() => window.receiveNotice({ id: 5, type: "backup_requested", title: "Sara can't connect to the lesson", body: "You can move everyone to Google Meet with one tap.", data: { sessionId: 43, learnerName: "Sara Ali", hasLink: true } }));
  await page.getByRole("alertdialog").getByRole("button", { name: "Continue on Google Meet" }).click();
  await expect.poll(() => page.evaluate(() => window.tabs.map((tab) => tab.location.href))).toEqual([MEET]);
  await expect(page.getByRole("alertdialog")).toContainText("your learner has been told");
});

test("the coach's button: a blocked tab, a missing link and a failure all say what to do", async ({ page }) => {
  await open(page, pages);
  const coach = page.locator('[data-test="coach"]');
  await page.evaluate(() => { window.testBackupReply = () => { throw new Error("offline"); }; });
  await coach.getByRole("button").click();
  await expect(coach.getByRole("alert")).toHaveText("Couldn't move the lesson. Try again.");

  await page.evaluate(() => { window.testBackupReply = () => { throw Object.assign(new Error("none"), { response: { status: 400, data: { code: "NO_BACKUP_LINK" } } }); }; });
  await coach.getByRole("button").click();
  await expect(coach.getByLabel("Paste your Google Meet link once.")).toBeVisible();

  await answer(page, { active: true, url: MEET });
  await page.evaluate(() => { window.testBlockTabs = true; });
  await coach.getByRole("textbox").fill("meet.google.com/abc-defg-hij");
  await coach.getByRole("button").click();
  await expect(coach).toContainText("Your browser blocked the new tab");
  await expect(coach.getByRole("link", { name: "Open Google Meet" })).toHaveAttribute("href", MEET);
  expect(await page.evaluate(() => window.backupPosts.at(-1))).toEqual({ url: "meet.google.com/abc-defg-hij" });
});

test("the reminder shows only without a link, and goes once it is saved", async ({ page }) => {
  await open(page, pages, { backup: { url: MEET } });
  await page.clock.runFor(200);
  await expect(page.locator(".backup-reminder")).toHaveCount(0);

  await page.reload();
  await page.unrouteAll();
  await open(page, pages, { backup: { url: null }, locale: "ar" });
  await page.clock.runFor(200);
  const reminder = page.locator(".backup-reminder");
  await expect(reminder).toContainText("أضف رابطك البديل");
  await reminder.getByRole("textbox").fill("meet.google.com/abc-defg-hij");
  await reminder.getByRole("button").click();
  await expect(reminder.getByRole("status")).toContainText("تم الحفظ");
});

// ── Lessons planned on Google Meet from the start ──
const planned = (extra) => ({ active: true, planned: true, url: MEET, startedBy: null, canMove: true, ...extra });
const DESKTOP = { width: 1280, height: 760 };
const PLANNED_SESSION = { onMeet: true, backupMeetingUrl: MEET };

test("a planned lesson starts no call: the learner gets the way in, beside the materials", async ({ page }) => {
  const errors = await open(page, classroom, { size: DESKTOP, backup: planned(), session: PLANNED_SESSION });
  const panel = page.locator(".cr-meet-panel");
  await expect(panel).toContainText("This lesson is on Google\u00a0Meet");
  await expect(panel).toContainText("You go straight in.");
  const link = panel.getByRole("link", { name: "Join on Google Meet" });
  await expect(link).toHaveAttribute("href", MEET);
  await expect(link).toHaveAttribute("data-session-join", "tabs-test");
  // No Speexify call, no full-screen card, and no microphone buttons that do nothing.
  await page.clock.runFor(70_000);
  await expect(page.locator("iframe")).toHaveCount(0);
  await expect(page.locator(".cr-backup-banner, .cr-backup-strip")).toHaveCount(0);
  await expect(page.locator(".cr-controls__media")).toHaveCount(0);
  await expect(panel.getByRole("button")).toHaveCount(0);
  await expect(page.locator(".cr-panel--right").getByRole("button", { name: "Undo" })).toBeVisible();
  expect(errors).toEqual([]);
});

test("a planned lesson: the coach joins with the same link and can bring it back", async ({ page }) => {
  const errors = await open(page, classroom, { role: "teacher", size: DESKTOP, backup: planned({ teacherLink: MEET }), session: PLANNED_SESSION });
  const panel = page.locator(".cr-meet-panel");
  await expect(panel.getByRole("link", { name: "Join on Google Meet" })).toHaveAttribute("href", MEET);
  await expect(panel).toContainText("You both go straight in.");
  await panel.getByRole("button", { name: "Use the Speexify call instead" }).click();
  const dialog = page.locator(".cr-backup-dialog");
  // Nothing went wrong, so it isn't described as a move and asks for no reason.
  await expect(dialog).toContainText("This lesson is on Google\u00a0Meet");
  await expect(dialog).not.toContainText("What went wrong?");
  await expect(page.locator("iframe")).toHaveCount(0);
  // Bringing it back loads the page again, and there the call starts.
  await Promise.all([
    page.waitForEvent("load"),
    dialog.getByRole("button", { name: "Use the Speexify call instead" }).click(),
  ]);
  expect(errors).toEqual([]);
});

test("a planned lesson falls back by itself: when the server says it is off, the call starts here", async ({ page }) => {
  const errors = await open(page, classroom, { role: "teacher", size: DESKTOP, backup: planned({ teacherLink: MEET }), session: PLANNED_SESSION });
  await expect(page.locator(".cr-meet-panel")).toBeVisible();
  await page.evaluate(() => { window.testBackupMeeting = { active: false, canMove: true }; });
  await page.clock.runFor(35_000);
  await expect(page.locator("iframe")).toHaveCount(1);
  await expect(page.locator(".cr-meet-panel")).toHaveCount(0);
  await expect(page.locator(".cr-controls__media")).toHaveCount(1);
  expect(errors).toEqual([]);
});

test("a planned lesson on a phone: one way in, nothing over it", async ({ page }) => {
  for (const locale of ["en", "ar"]) {
    await open(page, classroom, { locale, size: { width: 375, height: 700 }, backup: planned(), session: PLANNED_SESSION });
    const name = locale === "ar" ? "ادخل إلى الجلسة" : "Join on Google Meet";
    const link = page.locator(".cr-meet-panel").getByRole("link", { name });
    await expect(link).toBeVisible();
    await expect(page.getByRole("link", { name })).toHaveCount(1);
    const box = await link.boundingBox();
    // Nothing floats over it: a tap in its middle and at its ends reaches it.
    for (const part of [0.1, 0.5, 0.9]) {
      expect(await page.evaluate(([x, y]) => Boolean(document.elementFromPoint(x, y)?.closest(".cr-meet-panel__join")), [box.x + box.width * part, box.y + box.height / 2])).toBe(true);
    }
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(375);
    expect(box.height).toBeGreaterThanOrEqual(40);
    await expect(page.locator("iframe")).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
  }
});

test("a planned lesson on a coach's phone: the way back is in the More menu, not under the round buttons", async ({ page }) => {
  await open(page, classroom, { role: "teacher", size: { width: 390, height: 780 }, backup: planned({ teacherLink: MEET }), session: PLANNED_SESSION });
  const panel = page.locator(".cr-meet-panel");
  await expect(panel.getByRole("button")).toHaveCount(0);
  await page.getByRole("button", { name: /^More/ }).first().click();
  await page.getByRole("button", { name: "Use the Speexify call instead" }).click();
  await expect(page.locator(".cr-backup-dialog")).toContainText("bring the lesson back here");
});

// ── iPhone browsers other than Safari ──
const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 26_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko)";
for (const [browser, end, shown] of [["Chrome", "CriOS/143.0.0.0 Mobile/15E148 Safari/604.1", true], ["Safari", "Version/26.1 Mobile/15E148 Safari/604.1", false]]) {
  test.describe(`on an iPhone in ${browser}`, () => {
    test.use({ userAgent: `${IPHONE} ${end}` });
    test(`a planned lesson ${shown ? "says to use Safari if the link doesn't open" : "needs no tip"}`, async ({ page }) => {
      for (const [locale, tip, copy, copied] of [["en", "use Safari", "Copy the link", "Copied"], ["ar", "متصفح هاتفك الأساسي", "انسخ الرابط", "تم النسخ"]]) {
        const errors = await open(page, classroom, { locale, size: { width: 375, height: 700 }, backup: planned(), session: PLANNED_SESSION });
        const panel = page.locator(".cr-meet-panel");
        await expect(panel.locator(".cr-meet-panel__join")).toBeVisible();
        await expect(panel.locator(".backup-move__tip")).toHaveCount(shown ? 1 : 0);
        if (shown) {
          await expect(panel).toContainText(tip);
          // All of the tip can be read: the round buttons don't cover it.
          expect(await panel.locator(".backup-move__tip").evaluate((el) => {
            const range = document.createRange();
            range.selectNodeContents(el);
            return [...range.getClientRects()].every((r) => [r.left + 2, r.right - 2].every((x) => el.contains(document.elementFromPoint(x, r.top + r.height / 2))));
          })).toBe(true);
          // This test page isn't secure, so it has no clipboard of its own.
          await page.evaluate(() => { Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: async (text) => { window.copiedText = text; } } }); });
          await panel.getByRole("button", { name: copy }).click();
          await expect(panel).toContainText(copied);
          expect(await page.evaluate(() => window.copiedText)).toBe(MEET);
          // When copying is refused, the link itself is shown.
          await page.evaluate(() => { navigator.clipboard.writeText = async () => { throw new Error("no"); }; });
          await panel.getByRole("button", { name: copied }).click();
          await expect(panel.locator(".backup-move__tip")).toContainText("meet.google.com/abc-defg-hij");
          expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
        }
        expect(errors).toEqual([]);
      }
    });
  });
}

// ── Closing the call's panel ──
async function dragDivider(page, toX) {
  const box = await page.locator(".cr-divider").boundingBox();
  const y = box.y + box.height / 2;
  await page.mouse.move(box.x + box.width / 2, y);
  await page.mouse.down();
  await page.mouse.move(toX, y, { steps: 8 });
  await page.mouse.up();
}
const width = async (page, selector) => (await page.locator(selector).boundingBox()).width;

for (const locale of ["en", "ar"]) {
  test(`the coach slides the call's panel closed and brings it back (${locale})`, async ({ page }) => {
    const errors = await open(page, classroom, { role: "teacher", locale, size: DESKTOP, backup: planned({ teacherLink: MEET }), session: PLANNED_SESSION });
    // The site sets this on the page itself; the test page has to be told.
    if (locale === "ar") await page.evaluate(() => { document.documentElement.dir = "rtl"; });
    const panel = page.locator(".cr-meet-panel");
    const divider = page.locator(".cr-divider");
    // The panel is on the right in Arabic.
    const at = (x) => (locale === "ar" ? DESKTOP.width - x : x);
    await expect(panel).toBeVisible();
    const before = await width(page, ".cr-panel--left");

    // Nearly at the edge it stops at its narrowest, and what's left fits.
    await dragDivider(page, at(DESKTOP.width * 0.09));
    await expect(panel).toBeVisible();
    expect(await width(page, ".cr-panel--left")).toBeLessThan(before);
    expect(await panel.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
    await dragDivider(page, at(before));

    // All the way: gone, and the lesson has the whole width.
    await dragDivider(page, at(2));
    await expect(panel).toBeHidden();
    expect(await width(page, ".cr-panel--right")).toBeGreaterThan(DESKTOP.width - 24);
    const tab = await divider.boundingBox();
    expect(tab.x).toBeGreaterThanOrEqual(0);
    expect(tab.x + tab.width).toBeLessThanOrEqual(DESKTOP.width);

    // One click brings back the width from before; so does dragging it out.
    await divider.click();
    await expect(panel).toBeVisible();
    expect(Math.abs(await width(page, ".cr-panel--left") - before)).toBeLessThan(12);
    await dragDivider(page, at(0));
    await expect(panel).toBeHidden();
    await dragDivider(page, at(500));
    await expect(panel).toBeVisible();
    expect(Math.abs(await width(page, ".cr-panel--left") - 500)).toBeLessThan(12);

    // The keyboard does it too, and the layout buttons bring it back.
    await divider.focus();
    await page.keyboard.press("Enter");
    await expect(panel).toBeHidden();
    await page.locator(".cr-focus-btn").first().click();
    await expect(panel).toBeVisible();
    expect(errors).toEqual([]);
  });
}

test("closing the panel keeps the call running and never closes it for the learner", async ({ page }) => {
  const errors = await openClassroom(page, { role: "teacher", size: DESKTOP });
  await join(page);
  await page.locator("iframe").evaluate((el) => { el.dataset.same = "yes"; });
  const size = await width(page, "iframe");
  const layouts = () => page.evaluate(() => window.testState.messages.filter((m) => m.type === "LAYOUT_STATE").map((m) => m.customSplit));
  const from = (await layouts()).length;
  await dragDivider(page, 1);
  await expect(page.locator("iframe")).toBeHidden();
  // Same call, same size: nothing was reloaded or laid out again.
  await expect(page.locator("iframe")).toHaveAttribute("data-same", "yes");
  expect(await page.locator("iframe").evaluate((el) => el.getBoundingClientRect().width)).toBeCloseTo(size, 0);
  expect(await hungUp(page)).toBe(false);
  // The learner's own layout is sent unchanged.
  await page.clock.runFor(1_000);
  const sent = (await layouts()).slice(from);
  expect(sent.length).toBeGreaterThan(0);
  expect(sent.every((split) => split === null)).toBe(true);
  await page.locator(".cr-divider").click();
  await expect(page.locator("iframe")).toBeVisible();
  expect(errors).toEqual([]);
});
