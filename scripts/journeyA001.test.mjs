import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { prepareJourneyDocument, loadJourneyDocument } from "../lib/journeyDocument.mjs";
import { withoutCoachGuides } from "../lib/coachGuides.mjs";
import { getViewerInfo } from "../lib/viewerHelpers.js";

test("only reviewed bytes can run, with the request nonce and separate account storage", async () => {
  const bytes = Buffer.from('<style></style><script>let key="__ACCOUNT__"</script>');
  const pin = createHash("sha256").update(bytes).digest("hex");
  const doc = prepareJourneyDocument(bytes, pin, "abc123", 5);
  assert.match(doc, /<style nonce="abc123">/);
  assert.match(doc, /<script nonce="abc123">/);
  assert(!doc.includes("__ACCOUNT__"));
  assert.notEqual(doc, prepareJourneyDocument(bytes, pin, "abc123", 6));
  assert.throws(() => prepareJourneyDocument(Buffer.from("changed"), pin, "abc123", 5));
  assert.throws(() => prepareJourneyDocument(bytes, pin, null, 5));
  await assert.rejects(loadJourneyDocument("https://example.org/test.txt", pin, "abc123", 5));
});

test("learner filtering leaves the staff library intact", () => {
  const resources = ["lesson","homework-1","homework-2","homework-3","coach-guide"]
    .map((key) => ({ _id: "resource-speexify-journey-a0-01-" + key, tags: ["journey", key] }));
  const track = { _id: "track-speexify-journey", levels: [{ subLevels: [{ units: [{ resources }] }] }] };
  const [filtered] = withoutCoachGuides([track]);
  assert.deepEqual(filtered.levels[0].subLevels[0].units[0].resources, resources.slice(0,4));
  assert.equal(resources.length,5);
});

test("classroom uses printable pages while the original opens the interactive app", () => {
  const activity = { sourceType: "speexify-interactive", externalUrl: "https://www.speexify.com/resources/journey/a0-01/lesson" };
  const pdf = "https://cdn.sanity.io/files/rdg57gpl/production/test.pdf";
  const lesson = getViewerInfo({ ...activity, fileUrl: pdf });
  assert.equal(lesson.viewerUrl, "/api/pdf-proxy?url=" + encodeURIComponent(pdf));
  assert.equal(lesson.rawUrl, activity.externalUrl);
  assert.equal(getViewerInfo(activity).type, "external");
});

test("assignment media exposes only the verified pictures and prompt audio", async () => {
  const { journeyMedia } = await import("../lib/journeyDocument.mjs");
  assert.deepEqual(journeyMedia('<script>const I={"desk":"pic"},S={"hi":"sound"};\nconst key="answer"</script>'),
    { pictures: { desk: "pic" }, sounds: { hi: "sound" } });
  assert.throws(() => journeyMedia("unexpected"));
});
