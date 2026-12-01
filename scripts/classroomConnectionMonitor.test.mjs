import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCallPulse,
  monitorClassroomConnection,
  PEER_SILENCE_MS,
  readCallPulse,
} from '../lib/classroomConnectionMonitor.mjs';

function setup(initialParticipants = []) {
  const events = new Map();
  const browserEvents = new Map();
  const timers = new Map();
  const states = [];
  const failures = [];
  let nextTimer = 0;
  let readyCount = 0;
  const api = {
    addListener(name, fn) { events.set(name, fn); },
    removeListener(name, fn) { if (events.get(name) === fn) events.delete(name); },
    getParticipantsInfo: () => initialParticipants,
    getCurrentUserID: () => 'local',
  };
  const environment = {
    navigator: { onLine: true },
    setTimeout(fn) { const id = ++nextTimer; timers.set(id, fn); return id; },
    clearTimeout(id) { timers.delete(id); },
    addEventListener(name, fn) { browserEvents.set(name, fn); },
    removeEventListener(name) { browserEvents.delete(name); },
  };
  const stop = monitorClassroomConnection(api, {
    environment,
    onStateChange: state => states.push(state),
    onUnavailable: failure => failures.push(failure),
    onTransportReady: () => readyCount++,
  });
  return {
    states, failures, timers, events, browserEvents, stop,
    get readyCount() { return readyCount; },
    emit: (name, payload) => events.get(name)?.(payload),
    network: name => browserEvents.get(name)?.(),
    expire: () => { const pending = [...timers.values()]; timers.clear(); pending.forEach(fn => fn()); },
  };
}

test('joining a room does not falsely declare the video connected', () => {
  const h = setup();
  h.emit('videoConferenceJoined');
  assert.deepEqual(h.states, ['waiting']);
  assert.equal(h.timers.size, 0);
  assert.equal(h.readyCount, 0);
  h.stop();
});

for (const peerFirst of [true, false]) {
  test(`admitted peers without transport time out (peer first: ${peerFirst})`, () => {
    const h = setup();
    if (peerFirst) h.emit('participantJoined', { id: 'remote' });
    h.emit('videoConferenceJoined');
    if (!peerFirst) h.emit('participantJoined', { id: 'remote' });
    assert.equal(h.states.at(-1), 'connecting');
    h.expire();
    assert.deepEqual(h.failures, [{ reason: 'media_transport_timeout' }]);
    assert.equal(h.states.at(-1), 'failed');
    h.emit('dataChannelOpened');
    assert.equal(h.states.at(-1), 'connected');
    assert.equal(h.readyCount, 1);
    h.stop();
  });
}

test('existing participant snapshot starts the media watchdog and excludes self', () => {
  const h = setup([{ participantId: 'local' }, { participantId: 'remote' }]);
  h.emit('videoConferenceJoined', { id: 'local' });
  assert.equal(h.timers.size, 1);
  h.emit('participantLeft', { id: 'remote' });
  assert.equal(h.states.at(-1), 'waiting');
  assert.equal(h.timers.size, 0);
  h.stop();
});

test('a late-joining peer starts the watchdog only once', () => {
  const h = setup();
  h.emit('videoConferenceJoined');
  h.emit('participantJoined', { id: 'remote' });
  h.emit('participantJoined', { id: 'remote2' });
  assert.equal(h.timers.size, 1);
  h.emit('dataChannelOpened');
  assert.equal(h.timers.size, 0);
  assert.equal(h.states.at(-1), 'connected');
  h.stop();
});

test('supported data channel events detect and recover a bridge interruption', () => {
  const h = setup([{ id: 'remote' }]);
  h.emit('videoConferenceJoined');
  h.emit('dataChannelOpened');
  h.emit('dataChannelClosed');
  assert.equal(h.states.at(-1), 'connecting');
  h.expire();
  assert.equal(h.states.at(-1), 'failed');
  h.emit('dataChannelOpened');
  assert.equal(h.states.at(-1), 'connected');
  h.stop();
});

