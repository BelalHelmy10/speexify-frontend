// The drawing tools: every tool and colour in sight, the same with a mouse or
// a finger, and what the teacher does reaches the learner.
import { test, expect } from "@playwright/test";
import { buildClassroomHarness } from "./support/buildClassroomHarness.mjs";

const harness = buildClassroomHarness({ realPrep: true });
const RED = "#e8323c";
const BLUE = "#2f80f7";
const GREEN = "#1fae5a";
const WHITE = "#ffffff";

async function mount(page, { role = "teacher", locale = "en", width, height } = {}) {
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  if (width) await page.setViewportSize({ width, height });
  await page.route("https://example.com/**", (route) => route.fulfill({ status: 404, body: "" }));
  await page.route("http://classroom.test/**", (route) => route.fulfill({
    contentType: "text/html",
    body: '<!doctype html><html class="classroom-active"><head><meta name="viewport" content="width=device-width,initial-scale=1"></head><body class="classroom-active"><div id="root"></div></body></html>',
  }));
  await page.goto(`http://classroom.test/?role=${role}&locale=${locale}`);
  await page.evaluate((id) => { window.testUserId = id; }, role === "teacher" ? "20" : "10");
  await page.addStyleTag({ content: harness.css });
  await page.addScriptTag({ content: harness.script });
  await expect(page.locator("iframe")).toHaveCount(1);
  await page.evaluate(() => window.calls.at(-1).emit("videoConferenceJoined", { id: "local" }));
  await expect(page.locator(".prep-annotate-layer")).toHaveCount(1);
  // The page is full size for a moment before it is fitted.
  let last = "";
  await expect.poll(async () => {
    const box = await page.locator(".prep-annotate-layer").boundingBox();
    const still = JSON.stringify(box) === last && box.height !== 150; // 150: an empty canvas
    last = JSON.stringify(box);
    return still;
  }, { intervals: [250] }).toBe(true);
  return errors;
}

/** Two people in one lesson, each getting what the other sends. */
async function lesson(context) {
  const teacher = await context.newPage();
  const learner = await context.newPage();
  const errors = [await mount(teacher, { role: "teacher" }), await mount(learner, { role: "learner" })];
  const join = async (from, to, name, sender) => {
    await from.exposeFunction(name, (message) => to.evaluate((m) => window.receive(m), { ...message, _from: sender }));
    await from.evaluate((fn) => { window.onClassroomSend = (message) => window[fn](message); }, name);
  };
  await join(teacher, learner, "toLearner", { userId: 20, role: "teacher" });
  await join(learner, teacher, "toTeacher", { userId: 10, role: "learner" });
  return { teacher, learner, errors };
}

const tool = (page, id) => page.locator(`[data-tray-tool="${id}"]`);
const color = (page, name) => page.locator(".pencil-tray__color").and(page.getByRole("button", { name, exact: true }));
const ink = (page) => page.locator(".annotation-svg-layer path");

/** A place on the page, as a share of its width and height. */
async function at(page, x, y) {
  const box = await page.locator(".prep-annotate-layer").boundingBox();
  const view = await page.locator(".prep-pdf-main-inner").boundingBox();
  // Only the top of a tall page is on screen.
  return { x: box.x + x * box.width, y: Math.max(box.y, view.y) + y * Math.min(box.height, view.height) };
}
async function drag(page, from, to) {
  const a = await at(page, ...from);
  const b = await at(page, ...to);
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  await page.mouse.move((a.x + b.x) / 2, (a.y + b.y) / 2, { steps: 5 });
  await page.mouse.move(b.x, b.y, { steps: 5 });
  await page.mouse.up();
}
async function tap(page, x, y) {
  const p = await at(page, x, y);
  await page.mouse.click(p.x, p.y);
}

