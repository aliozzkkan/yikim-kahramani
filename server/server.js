// =====================================================================
// ÇOK OYUNCULU RÖLE SUNUCUSU (VPS)
// Oyun mantığı tarayıcılarda kalır; sunucu yalnızca odaları tutar ve mesajları iletir:
//  - oyuncu profilleri (isim, puan…) ve odanın ortak durumu (Lois turu, gemiler) sonradan gelenlere de gönderilir
//  - anlık veriler (konum, hareket) odadaki herkese, hedefli olanlar yalnızca hedefe gider
//  - şehrin anlık görüntüsü için istek-cevap ev sahibine yönlendirilir
// Odalar en fazla 10 kişi; dolarsa aynı haritanın sıradaki odasına geçilir.
// =====================================================================
import { WebSocketServer } from 'ws';
import http from 'node:http';
import crypto from 'node:crypto';

const PORT = Number(process.env.PORT || 8300);
const HOST = process.env.HOST || '127.0.0.1';
const MAX_USERS = 10;
const MAX_ROOMS_PER_MAP = 30;
const MAX_CLIENTS = 400;
const MAX_PAYLOAD = 24 * 1024 * 1024;           // şehir anlık görüntüsü büyük olabilir
const MAPS = new Set(['hollywood', 'istanbul', 'manhattan']);
const ALLOWED_ORIGINS = (process.env.ALLOWED_ORIGINS || 'https://aliozzkkan.github.io,http://localhost:8765,http://localhost:8766,http://127.0.0.1:8765,http://127.0.0.1:8766')
  .split(',').map((s) => s.trim()).filter(Boolean);
const MSG_PER_SEC = 120;                        // 20 Hz durum + hareketler için bol pay

const rooms = new Map();   // roomId -> { id, clients: Map<id, client>, state: {round, ships} }

const server = http.createServer((req, res) => {
  if (req.url === '/saglik') {
    let players = 0; for (const r of rooms.values()) players += r.clients.size;
    res.writeHead(200, { 'content-type': 'application/json', 'access-control-allow-origin': '*' });
    res.end(JSON.stringify({ ok: true, rooms: rooms.size, players }));
    return;
  }
  res.writeHead(404); res.end();
});

const wss = new WebSocketServer({
  server, maxPayload: MAX_PAYLOAD, perMessageDeflate: { threshold: 4096 },
  verifyClient: ({ origin }) => !origin || ALLOWED_ORIGINS.includes(origin),
});

const send = (ws, obj) => { if (ws.readyState === 1) ws.send(typeof obj === 'string' ? obj : JSON.stringify(obj)); };
function broadcast(room, obj, exceptId) {
  const s = JSON.stringify(obj);
  for (const c of room.clients.values()) if (c.id !== exceptId) send(c.ws, s);
}

function pickRoom(map, priv, prefer) {
  if (priv) {
    const id = `oda-${priv}`;
    const r = rooms.get(id);
    return !r || r.clients.size < MAX_USERS ? id : null;
  }
  if (typeof prefer === 'string' && new RegExp(`^${map}-\\d{1,2}$`).test(prefer)) {   // kopup geri gelen eski odasına döner
    const r = rooms.get(prefer);
    if (!r || r.clients.size < MAX_USERS) return prefer;
  }
  for (let i = 1; i <= MAX_ROOMS_PER_MAP; i++) {
    const id = `${map}-${i}`;
    const r = rooms.get(id);
    if (!r || r.clients.size < MAX_USERS) return id;
  }
  return null;
}