test('P2P can connect without a bridge channel and survive bridge closure', () => {
  const h = setup([{ id: 'remote' }]);
  h.emit('videoConferenceJoined');
  h.emit('p2pStatusChanged', { isP2p: true });
  h.emit('dataChannelClosed');
  assert.equal(h.states.at(-1), 'connected');
  assert.equal(h.timers.size, 0);
  h.emit('p2pStatusChanged', { isP2p: false });
  h.expire();
  assert.equal(h.states.at(-1), 'failed');
  h.stop();
});

test('returning online requires a new transport signal, not just network availability', () => {
  const h = setup([{ id: 'remote' }]);
  h.emit('videoConferenceJoined');
  h.emit('dataChannelOpened');
  h.network('offline');
  assert.equal(h.states.at(-1), 'reconnecting');
  h.expire();
  assert.deepEqual(h.failures, [{ reason: 'network_offline' }]);
  h.network('online');
  assert.equal(h.states.at(-1), 'failed');
  h.emit('dataChannelOpened');
  assert.equal(h.states.at(-1), 'connected');
  h.stop();
});

test('leaving or retrying cancels pending failure reports and old listeners', () => {
  const h = setup([{ id: 'remote' }]);
  h.emit('videoConferenceJoined');
  const staleOpen = h.events.get('dataChannelOpened');
  h.emit('videoConferenceLeft');
  assert.equal(h.timers.size, 0);
  h.stop();
  const count = h.states.length;
  staleOpen();
  h.expire();
  assert.equal(h.states.length, count);
  assert.equal(h.failures.length, 0);
  assert.equal(h.events.size, 0);
  assert.equal(h.browserEvents.size, 0);
});

// A call with two people, a working bridge, a controllable clock and ticks.
function pulseSetup({ linkQuiet = false, askPeers = false } = {}) {
  const events = new Map();
  const browserEvents = new Map();
  const timers = new Map();
  const out = { states: [], failures: [], interrupted: [], sent: [], paths: [] };
  let time = 1000;
  let quiet = linkQuiet;
  const asked = [];
  const answers = new Map();
  // By default the classroom server keeps answering.
  let linkHeardAt = () => time;
  let tick = () => {};
  let nextTimer = 0;
  const stop = monitorClassroomConnection({
    addListener(name, fn) { events.set(name, fn); },
    removeListener(name) { events.delete(name); },
    getParticipantsInfo: () => [{ id: 'remote' }],
    getCurrentUserID: () => 'local',
    executeCommand: (...args) => out.sent.push(args),
  }, {
    environment: {
      navigator: { onLine: true },
      document: { visibilityState: 'visible' },
      setTimeout(fn) { const id = ++nextTimer; timers.set(id, fn); return id; },
      clearTimeout(id) { timers.delete(id); },
      setInterval(fn) { tick = fn; return 1; },
      clearInterval() { tick = () => {}; },
      addEventListener(name, fn) { browserEvents.set(name, fn); },
      removeEventListener(name) { browserEvents.delete(name); },
    },
    now: () => time,
    isLinkQuiet: () => quiet,
    getLinkHeardAt: () => linkHeardAt(),
    ...(askPeers ? { askPeer: id => asked.push(id), getPeerAnswer: id => answers.get(id) || null } : {}),
    onStateChange: state => out.states.push(state),
    onUnavailable: (failure, context) => out.failures.push({ ...failure, ...context }),
    onTransportReady() {},
    onPathFailure: failure => out.paths.push(failure),
    onPeersInterrupted: ids => out.interrupted.push(ids),
  });
  const emit = (name, payload) => events.get(name)?.(payload);
  const pulseFrom = (id, hidden = false) => emit('endpointTextMessageReceived', {
    data: { senderInfo: { id }, eventData: { text: buildCallPulse({ hidden }) } },
  });
  emit('videoConferenceJoined', { id: 'local' });
  emit('dataChannelOpened');
  return {
    ...out, stop, emit, pulseFrom, timers, asked,
    answer: (id, ok) => answers.set(id, { at: time, ok }),
    network: name => browserEvents.get(name)?.(),
    setLinkQuiet: value => { quiet = value; },
    stopLink: () => { const at = time; linkHeardAt = () => at; },
    resumeLink: () => { linkHeardAt = () => time; },
    pass(ms) { time += ms; tick(); },
    expire() { const pending = [...timers.values()]; timers.clear(); pending.forEach(fn => fn()); },
    get state() { return out.states.at(-1); },
  };
}

