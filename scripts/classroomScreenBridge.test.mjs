import test from "node:test";
import assert from "node:assert/strict";
import { joinScreenBridge, loadJitsiLibrary } from "../lib/classroomScreenBridge.mjs";
import { screenBitratePerViewer } from "../lib/classroomScreenShare.mjs";

const access = { domain: "video.test", roomName: "speexify-room", jwt: "token" };

test("an active camera iframe's external API namespace still needs the screen library", async () => {
  const { library } = fakeLibrary();
  let requests = 0;
  const environment = {
    JitsiMeetJS: { app: { setExternalTransportBackend() {} } },
    document: {
      createElement: () => ({}),
      head: { appendChild(script) {
        requests++;
        assert.equal(script.src, "https://video.test/libs/lib-jitsi-meet.min.js");
        queueMicrotask(() => {
          environment.JitsiMeetJS = library;
          script.onload();
        });
      } },
    },
  };
  const load = () => loadJitsiLibrary(access.domain, { environment });
  const [first, second] = await Promise.all([load(), load()]);
  assert.equal(first, library);
  assert.equal(second, library);
  assert.equal(await load(), library);
  assert.equal(requests, 1);
});

// A stand-in for lib-jitsi-meet with the same calls and events.
function fakeLibrary({ joins = true, connects = true } = {}) {
  const events = {
    conference: Object.fromEntries(["CONFERENCE_JOINED", "CONFERENCE_FAILED", "KICKED", "USER_JOINED", "USER_LEFT", "TRACK_ADDED", "TRACK_REMOVED"].map((name) => [name, `conference.${name}`])),
    connection: Object.fromEntries(["CONNECTION_ESTABLISHED", "CONNECTION_FAILED", "CONNECTION_DISCONNECTED"].map((name) => [name, `connection.${name}`])),
  };
  const log = { inits: 0, added: [], disposed: 0, left: 0, disconnected: 0, created: [] };
  const emitter = () => {
    const handlers = new Map();
    return {
      on: (name, fn) => handlers.set(name, [...(handlers.get(name) || []), fn]),
      emit: (name, ...args) => (handlers.get(name) || []).forEach((fn) => fn(...args)),
    };
  };
  const conferenceEvents = emitter();
  let participants = [];
  const conference = {
    on: conferenceEvents.on,
    join: () => { if (joins) queueMicrotask(() => conferenceEvents.emit(events.conference.CONFERENCE_JOINED)); },
    addTrack: async (track) => log.added.push(track),
    getParticipants: () => participants,
    myUserId: () => "presenter1",
    leave: async () => { log.left += 1; },
  };
  const library = {
    events,
    init: () => { log.inits += 1; },
    createLocalTracksFromMediaStreams: (infos) => {
      log.created.push(...infos);
      return infos.map(() => ({ dispose: async () => { log.disposed += 1; } }));
    },
    JitsiConnection: class {
      constructor(appId, jwt, options) {
        log.connection = { jwt, options };
        this.events = emitter();
        log.emitConnection = (name) => this.events.emit(events.connection[name]);
      }
      addEventListener(name, fn) { this.events.on(name, fn); }
      connect() { queueMicrotask(() => this.events.emit(events.connection[connects ? "CONNECTION_ESTABLISHED" : "CONNECTION_FAILED"])); }
      initJitsiConference(name, options) {
        log.conference = { name, options };
        return conference;
      }
      async disconnect() {
        log.disconnected += 1;
        // The real library reports this after leaving on purpose too.
        this.events.emit(events.connection.CONNECTION_DISCONNECTED);
      }
    },
  };
  return {
    library,
    log,
    emit: (name, ...args) => conferenceEvents.emit(events.conference[name], ...args),
    setParticipants: (list) => { participants = list; },
  };
}

const remoteTrack = (from, kind, { local = false } = {}) => {
  const media = { kind, from };
  return { isLocal: () => local, getParticipantId: () => from, getTrack: () => media };
};
const join = (fake, options = {}) => joinScreenBridge({
  access,
  loadLibrary: async () => fake.library,
  createStream: (tracks) => ({ tracks, getTracks: () => tracks }),
  timeoutMs: 40,
  ...options,
});