const allClients = new Set();
wss.on('connection', (ws) => {
  if (allClients.size >= MAX_CLIENTS) { ws.close(1013, 'dolu'); return; }
  const client = { id: crypto.randomBytes(6).toString('hex'), ws, room: null, profile: {}, joinedAt: 0, alive: true, budget: MSG_PER_SEC, connectedAt: Date.now() };
  allClients.add(client);
  ws.on('pong', () => { client.alive = true; });

  ws.on('message', (buf) => {
    if (--client.budget < 0) return;                       // aşırı mesaj: sessizce düşür
    let m; try { m = JSON.parse(buf); } catch { return; }
    if (!m || typeof m.t !== 'string') return;
    const room = client.room;

    if (m.t === 'join' && !room) {
      const map = MAPS.has(m.map) ? m.map : 'hollywood';
      const priv = typeof m.room === 'string' ? m.room.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32) : '';
      const roomId = pickRoom(map, priv, m.prefer);
      if (!roomId) { send(ws, { t: 'full' }); return; }
      let r = rooms.get(roomId);
      if (!r) { r = { id: roomId, clients: new Map(), state: {} }; rooms.set(roomId, r); }
      client.room = r;
      client.joinedAt = Date.now();
      client.profile = sanitizeProfile(m.profile, client.joinedAt);
      const peers = [...r.clients.values()].map((c) => ({ id: c.id, profile: c.profile }));
      r.clients.set(client.id, client);
      send(ws, { t: 'welcome', id: client.id, room: roomId, joinedAt: client.joinedAt, peers, state: r.state });
      broadcast(r, { t: 'join', id: client.id, profile: client.profile }, client.id);
      return;
    }
    if (!room) return;

    switch (m.t) {
      case 'profile':     // kalıcı oyuncu bilgisi
        client.profile = sanitizeProfile(m.v, client.joinedAt);
        broadcast(room, { t: 'profile', id: client.id, v: client.profile }, client.id);
        break;
      case 'state':       // odanın ortak durumu (round, ships)
        if (m.k !== 'round' && m.k !== 'ships') return;
        room.state[m.k] = m.v;
        broadcast(room, { t: 'state', k: m.k, v: m.v, from: client.id }, client.id);
        break;
      case 'act': {       // anlık veri; to varsa yalnızca hedefe
        if (typeof m.n !== 'string' || m.n.length > 16) return;
        const out = JSON.stringify({ t: 'act', n: m.n, d: m.d, from: client.id });
        if (m.to) { const c = room.clients.get(m.to); if (c) send(c.ws, out); }
        else for (const c of room.clients.values()) if (c.id !== client.id) send(c.ws, out);
        break;
      }
      case 'req': {       // istek-cevap (şehir anlık görüntüsü)
        const c = room.clients.get(m.to);
        if (c) send(c.ws, { t: 'req', n: m.n, rid: m.rid, from: client.id, d: m.d });
        else send(ws, { t: 'res', rid: m.rid, err: 'yok' });
        break;
      }
      case 'res': {
        const c = room.clients.get(m.to);
        if (c) send(c.ws, { t: 'res', rid: m.rid, d: m.d });
        break;
      }
      case 'ping':
        send(ws, { t: 'pong', ts: m.ts });
        break;
    }
  });

  ws.on('close', () => {
    allClients.delete(client);
    const r = client.room;
    if (!r) return;
    r.clients.delete(client.id);
    if (!r.clients.size) rooms.delete(r.id);
    else broadcast(r, { t: 'leave', id: client.id });
  });
  ws.on('error', () => {});
});

function sanitizeProfile(v, joinedAt) {
  const p = v && typeof v === 'object' ? v : {};
  return {
    name: String(p.name || 'Kahraman').slice(0, 14),
    color: Number(p.color) || 0,
    score: Number.isFinite(p.score) ? p.score : 0,
    rtt: Number.isFinite(p.rtt) ? Math.min(9999, Math.max(0, Math.round(p.rtt))) : 0,
    joinedAt,                                       // sunucu saati: ev sahibi seçimi saat farkından etkilenmez
  };
}

// her saniye mesaj bütçesini yenile; 15 sn'de cevap vermeyen bağlantıyı kapat
setInterval(() => { for (const c of allClients) c.budget = MSG_PER_SEC; }, 1000);
setInterval(() => {
  for (const c of allClients) {
    if (!c.alive || (!c.room && Date.now() - c.connectedAt > 15000)) { c.ws.terminate(); continue; }
    c.alive = false; c.ws.ping();
  }
}, 15000);

server.listen(PORT, HOST, () => console.log(`röle ${HOST}:${PORT} · izinli: ${ALLOWED_ORIGINS.join(' ')}`));
