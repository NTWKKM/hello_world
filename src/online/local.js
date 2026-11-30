// Presence and chat between tabs of one browser (?net=local), for trying the game without Firebase.
// Same interface as firebase.js; the server-side limits are not part of it.
export async function connect() {
  const id = crypto.randomUUID(), ch = new BroadcastChannel('hello_world.online');
  let room = null, last = null, on = null;
  const post = (k, v) => room && ch.postMessage({ k, room, id, v });
  ch.onmessage = ({ data: d }) => {
    if (!room || d.room !== room) return;
    if (d.k === 'hi') { if (last) post('peer', last); }
    else if (d.k === 'peer') on.peer(d.id, d.v);
    else if (d.k === 'gone') on.gone(d.id);
    else if (d.k === 'chat') on.chat(d.id, d.v);
  };
  const net = {
    id,
    enter(name, handlers) { net.leave(); room = name; on = handlers; post('hi'); },
    put(state) { last = state; post('peer', state); },
    async say(n, m) { post('chat', { n, m }); },
    leave() { post('gone'); room = last = null; },
    async stop() { net.leave(); ch.close(); },
  };
  return net;
}