test.describe("with a mouse", () => {
  test.skip(({ isMobile }) => isMobile, "The finger tests are below");
  test.use({ viewport: { width: 1440, height: 810 } });

  test("one press on a colour is a pen in that colour, and the learner sees it", async ({ context }) => {
    const { teacher, learner, errors } = await lesson(context);
    await expect(teacher.locator(".pencil-tray__tool")).toHaveCount(10);
    await expect(teacher.locator(".pencil-tray__color")).toHaveCount(9);
    for (const button of await teacher.locator(".pencil-tray__tool, .pencil-tray__color").all()) await expect(button).toBeInViewport({ ratio: 1 });

    await color(teacher, "Green").click();
    await expect(tool(teacher, "pen")).toHaveAttribute("aria-pressed", "true");
    await drag(teacher, [0.2, 0.3], [0.5, 0.35]);
    await expect(ink(teacher)).toHaveAttribute("stroke", GREEN);
    await expect(ink(learner)).toHaveAttribute("stroke", GREEN);
    await expect.poll(() => ink(learner).getAttribute("d")).toBe(await ink(teacher).getAttribute("d"));

    await color(teacher, "White").click();
    await drag(teacher, [0.2, 0.5], [0.5, 0.5]);
    await expect(ink(learner).last()).toHaveAttribute("stroke", WHITE);

    await teacher.keyboard.press("ControlOrMeta+z");
    await expect(ink(learner)).toHaveCount(1);
    await expect.poll(() => teacher.evaluate(() => window.testState.saved.at(-1)?.payload.strokes.length), { timeout: 5000 }).toBe(1);
    expect(errors.flat()).toEqual([]);
  });

  test("ink reaches the learner while it is being drawn, in the highlighter's colour too", async ({ context }) => {
    const { teacher, learner } = await lesson(context);
    await tool(teacher, "highlighter").click();
    await expect(color(teacher, "White")).toBeDisabled();
    await expect(color(teacher, "Black")).toBeDisabled();
    await color(teacher, "Pink").click();
    const from = await at(teacher, 0.2, 0.4);
    await teacher.mouse.move(from.x, from.y);
    await teacher.mouse.down();
    await teacher.mouse.move(from.x + 120, from.y + 30, { steps: 8 });
    await expect(ink(learner)).toHaveAttribute("stroke", "#ff5c9d"); // still pressed
    await teacher.mouse.up();
  });

  test("a cover hides the answer from the learner until the teacher lifts it", async ({ context }) => {
    const { teacher, learner, errors } = await lesson(context);
    await expect(tool(learner, "mask")).toHaveCount(0);
    await tool(teacher, "mask").click();
    await drag(teacher, [0.3, 0.3], [0.7, 0.5]);
    await expect(teacher.locator(".prep-mask-block")).toHaveText("Tap to lift");
    await expect(learner.locator(".prep-mask-block")).toHaveCount(1);
    await expect(learner.locator(".prep-mask-block")).toHaveText("");

    // The learner can't tap, rub out or clear it away.
    await tap(learner, 0.5, 0.4);
    await tool(learner, "eraser").click();
    await drag(learner, [0.4, 0.4], [0.6, 0.4]);
    await learner.getByRole("button", { name: "Clear the page" }).click();
    await learner.locator(".prep-confirm-modal__btn--confirm").click();
    await expect(learner.locator(".prep-mask-block")).toHaveCount(1);
    await expect(teacher.locator(".prep-mask-block")).toHaveCount(1);

    await tap(teacher, 0.5, 0.4);
    await expect(learner.locator(".prep-mask-block")).toHaveCount(0);
    await teacher.getByRole("button", { name: "Cover all again" }).click();
    await expect(learner.locator(".prep-mask-block")).toHaveCount(1);
    expect(errors.flat()).toEqual([]);
  });

  test("text can be moved while it is being written, and the writing carries on", async ({ context }) => {
    const { teacher, learner, errors } = await lesson(context);
    await tool(teacher, "text").click();
    await tap(teacher, 0.3, 0.3);
    await teacher.keyboard.type("I am");
    const editor = teacher.locator(".prep-text-box__textarea");
    await expect(editor).toHaveValue("I am");
    const before = await editor.boundingBox();

    const handle = await teacher.locator(".prep-move-handle").boundingBox();
    await teacher.mouse.move(handle.x + 20, handle.y + 12);
    await teacher.mouse.down();
    await teacher.mouse.move(handle.x + 170, handle.y + 112, { steps: 8 });
    await teacher.mouse.up();
    await expect(editor).toBeFocused();
    await teacher.keyboard.type(" happy");
    await expect(editor).toHaveValue("I am happy");
    const after = await editor.boundingBox();
    expect(Math.abs(after.x - before.x - 150)).toBeLessThan(4);
    expect(Math.abs(after.y - before.y - 100)).toBeLessThan(4);

    // The box's edge moves it as well.
    await teacher.mouse.move(after.x + after.width / 2, after.y + after.height + 6);
    await teacher.mouse.down();
    await teacher.mouse.move(after.x + after.width / 2 - 60, after.y + after.height + 6, { steps: 6 });
    await teacher.mouse.up();
    await expect(editor).toBeFocused();
    expect(Math.abs((await editor.boundingBox()).x - after.x + 60)).toBeLessThan(4);

    await color(teacher, "White").click();
    await expect(editor).toBeFocused();
    await expect(teacher.locator(".prep-text-box--night")).toHaveCount(1); // readable while written
    const label = learner.locator(".prep-text-box__label");
    await expect(label).toHaveText("I am happy");
    await expect(label.locator("span")).toHaveCSS("color", "rgb(255, 255, 255)");

    // Finished text moves with the Text tool still in the hand.
    await tap(teacher, 0.9, 0.9);
    await expect(editor).toHaveCount(0);
    const done = await teacher.locator(".prep-text-box__label").boundingBox();
    await teacher.mouse.move(done.x + 20, done.y + 10);
    await teacher.mouse.down();
    await teacher.mouse.move(done.x - 60, done.y - 40, { steps: 6 });
    await teacher.mouse.up();
    await expect.poll(async () => Math.round((await teacher.locator(".prep-text-box__label").boundingBox()).x - done.x + 80)).toBe(0);
    await expect.poll(async () => {
      const [a, b] = [await teacher.locator(".prep-text-box__label").boundingBox(), await label.boundingBox()];
      return Math.abs(a.x - b.x) < 3 && Math.abs(a.y - b.y) < 3;
    }).toBe(true);
    expect(errors.flat()).toEqual([]);
  });

  test("text left empty is not kept", async ({ context }) => {
    const { teacher, learner } = await lesson(context);
    await tool(teacher, "text").click();
    await tap(teacher, 0.3, 0.3);
    await expect(learner.locator(".prep-text-box")).toHaveCount(1);
    await tap(teacher, 0.8, 0.8);
    await expect(teacher.locator(".prep-text-box")).toHaveCount(0);
    await expect(learner.locator(".prep-text-box")).toHaveCount(0);
  });

  test("a picked mark can be recoloured, moved and removed without changing tools", async ({ context }) => {
    const { teacher, learner } = await lesson(context);
    await tool(teacher, "pen").click();
    await drag(teacher, [0.2, 0.4], [0.6, 0.4]);
    await tap(teacher, 0.4, 0.4);
    const bar = teacher.locator(".prep-mark-bar");
    await bar.getByRole("button", { name: "Blue" }).click();
    await expect(ink(learner)).toHaveAttribute("stroke", BLUE);
    const before = await ink(learner).getAttribute("d");
    await drag(teacher, [0.4, 0.4], [0.4, 0.6]);
    await expect.poll(() => ink(learner).getAttribute("d")).not.toBe(before);
    await bar.getByRole("button", { name: "Remove" }).click();
    await expect(ink(learner)).toHaveCount(0);
    await expect(color(teacher, "Red")).toHaveAttribute("aria-pressed", "true"); // the pen kept its own colour
  });

  test("the colours come to the hand with a right-click", async ({ page }) => {
    const errors = await mount(page);
    const p = await at(page, 0.02, 0.05);
    await page.mouse.click(p.x, p.y, { button: "right" });
    const dots = page.locator(".prep-ring__color");
    await expect(dots).toHaveCount(9);
    const frame = await page.locator(".prep-pdf-main-inner").boundingBox();
    for (const dot of await dots.all()) { // whole, even in a corner
      const box = await dot.boundingBox();
      expect(box.x).toBeGreaterThan(frame.x - 6);
      expect(box.y).toBeGreaterThan(frame.y - 6);
    }
    await page.locator(".prep-ring").getByRole("button", { name: "Purple" }).click();
    await expect(dots).toHaveCount(0);
    await drag(page, [0.3, 0.3], [0.5, 0.3]);
    await expect(ink(page)).toHaveAttribute("stroke", "#9a5cf0");
    expect(errors).toEqual([]);
  });

  test("stamps, shapes and notes reach the learner", async ({ context }) => {
    const { teacher, learner, errors } = await lesson(context);
    await tool(teacher, "stamp").click();
    for (const [name, x] of [["Tick", 0.2], ["Cross", 0.35], ["Star", 0.5], ["Question mark", 0.65]]) {
      await teacher.locator(".pencil-tray__options").getByRole("button", { name, exact: true }).click();
      await tap(teacher, x, 0.2);
    }
    await expect(ink(learner)).toHaveCount(4);
    await expect(learner.locator(".annotation-svg-layer circle")).toHaveCount(1); // the question mark's dot
    await tool(teacher, "shape").click();
    for (const [name, x] of [["Circle", 0.2], ["Arrow", 0.4], ["Line", 0.6], ["Box", 0.8]]) {
      await teacher.locator(".pencil-tray__options").getByRole("button", { name, exact: true }).click();
      await drag(teacher, [x, 0.45], [x + 0.1, 0.55]);
    }
    await expect(ink(learner)).toHaveCount(6);
    await expect(learner.locator(".annotation-svg-layer line")).toHaveCount(1);
    await expect(learner.locator(".annotation-svg-layer rect")).toHaveCount(1);
    await tool(teacher, "note").click();
    await tap(teacher, 0.4, 0.7);
    await teacher.keyboard.type("Well done");
    await color(teacher, "Green").click();
    await teacher.keyboard.type("!");
    await expect(learner.locator(".prep-sticky-note")).toHaveText("Well done!");
    await expect(learner.locator(".prep-sticky-note")).toHaveCSS("background-color", "rgb(116, 205, 153)");
    expect(errors.flat()).toEqual([]);
  });

  test("marks from older lessons look and work as before", async ({ page }) => {
    const errors = await mount(page);
    await page.evaluate(() => window.receive({
      type: "ANNOTATION_STATE", resourceId: "a", canvasData: null,
      strokes: [
        { id: "stroke_1700000000001_a", tool: "pen", color: "#ef4444", strokeWidth: 3, page: 1, points: [{ x: 0.1, y: 0.05 }, { x: 0.2, y: 0.06 }, { x: 0.3, y: 0.05 }] },
        { id: "stroke_1700000000002_b", tool: "highlighter", color: "#000000", strokeWidth: 12, page: 1, points: [{ x: 0.1, y: 0.1 }, { x: 0.3, y: 0.1 }] },
      ],
      lines: [{ id: "shape_1700000000003_c", x1: 0.1, y1: 0.15, x2: 0.3, y2: 0.15, color: "#60a5fa", page: 1 }],
      boxes: [{ id: "shape_1700000000004_d", x: 0.5, y: 0.05, width: 0.1, height: 0.05, color: "#15803d", page: 1 }],
      masks: [{ id: "mask_1700000000005_e", x: 0.7, y: 0.05, width: 0.2, height: 0.05, page: 1 }],
      textBoxes: [{ id: "text_1700000000006_f", x: 0.5, y: 0.2, text: "old text", color: "#a855f7", colorRuns: [], fontSize: 13, width: 120, autoWidth: true, page: 1 }],
      stickyNotes: [{ id: "note_1700000000007_g", x: 0.8, y: 0.2, text: "old note", page: 1 }],
      _from: { userId: 10, role: "learner" },
    }));
    await expect(ink(page)).toHaveCount(2);
    await expect(ink(page).nth(1)).toHaveAttribute("stroke", "#FFEB3B");
    await expect(page.locator(".prep-mask-block")).toHaveCSS("background-color", "rgb(255, 255, 255)");
    await expect(page.locator(".prep-sticky-note")).toHaveCSS("background-color", "rgb(254, 240, 138)");
    await expect(page.locator(".prep-text-box__label")).toHaveText("old text");
    await page.locator(".prep-sticky-note").click();
    await page.locator(".prep-mark-bar").getByRole("button", { name: "Edit" }).click();
    await page.keyboard.type(", new words");
    await expect(page.locator(".prep-sticky-note textarea")).toHaveValue("old note, new words");
    expect(errors).toEqual([]);
  });

  test("an open chat never hides a tool or colour", async ({ page }) => {
    await mount(page);
    await page.getByRole("button", { name: /open chat/i }).click();
    await expect(page.locator(".cr-chat-drawer--open")).toBeVisible();
    await expect.poll(() => page.evaluate(() => [...document.querySelectorAll(".pencil-tray__tool, .pencil-tray__color")].filter((button) => {
      const box = button.getBoundingClientRect();
      return !button.contains(document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2));
    }).length)).toBe(0);
  });

  test("the tray keeps its rows at every width of the lesson panel", async ({ page }) => {
    await mount(page);
    await tool(page, "shape").click(); // the most choices beside the colours
    const heights = await page.evaluate(async () => {
      const tray = document.querySelector(".pencil-tray");
      const found = {};
      for (let width = 1000; width >= 340; width -= 10) {
        tray.style.width = `${width}px`;
        await new Promise((done) => requestAnimationFrame(done));
        const bar = tray.querySelector(".pencil-tray__bar");
        const spills = [...bar.querySelectorAll("button")].some((button) => {
          const box = button.getBoundingClientRect();
          const edge = bar.getBoundingClientRect();
          return box.width && (box.left < edge.left - 1 || box.right > edge.right + 1);
        });
        found[width] = spills ? "spills" : Math.round(bar.getBoundingClientRect().height);
      }
      return found;
    });
    for (const [width, height] of Object.entries(heights)) {
      expect(height, `${width}px wide`).toBe(width >= 840 ? 71 : width >= 560 ? 104 : 173);
    }
  });

  test("shortcuts pick tools and colours, but not while someone is writing", async ({ page }) => {
    await mount(page);
    await page.keyboard.press("h");
    await expect(tool(page, "highlighter")).toHaveAttribute("aria-pressed", "true");
    await page.keyboard.press("t");
    await tap(page, 0.3, 0.3);
    await page.keyboard.type("phone 12");
    await expect(page.locator(".prep-text-box__textarea")).toHaveValue("phone 12");
    await expect(tool(page, "text")).toHaveAttribute("aria-pressed", "true");
    await page.keyboard.press("Escape");
    await page.keyboard.press("Escape");
    await expect(tool(page, "select")).toHaveAttribute("aria-pressed", "true");
    await page.keyboard.press("3");
    await expect(tool(page, "pen")).toHaveAttribute("aria-pressed", "true");
    await expect(color(page, "Red")).toHaveAttribute("aria-pressed", "true");
  });

  test("the tray is in Arabic in the Arabic classroom", async ({ page }) => {
    const errors = await mount(page, { locale: "ar" });
    await expect(tool(page, "pen")).toHaveText("قلم");
    await tool(page, "pen").click();
    await expect(page.locator(".pencil-tray__hint")).toContainText("ارسم على الصفحة.");
    expect(await page.locator(".pencil-tray").innerText()).not.toMatch(/cr_|[A-Za-z]{3}/);
    await drag(page, [0.3, 0.3], [0.5, 0.3]);
    await expect(ink(page)).toHaveAttribute("stroke", RED);
    expect(errors).toEqual([]);
  });
});

