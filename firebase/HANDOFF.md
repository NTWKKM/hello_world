# Online layer: Firebase handoff

The client and rules are finished and pass in the Firebase emulators. No Firebase project exists yet,
so nothing is deployed and the published game stays single-player until `apiKey` is filled in.

## To do

1. Create a Firebase project. Leave Google Analytics off: the game collects no analytics.
2. Authentication > Sign-in method: enable **Anonymous** only.
3. Realtime Database: create the default instance, locked mode, region near the players.
4. Register a Web app. Copy its config into `src/online/config.js`, including `databaseURL`.
   A region other than us-central1 has a different `databaseURL`.
5. Authentication > Settings > Authorized domains: add `ntwkkm.github.io`.
6. Put the project id in `.firebaserc`, replacing `demo-hello-world`. Keep `demo-hello-world` in
   `firebase/package.json`: the emulators use it and it can never reach a real project.
7. `cd firebase && pnpm install && pnpm exec firebase login && pnpm deploy:rules`
8. Recommended: App Check with reCAPTCHA Enterprise (10,000 free assessments a month). Put the site key in `appCheckKey`, then turn on
   enforcement for Realtime Database. This path has not been run yet.
9. Set a budget alert if the project leaves the free plan.

The values in `config.js` are public identifiers, not secrets. Never commit a service account key.

## Check

| Command | What it proves |
|---|---|
| `node --test tools/check_online.mjs` | Text filters, throttle, limits equal to the rules |
| `cd firebase && pnpm test` | Rules in the emulator (needs Java) |
| `cd firebase && pnpm emulators`, then open `?net=emulator` | The whole game against the emulators |
| open `?net=local` in two windows | Ghosts and chat without Firebase (no server limits) |

Both windows must be visible: a hidden tab disconnects on purpose. The emulator loads
these rules only into the namespace `demo-hello-world-default-rtdb`. Every other namespace is open.

## Files

| File | Role |
|---|---|
| `src/online/config.js` | **Edit this one.** Project config, App Check key, SDK version |
| `src/online/limits.js` | Numbers shared with the rules |
| `src/online/clean.js` | Nickname and chat filters, throttle. No DOM, Phaser or Firebase |
| `src/online/firebase.js` | Realtime Database transport |
| `src/online/local.js` | Same interface over BroadcastChannel |
| `src/online/ghosts.js` | Draws other visitors |
| `src/online/online.js` | Join panel, chat, sending. Hooks `poststep`, so scenes are untouched |
| `firebase/database.rules.json` | Server-side enforcement |

A new file in `src/online/` must also be listed in `sw.js`.

## Data

```
presence/{room}/{uid}  n nickname, x, y, f form, a animation, l facing left, t server time
chat/{room}/{uid}      n nickname, m message, t server time     one slot, overwritten, no history
rate/{uid}             server time of the last message
```

Rooms are `realm-{room id}` and `world-{zone group or id}`. Readers get at most 24 entries per room.
Moves go out at most three times a second and only on change, with a heartbeat every 15 s.

## Rules that must survive any edit

- Anonymous accounts only; write under your own uid only; unknown fields refused.
- A chat write must carry `rate/{uid} === now` in the same update. Deleting the message or the stamp
  does not reset the 2.5 s gap. The client adds 5 messages per 30 s, which the server does not check.
- Received text goes through `clean.js` again and reaches the page as text nodes, never HTML.
- Rules regexes understand no `\x00` or `\n` escapes: they match the letters instead. Control
  characters are therefore removed by the client only.

## Privacy

- No e-mail, real name, location or analytics field exists. The uid is random, kept in
  `sessionStorage`, and lasts as long as the tab. The nickname stays in the player's `localStorage`.
- `presence`, `chat` and `rate` are removed on disconnect. A `rate` stamp can stay behind when a tab
  closes within 2.5 s of a message. It holds a random uid and a time.
- **Leave** also deletes the anonymous account. Closing the tab does not, so unused anonymous
  accounts pile up in Authentication: delete them from time to time or enable automatic clean-up.
- Google handles connection data such as IP addresses on its side. Mention that in a privacy note.
- The filters catch e-mail addresses, links and long digit runs. A player can still type a real name.

## Spark plan limits (read from the Firebase docs on 2026-11-30)

- 100 simultaneous connections: one per visible online tab.
- 10 GB downloaded a month, protocol overhead and refused requests included. Traffic in one room
  grows with the square of the players in it. `SEND_GAP` in `limits.js` is the main control.
- Over quota, the product is shut off until the next month or an upgrade to Blaze.
- 100 new accounts per hour per IP address. Each new tab that goes online uses one.
- Cloud Functions need Blaze, so the rules are the only server-side code.
- When the database does not answer within `CONNECT_WAIT`, the player is told and plays alone. A lost
  connection shows "Reconnecting…". A real full or over-quota project has not been tried.

## Open decisions

- No profanity filter, mute, report or ban. Emergency stop: deploy rules with `.read` and `.write`
  set to `false`, or empty `apiKey`.
- The limits are per uid. App Check is what makes new uids costly to mint.
