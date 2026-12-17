// MCT STRANGER: pairs two online people at random. Messages are relayed, never saved.
const http = require('http');
const fs = require('fs');
const path = require('path');
const { WebSocketServer, WebSocket } = require('ws');

const PORT = process.env.PORT || 3000;
// Set TRUST_PROXY=1 only when your host puts a proxy in front of the app (Render, Nginx, etc.)
const TRUST_PROXY = process.env.TRUST_PROXY === '1';
const PAGE = path.join(__dirname, 'public', 'index.html');

const MAX_TEXT = 500;
const MAX_PER_IP = 5;
const REPORTS_TO_BAN = 3;
const BAN_MS = 60 * 60 * 1000;

const server = http.createServer((req, res) => {
  if (req.url.split('?')[0] !== '/') {
    res.writeHead(404);
    return res.end('Not found');
  }
  res.writeHead(200, {
    'Content-Type': 'text/html; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
  });
  fs.createReadStream(PAGE).pipe(res);
});

const wss = new WebSocketServer({ server, maxPayload: 4096 });

const waiting = new Set();     // people looking for a partner
const connections = new Map(); // ip -> open connection count
const reports = new Map();     // ip -> Set of reporter ips
const banned = new Map();      // ip -> time the ban ends

function ipOf(req) {
  const forwarded = req.headers['x-forwarded-for'];
  if (TRUST_PROXY && forwarded) return forwarded.split(',').pop().trim();
  return req.socket.remoteAddress;
}

function send(ws, data) {
  if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(data));
}

function broadcastOnline() {
  for (const ws of wss.clients) send(ws, { type: 'online', count: wss.clients.size });
}

function canPair(a, b) {
  // don't rematch the person you just left, or anyone you reported
  return a !== b && a.last !== b && b.last !== a && !a.blocked.has(b.ip) && !b.blocked.has(a.ip);
}

function find(ws) {
  if (ws.partner) return;
  for (const other of waiting) {
    if (!canPair(ws, other)) continue;
    waiting.delete(other);
    waiting.delete(ws);
    ws.partner = other;
    other.partner = ws;
    send(ws, { type: 'matched' });
    send(other, { type: 'matched' });
    return;
  }
  waiting.add(ws);
  send(ws, { type: 'waiting' });
}

// End the current chat. The other person is searched again automatically.
function leave(ws) {
  waiting.delete(ws);
  const other = ws.partner;
  if (!other) return;
  ws.partner = other.partner = null;
  ws.last = other;
  other.last = ws;
  send(other, { type: 'left' });
  find(other);
}

function report(ws) {
  const other = ws.partner;
  if (!other) return;
  ws.blocked.add(other.ip);
  const who = reports.get(other.ip) || new Set();
  who.add(ws.ip);
  reports.set(other.ip, who);
  if (who.size >= REPORTS_TO_BAN) {
    banned.set(other.ip, Date.now() + BAN_MS);
    reports.delete(other.ip);
    send(other, { type: 'banned' });
    other.close();
  }
}

wss.on('connection', (ws, req) => {
  ws.on('error', () => {});
  const origin = req.headers.origin;
  if (origin) {
    let host = '';
    try { host = new URL(origin).host; } catch {}
    if (host !== req.headers.host) return ws.close();
  }

  ws.ip = ipOf(req);
  if ((banned.get(ws.ip) || 0) > Date.now()) {
    send(ws, { type: 'banned' });
    return ws.close();
  }
  const open = connections.get(ws.ip) || 0;
  if (open >= MAX_PER_IP) return ws.close();
  connections.set(ws.ip, open + 1);

  ws.partner = null;
  ws.last = null;
  ws.blocked = new Set();
  ws.alive = true;
  ws.recent = [];
  ws.on('pong', () => { ws.alive = true; });

  ws.on('message', (raw) => {
    let msg;
    try { msg = JSON.parse(raw); } catch { return; }
    if (!msg) return;

    // flood limit: 15 actions per 5 seconds
    const now = Date.now();
    ws.recent = ws.recent.filter((t) => now - t < 5000);
    if (ws.recent.length >= 15) return send(ws, { type: 'slow' });
    ws.recent.push(now);

    if (msg.type === 'find') find(ws);
    else if (msg.type === 'next') { leave(ws); find(ws); }
    else if (msg.type === 'stop') { leave(ws); send(ws, { type: 'stopped' }); }
    else if (msg.type === 'report') { report(ws); leave(ws); find(ws); }
    else if (msg.type === 'typing' && ws.partner) send(ws.partner, { type: 'typing' });
    else if (msg.type === 'chat' && ws.partner && typeof msg.text === 'string') {
      const text = msg.text.trim().slice(0, MAX_TEXT);
      if (!text) return;
      send(ws.partner, { type: 'chat', text });
      send(ws, { type: 'sent', text });
    }
  });

  ws.on('close', () => {
    leave(ws);
    const left = connections.get(ws.ip) - 1;
    if (left > 0) connections.set(ws.ip, left);
    else connections.delete(ws.ip);
    broadcastOnline();
  });

  broadcastOnline();
});

// drop dead connections (closed laptop, lost mobile signal)
setInterval(() => {
  for (const ws of wss.clients) {
    if (!ws.alive) { ws.terminate(); continue; }
    ws.alive = false;
    ws.ping();
  }
}, 15000);

server.listen(PORT, () => console.log(`MCT STRANGER running on http://localhost:${PORT}`));
