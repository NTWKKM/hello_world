import { firebaseConfig, appCheckKey, SDK } from './config.js';
import { CONNECT_WAIT, PEERS_MAX } from './limits.js';

const EMULATOR = { apiKey: 'demo', projectId: 'demo-hello-world', databaseURL: 'http://127.0.0.1:9000?ns=demo-hello-world-default-rtdb' };
const lib = (name) => import(`https://www.gstatic.com/firebasejs/${SDK}/firebase-${name}.js`);

// Presence and chat over Firebase Realtime Database. Data layout and rules: firebase/HANDOFF.md.
// onLink(up) reports a lost or restored connection.
export async function connect(emulator, onLink) {
  const [A, U, D] = await Promise.all([lib('app'), lib('auth'), lib('database')]);
  const app = A.initializeApp(emulator ? EMULATOR : firebaseConfig, 'online');
  try {
    if (appCheckKey && !emulator) {
      const C = await lib('app-check');
      C.initializeAppCheck(app, { provider: new C.ReCaptchaEnterpriseProvider(appCheckKey), isTokenAutoRefreshEnabled: true });
    }
    return await start(app, A, U, D, emulator, onLink);
  } catch (e) {
    await A.deleteApp(app).catch(() => {});              // also ends the SDK's endless retries
    throw e;
  }
}

async function start(app, A, U, D, emulator, onLink) {
  // Session persistence: one anonymous id per tab, forgotten when the tab closes.
  const auth = U.initializeAuth(app, { persistence: U.browserSessionPersistence });
  const db = D.getDatabase(app);
  if (emulator) U.connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  await auth.authStateReady();
  const user = auth.currentUser ?? (await U.signInAnonymously(auth)).user;
  const id = user.uid;
  const quiet = () => {};                               // a refused or late write must never stop the game

  let room = null, last = null, offs = [], skew = 0, seq = 0;
  const at = (kind) => D.ref(db, `${kind}/${room}/${id}`);
  const arm = () => { for (const r of [at('presence'), at('chat'), D.ref(db, `rate/${id}`)]) D.onDisconnect(r).remove().catch(quiet); };
  const push = () => D.set(at('presence'), { ...last, t: D.serverTimestamp() }).catch(quiet);

  const offSkew = D.onValue(D.ref(db, '.info/serverTimeOffset'), (s) => { skew = s.val() || 0; });
  // After a dropped connection the server has already removed our entry: put it back.
  // Signing in does not mean the database took us: it may be full, over quota or unreachable.
  let up = false, opened;
  const open = new Promise((r) => { opened = r; });
  const offLink = D.onValue(D.ref(db, '.info/connected'), (s) => {
    const was = up;
    up = s.val() === true;
    if (up) opened(true);
    if (up && room) { arm(); if (last) push(); }
    if (up !== was) onLink(up);
  });
  if (!await Promise.race([open, new Promise((r) => setTimeout(r, CONNECT_WAIT, false))])) {
    offSkew();
    offLink();
    throw new Error('database did not answer');
  }

  const net = {
    id,
    enter(name, on) {
      net.leave();
      room = name;
      const mine = ++seq, live = (fn) => (s) => { if (mine === seq && s.key !== id) fn(s); };
      const near = (kind) => D.query(D.ref(db, `${kind}/${room}`), D.orderByKey(), D.limitToFirst(PEERS_MAX));
      const peer = live((s) => on.peer(s.key, s.val())), said = live((s) => {
        const m = s.val();
        if (Date.now() + skew - m.t < 8000) on.chat(s.key, m);      // skip what was said before we came
      });
      offs = [
        D.onChildAdded(near('presence'), peer, quiet), D.onChildChanged(near('presence'), peer, quiet),
        D.onChildRemoved(near('presence'), live((s) => on.gone(s.key)), quiet),
        D.onChildAdded(near('chat'), said, quiet), D.onChildChanged(near('chat'), said, quiet),
      ];
      arm();
    },
    put(state) { last = state; if (room) push(); },
    // The message and its rate stamp go in one write, so neither is accepted without the other.
    say: (n, m) => D.update(D.ref(db), {
      [`chat/${room}/${id}`]: { n, m, t: D.serverTimestamp() }, [`rate/${id}`]: D.serverTimestamp(),
    }),
    leave() {
      if (!room) return;
      for (const off of offs) off();
      const jobs = ['presence', 'chat'].map((kind) => {
        D.onDisconnect(at(kind)).cancel().catch(quiet);
        return D.remove(at(kind)).catch(quiet);
      });
      room = last = null;
      offs = [];
      seq++;
      return Promise.all(jobs);
    },
    // forget: also delete the anonymous account and the rate stamp.
    async stop(forget) {
      const soon = (job) => Promise.race([job, new Promise((r) => setTimeout(r, 2000))]);   // writes wait forever while offline
      await soon(net.leave());
      offSkew();
      offLink();
      if (forget) {
        await soon(D.remove(D.ref(db, `rate/${id}`)).catch(quiet));
        await soon(user.delete().catch(quiet));
      }
      await A.deleteApp(app).catch(quiet);
    },
  };
  return net;
}
