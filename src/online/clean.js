import { FORMS } from '../forms.js';
import { CHAT_BURST, CHAT_GAP, CHAT_MAX, CHAT_WINDOW, NAME_MAX, X_MAX, Y_MAX } from './limits.js';

// Everything typed here or received from others passes through this file. It has no Phaser,
// DOM or Firebase in it: tools/check_online.mjs runs it in Node.

const HIDDEN = '[hidden]';
const EMAIL = /[^\s@]+\s*[@＠]\s*[^\s@]+/gu;
const LINK = /(?:https?|ftp):\/*\S*|\bwww\.\S+|\b[\p{L}\p{N}-]+(?:\.[\p{L}\p{N}-]+)*\.(?:com|net|org|io|me|co|th|app|dev|gg|ly|xyz|info|link|site|shop)\b\S*/giu;
const DIGITS = /\p{Nd}(?:[\s().+-]*\p{Nd}){6,}/gu;       // phone, card and ID numbers
const MARKS = /(\p{M}{3})\p{M}+/gu;                      // stacked marks; Thai needs two at most
const RESERVED = /^(admin|administrator|moderator|mod|system|server|owner|staff)\d*$/i;

// NFC, not NFKC: NFKC splits the Thai vowel am into two characters.
const plain = (v) => (typeof v === 'string' ? v.slice(0, 1000) : '').normalize('NFC')
  .replace(/\s+/gu, ' ')
  .replace(/[\p{C}\p{Zl}\p{Zp}]/gu, '')                  // control, zero-width, bidi override, lone surrogates
  .replace(MARKS, '$1');

// Cuts at a character boundary, counting UTF-16 units as the database rules do.
function cut(text, max) {
  let out = '';
  for (const ch of text) {
    if (out.length + ch.length > max) break;
    out += ch;
  }
  return out.trim();
}

// Returns '' when nothing usable is left.
export function cleanName(v) {
  const s = cut(plain(v).replace(/[^\p{L}\p{M}\p{N} _-]/gu, '').replace(MARKS, '$1').replace(/ +/g, ' ').trim(), NAME_MAX).normalize('NFC');
  if (!/[\p{L}\p{N}]/u.test(s) || (s.match(/\p{Nd}/gu) || []).length > 4) return '';
  return RESERVED.test(s.replace(/[ _-]/g, '')) ? '' : s;
}

export function cleanChat(v) {
  // Digits last: removing other characters can bring two runs together.
  const s = plain(v).replace(/[<>]/g, '').replace(EMAIL, HIDDEN).replace(/[@＠]/g, '')
    .replace(LINK, HIDDEN).replace(/:\/\//g, ' ').replace(DIGITS, HIDDEN);
  return cut(s.replace(/ +/g, ' ').trim(), CHAT_MAX);
}

export function randomName(rnd = Math.random) {
  const a = ['Amber', 'Quiet', 'Dusk', 'Pale', 'Small', 'Brave', 'Mossy', 'Copper'], b = ['Moth', 'Wick', 'Ember', 'Lamp', 'Cinder', 'Spark', 'Owl', 'Fern'];
  const pick = (l) => l[Math.floor(rnd() * l.length)];
  return `${pick(a)} ${pick(b)} ${10 + Math.floor(rnd() * 90)}`;
}

// A visitor's state from the network, or null when any part of it is malformed.
export function readPeer(v) {
  const n = cleanName(v?.n), num = (q, lo, hi) => Number.isFinite(q) && q >= lo && q <= hi;
  if (!n || !num(v.x, 0, X_MAX) || !num(v.y, 0, Y_MAX) || !Object.hasOwn(FORMS, v.f)) return null;
  if (typeof v.a !== 'string' || !/^[a-z_]{1,20}$/.test(v.a)) return null;
  return { n, x: v.x, y: v.y, f: v.f, a: v.a, l: v.l === true };
}

// Chat throttle. Returns 0 when a message may go out now, else the ms left to wait.
export class Throttle {
  constructor() { this.sent = []; }

  wait(now) {
    this.sent = this.sent.filter((t) => now - t < CHAT_WINDOW);
    const last = this.sent.at(-1) ?? -Infinity;
    const full = this.sent.length >= CHAT_BURST ? this.sent[0] + CHAT_WINDOW - now : 0;
    return Math.max(0, last + CHAT_GAP - now, full);
  }

  mark(now) { this.sent.push(now); }
}
