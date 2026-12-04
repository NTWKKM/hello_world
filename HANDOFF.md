# Handoff: online layer (not in the game)

The game is single-player. An online layer (ghosts of other visitors, nicknames, chat) was built in
`d7d1a37` and then removed. No Firebase project was ever created and nothing was deployed, so
there is no server, account or data to clean up. This file keeps the approach for a later attempt.

The Phaser game it was written for has since been replaced by Tidewake (three.js). The hook below
listened to Phaser's `poststep`; today it would hang off the frame loop in `src/main.js`, and rooms
would follow `zoneAt()` in `src/level.js`.

## Getting the code back

Commit `d7d1a37` has the full client, rules, emulator tests and setup steps:

```bash
git show d7d1a37:firebase/HANDOFF.md      # setup steps
git show d7d1a37 --stat                   # every file it added or touched
git checkout d7d1a37 -- src/online firebase firebase.json .firebaserc tools/check_online.mjs
```

Then re-apply by hand its small edits to `index.html` (the `#net` panel), `src/main.js`, `sw.js`,
`.gitignore` and `CREDITS.md`.

## Scope

- Other visitors in the same room appear as translucent, tinted copies of the sprite with a nickname.
  They do not collide, fight or share progress.
- Chat is one short message per player, shown as a bubble and a six-line log. No history.
- Opt-in: nothing is loaded or sent until the player picks a nickname and joins.
- Any failure leaves the player in the single-player game.

## Shape

| Part | Approach |
|---|---|
| Hook | One object listens to the game's `poststep` event, so the scenes stay untouched |
| Room | `realm-{room id}` or `world-{zone group or id}`; zones sharing a screen share a room |
| Transport | Interface: `enter`, `put`, `say`, `leave`, `stop`. One Firebase version, one BroadcastChannel version for testing in two windows |
| Filters | Pure module without DOM, Phaser or Firebase, so Node can test it; used on send and on receive |
| Limits | One constants file, with a test that compares it with the database rules |
| Server | Firebase Realtime Database + anonymous sign-in, Spark plan. Rules are the only server-side code (Cloud Functions need Blaze) |
| SDK | Loaded from gstatic only on joining. Local modules go in the `sw.js` precache list |

```
presence/{room}/{uid}  n nickname, x, y, f form, a animation, l facing left, t server time
chat/{room}/{uid}      n nickname, m message, t server time     one slot, overwritten
rate/{uid}             server time of the last message
```

Numbers used: 24 peers read per room, state sent at most every 333 ms and only on change, 15 s
heartbeat, stale after 45 s, names 16 and messages 120 characters, 2.5 s between messages.

## Rules to keep

- Write only under your own anonymous uid; refuse unknown fields; cap every read with `limitToFirst`.
- A chat write carries `rate/{uid} === now` in the same update, so deleting either does not reset the
  gap. The client's 5 messages per 30 s is not enforced by the server.
- Received text is filtered again and reaches the page as text nodes, never HTML.
- No e-mail, real name, location or analytics field. Never commit a service account key; the web
  config values are public identifiers.

## Lessons

- Rules regexes do not understand `\x00` or `\n`: they match the letters. Strip control characters
  in the client.
- Normalize with NFC, not NFKC: NFKC splits Thai sara am. Count length in UTF-16 units, as the rules do.
- Signing in does not mean the database accepted the connection. Wait for `.info/connected`
  with a timeout (10 s), and delete the app on failure or the SDK retries forever.
- After a reconnect the server has already removed the entry: arm `onDisconnect` and write again.
- Writes wait forever while offline, so cap every clean-up step (2 s).
- A hidden tab stops drawing: disconnect it and rejoin when shown. Test with both windows visible.
- Phaser reads keys from the whole window: turn its keyboard off while a text field has focus.
- The emulator loaded the rules only for `demo-hello-world-default-rtdb`; every other namespace was open.

## Free-plan limits (Firebase docs, read 2026-11-30; check again)

- 100 simultaneous connections and 10 GB downloaded a month; over quota the product shuts off.
  Traffic in a room grows with the square of its players.
- 100 new accounts per hour per IP address. Closing a tab leaves its anonymous account behind.

## Decide first

- Moderation: there was no profanity filter, mute, report or ban. Ghosts without chat avoid most of it.
- App Check: limits are per uid, so it is what makes new uids costly. Never run in the first attempt.
- Never tried: a real Firebase project, a full or over-quota database.
- Privacy note: Google handles IP addresses, and a player can still type a real name.
