// lib/classroomScreenBridge.mjs
//
// Sends a shared screen through the video server, for lessons with more than
// one viewer. Sharing directly, the presenter uploads one copy per viewer,
// which a home connection cannot keep up with. Here they upload one copy and
// the server sends it on.
//
// It joins a separate room that carries only the screen, using the video
// server's own library in this page (the call itself stays in its iframe), so
// the screen can still be shown in the content panel.

const JOIN_TIMEOUT_MS = 15000;
let libraryPromise = null;

/** Loads lib-jitsi-meet from the video server, so its version always matches. */
export function loadJitsiLibrary(domain, { environment = window } = {}) {
  // external_api.js creates a JitsiMeetJS.app namespace even when the
  // conferencing library has never loaded. The screen room needs both APIs.
  const loaded = () => typeof environment.JitsiMeetJS?.JitsiConnection === "function"
    && typeof environment.JitsiMeetJS?.init === "function";
  if (loaded()) return Promise.resolve(environment.JitsiMeetJS);
  if (!libraryPromise) {
    libraryPromise = new Promise((resolve, reject) => {
      const script = environment.document.createElement("script");
      script.src = `https://${domain}/libs/lib-jitsi-meet.min.js`;
      script.async = true;
      script.onload = () => (loaded()
        ? resolve(environment.JitsiMeetJS)
        : reject(new Error("The screen sharing library did not load")));
      script.onerror = () => {
        script.remove();
        reject(new Error("The screen sharing library could not be loaded"));
      };
      environment.document.head.appendChild(script);
    }).catch((error) => {
      // Let the next share try again.
      libraryPromise = null;
      throw error;
    });
  }
  return libraryPromise;
}

const initialised = new WeakSet();

function connectionOptions({ domain, roomName }) {
  return {
    hosts: { domain, muc: `muc.${domain}` },
    serviceUrl: `wss://${domain}/xmpp-websocket?room=${encodeURIComponent(roomName)}`,
    bridgeChannel: { preferSctp: true },
  };
}

// Text stays readable with one sharp picture, and every viewer wants the same
// one, so no extra sizes are sent.
const CONFERENCE_OPTIONS = {
  p2p: { enabled: false },
  bridgeChannel: { preferSctp: true },
  disableSimulcast: true,
  channelLastN: -1,
  disableAudioLevels: true,
  enableNoAudioDetection: false,
  enableNoisyMicDetection: false,
};

/**
 * Joins the screen room. The presenter passes `stream`; viewers pass
 * `presenterId` and get `onStream(stream | null)`. Only tracks from that id
 * are used: it comes from the presenter's server-stamped announcement, while
 * anyone admitted to the lesson could send something into this room.
 *
 * Resolves to { id, leave }. `onLost` is called at most once, if the room is
 * lost later (never because of `leave`).
 */
export async function joinScreenBridge({
  access,
  stream = null,
  presenterId = null,
  onStream = () => {},
  onViewerCount = () => {},
  onLost = () => {},
  loadLibrary = loadJitsiLibrary,
  createStream = (tracks) => new MediaStream(tracks),
  timeoutMs = JOIN_TIMEOUT_MS,
}) {
  const Jitsi = await loadLibrary(access.domain);
  if (!initialised.has(Jitsi)) {
    initialised.add(Jitsi);
    Jitsi.setLogLevel?.(Jitsi.logLevels?.ERROR);
    Jitsi.init({ disableAudioLevels: true, enableAnalyticsLogging: false, enableWindowOnErrorHandler: false });
  }
  const { conference: conferenceEvents, connection: connectionEvents } = Jitsi.events;
  const connection = new Jitsi.JitsiConnection(null, access.jwt, connectionOptions(access));
  let conference = null;
  let localTracks = [];
  let closed = false;
  let joined = false;
  const remoteTracks = new Map(); // track -> its MediaStreamTrack

  const leave = async () => {
    if (closed) return;
    closed = true;
    try {
      await conference?.leave();
    } catch {
      // Already gone.
    }
    for (const track of localTracks) {
      try {
        await track.dispose();
      } catch {
        // Already disposed.
      }
    }
    try {
      await connection.disconnect();
    } catch {
      // Already disconnected.
    }
  };
  const publishRemote = () => {
    const tracks = [...remoteTracks.values()];
    // Sound on its own is not a shared screen.
    onStream(tracks.some((track) => track.kind === "video") ? createStream(tracks) : null);
  };

  let timer = null;
  try {
    await new Promise((resolve, reject) => {
      const lost = () => {
        if (closed) return;
        if (!joined) {
          reject(new Error("The screen room could not be joined"));
          return;
        }
        void leave();
        onLost();
      };
      timer = setTimeout(() => reject(new Error("Joining the screen room took too long")), timeoutMs);

      const joinConference = async () => {
        conference = connection.initJitsiConference(access.roomName, CONFERENCE_OPTIONS);
        const countViewers = () => {
          if (stream && !closed) onViewerCount(conference.getParticipants().length);
        };
        conference.on(conferenceEvents.CONFERENCE_JOINED, () => {
          joined = true;
          countViewers();
          resolve();
        });
        conference.on(conferenceEvents.CONFERENCE_FAILED, lost);
        conference.on(conferenceEvents.KICKED, lost);
        conference.on(conferenceEvents.USER_JOINED, countViewers);
        conference.on(conferenceEvents.USER_LEFT, (id) => {
          countViewers();
          if (presenterId && id === presenterId) lost();
        });
        if (stream) {
          // Copies: the library stops its tracks when it is done, and the
          // originals also feed the presenter's preview and direct viewers.
          localTracks = Jitsi.createLocalTracksFromMediaStreams(stream.getTracks().map((source) => {
            const track = source.clone();
            if (track.kind === "video" && "contentHint" in track) track.contentHint = "detail";
            return {
              deviceId: "",
              mediaType: track.kind,
              sourceType: "screen",
              sourceId: `speexify-${track.id}`,
              videoType: track.kind === "video" ? "desktop" : undefined,
              stream: createStream([track]),
            };
          }));
          for (const track of localTracks) await conference.addTrack(track);
        } else {
          conference.on(conferenceEvents.TRACK_ADDED, (track) => {
            if (closed || track.isLocal() || track.getParticipantId() !== presenterId) return;
            remoteTracks.set(track, track.getTrack());
            publishRemote();
          });
          conference.on(conferenceEvents.TRACK_REMOVED, (track) => {
            if (!closed && remoteTracks.delete(track)) publishRemote();
          });
          conference.setReceiverConstraints?.({ lastN: -1, defaultConstraints: { maxHeight: 2160 } });
        }
        conference.join();
      };

      connection.addEventListener(connectionEvents.CONNECTION_ESTABLISHED, () => joinConference().catch(reject));
      connection.addEventListener(connectionEvents.CONNECTION_FAILED, lost);
      connection.addEventListener(connectionEvents.CONNECTION_DISCONNECTED, lost);
      connection.connect();
    });
  } catch (error) {
    await leave();
    throw error;
  } finally {
    clearTimeout(timer);
  }
  return { id: conference.myUserId(), leave };
}