test('a failed peer-to-peer path is not a failed call while the bridge works', () => {
  const h = pulseSetup();
  h.emit('p2pStatusChanged', { isP2p: true });
  h.emit('peerConnectionFailure', { isP2P: true, wasConnected: true });
  h.emit('p2pStatusChanged', { isP2p: false });
  assert.equal(h.state, 'connected');
  assert.equal(h.timers.size, 0);
  assert.deepEqual(h.failures, []);
  assert.deepEqual(h.paths, [{ isP2P: true, wasConnected: true }]);
  h.stop();
});

test('a bridge failure is an interruption, and hearing anyone ends it', () => {
  const h = pulseSetup();
  h.pulseFrom('remote');
  h.emit('peerConnectionFailure', { isP2P: false, wasConnected: true });
  assert.equal(h.state, 'reconnecting');
  // Jitsi recovers without any event of its own (measured); the pulse shows it.
  h.pulseFrom('remote');
  assert.equal(h.state, 'connected');
  assert.equal(h.timers.size, 0);
  h.stop();
});

test('a call that stayed down long enough to be reported still recovers', () => {
  const h = pulseSetup();
  h.pulseFrom('remote');
  h.emit('peerConnectionFailure', { isP2P: false, wasConnected: true });
  h.expire();
  assert.equal(h.state, 'failed');
  assert.deepEqual(h.failures, [{ reason: 'media_transport_timeout', wasConnected: true }]);
  h.pulseFrom('remote');
  assert.equal(h.state, 'connected');
  h.stop();
});

test('when only the other person goes quiet, they are named and this side stays connected', () => {
  const h = pulseSetup();
  h.pulseFrom('remote');
  h.pass(PEER_SILENCE_MS + 1);
  assert.equal(h.state, 'connected');
  assert.deepEqual(h.interrupted.at(-1), ['remote']);
  h.pulseFrom('remote');
  assert.deepEqual(h.interrupted.at(-1), []);
  h.stop();
});

test('in a direct call, someone who answers that their call works is never reported', () => {
  const h = pulseSetup({ askPeers: true });
  h.emit('p2pStatusChanged', { isP2p: true });
  h.pulseFrom('remote');
  for (let seconds = 2; seconds <= 60; seconds += 2) {
    h.pass(2000);
    if (seconds >= 6) h.answer('remote', true);
  }
  assert.ok(h.asked.length > 10, 'keeps asking, so a later drop is noticed');
  assert.deepEqual(h.interrupted, []);
  // They really drop now: the answers stop.
  for (let seconds = 2; seconds <= 10; seconds += 2) h.pass(2000);
  assert.deepEqual(h.interrupted.at(-1), ['remote']);
  h.stop();
});

test('in a direct call, someone who cannot answer is still named within 10 seconds', () => {
  const h = pulseSetup({ askPeers: true });
  h.emit('p2pStatusChanged', { isP2p: true });
  h.pulseFrom('remote');
  for (let seconds = 2; seconds <= 10; seconds += 2) h.pass(2000);
  assert.deepEqual(h.interrupted.at(-1), ['remote']);
  h.stop();
});

test('someone who answers that their call is broken is reported', () => {
  const h = pulseSetup({ askPeers: true });
  h.emit('p2pStatusChanged', { isP2p: true });
  h.pulseFrom('remote');
  for (let seconds = 2; seconds <= 8; seconds += 2) {
    h.pass(2000);
    h.answer('remote', false);
  }
  h.pass(1);
  assert.deepEqual(h.interrupted.at(-1), ['remote']);
  h.stop();
});

test('without a direct path, an answer does not hide an interruption', () => {
  const h = pulseSetup({ askPeers: true });
  h.pulseFrom('remote');
  h.answer('remote', true);
  h.pass(PEER_SILENCE_MS + 1);
  assert.deepEqual(h.asked, []);
  assert.deepEqual(h.interrupted.at(-1), ['remote']);
  h.stop();
});

