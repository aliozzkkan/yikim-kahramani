// WebSocket rölesi ve tarayıcılar arası yedek bağlantı.
import { encodeState, decodeState, senderId, validEvent, validRound, validShips, validSnapshot } from './server/protocol.js?v=171';
const page = globalThis.location;
const params = new URLSearchParams(page?.search);
const hosted = page?.origin === 'https://vps.appnor.io' && page.pathname.startsWith('/oyun/');
export const SERVER_URL = params.get('sunucu') || (hosted ? 'wss://vps.appnor.io/oyun/ag' : 'wss://vps.appnor.io/yikim');
export const LOBBY_URL = SERVER_URL.replace(/^ws/, 'http').replace(/\/$/, '') + '/lobiler';
export const MAX_USERS = 10;
export const MAP_NAMES = { hollywood: 'Hollywood', istanbul: 'İstanbul', manhattan: 'Manhattan' };

export async function fetchLobbies() {
  try {
    const r = await fetch(LOBBY_URL, { cache: 'no-store', signal: AbortSignal.timeout(3000) });
    return r.ok ? (await r.json()).lobiler : null;
  } catch { return null; }
}

export async function createNet(opts) {
  const ws = new NetWS(opts);
  if (await ws.connect(3500)) return ws;
  // Adresi kullanıcı belirlediyse başka bir ağdaki lobiye katılma.
  if (!params.has('sunucu')) {
    try {
      const { Net } = await import('./net-p2p.js?v=171');
      return new Net(opts);
    } catch { console.warn('[net] WebRTC yüklenemedi, röle yeniden denenecek'); }
  }
  ws.onDrop();
  return ws;
}

export class NetWS {
  constructor({ map, name, color, hero }) {
    this.map = map;
    this.me = { name, color, hero, score: 0, joinedAt: Date.now(), rtt: 0 };
    this.selfId = null;
    this.roomName = '';
    this.status = 'Bağlanıyor…';
    this.peers = new Map();
    this.handlers = {};
    this.room = null;
    this.reqs = new Map();
    this.rid = 0;
    this.started = false;
    const mkState = (k, val) => ({
      get: () => val,
      set: (v) => {
        if (!this.room || !this.isHost()) return;
        val = v;
        this.send({ t: 'state', k, v });
        if (k === 'round') this.emit(k, v);
      },
      receive: (v) => {
        val = v;
        if (this.started && v && (k === 'round' || !this.isHost())) this.emit(k, v);
      },
    });
    this.round = mkState('round', { n: 0, spec: null });
    this.ships = mkState('ships', null);
  }
  on(ev, fn) { this.handlers[ev] = fn; return this; }
  emit(ev, ...a) { this.handlers[ev]?.(...a); }
  send(obj) {
    if (this.ws?.readyState === 1) this.ws.send(JSON.stringify(obj));
  }

