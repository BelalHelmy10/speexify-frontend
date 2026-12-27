import test from "node:test";
import assert from "node:assert/strict";
import { findPageAudio, findPlayingButton, parseListenLink } from "../app/resources/prep/pageAudio.mjs";
import { planAudioSync } from "../app/resources/prep/audioSync.mjs";

test("a listening link names a track and the part to play", () => {
  assert.deepEqual(parseListenLink("https://www.speexify.com/listen/aef-1-02?from=5&to=19.2"), { track: "aef-1-02", from: 5, to: 19.2 });
  assert.deepEqual(parseListenLink("https://speexify.com/listen/aef-1-02"), { track: "aef-1-02", from: 0, to: null });
});

test("other links, and broken ones, are not listening buttons", () => {
  for (const link of [
    "https://example.com/listen/aef-1-02",
    "https://speexify.com.example.com/listen/a",
    "https://www.speexify.com/lesson/a",
    "https://www.speexify.com/listen/",
    "https://www.speexify.com/listen/a?from=x",
    "https://www.speexify.com/listen/a?from=5&to=4",
    "https://www.speexify.com/listen/a?from=-1",
    "not a link",
    null,
  ]) assert.equal(parseListenLink(link), null, String(link));
});

test("buttons are placed as fractions of the page, at any zoom, once each", () => {
  const viewport = { width: 200, height: 100, convertToViewportRectangle: ([x1, y1, x2, y2]) => [x1, 100 - y1, x2, 100 - y2] };
  const link = { subtype: "Link", url: "https://www.speexify.com/listen/a?from=1&to=2", rect: [20, 60, 60, 80] };
  const [button, ...rest] = findPageAudio([link, { ...link }, { subtype: "Link", url: "https://example.com", rect: [0, 0, 1, 1] }, { subtype: "Text" }], viewport);
  assert.equal(rest.length, 0);
  assert.deepEqual([button.x, button.y, button.width, button.height], [0.1, 0.2, 0.2, 0.2]);
  assert.deepEqual(findPageAudio(null, viewport), []);
});

test("the shortest part playing now is the one that lights up", () => {
  const buttons = [{ id: "week", track: "d", from: 3, to: 24 }, { id: "mon", track: "d", from: 3.8, to: 5 }, { id: "other", track: "x", from: 0, to: null }];
  assert.equal(findPlayingButton(buttons, { track: "d", time: 4 }).id, "mon");
  assert.equal(findPlayingButton(buttons, { track: "d", time: 10 }).id, "week");
  assert.equal(findPlayingButton(buttons, { track: "d", time: 30 }), null);
  assert.equal(findPlayingButton(buttons, { track: "x", time: 500 }).id, "other");
});

test("replaying a part shorter than a second takes the learner back to its start", () => {
  const replay = planAudioSync({ playing: true, paused: true, currentTime: 19.4, targetTime: 18.6, readyState: 4 });
  assert.deepEqual(replay, { seek: true, play: true, pause: false });
});
