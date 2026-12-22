// Her harita için 10 kişilik lobi. Fizik istemcide çalışır.
// Röle kimlikleri, ev sahibini, ortak turu ve mesaj biçimlerini denetler.
import { WebSocketServer } from 'ws';
import http from 'node:http';
import crypto from 'node:crypto';
import { decodeState, validEvent, validRound, validShips, validSnapshot } from './protocol.js';

const PORT = Number(process.env.PORT || 8300);
const HOST = process.env.HOST || '127.0.0.1';
const MAX_USERS = 10;
const MAX_CLIENTS = 400;
const MAX_PAYLOAD = 24 * 1024 * 1024;
const MAPS = ['hollywood', 'istanbul', 'manhattan'];
const ALLOWED_ORIGINS = (process.env.ALLOWED_ORIGINS || 'https://aliozzkkan.github.io,http://localhost:8765,http://localhost:8766,http://127.0.0.1:8765,http://127.0.0.1:8766')
  .split(',').map((s) => s.trim()).filter(Boolean);

const rooms = new Map(MAPS.map((id) => [id, { id, clients: new Map(), state: {}, clock: 0 }]));
const lobbyCounts = () => Object.fromEntries([...rooms].map(([id, r]) => [id, r.clients.size]));
const host = (room) => room.clients.values().next().value;

const server = http.createServer((req, res) => {
  if (req.url === '/saglik' || req.url === '/lobiler') {
    res.writeHead(200, { 'content-type': 'application/json', 'access-control-allow-origin': '*', 'cache-control': 'no-store' });
    res.end(JSON.stringify({ ok: true, max: MAX_USERS, lobiler: lobbyCounts() }));
    return;
  }
  res.writeHead(404); res.end();
});

const wss = new WebSocketServer({
  server, maxPayload: MAX_PAYLOAD, perMessageDeflate: { threshold: 4096 },
  verifyClient: ({ origin }) => !origin || ALLOWED_ORIGINS.includes(origin),
});

// Kısa mesajlarda deflate sırasını bekleme. Biriken konumlar sonraki kareyle yenilenir.
function send(ws, data, motion = false) {
  if (ws.readyState !== 1 || (motion && ws.bufferedAmount > 8192)) return;
  if (ws.bufferedAmount > MAX_PAYLOAD + 262144) { ws.terminate(); return; }
  if (typeof data !== 'string' && !Buffer.isBuffer(data)) data = JSON.stringify(data);
  ws.send(data, { compress: data.length >= 4096 });
}

function broadcast(room, obj, exceptId, motion = false) {
  const s = JSON.stringify(obj);
  for (const c of room.clients.values()) if (c.id !== exceptId) send(c.ws, s, motion);
}

function sanitizeProfile(p, joinedAt) {
  return {
    name: (typeof p?.name === 'string' && p.name.trim() || 'Kahraman').replace(/[\x00-\x1f\x7f]/g, '').slice(0, 14),
    color: Number.isInteger(p?.color) ? p.color & 0xffffff : 0,
    hero: typeof p?.hero === 'string' ? p.hero.slice(0, 12) : '',
    score: Number.isFinite(p?.score) ? Math.max(-999999, Math.min(999999, Math.round(p.score))) : 0,
    rtt: Number.isFinite(p?.rtt) ? Math.min(9999, Math.max(0, Math.round(p.rtt))) : 0,
    joinedAt,
  };
}

function join(client, m) {
  const room = rooms.get(m.map) || rooms.get('hollywood');
  client.lastJoin = Date.now();
  if (room.clients.size >= MAX_USERS) {
    send(client.ws, { t: 'full', n: room.clients.size, max: MAX_USERS });
    return;
  }
  client.room = room;
  client.binary = m.protocol === 2;
  // Aynı milisaniyede gelenler dahil tüm istemciler aynı ev sahibini seçer.
  room.clock = Math.max(Date.now(), room.clock + 1);
  client.profile = sanitizeProfile(m.profile, room.clock);
  const peers = [...room.clients.values()].map((c) => ({ id: c.id, profile: c.profile }));
  const used = new Set([...room.clients.values()].map((c) => c.slot));
  client.slot = 0;
  while (used.has(client.slot)) client.slot++;
  room.clients.set(client.id, client);
  send(client.ws, { t: 'welcome', protocol: 2, id: client.id, room: room.id, slot: client.slot, max: MAX_USERS, joinedAt: room.clock, peers, state: room.state });
  broadcast(room, { t: 'join', id: client.id, profile: client.profile }, client.id);
}