  connect(timeoutMs) {
    return new Promise((resolve) => {
      let ws;
      try { ws = new WebSocket(SERVER_URL); } catch { resolve(false); return; }
      this.ws = ws;
      ws.binaryType = 'arraybuffer';
      let done = false;
      const finish = (ok) => {
        if (done) return;
        done = true; clearTimeout(timer);
        if (!ok) { this.ws = null; ws.close(); }
        resolve(ok);
      };
      const timer = setTimeout(() => finish(false), timeoutMs);
      ws.onopen = () => this.join();
      ws.onmessage = (e) => {
        if (ws !== this.ws) return;
        this.lastReceived = performance.now();
        if (e.data instanceof ArrayBuffer) {
          const s = decodeState(e.data);
          if (!s) return;
          const id = senderId(e.data);
          if (this.peers.has(id)) this.emit('state', id, s);
          return;
        }
        let m; try { m = JSON.parse(e.data); } catch { return; }
        if (!m) return;
        if (m.t === 'welcome') { this.onWelcome(m); finish(true); }
        else if (m.t === 'full') {
          this.roomName = `${MAP_NAMES[this.map] || this.map} lobisi`;
          this.status = `Lobi dolu (${m.n}/${m.max}), sıradasın`;
          clearTimeout(this.fullTimer);
          this.fullTimer = setTimeout(() => this.join(), 3000);
          finish(true);
        } else this.onMessage(m);
      };
      ws.onerror = () => finish(false);
      ws.onclose = () => { finish(false); if (this.ws === ws) this.onDrop(); };
    });
  }
  join() { this.send({ t: 'join', protocol: 2, map: this.map, profile: this.me }); }
  start() {
    // İlk welcome paketi, oyun dinleyicileri bağlanmadan önce gelir.
    this.started = true;
    if (!this.room) return;
    for (const [id, p] of this.peers) this.emit('profile', id, p);
    this.emit('round', this.round.get());
    if (this.ships.get() && !this.isHost()) this.emit('ships', this.ships.get());
    this.emit('ready');
  }
  onWelcome(m) {
    clearTimeout(this.fullTimer);
    this.binary = m.protocol === 2;
    this.selfId = m.id;
    this.roomName = `${MAP_NAMES[m.room] || m.room} lobisi`;
    this.room = { id: m.room };
    this.slot = m.slot ?? m.peers.length;
    this.me.joinedAt = m.joinedAt;
    this.status = 'Bağlandı';
    for (const p of m.peers) this.addPeer(p.id, p.profile);
    this.round.receive(validRound(m.state?.round) ? m.state.round : { n: 0, spec: null });
    this.ships.receive(validShips(m.state?.ships) ? m.state.ships : null);
    if (this.started) this.emit('ready');
    clearInterval(this.pingTimer);
    this.pingTimer = setInterval(() => {
      const ts = performance.now();
      if (ts - this.lastReceived > 10000 && !globalThis.document?.hidden) {
        this.ws.close(); this.onDrop(); return;
      }
      this.send({ t: 'ping', ts });
    }, 2000);
    this.send({ t: 'ping', ts: performance.now() });
    clearTimeout(this.snapTimer);
    this.snapTimer = setTimeout(() => this.requestSnapshot(), 650);
  }
  addPeer(id, prof) {
    if (typeof id !== 'string' || !prof) return;
    const p = { name: String(prof.name || 'Kahraman').slice(0, 14), color: prof.color,
      score: Number(prof.score) || 0, hero: prof.hero, joinedAt: prof.joinedAt, ping: prof.rtt || 0 };
    this.peers.set(id, p);
    this.emit('profile', id, p);
  }
  onMessage(m) {
    switch (m.t) {
      case 'join': case 'profile': this.addPeer(m.id, m.profile || m.v); break;
      case 'leave': {
        const changed=m.id===this.hostId();
        this.peers.delete(m.id);this.emit('leave',m.id);
        if(changed){
          for(const req of this.reqs.values())clearTimeout(req.timeout);
          this.reqs.clear();
          clearTimeout(this.snapTimer);
          if(!this.isHost())this.snapTimer=setTimeout(()=>this.requestSnapshot(),2750);
        }
        break;
      }
      case 'state':
        if (m.from !== this.hostId()) return;
        if (m.k === 'round' && validRound(m.v)) this.round.receive(m.v);
        else if (m.k === 'ships' && validShips(m.v)) this.ships.receive(m.v);
        break;
      case 'act': {
        if (!this.peers.has(m.from) || !validEvent(m.n, m.d)) return;
        const ev = { st: 'state', act: 'acts', claim: 'claim', dead: 'dead' }[m.n];
        this.emit(ev, m.from, m.d);
        break;
      }
      case 'req':
        if (m.n === 'snap' && this.isHost() && this.peers.has(m.from)) {
          this.emit('snapRequest', (d) => this.sendSnapshot(m, d));
        }
        break;
      case 'res':
        if (this.reqs.has(m.rid)) {
          const req = this.reqs.get(m.rid);
          if (m.err || !validSnapshot(m.d) || req.data.length + m.d.length > 20000) {
            clearTimeout(req.timeout); this.reqs.delete(m.rid); return;
          }
          req.data.push(...m.d);
          if (m.more) return;
          clearTimeout(req.timeout); this.reqs.delete(m.rid);
          this.emit('snapshot', req.data);
        }
        break;
      case 'pong': {
        const rtt = Math.round(performance.now() - m.ts);
        if (!(rtt >= 0 && rtt < 10000)) return;
        this.me.rtt = this.me.rtt ? Math.round(this.me.rtt * 0.7 + rtt * 0.3) : rtt;
        if (this.sentRtt == null || Math.abs(this.me.rtt - this.sentRtt) > 5) {
          this.sentRtt = this.me.rtt; this.setProfile({ rtt: this.me.rtt });
        }
        break;
      }
    }
  }
  onDrop() {
    if (this.reconnecting) return;
    this.ws = null;
    this.reconnecting = true;
    this.room = null;
    this.status = 'Yeniden bağlanıyor…';
    clearInterval(this.pingTimer); clearTimeout(this.fullTimer); clearTimeout(this.snapTimer);
    for (const req of this.reqs.values()) clearTimeout(req.timeout);
    this.reqs.clear();
    this.emit('drop');
    for (const id of this.peers.keys()) this.emit('leave', id);
    this.peers.clear();
    let delay = 500;
    const retry = async () => {
      if (await this.connect(4500)) this.reconnecting = false;
      else { delay = Math.min(8000, delay * 2); setTimeout(retry, delay + Math.random() * 300); }
    };
    setTimeout(retry, delay);
  }
  hostId() {
    let best = this.selfId, bt = this.me.joinedAt;
    for (const [id, p] of this.peers) if (p.joinedAt < bt || (p.joinedAt === bt && id < best)) { best = id; bt = p.joinedAt; }
    return best;
  }
  isHost() { return !!this.room && this.hostId() === this.selfId; }
  sendSnapshot({ rid, from: to, stream }, data) {
    if (!stream) { this.send({ t: 'res', rid, to, d: data }); return; }
    // Büyük yıkım geçmişlerini tek dev WebSocket çerçevesiyle göndermek,
    // arkasındaki hareket ve vuruşları da bekletir. Binaları gruplara ayır.
    const deadline = performance.now() + 14500;
    let start = 0;
    const sendPart = () => {
      if (!this.peers.has(to) || performance.now() > deadline || !this.ws) return;
      if (this.ws.bufferedAmount < 16384) {
        let end = start, size = 0;
        while (end < data.length && size < 16000) {
          const s = data[end++];
          size += s.all ? 6 : 10 + s.it.length + s.g.length + s.gl.length;
        }
        this.send({ t: 'res', rid, to, d: data.slice(start, end), more: end < data.length });
        start = end;
      }
      if (start < data.length) setTimeout(sendPart, 20);
    };
    sendPart();
  }
  requestSnapshot() {
    if (!this.room || this.isHost()||this.reqs.size) return;
    const rid = ++this.rid;
    this.reqs.set(rid, { data: [], timeout: setTimeout(() => this.reqs.delete(rid), 15000) });
    this.send({ t: 'req', n: 'snap', rid, to: this.hostId() });
  }
  setProfile(patch) {
    Object.assign(this.me, patch);
    if (this.room) this.send({ t: 'profile', v: this.me });
  }
  sendState(arr) {
    if (!this.peers.size || this.ws?.readyState !== 1 || this.ws.bufferedAmount > 4096) return;
    if (this.binary && arr.length === 18) this.ws.send(encodeState(arr));
    else this.send({ t: 'act', n: 'st', d: arr });
  }
  sendActs(list) { if (this.peers.size) this.send({ t: 'act', n: 'act', d: list }); }
  toHost(kind, data) {
    if (!this.room) return;
    const h = this.hostId();
    if (h === this.selfId) { this.emit(kind, this.selfId, data); return; }
    this.send({ t: 'act', n: kind, d: data, to: h });
  }
}

