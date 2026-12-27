// Connects this phone to the partner's phone through the game server.
{
  const url = (location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/ws';
  const makeId = () => [...crypto.getRandomValues(new Uint8Array(12))].map(b => b.toString(16).padStart(2, '0')).join('');
  let id;
  try { id = sessionStorage.getItem('th-id') || makeId(); sessionStorage.setItem('th-id', id); } catch { id = makeId(); }

  const join = room => new Promise((ok, fail) => {
    let ws, mine = {}, joined = false, closed = false, wait = 500, handler = null, others = new Map();
    const fire = () => handler && queueMicrotask(() => handler && handler({
      peers: [{ peer: id, sameTab: true, kind: 'viewer', presence: mine },
        ...[...others].map(([peer, presence]) => ({ peer, sameTab: false, kind: 'viewer', presence }))],
    }));
    const send = m => { if (ws.readyState === 1) ws.send(JSON.stringify(m)); };
    const api = {
      presence: async p => { mine = { ...mine, ...p }; send({ t: 'p', p: mine }); },
      onPeers: fn => { handler = fn; fire(); return () => { handler = null; }; },
      leave: async () => { closed = true; clearInterval(beat); send({ t: 'leave' }); ws.close(); },
    };
    const beat = setInterval(() => send({ t: 'h' }), 60000);
    const timer = setTimeout(() => { if (!joined) { closed = true; clearInterval(beat); ws.close(); fail(new Error('timeout')); } }, 15000);
    const open = () => {
      ws = new WebSocket(url);
      ws.onopen = () => send({ t: 'join', room, id });
      ws.onmessage = e => {
        const m = JSON.parse(e.data);
        if (m.t === 'joined') {
          others = new Map(m.peers.map(o => [o.id, o.p]));
          wait = 500;
          if (joined) send({ t: 'p', p: mine });
          else { joined = true; clearTimeout(timer); ok(api); }
          fire();
        } else if (m.t === 'p') { others.set(m.id, m.p); fire(); }
        else if (m.t === 'left') { others.delete(m.id); fire(); }
        else if (m.t === 'no') {
          if (joined) return ws.close();
          closed = true; clearTimeout(timer); clearInterval(beat); ws.close(); fail(new Error(m.why));
        }
      };
      ws.onclose = e => {
        if (closed || e.code === 4000) return;
        others.clear(); fire();
        setTimeout(open, wait);
        wait = Math.min(8000, wait * 1.7);
      };
    };
    open();
  });
  window.claude = { use: async name => (name === 'room' ? { join } : null) };
}
