// Checks the online text filters and the chat throttle:
//   node --test tools/check_online.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Throttle, cleanChat, cleanName, randomName, readPeer } from '../src/online/clean.js';
import { CHAT_BURST, CHAT_GAP, CHAT_MAX, CHAT_WINDOW, NAME_MAX, PEERS_MAX, X_MAX, Y_MAX } from '../src/online/limits.js';

test('nicknames', () => {
  assert.equal(cleanName('  Amber   Moth '), 'Amber Moth');
  assert.equal(cleanName('น้ำใจ ที่รัก'), 'น้ำใจ ที่รัก');
  assert.equal(cleanName('<script>x'), 'scriptx');
  assert.equal(cleanName('a‮b​'), 'ab');
  assert.equal(cleanName('0812345678'), '');
  assert.equal(cleanName('๐๘๑๒๓๔๕๖'), '');
  for (const s of ['', '   ', '___', 'Admin', 'm o d', 'system1', null, 5, {}]) assert.equal(cleanName(s), '');
  assert.ok(cleanName('ź'.normalize('NFD') + '́'.repeat(40)).length < 6);
  assert.ok(cleanName('x'.repeat(99)).length === NAME_MAX);
  for (let i = 0; i < 200; i++) { const n = randomName(); assert.equal(cleanName(n), n); }
});

test('chat hides contact details and markup', () => {
  for (const s of ['a@b.com', 'me at x.y+z@mail.co.th ok', 'http://a.b/c', 'www.foo.bar', 'go to foo.com/x', 'call 081-234-5678', '๐๘๑ ๒๓๔ ๕๖๗๘', '1 2 3 4 5 6 7', '12345<67', '123@4567 8']) {
    const out = cleanChat(s);
    assert.match(out, /\[hidden\]/, s);
    assert.doesNotMatch(out, /@|:\/\/|[<>]|\p{Nd}{7}/u, s);
  }
  for (const s of ['hello there', 'สวัสดี ที่นี่น้ำใส', 'lamp 3/8 lit!', 'ok... good', '555']) assert.equal(cleanChat(s), s);
  assert.ok(cleanChat('🔥'.repeat(200)).length <= CHAT_MAX);
  assert.ok(!/[\uD800-\uDBFF]$/.test(cleanChat(`x${'🔥'.repeat(200)}`)));
});

test('cleaned text is stable and always passes the server patterns', () => {
  const bits = ['<', '>', '@', ':', '/', '//', '.', '1', '23', '4567', ' ', '-', 'a', 'ก', '้', '\u0000', '\n', '​', '🔥', 'http', 'com', '(', ')', '+'];
  for (let i = 0; i < 30000; i++) {
    const raw = Array.from({ length: 1 + (i % 30) }, () => bits[Math.floor(Math.random() * bits.length)]).join('');
    const m = cleanChat(raw), n = cleanName(raw);
    assert.doesNotMatch(m, /[\x00-\x1f\x7f<>@]|:\/\/|[0-9]([ .()+-]*[0-9]){6}/, JSON.stringify(raw));
    assert.doesNotMatch(n, /[\x00-\x1f\x7f<>@.:/]|[0-9]{5}/, JSON.stringify(raw));
    assert.equal(cleanName(n), n);
  }
});

test('malformed peers are dropped', () => {
  const ok = { n: 'Moth', x: 1, y: 2, f: 'wick', a: 'idle_side', l: true };
  assert.deepEqual(readPeer(ok), ok);
  for (const bad of [null, 'x', { ...ok, x: NaN }, { ...ok, x: 1e9 }, { ...ok, y: '2' }, { ...ok, f: 'constructor' }, { ...ok, f: 'nope' }, { ...ok, a: '../x' }, { ...ok, n: '@@' }]) assert.equal(readPeer(bad), null);
});

test('throttle', () => {
  const t = new Throttle();
  assert.equal(t.wait(0), 0);
  t.mark(0);
  assert.equal(t.wait(1000), CHAT_GAP - 1000);
  for (let i = 1; i < CHAT_BURST; i++) { assert.equal(t.wait(i * CHAT_GAP), 0); t.mark(i * CHAT_GAP); }
  assert.ok(t.wait(CHAT_BURST * CHAT_GAP) > 0);
  assert.equal(t.wait(CHAT_WINDOW), 0);
});

test('limits match the database rules, and every map position fits', () => {
  const rules = readFileSync(new URL('../firebase/database.rules.json', import.meta.url), 'utf8');
  for (const s of [`limitToFirst <= ${PEERS_MAX}`, `length <= ${NAME_MAX}`, `length <= ${CHAT_MAX}`, `now - ${CHAT_GAP}`, `<= ${X_MAX}`, `<= ${Y_MAX}`]) assert.ok(rules.includes(s), s);
  for (const [f, tile] of [['realm', 16], ['world', 16]]) {
    const m = JSON.parse(readFileSync(new URL(`../maps/${f}.json`, import.meta.url)));
    assert.ok(m.w * tile <= X_MAX && m.h * tile <= Y_MAX, f);
  }
});