test.describe("with a finger", () => {
  test.skip(({ isMobile, browserName }) => !isMobile || browserName !== "chromium", "Real touches need the Chromium phone");

  async function finger(page) {
    const client = await page.context().newCDPSession(page);
    const send = (type, points) => client.send("Input.dispatchTouchEvent", { type, touchPoints: points });
    return {
      async draw(from, to) {
        const a = await at(page, ...from);
        const b = await at(page, ...to);
        await send("touchStart", [a]);
        for (let i = 1; i <= 10; i += 1) await send("touchMove", [{ x: a.x + ((b.x - a.x) * i) / 10, y: a.y + ((b.y - a.y) * i) / 10 }]);
        await send("touchEnd", []);
      },
      async hold(x, y) {
        await send("touchStart", [await at(page, x, y)]);
        await page.waitForTimeout(650);
        await send("touchEnd", []);
      },
    };
  }

  test("a finger draws, and holding it brings the colours", async ({ page }) => {
    const errors = await mount(page);
    const hand = await finger(page);
    // The lesson gets the screen: the colours stay, the tools are folded away.
    await expect(tool(page, "pen")).toBeHidden();
    await color(page, "Blue").tap();
    await hand.draw([0.2, 0.3], [0.7, 0.4]);
    await expect(ink(page)).toHaveAttribute("stroke", BLUE);

    await hand.hold(0.5, 0.6);
    await expect(ink(page)).toHaveCount(1); // no dot left behind
    await page.waitForTimeout(400); // the hand lifts, then chooses
    await page.locator(".prep-ring").getByRole("button", { name: "Green" }).tap();
    await hand.draw([0.2, 0.7], [0.7, 0.7]);
    await expect(ink(page).last()).toHaveAttribute("stroke", GREEN);

    await page.getByRole("button", { name: "Show the drawing tools" }).last().tap();
    for (const button of await page.locator(".pencil-tray__tool").all()) await expect(button).toBeInViewport({ ratio: 1 });
    await tool(page, "eraser").tap();
    await hand.draw([0.45, 0.6], [0.45, 0.8]);
    await expect(ink(page)).toHaveCount(1);
    expect(errors).toEqual([]);
  });

  test("a finger moves text while it is being written", async ({ page }) => {
    const errors = await mount(page);
    await page.getByRole("button", { name: "Show the drawing tools" }).last().tap();
    await tool(page, "text").tap();
    const p = await at(page, 0.3, 0.4);
    await page.touchscreen.tap(p.x, p.y);
    const editor = page.locator(".prep-text-box__textarea");
    await expect(editor).toBeFocused();
    await page.keyboard.type("Hi");
    const before = await editor.boundingBox();
    const handle = await page.locator(".prep-move-handle").boundingBox();
    const client = await page.context().newCDPSession(page);
    const start = { x: handle.x + 20, y: handle.y + 12 };
    await client.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [start] });
    for (let i = 1; i <= 8; i += 1) await client.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: start.x + i * 8, y: start.y + i * 5 }] });
    await client.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await expect(editor).toBeFocused();
    const after = await editor.boundingBox();
    expect(Math.abs(after.x - before.x - 64)).toBeLessThan(4);
    expect(Math.abs(after.y - before.y - 40)).toBeLessThan(4);
    expect(errors).toEqual([]);
  });

  test("on its side, the tray is one button until it is wanted", async ({ page }) => {
    const errors = await mount(page, { width: 740, height: 360 });
    await expect(page.locator(".pencil-tray__bar")).toBeHidden();
    const lessonHeight = (await page.locator(".prep-pdf-main-inner").boundingBox()).height;
    expect(lessonHeight).toBeGreaterThan(200);
    await page.locator(".pencil-tray__open").tap();
    for (const button of await page.locator(".pencil-tray__tool, .pencil-tray__color").all()) await expect(button).toBeInViewport({ ratio: 0.95 });
    await tool(page, "pen").tap();
    await expect(page.locator(".pencil-tray__bar")).toBeHidden(); // the lesson is back
    await (await finger(page)).draw([0.3, 0.3], [0.6, 0.5]);
    await expect(ink(page)).toHaveCount(1);
    expect(errors).toEqual([]);
  });
});
