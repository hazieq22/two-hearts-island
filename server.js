// Serves the game and passes messages between the two players in a room.
// Nothing is stored: a room disappears when both players leave.
const http = require('http');
const fs = require('fs');
const path = require('path');
const { WebSocketServer } = require('ws');

const PORT = process.env.PORT || 3000;
const FILES = {
  '/': ['index.html', 'text/html; charset=utf-8'],
  '/index.html': ['index.html', 'text/html; charset=utf-8'],
  '/room.js': ['room.js', 'text/javascript; charset=utf-8'],
  '/manifest.webmanifest': ['manifest.webmanifest', 'application/manifest+json'],
  '/icon.png': ['icon.png', 'image/png'],
};
for (const f of Object.values(FILES)) f[2] = fs.readFileSync(path.join(__dirname, 'public', f[0]));

const server = http.createServer((req, res) => {
  const url = req.url.split('?')[0];
  if (url === '/health') return res.writeHead(200).end('ok');
  const f = FILES[url];
  if (!f || !['GET', 'HEAD'].includes(req.method)) return res.writeHead(404).end('Not found');
  res.writeHead(200, { 'Content-Type': f[1], 'Cache-Control': 'no-cache', 'X-Content-Type-Options': 'nosniff' });
  res.end(req.method === 'HEAD' ? undefined : f[2]);
});

const MAX_PLAYERS = 2, MAX_SOCKETS = 400, MAX_PER_SECOND = 80;
const rooms = new Map(); // code -> Map(player id -> socket)
const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 8 * 1024 });
const send = (ws, msg) => { if (ws.readyState === 1) ws.send(JSON.stringify(msg)); };
const others = (ws, msg) => { for (const o of rooms.get(ws.room)?.values() || []) if (o !== ws) send(o, msg); };

function leave(ws) {
  const room = rooms.get(ws.room);
  if (room && room.get(ws.pid) === ws) {
    others(ws, { t: 'left', id: ws.pid });
    room.delete(ws.pid);
    if (!room.size) rooms.delete(ws.room);
  }
  ws.room = null;
}

wss.on('connection', ws => {
  if (wss.clients.size > MAX_SOCKETS) return ws.close(1013, 'busy');
  Object.assign(ws, { alive: true, room: null, pid: null, presence: {}, count: 0 });
  ws.on('pong', () => { ws.alive = true; });
  ws.on('error', () => {});
  ws.on('close', () => leave(ws));
  ws.on('message', raw => {
    ws.alive = true;
    if (++ws.count > MAX_PER_SECOND) return;
    let m;
    try { m = JSON.parse(raw); } catch { return; }
    if (!m || typeof m !== 'object') return;
    if (m.t === 'join') {
      if (!/^[a-z0-9-]{4,20}$/.test(m.room) || !/^[a-z0-9]{8,32}$/.test(m.id)) return send(ws, { t: 'no', why: 'bad' });
      leave(ws);
      const room = rooms.get(m.room) || new Map();
      const old = room.get(m.id); // the same player coming back after a reload
      if (!old && room.size >= MAX_PLAYERS) return send(ws, { t: 'no', why: 'full' });
      if (old) { old.room = null; old.close(4000, 'replaced'); }
      ws.room = m.room; ws.pid = m.id; ws.presence = {};
      room.set(m.id, ws);
      rooms.set(m.room, room);
      send(ws, { t: 'joined', peers: [...room.values()].filter(o => o !== ws).map(o => ({ id: o.pid, p: o.presence })) });
      others(ws, { t: 'p', id: ws.pid, p: {} });
    } else if (m.t === 'p' && ws.room && m.p && typeof m.p === 'object' && !Array.isArray(m.p)) {
      ws.presence = m.p;
      others(ws, { t: 'p', id: ws.pid, p: m.p });
    } else if (m.t === 'leave') leave(ws);
  });
});

setInterval(() => { for (const ws of wss.clients) ws.count = 0; }, 1000);
setInterval(() => {
  for (const ws of wss.clients) {
    if (!ws.alive) { ws.terminate(); continue; }
    ws.alive = false;
    ws.ping();
  }
}, 8000);

server.listen(PORT, () => console.log('Two Hearts Island is running on port ' + PORT));
