// Works out whether this person's video call is working, and if not, whose
// connection is the problem.
//
// The iframe API does NOT forward lib-jitsi-meet's connectionInterrupted /
// connectionRestored events, and joining the conference says nothing about
// media. These are the signals it does give, and what each one is worth:
//
// - dataChannelOpened / p2pStatusChanged: a path is up.
// - dataChannelClosed: rarely arrives. In measured outages of up to 100 s the
//   bridge channel stayed "open" throughout.
// - peerConnectionFailure: one path (peer-to-peer or bridge) failed. It is NOT
//   the end of the call: Jitsi moves to the other path or restarts this one,
//   and media returned within seconds of the network coming back. Recovery
//   often raises no event at all, so a failure only means "needs proof".
// - A pulse: every client sends a tiny message over the bridge channel every
//   2 s. Hearing one from anyone proves this client's path works again.
//
// When someone goes quiet, the classroom's own server connection (a separate
// route) tells the two cases apart. They are only reported as interrupted if
// that connection was heard *after* their last pulse (`getLinkHeardAt`): at
// the start of an outage here, both simply stop at about the same time. If it
// went quiet too (`isLinkQuiet`), the problem is here. Otherwise nobody is
// blamed until it is clear.
//
// In a direct (peer-to-peer) call, pulses and media take different routes: the
// route to the video server can fail while sound and picture are fine. So
// before someone is reported there, they are asked over the classroom
// connection (`askPeer`), and "my call is working" clears them. Without a
// direct path, pulses and media share a route and the answer is not used.

export const CALL_PULSE_MS = 2000;
export const PEER_SILENCE_MS = 7000;
// Longer than one classroom ping interval (3 s) plus a slow answer.
export const LINK_PROOF_MARGIN_MS = 3500;
// Asked after two missed pulses, so the answer is in before anyone is named.
export const PEER_ASK_AFTER_MS = 4500;
const PEER_ANSWER_WAIT_MS = 2000;
const PULSE_KIND = 'call-alive';

export function buildCallPulse({ hidden = false } = {}) {
  return JSON.stringify({ speexify: PULSE_KIND, hidden: Boolean(hidden) });
}

/** { participantId, hidden } for a Speexify pulse, or null for anything else. */
export function readCallPulse(event) {
  const payload = event?.data || event;
  const participantId = payload?.senderInfo?.id;
  const text = payload?.eventData?.text;
  if (!participantId || typeof text !== 'string' || text.length > 500) return null;
  try {
    const message = JSON.parse(text);
    if (message?.speexify !== PULSE_KIND) return null;
    return { participantId: String(participantId), hidden: message.hidden === true };
  } catch {
    return null;
  }
}