// Hareketi göndericinin örnek aralıklarından oynat. WebSocket'in bir defada
// teslim ettiği kareler, aynı anda oluşmuş gibi gösterilmez.
export class MotionBuffer {
  constructor() {
    this.frames = [];
    this.out = new Float64Array(18);
    this.delay = 38;
    this.jitter = 0;
    this.received = -Infinity;
  }
  push(s, now) {
    const frames = this.frames, last = frames[frames.length - 1];
    const gap = now - this.received;
    let t = now;
    if (last && s.length === 18 && last.s.length === 18 && gap < 1500) {
      const diff = (s[16] - last.s[16]) & 0xffff;
      if (!diff || diff >= 32768) return false;
      const span = (s[17] - last.s[17]) >>> 0;
      if (span > 0 && span < 160 && gap < 250) {
        this.jitter += (Math.min(60, Math.abs(gap - span)) - this.jitter) * 0.12;
        this.delay += (Math.min(88, 35 + this.jitter * 2) - this.delay) * 0.2;
        // Saatler eşit olmak zorunda değil. En erken varışı referans al,
        // kalıcı ağ gecikmesi değişimlerine yavaşça uyum sağla.
        t = Math.min(now, last.t + span + 0.15);
        if (now - t > 120) t = now;
      } else frames.length = 0;
    }
    if (last && (gap > 250 || ((s[9] ^ last.s[9]) & 32) ||
      Math.hypot(s[0] - last.s[0], s[1] - last.s[1], s[2] - last.s[2]) > 75)) frames.length = 0;
    this.received = now;
    frames.push({ t, s });
    if (frames.length > 10) frames.shift();
    return true;
  }
  sample(now) {
    const frames = this.frames, n = frames.length;
    if (!n || now - this.received > 1500) return null;
    const t = now - this.delay;
    let i = n - 1;
    while (i > 0 && frames[i - 1].t > t) i--;
    const a = frames[Math.max(0, i - 1)], b = frames[i], out = this.out;
    out.set(b.s);
    if (t > b.t) {
      // Kayıp/geç kalan kare için hızla en fazla 70 ms ileri sar.
      const ahead = Math.min(70, t - b.t) / 1000;
      for (let j = 0; j < 3; j++) out[j] += b.s[j + 3] * ahead;
    } else if (b.t > a.t) {
      const k = Math.max(0, (t - a.t) / (b.t - a.t));
      for (let j = 0; j < 9; j++) {
        let d = b.s[j] - a.s[j];
        if (j === 6) d = Math.atan2(Math.sin(d), Math.cos(d));
        out[j] = a.s[j] + d * k;
      }
    }
    return out;
  }
}
