// =====================================================================
// ÇOK OYUNCULU AĞ KATMANI
// Önce kendi sunucumuza (VPS, WebSocket) bağlanır. Her haritanın tek, sürekli açık, 10 kişilik lobisi vardır;
// sunucu lobileri tutar ve mesajları oyuncular arasında iletir. Lobi doluysa oyuncu tek başına oynarken sırada bekler.
// Sunucuya birkaç saniyede ulaşılamazsa eski sunucusuz yola (net-p2p.js, Trystero/WebRTC) düşer.
// Oyun mantığı (ev sahibi seçimi, Lois turları) her iki yolda da tarayıcılarda aynıdır.
// =====================================================================
const params = new URLSearchParams(location.search);
export const SERVER_URL = params.get('sunucu') || 'wss://vps.appnor.io/yikim';
export const LOBBY_URL = SERVER_URL.replace(/^ws/, 'http') + '/lobiler';
export const MAX_USERS = 10;
export const MAP_NAMES = { hollywood: 'Hollywood', istanbul: 'İstanbul', manhattan: 'Manhattan' };
// menü için: her lobide kaç kişi var ({ hollywood: 3, ... }); ulaşılamazsa null
export async function fetchLobbies() {
  try { const r = await fetch(LOBBY_URL, { cache: 'no-store' }); return (await r.json()).lobiler; } catch (e) { return null; }
}

export async function createNet(opts) {
  const ws = new NetWS(opts);
  if (await ws.connect(4500)) return ws;
  console.warn('[net] sunucuya ulaşılamadı, sunucusuz moda geçiliyor');
  const { Net } = await import('./net-p2p.js?v=4');
  return new Net(opts);
}

export class NetWS {
  constructor({ map, name, color }) {
    this.map = map;
    this.me = { name, color, score: 0, joinedAt: Date.now(), rtt: 0 };
    this.selfId = null;
    this.roomName = '';
    this.status = 'Bağlanıyor…';
    this.peers = new Map();          // userId -> { name, color, score, joinedAt, ping }
    this.handlers = {};
    this.room = null;                // bağlıyken doluyor (oyun "net.room" ile bağlantıyı kontrol ediyor)
    this.reqs = new Map();
    this.rid = 0;
    this.started = false;
    const self = this;
    const mkState = (k, init) => {
      let val = init; const fns = [];
      return {
        get: () => val,
        set(v) { val = v; self.send({ t: 'state', k, v }); for (const f of fns) f(v); },
        onChange(f) { fns.push(f); },
        _remote(v) { val = v; for (const f of fns) f(v); },
      };
    };
    this.round = mkState('round', { n: 0, spec: null, found: null, dead: null });
    this.round.onChange((v) => this.emit('round', v));
    this.ships = mkState('ships', null);
  }
  on(ev, fn) { this.handlers[ev] = fn; return this; }
  emit(ev, ...a) { const f = this.handlers[ev]; if (f) f(...a); }
  send(obj) { if (this.ws && this.ws.readyState === 1) this.ws.send(JSON.stringify(obj)); }