export function monitorClassroomConnection(api, {
  onStateChange,
  onTransportReady,
  onUnavailable,
  onPathFailure = () => {},
  onPeersInterrupted = () => {},
  isLinkQuiet = () => false,
  getLinkHeardAt = () => 0,
  askPeer = null,
  getPeerAnswer = () => null,
  timeoutMs = 20000,
  environment = window,
  now = () => Date.now(),
}) {
  let joined = false;
  let bridgeOpen = false;
  let p2pActive = false;
  // A path that failed, or went through an outage, must show it works again.
  let bridgeUnproven = false;
  let p2pUnproven = false;
  let everUp = false;
  let online = environment.navigator?.onLine !== false;
  let disposed = false;
  let timer = null;
  let pulseTimer = null;
  let unavailable = false;
  let lastState;
  let lastInterrupted = '';
  const participants = new Set();
  const heard = new Map(); // participant id -> { at, hidden }
  const listeners = [];

  const clearTimer = () => {
    if (timer !== null) environment.clearTimeout(timer);
    timer = null;
  };
  const publish = state => {
    if (disposed || state === lastState) return;
    lastState = state;
    onStateChange(state);
  };
  const publishInterrupted = ids => {
    const key = [...ids].sort().join('|');
    if (disposed || key === lastInterrupted) return;
    lastInterrupted = key;
    onPeersInterrupted(ids);
  };
  const isFreshFor = (id, ms) => heard.has(id) && now() - heard.get(id).at < ms;
  const isFresh = id => isFreshFor(id, PEER_SILENCE_MS);
  // Only people running a version that sends pulses can be "quiet".
  const pulsingPeers = () => [...participants].filter(id => heard.has(id) && !heard.get(id).hidden);
  const askedAt = new Map(); // participant id -> first question of this silence
  const answerSettles = () => Boolean(askPeer) && p2pActive && !p2pUnproven;
  const askQuietPeers = () => {
    for (const id of [...askedAt.keys()]) if (isFreshFor(id, PEER_ASK_AFTER_MS)) askedAt.delete(id);
    if (!answerSettles()) return;
    for (const id of pulsingPeers()) {
      if (isFreshFor(id, PEER_ASK_AFTER_MS)) continue;
      if (!askedAt.has(id)) askedAt.set(id, now());
      askPeer(id);
    }
  };
  const isCleared = id => {
    if (!answerSettles()) return false;
    const answer = getPeerAnswer(id);
    if (answer?.ok && answer.at > heard.get(id).at && now() - answer.at < PEER_SILENCE_MS) return true;
    // Give them a moment to answer before saying anything.
    return !(answer && answer.at > heard.get(id).at) &&
      (!askedAt.has(id) || now() - askedAt.get(id) < PEER_ANSWER_WAIT_MS);
  };
  const isInterrupted = id => !isFresh(id) &&
    getLinkHeardAt() - heard.get(id).at > LINK_PROOF_MARGIN_MS && !isCleared(id);
  const markUnproven = () => { bridgeUnproven = true; p2pUnproven = true; };
  const markProven = () => { bridgeUnproven = false; p2pUnproven = false; };

  const update = () => {
    if (disposed || !joined) return;
    const pulsing = pulsingPeers();
    const allQuiet = pulsing.length > 0 && !pulsing.some(isFresh);
    // Nobody heard, and the classroom server unreachable too: it is this side.
    const selfQuiet = allQuiet && isLinkQuiet();
    if (selfQuiet) markUnproven();
    const pathUp = (bridgeOpen && !bridgeUnproven) || (p2pActive && !p2pUnproven);

    if (online && pathUp && !selfQuiet) {
      clearTimer();
      unavailable = false;
      everUp = true;
      publish(participants.size ? 'connected' : 'waiting');
      // Without a working bridge channel here, silence says nothing about them.
      publishInterrupted(bridgeOpen && !bridgeUnproven ? pulsing.filter(isInterrupted) : []);
      onTransportReady();
      return;
    }
    publishInterrupted([]);
    if (online && !participants.size) {
      clearTimer();
      unavailable = false;
      publish('waiting');
      return;
    }
    if (unavailable) return;
    const interrupted = !online || selfQuiet || (everUp && (bridgeUnproven || p2pUnproven));
    publish(interrupted ? 'reconnecting' : 'connecting');
    if (timer !== null) return;
    timer = environment.setTimeout(() => {
      timer = null;
      if (disposed || !joined) return;
      unavailable = true;
      publish('failed');
      onUnavailable({ reason: online ? 'media_transport_timeout' : 'network_offline' }, { wasConnected: everUp });
    }, timeoutMs);
  };

  const sendPulse = () => {
    if (disposed || !joined || !bridgeOpen || !participants.size) return;
    try {
      api.executeCommand?.('sendEndpointTextMessage', '', buildCallPulse({
        hidden: environment.document?.visibilityState === 'hidden',
      }));
    } catch {
      // The call is going away; its own events say so.
    }
  };
  const listen = (name, callback) => {
    const guarded = event => { if (!disposed) callback(event); };
    api.addListener(name, guarded);
    listeners.push([name, guarded]);
  };
  const participantId = participant => participant?.id || participant?.participantId;
  listen('participantJoined', participant => {
    const id = participantId(participant);
    if (id) participants.add(String(id));
    update();
  });
  listen('participantLeft', participant => {
    const id = participantId(participant);
    if (id) {
      participants.delete(String(id));
      heard.delete(String(id));
    }
    update();
  });
  listen('videoConferenceJoined', event => {
    joined = true;
    // Participants can arrive before the local join event.
    const localId = event?.id || api.getCurrentUserID?.();
    for (const participant of api.getParticipantsInfo?.() || []) {
      const id = participantId(participant);
      if (id && String(id) !== String(localId)) participants.add(String(id));
    }
    if (localId) participants.delete(String(localId));
    update();
  });
  listen('videoConferenceLeft', () => {
    joined = false;
    bridgeOpen = false;
    p2pActive = false;
    markProven();
    participants.clear();
    heard.clear();
    clearTimer();
    unavailable = false;
    publishInterrupted([]);
    // The same call can join again by itself; report its state afresh then.
    lastState = undefined;
  });
  listen('dataChannelOpened', () => { bridgeOpen = true; markProven(); sendPulse(); update(); });
  listen('dataChannelClosed', () => { bridgeOpen = false; update(); });
  listen('p2pStatusChanged', event => {
    p2pActive = event?.isP2p === true;
    if (p2pActive) p2pUnproven = false;
    update();
  });
  listen('peerConnectionFailure', event => {
    const isP2P = event?.isP2P === true;
    if (isP2P) p2pUnproven = true;
    else bridgeUnproven = true;
    onPathFailure({ isP2P, wasConnected: event?.wasConnected === true });
    update();
  });
  listen('endpointTextMessageReceived', event => {
    const pulse = readCallPulse(event);
    if (!pulse) return;
    heard.set(pulse.participantId, { at: now(), hidden: pulse.hidden });
    if (!online) return;
    markProven();
    update();
  });
  const offline = () => {
    online = false;
    markUnproven();
    update();
  };
  const onlineAgain = () => { online = true; update(); };
  // Phones suspend a hidden page. Say so before that happens, so the others
  // are not told this person's connection broke.
  const visibilityChanged = () => sendPulse();
  environment.addEventListener('offline', offline);
  environment.addEventListener('online', onlineAgain);
  environment.document?.addEventListener?.('visibilitychange', visibilityChanged);
  if (typeof environment.setInterval === 'function') {
    pulseTimer = environment.setInterval(() => {
      sendPulse();
      if (joined && online) askQuietPeers();
      update();
    }, CALL_PULSE_MS);
  }

  return () => {
    disposed = true;
    clearTimer();
    if (pulseTimer !== null) environment.clearInterval?.(pulseTimer);
    for (const [name, listener] of listeners) api.removeListener?.(name, listener);
    environment.removeEventListener('offline', offline);
    environment.removeEventListener('online', onlineAgain);
    environment.document?.removeEventListener?.('visibilitychange', visibilityChanged);
  };
}