function relayMotion(client, buf) {
  if (!client.binary) return;
  const s = decodeState(buf);
  if (!s) return;
  client.idBytes.copy(buf, 0);
  let legacy;
  for (const c of client.room.clients.values()) {
    if (c === client) continue;
    if (c.binary) send(c.ws, buf, true);
    else {
      legacy ??= JSON.stringify({ t: 'act', n: 'st', from: client.id, d: s });
      send(c.ws, legacy, true);
    }
  }
}

const allClients = new Set();
wss.on('connection', (ws, request) => {
  if (allClients.size >= MAX_CLIENTS) { ws.close(1013, 'dolu'); return; }
  request.socket.setNoDelay(true);
  const idBytes = crypto.randomBytes(6);
  const client = { id: idBytes.toString('hex'), idBytes, ws, room: null, alive: true,
    budget: 150, actions: 180, lastJoin: Date.now(), lastSnapshot: 0 };
  allClients.add(client);
  ws.on('pong', () => { client.alive = true; });

  ws.on('message', (buf, binary) => {
    if (--client.budget < 0) return;
    const room = client.room;
    if (binary) { if (room) relayMotion(client, buf); return; }
    if (buf.length > 16384 && (!room || host(room) !== client)) return;
    let m; try { m = JSON.parse(buf); } catch { return; }
    if (!m || (buf.length > 16384 && m.t !== 'res')) return;
    if (!room) { if (m.t === 'join') join(client, m); return; }

    switch (m.t) {
      case 'profile':
        client.profile = sanitizeProfile(m.v, client.profile.joinedAt);
        broadcast(room, { t: 'profile', id: client.id, v: client.profile }, client.id);
        break;
      case 'state':
        if (host(room) !== client) return;
        if (m.k === 'round') {
          if (!validRound(m.v) || m.v.n < (room.state.round?.n || 0)) return;
        } else if (m.k !== 'ships' || !validShips(m.v)) return;
        room.state[m.k] = m.v;
        broadcast(room, { t: 'state', k: m.k, v: m.v, from: client.id }, client.id);
        break;
      case 'act': {
        if (!validEvent(m.n, m.d)) return;
        if (m.n === 'act' && (client.actions -= m.d.length) < 0) return;
        const out = { t: 'act', n: m.n, d: m.d, from: client.id };
        if (m.to) {
          const c = room.clients.get(m.to);
          if (c && c !== client) send(c.ws, out, m.n === 'st');
        } else broadcast(room, out, client.id, m.n === 'st');
        break;
      }
      case 'req': {
        if (m.n !== 'snap' || !Number.isSafeInteger(m.rid)) return;
        const c = host(room);
        if (c !== client && c.id === m.to && Date.now() - client.lastSnapshot > 2500) {
          client.lastSnapshot = Date.now();
          client.pending = { rid: m.rid, stream: client.binary && c.binary, size: 0 };
          send(c.ws, { t: 'req', n: 'snap', rid: m.rid, from: client.id, stream: client.pending.stream });
        } else send(ws, { t: 'res', rid: m.rid, err: 'yok' });
        break;
      }
      case 'res': {
        if (host(room) !== client || !Number.isSafeInteger(m.rid)) return;
        const c = room.clients.get(m.to);
        if (c?.pending?.rid === m.rid && Date.now() - c.lastSnapshot < 15000 && validSnapshot(m.d)) {
          c.pending.size += buf.length;
          if (c.pending.size > MAX_PAYLOAD) { c.pending = null; return; }
          const more = c.pending.stream && m.more === true;
          if (!more) c.pending = null;
          send(c.ws, { t: 'res', rid: m.rid, d: m.d, more });
        }
        break;
      }
      case 'ping':
        if (Number.isFinite(m.ts)) send(ws, { t: 'pong', ts: m.ts });
        break;
    }
  });

  ws.on('close', () => {
    allClients.delete(client);
    const r = client.room;
    if (!r) return;
    r.clients.delete(client.id);
    if (!r.clients.size) r.state = { round: r.state.round ? { n: r.state.round.n, spec: null, found: null, dead: null } : undefined };
    else broadcast(r, { t: 'leave', id: client.id });
  });
  ws.on('error', () => {});
});

setInterval(() => { for (const c of allClients) { c.budget = 150; c.actions = 180; } }, 1000);
setInterval(() => {
  for (const c of allClients) {
    if (!c.alive || (!c.room && Date.now() - c.lastJoin > 30000)) { c.ws.terminate(); continue; }
    c.alive = false; c.ws.ping();
  }
}, 10000);

server.listen(PORT, HOST, () => console.log(`röle ${HOST}:${server.address().port} · izinli: ${ALLOWED_ORIGINS.join(' ')}`));