  // Sunucuya bağlanır ve odaya girer; zaman aşımında false döner
  connect(timeoutMs) {
    return new Promise((resolve) => {
      let done = false;
      const finish = (ok) => { if (done) return; done = true; clearTimeout(timer); resolve(ok); };
      const timer = setTimeout(() => { finish(false); try { this.ws.close(); } catch (e) { /* */ } }, timeoutMs);
      let ws;
      try { ws = new WebSocket(SERVER_URL); } catch (e) { finish(false); return; }
      this.ws = ws;
      ws.onopen = () => this.join();
      ws.onmessage = (e) => {
        let m; try { m = JSON.parse(e.data); } catch { return; }
        if (m.t === 'welcome') { this.onWelcome(m); finish(true); }
        else if (m.t === 'full') {   // lobi dolu: tek başına oyna, birkaç saniyede bir yeniden dene
          this.roomName = `${MAP_NAMES[this.map] || this.map} lobisi`;
          this.status = `Lobi dolu (${m.n}/${m.max}), yer açılınca gireceksin`;
          clearTimeout(this.fullTimer); this.fullTimer = setTimeout(() => this.join(), 5000);
          finish(true);
        }
        else this.onMessage(m);
      };
      ws.onerror = () => finish(false);
      ws.onclose = () => { finish(false); if (this.ws === ws) this.onDrop(); };
    });
  }
  join() { this.send({ t: 'join', map: this.map, profile: this.me }); }
  // oyun start() çağırır; bağlantı createNet içinde kuruldu, burada yalnızca "ready" yayımlanır
  start() {
    this.started = true;
    if (this.room) this.emit('ready');
  }
  onWelcome(m) {
    this.selfId = m.id;
    this.roomName = `${MAP_NAMES[m.room] || m.room} lobisi`;
    this.room = { id: m.room };
    this.me.joinedAt = m.joinedAt;
    this.status = 'Bağlandı';
    for (const p of m.peers) this.addPeer(p.id, p.profile);
    if (m.state.round) this.round._remote(m.state.round);
    if (m.state.ships && !this.isHost()) this.emit('ships', m.state.ships);
    if (this.started) this.emit('ready');
    clearInterval(this.pingTimer);
    this.pingTimer = setInterval(() => this.send({ t: 'ping', ts: performance.now() }), 3000);
    this.send({ t: 'ping', ts: performance.now() });
    clearTimeout(this.snapTimer);
    this.snapTimer = setTimeout(() => this.requestSnapshot(), 3500);
  }
  addPeer(id, prof) {
    const p = this.peers.get(id) || { ping: 0 };
    Object.assign(p, prof);
    p.ping = prof.rtt || 0;                      // o oyuncunun sunucuya gidiş-dönüş gecikmesi
    this.peers.set(id, p);
    this.emit('profile', id, p);
  }
  onMessage(m) {
    switch (m.t) {
      case 'join': case 'profile': this.addPeer(m.id, m.profile || m.v); break;
      case 'leave': this.peers.delete(m.id); this.emit('leave', m.id); break;
      case 'state':
        if (m.k === 'round') this.round._remote(m.v);
        else if (m.k === 'ships') { this.ships._remote(m.v); if (!this.isHost()) this.emit('ships', m.v); }
        break;
      case 'act': {
        const ev = { st: 'state', act: 'acts', claim: 'claim', dead: 'dead' }[m.n];
        if (ev) this.emit(ev, m.from, m.d);
        break;
      }
      case 'req':
        if (m.n === 'snap') new Promise((res) => this.emit('snapRequest', res)).then((d) => this.send({ t: 'res', rid: m.rid, to: m.from, d }));
        break;
      case 'res': { const r = this.reqs.get(m.rid); if (r) { this.reqs.delete(m.rid); r(m.err ? null : m.d); } break; }
      case 'pong': {
        const rtt = Math.round(performance.now() - m.ts);
        this.me.rtt = rtt;                         // kendi tablon her ölçümde güncellenir
        if (Math.abs(rtt - (this.sentRtt || 0)) > 8) { this.sentRtt = rtt; this.setProfile({ rtt }); }   // diğerlerine yalnızca belirgin değişimde
        break;
      }
    }
  }
  // bağlantı koparsa: herkesi kaldır, birkaç saniyede bir lobiye yeniden girmeyi dene
  onDrop() {
    clearTimeout(this.fullTimer);
    if (!this.room && !this.started) return;
    if (this.reconnecting) return;
    this.reconnecting = true;
    this.room = null;
    this.status = 'Bağlantı koptu, yeniden bağlanıyor…';
    clearInterval(this.pingTimer);
    for (const id of [...this.peers.keys()]) { this.peers.delete(id); this.emit('leave', id); }
    const retry = async () => { if (await this.connect(5000)) this.reconnecting = false; else setTimeout(retry, 3000); };
    setTimeout(retry, 1500);
  }
  // Ev sahibi: odadaki en eski oyuncu (sunucu saatiyle; eşitlikte kimliği küçük olan). Herkes aynı sonucu hesaplar.
  hostId() {
    let best = this.selfId, bt = this.me.joinedAt;
    for (const [id, p] of this.peers) if (p.joinedAt < bt || (p.joinedAt === bt && id < best)) { best = id; bt = p.joinedAt; }
    return best;
  }
  isHost() { return !this.room || this.hostId() === this.selfId; }
  async requestSnapshot() {
    if (!this.room || this.isHost()) return;
    const rid = ++this.rid;
    const data = await new Promise((res) => {
      this.reqs.set(rid, res);
      this.send({ t: 'req', n: 'snap', rid, to: this.hostId() });
      setTimeout(() => { if (this.reqs.delete(rid)) res(null); }, 15000);
    });
    if (data) this.emit('snapshot', data);
  }
  setProfile(patch) {
    Object.assign(this.me, patch);
    this.send({ t: 'profile', v: this.me });
  }
  sendState(arr) { if (this.peers.size) this.send({ t: 'act', n: 'st', d: arr }); }
  sendActs(list) { if (this.peers.size) this.send({ t: 'act', n: 'act', d: list }); }
  toHost(kind, data) {
    const h = this.hostId();
    if (h === this.selfId) { this.emit(kind, this.selfId, data); return; }
    this.send({ t: 'act', n: kind, d: data, to: h });
  }
}
