// Runs database.rules.json in the emulator: pnpm test (from firebase/).
import { after, before, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, assertSucceeds, assertFails } from '@firebase/rules-unit-testing';
import { get, limitToFirst, orderByKey, query, ref, remove, serverTimestamp, set, update } from 'firebase/database';
import { cleanChat, cleanName } from '../../src/online/clean.js';
import { CHAT_GAP, CHAT_MAX, NAME_MAX, PEERS_MAX, X_MAX, Y_MAX } from '../../src/online/limits.js';

const rules = readFileSync(new URL('../database.rules.json', import.meta.url), 'utf8');
const ROOM = 'realm-town', now = serverTimestamp();
const me = { n: 'Amber Moth', x: 10, y: 20, f: 'wick', a: 'idle_side', l: false, t: now };
let env;
const as = (uid, provider = 'anonymous') => env.authenticatedContext(uid, { firebase: { sign_in_provider: provider } }).database();
const put = (db, uid, v, room = ROOM) => set(ref(db, `presence/${room}/${uid}`), v);
const say = (db, uid, m, extra = {}) => update(ref(db), { [`chat/${ROOM}/${uid}`]: { n: 'Amber Moth', m, t: now, ...extra }, [`rate/${uid}`]: now });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

before(async () => { env = await initializeTestEnvironment({ projectId: 'demo-hello-world', database: { rules, host: '127.0.0.1', port: 9000 } }); });
beforeEach(() => env.clearDatabase());
after(() => env.cleanup());

test('a visitor writes and removes only their own presence', async () => {
  const a = as('a');
  await assertSucceeds(put(a, 'a', me));
  await assertFails(put(a, 'b', me));
  await assertFails(put(as('b'), 'a', me));
  await assertSucceeds(remove(ref(a, `presence/${ROOM}/a`)));
});

test('only anonymous accounts may take part', async () => {
  await assertFails(put(env.unauthenticatedContext().database(), 'a', me));
  await assertFails(put(as('a', 'google.com'), 'a', me));
  await assertFails(get(query(ref(env.unauthenticatedContext().database(), `presence/${ROOM}`), orderByKey(), limitToFirst(1))));
});

test('presence has exactly the known fields, in range', async () => {
  const a = as('a');
  for (const bad of [{ email: 'x' }, { n: '' }, { n: 'x'.repeat(NAME_MAX + 1) }, { n: 'a@b' }, { n: '<b>' }, { n: '08123' }, { n: 5 },
    { x: -1 }, { x: X_MAX + 1 }, { y: Y_MAX + 1 }, { x: '1' }, { f: 'A/b' }, { a: '../x' }, { l: 1 }, { t: 1 }]) {
    await assertFails(put(a, 'a', { ...me, ...bad }));
  }
  const { l, ...short } = me;
  await assertFails(put(a, 'a', short));
  await assertFails(put(a, 'a', me, 'elsewhere'));
  await assertSucceeds(put(a, 'a', { ...me, n: 'x'.repeat(NAME_MAX), x: X_MAX, y: Y_MAX }));
});

test('rooms can only be read in small pages', async () => {
  const a = as('a'), room = ref(a, `presence/${ROOM}`);
  await assertSucceeds(get(query(room, orderByKey(), limitToFirst(PEERS_MAX))));
  await assertFails(get(query(room, orderByKey(), limitToFirst(PEERS_MAX + 1))));
  await assertFails(get(room));
  for (const path of ['/', 'presence', 'chat', 'rate', 'rate/a']) await assertFails(get(ref(a, path)));
});

test('chat needs its rate stamp and respects the gap', async () => {
  const a = as('a');
  await assertFails(set(ref(a, `chat/${ROOM}/a`), { n: 'A', m: 'hi', t: now }));
  await assertSucceeds(say(a, 'a', 'hello'));
  await assertFails(say(a, 'a', 'too soon'));
  // Clearing the message or the stamp does not reset the timer.
  await assertSucceeds(remove(ref(a, `chat/${ROOM}/a`)));
  await assertFails(remove(ref(a, 'rate/a')));
  await assertFails(say(a, 'a', 'still too soon'));
  await assertFails(set(ref(a, 'rate/a'), 1));
  await sleep(CHAT_GAP + 100);
  await assertSucceeds(say(a, 'a', 'later'));
  await assertFails(say(as('b'), 'a', 'as someone else'));
});

// Control characters are not in this list: rules regexes have no escape for them. clean.js strips them on receipt.
test('chat refuses long text, markup, links, addresses and phone numbers', async () => {
  const a = as('a');
  for (const bad of ['', 'x'.repeat(CHAT_MAX + 1), '<b>', 'a@b.co', 'https://x.y', '081-234-5678']) await assertFails(say(a, 'a', bad));
  await assertFails(say(a, 'a', 'hi', { email: 'x' }));
  await assertSucceeds(say(a, 'a', 'x'.repeat(CHAT_MAX)));
});

test('whatever the client cleans, the rules accept', async () => {
  const raw = ['สวัสดีครับ น้ำใจดีที่นี่', '👩‍🚀🔥'.repeat(60), 'ก'.repeat(300), 'mail me a@b.com 081 234 5678', '<i>x</i>://y', '日本語テスト', 'é'.repeat(200), '12345<67'];
  for (const [i, text] of raw.entries()) {
    const uid = `u${i}`, m = cleanChat(text), n = cleanName(text) || 'Moth';
    assert.ok(m);
    await assertSucceeds(say(as(uid), uid, m));
    await assertSucceeds(put(as(uid), uid, { ...me, n }));
  }
});