test("a viewer only sees the presenter named in the class announcement", async () => {
  const fake = fakeLibrary();
  const seen = [];
  await join(fake, { presenterId: "presenter1", onStream: (stream) => seen.push(stream) });
  assert.equal(fake.log.connection.jwt, "token");
  assert.equal(fake.log.conference.name, "speexify-room");
  assert.equal(fake.log.conference.options.p2p.enabled, false);

  fake.emit("TRACK_ADDED", remoteTrack("intruder", "video"));
  assert.deepEqual(seen, []);

  const audio = remoteTrack("presenter1", "audio");
  fake.emit("TRACK_ADDED", audio);
  assert.deepEqual(seen, [null], "sound alone is not a shared screen");

  const video = remoteTrack("presenter1", "video");
  fake.emit("TRACK_ADDED", video);
  assert.deepEqual(seen.at(-1).tracks.map((track) => track.kind), ["audio", "video"]);
  fake.emit("TRACK_REMOVED", video);
  assert.equal(seen.at(-1), null);
});

test("the presenter sends copies, so ending this route never stops the share itself", async () => {
  const fake = fakeLibrary();
  const originals = ["video", "audio"].map((kind) => ({ kind, id: kind, stopped: false, clone: () => ({ kind, id: `${kind}-copy`, contentHint: "" }) }));
  const counts = [];
  const bridge = await join(fake, {
    stream: { getTracks: () => originals },
    onViewerCount: (count) => counts.push(count),
  });
  assert.equal(bridge.id, "presenter1");
  assert.equal(fake.log.added.length, 2);
  const [video] = fake.log.created;
  assert.equal(video.videoType, "desktop");
  assert.equal(video.stream.tracks[0].id, "video-copy");
  assert.equal(video.stream.tracks[0].contentHint, "detail");

  fake.setParticipants([{}, {}]);
  fake.emit("USER_JOINED", "a");
  assert.deepEqual(counts, [0, 2]);

  await bridge.leave();
  assert.deepEqual([fake.log.left, fake.log.disposed, fake.log.disconnected], [1, 2, 1]);
});

test("losing the room is reported once, and leaving on purpose is not", async () => {
  for (const lose of [
    (fake) => fake.emit("CONFERENCE_FAILED", "error"),
    (fake) => fake.emit("KICKED"),
    (fake) => fake.log.emitConnection("CONNECTION_DISCONNECTED"),
    (fake) => fake.emit("USER_LEFT", "presenter1"),
  ]) {
    const fake = fakeLibrary();
    let lost = 0;
    await join(fake, { presenterId: "presenter1", onLost: () => { lost += 1; } });
    fake.emit("USER_LEFT", "someone else");
    assert.equal(lost, 0);
    lose(fake);
    lose(fake);
    assert.equal(lost, 1);
  }
  const fake = fakeLibrary();
  let lost = 0;
  const bridge = await join(fake, { presenterId: "presenter1", onLost: () => { lost += 1; } });
  await bridge.leave();
  await bridge.leave();
  assert.deepEqual([lost, fake.log.left], [0, 1]);
});

test("a room that cannot be joined fails in time and is cleaned up", async () => {
  for (const options of [{ joins: false }, { connects: false }]) {
    const fake = fakeLibrary(options);
    let lost = 0;
    await assert.rejects(join(fake, { presenterId: "presenter1", onLost: () => { lost += 1; } }));
    assert.equal(fake.log.disconnected, 1);
    assert.equal(lost, 0, "the caller already knows from the rejection");
  }
});

test("the library is only set up once per page", async () => {
  const fake = fakeLibrary();
  await join(fake, { presenterId: "a" });
  await join(fake, { presenterId: "a" });
  assert.equal(fake.log.inits, 1);
});

test("direct viewers share one upload budget, and text stays readable", () => {
  assert.deepEqual([0, 1, 2].map(screenBitratePerViewer), [1_500_000, 1_500_000, 1_500_000]);
  assert.equal(screenBitratePerViewer(4), 750_000);
  assert.equal(screenBitratePerViewer(30), 400_000);
  assert.equal(screenBitratePerViewer("x"), 1_500_000);
});
