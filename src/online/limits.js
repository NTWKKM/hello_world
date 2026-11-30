// Shared limits. firebase/database.rules.json enforces the same numbers on the server:
// change both together (firebase/test/rules.test.mjs compares them).
export const NAME_MAX = 16, CHAT_MAX = 120;
export const CHAT_GAP = 2500;                          // ms between two messages, also enforced by the rules
export const CHAT_BURST = 5, CHAT_WINDOW = 30000;      // at most 5 messages in 30 s, client side only
export const PEERS_MAX = 24;                           // ghosts read per room, also enforced by the rules
export const SEND_GAP = 333, HEARTBEAT = 15000, STALE = 45000;   // ms
export const CONNECT_WAIT = 10000;                     // ms before a full or unreachable server counts as a failure
export const X_MAX = 8000, Y_MAX = 2000;
