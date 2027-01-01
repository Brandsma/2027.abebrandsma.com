/* global io */
// Connection layer shared by the three views. It reconnects forever, re-introduces itself after every
// reconnect (the server then sends a fresh full snapshot) and keeps a server-clock offset for timers.

// Pages under /test/ and the bingo card talk to the test bench, everything else to the real quiz.
export const TEST = /^\/(test\/|bingo)/.test(location.pathname);
// Test phones share one browser, so each keeps its own storage.
const testToken = new URLSearchParams(location.search).get('token') || '';
const PREFIX = location.pathname.startsWith('/test/') ? `test:${testToken}:` : '';

let offset = 0;
export const serverNow = () => Date.now() + offset;

// The host can pause or stretch a phase while it is on the screen, so timers always look at the newest snapshot
// of their run and not at the one they were made with.
let newest = null;
export const live = (state) => (state.run && newest?.run === state.run ? newest : state);
/** Milliseconds since this phase started, without the time it was paused. */
export const elapsed = (state) => {
  const s = live(state);
  return (s.pausedAt ?? serverNow()) - s.phaseStartedAt;
};
/** Milliseconds until the deadline. */
export const timeLeft = (state) => {
  const s = live(state);
  return s.deadline - (s.pausedAt ?? serverNow());
};

async function syncClock(socket) {
  let best = Infinity;
  for (let i = 0; i < 5; i++) {
    const t0 = Date.now();
    try {
      const server = await socket.timeout(3000).emitWithAck('time', null);
      const rtt = Date.now() - t0;
      if (rtt < best) {
        best = rtt;
        offset = server - (t0 + rtt / 2);
      }
    } catch {
      /* ignore a lost ping */
    }
  }
}

export function connect({ role, hello = () => ({}), onState, onStatus = () => {}, onHello = () => {}, onKicked }) {
  const socket = io(TEST ? '/test' : '/', { reconnectionDelayMax: 3000 });
  let connected = false;
  // Resolves once the server knows who we are on the current connection.
  let ready;
  let markReady = null;
  // A promise that is still open stays: requests are waiting for it, and they go on after the reconnect.
  const resetReady = () => {
    if (!markReady) ready = new Promise((r) => (markReady = r));
  };
  resetReady();

  socket.on('connect', async () => {
    connected = true;
    onStatus(true);
    const { id } = socket;
    const res = await socket.timeout(8000).emitWithAck('hello', { role, ...hello() }).catch(() => null);
    if (socket.id !== id) return; // lost again in the meantime; the next connection introduces itself
    if (!res) return socket.disconnect().connect();
    onHello(res);
    markReady?.();
    markReady = null;
    syncClock(socket);
  });
  socket.on('disconnect', () => {
    connected = false;
    resetReady();
    onStatus(false);
  });
  socket.on('state', (s) => {
    // Coarse fallback until the precise sync finishes.
    if (offset === 0 && s.serverTime) offset = s.serverTime - Date.now();
    newest = s;
    onState(s);
  });
  if (onKicked) socket.on('kicked', onKicked);

  // Phones freeze background tabs; when the page comes back, reconnect immediately.
  // Sometimes the connection only looks alive, so ask for a sign of life.
  let probing = false;
  const wake = async () => {
    if (document.visibilityState !== 'visible') return;
    if (!socket.connected) return socket.connect();
    if (probing) return;
    probing = true;
    const { id } = socket;
    const alive = await socket.timeout(3000).emitWithAck('time', null).catch(() => null);
    probing = false;
    if (!alive && socket.id === id) socket.disconnect().connect();
  };
  document.addEventListener('visibilitychange', wake);
  window.addEventListener('focus', wake);
  window.addEventListener('online', wake);

  return {
    socket,
    get connected() {
      return connected;
    },
    /** Emit with acknowledgement, retrying through disconnects until the server answers. */
    async request(event, payload, { tries = 6 } = {}) {
      for (let i = 0; i < tries; i++) {
        await ready;
        try {
          return await socket.timeout(5000).emitWithAck(event, payload);
        } catch {
          /* timed out: retry */
        }
      }
      return { ok: false, error: 'Connection problem, try again' };
    },
  };
}

export const awake = { on: false };
/** Keep the screen on while the page is visible (needs HTTPS or localhost). */
export function keepAwake() {
  let lock = null;
  let asking = false;
  const acquire = async () => {
    if (asking) return;
    asking = true;
    try {
      if ('wakeLock' in navigator && document.visibilityState === 'visible' && !lock) {
        lock = await navigator.wakeLock.request('screen');
        awake.on = true;
        lock.addEventListener('release', () => {
          lock = null;
          awake.on = false;
        });
      }
    } catch {
      /* not allowed yet: retry on next interaction */
    }
    asking = false;
  };
  document.addEventListener('visibilitychange', acquire);
  document.addEventListener('pointerdown', acquire);
  document.addEventListener('click', acquire); // iPhones only count a finished tap
  acquire();
}

export const store = {
  keys() {
    try {
      return Object.keys(localStorage).filter((k) => k.startsWith(PREFIX)).map((k) => k.slice(PREFIX.length));
    } catch {
      return [];
    }
  },
  get(k, fallback = null) {
    try {
      const v = localStorage.getItem(PREFIX + k);
      return v === null ? fallback : JSON.parse(v);
    } catch {
      return fallback;
    }
  },
  set(k, v) {
    try {
      localStorage.setItem(PREFIX + k, JSON.stringify(v));
    } catch {
      /* storage full or blocked */
    }
  },
  del(k) {
    try {
      localStorage.removeItem(PREFIX + k);
    } catch {
      /* ignore */
    }
  },
};