test('when this side loses everything, the other person is not blamed', () => {
  const h = pulseSetup();
  h.pulseFrom('remote');
  h.stopLink();
  // Both went silent together, before the link counts as quiet: blame nobody.
  h.pass(PEER_SILENCE_MS + 1);
  assert.equal(h.state, 'connected');
  assert.deepEqual(h.interrupted, []);
  h.setLinkQuiet(true);
  h.pass(1000);
  assert.equal(h.state, 'reconnecting');
  // The classroom server answers first; that alone is no proof for video,
  // and the old silence must not now be pinned on the other person.
  h.setLinkQuiet(false);
  h.resumeLink();
  h.pass(100);
  assert.equal(h.state, 'reconnecting');
  h.pulseFrom('remote');
  assert.equal(h.state, 'connected');
  assert.deepEqual(h.interrupted, []);
  h.stop();
});

test('a quiet classroom server alone does not mean the call is down', () => {
  const h = pulseSetup({ linkQuiet: true });
  h.pulseFrom('remote');
  h.pass(1000);
  assert.equal(h.state, 'connected');
  h.stop();
});

test('a short Wi-Fi drop recovers without the channel reopening', () => {
  const h = pulseSetup();
  h.pulseFrom('remote');
  h.network('offline');
  assert.equal(h.state, 'reconnecting');
  h.network('online');
  assert.equal(h.state, 'reconnecting');
  h.pulseFrom('remote');
  assert.equal(h.state, 'connected');
  assert.equal(h.timers.size, 0);
  h.stop();
});

test('someone who put the page in the background, or runs an older version, is not called interrupted', () => {
  const h = pulseSetup();
  h.pass(60000); // never sent a pulse
  assert.deepEqual(h.interrupted, []);
  h.pulseFrom('remote', true);
  h.pass(60000);
  assert.equal(h.state, 'connected');
  assert.deepEqual(h.interrupted, []);
  h.stop();
});

test('someone who leaves stops being reported as interrupted', () => {
  const h = pulseSetup();
  h.pulseFrom('remote');
  h.pass(PEER_SILENCE_MS + 1);
  h.emit('participantLeft', { id: 'remote' });
  assert.deepEqual(h.interrupted.at(-1), []);
  assert.equal(h.state, 'waiting');
  h.stop();
});

test('a call that leaves and joins again by itself reports its state again', () => {
  const h = pulseSetup();
  assert.equal(h.state, 'connected');
  const before = h.states.length;
  h.emit('videoConferenceLeft');
  h.emit('videoConferenceJoined', { id: 'local' });
  h.emit('dataChannelOpened');
  assert.ok(h.states.length > before);
  assert.equal(h.state, 'connected');
  h.stop();
});

test('pulses are only sent into a joined call with a bridge channel and someone to hear them', () => {
  const h = pulseSetup();
  h.sent.length = 0;
  h.pass(10);
  assert.equal(h.sent.length, 1);
  assert.deepEqual(h.sent[0].slice(0, 2), ['sendEndpointTextMessage', '']);
  h.emit('participantLeft', { id: 'remote' });
  h.pass(10);
  h.emit('participantJoined', { id: 'remote' });
  h.emit('dataChannelClosed');
  h.pass(10);
  assert.equal(h.sent.length, 1);
  h.stop();
});

test('only Speexify pulses are read from call messages', () => {
  const wrap = text => ({ data: { senderInfo: { id: 'a' }, eventData: { text } } });
  assert.deepEqual(readCallPulse(wrap(buildCallPulse())), { participantId: 'a', hidden: false });
  assert.equal(readCallPulse(wrap('hello')), null);
  assert.equal(readCallPulse(wrap('{"speexify":"other"}')), null);
  assert.equal(readCallPulse(wrap('x'.repeat(600))), null);
  assert.equal(readCallPulse({ eventData: { text: buildCallPulse() } }), null);
  assert.equal(readCallPulse(null), null);
});
