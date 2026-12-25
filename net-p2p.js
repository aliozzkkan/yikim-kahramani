// =====================================================================
// ÇOK OYUNCULU AĞ KATMANI — YEDEK YOL (Trystero, MIT lisanslı). VPS sunucusuna ulaşılamazsa net.js bunu kullanır.
// Sunucu yok: tarayıcılar birbirini herkese açık Nostr röleleri üzerinden bulur, sonra tüm oyun verisi
// doğrudan tarayıcıdan tarayıcıya (WebRTC) akar. Her haritanın tek lobisi var, en fazla 10 kişi.
// =====================================================================
import { validEvent, validRound, validSnapshot, validShips } from './server/protocol.js?v=159';
const { joinRoom } = await import('https://cdn.jsdelivr.net/npm/trystero@0.27.0/+esm');

const APP_ID = 'aliozzkkan/yikim-kahramani';
const MAX_USERS = 10;

export class Net {
  constructor({ map, name, color, hero }) {
    this.map = map;
    this.me = { name, color, hero, score: 0, joinedAt: Date.now() };
    this.selfId = null;
    this.roomName = '';
    this.status = 'Bağlanıyor…';
    this.peers = new Map();          // userId -> { name, color, score, joinedAt, ping }
    this.handlers = {};
    this.snapResolvers = new Map();
  }
  on(ev, fn) { this.handlers[ev] = fn; return this; }
  emit(ev, ...a) { const f = this.handlers[ev]; if (f) f(...a); }

  async start() {
    while (!this.room) {
      if (await this.tryRoom('lobi')) return;
      this.status = 'Lobi dolu, sıradasın';
      await new Promise((r) => setTimeout(r, 3000));
    }
  }
  // Odaya girmeyi dener; birkaç saniye içinde "oda dolu" gelirse çıkıp false döner
  tryRoom(idx) {
    return new Promise((resolve) => {
      const roomId = `${this.map}-${idx}`;
      let settled = false;
      const room = joinRoom({ appId: APP_ID, identity: 'none', maxUsers: MAX_USERS }, roomId);
      room.onError(async (err) => {
        if (settled || !err || err.code !== 'room-full' || Object.keys(room.getPeers()).length) return;
        settled = true;
        try { await room.leave(); } catch (e) { /* zaten ayrıldı */ }
        resolve(false);
      });
      setTimeout(() => {
        if (settled) return;
        settled = true;
        resolve(this.attach(room).then(() => true));
      }, 1200);
    });
  }
  async attach(room) {
    this.roomName = `${this.map} lobisi`;
    this.selfId = (await room.getSelf()).userId;
    this.slot = Object.keys(room.getPeers()).length % MAX_USERS;
    this.room = room;
    this.status = 'WebRTC';
    // oyuncu başına kalıcı bilgi (isim, renk, puan): sonradan gelenlere de otomatik ulaşır
    this.profile = room.makeUserState('profile', this.me);
    this.profile.onChange((val, { userId, self, removed }) => {
      if (self) return;
      if (removed) { this.peers.delete(userId); this.emit('leave', userId); return; }
      const p = this.peers.get(userId) || { ping: 0 };
      if (!val || !Number.isFinite(val.joinedAt)) return;
      p.name = String(val.name || 'Kahraman').slice(0, 14);
      p.score = Number(val.score) || 0;
      p.hero = val.hero; p.joinedAt = val.joinedAt;
      this.peers.set(userId, p);
      this.emit('profile', userId, p);
    });
    this.profile.set({ ...this.me });   // ilk değer ancak set() ile yayınlanır
    room.onUserJoin(({ userId }) => { if (!this.peers.has(userId)) this.peers.set(userId, { name: 'Kahraman', score: 0, joinedAt: Infinity, ping: 0 }); });
    room.onUserLeave(({ userId }) => { this.peers.delete(userId); this.emit('leave', userId); });
    // anlık veriler
    const [st, act, claim, dead] = ['st', 'act', 'claim', 'dead'].map((n) => room.makeAction(n));
    this.stAct = st; this.actAct = act; this.claimAct = claim; this.deadAct = dead;
    st.onMessage((d, { userId }) => { if (validEvent('st', d)) this.emit('state', userId, d); });
    act.onMessage((d, { userId }) => { if (validEvent('act', d)) this.emit('acts', userId, d); });
    claim.onMessage((d, { userId }) => { if (validEvent('claim', d)) this.emit('claim', userId, d); });
    dead.onMessage((d, { userId }) => { if (validEvent('dead', d)) this.emit('dead', userId, d); });
    // odanın ortak durumu: Lois turu ve gemiler (sonradan gelenlere otomatik eşitlenir)
    this.round = room.makeState('round', { n: 0, spec: null, found: null, dead: null });
    this.round.onChange((v) => { if (validRound(v)) this.emit('round', v); });
    this.ships = room.makeState('ships', null);
    this.ships.onChange((v) => { if (validShips(v) && !this.isHost()) this.emit('ships', v); });
    // yıkık şehrin anlık görüntüsü (istek-cevap)
    this.snap = room.makeAction('snap', { kind: 'request' });
    this.snap.onRequest(() => new Promise((res) => this.emit('snapRequest', res)));
    this.emit('ready');
    // gecikme ölçümü
    this.pingTimer = setInterval(() => {
      for (const id of this.peers.keys()) room.ping(id).then((ms) => { const p = this.peers.get(id); if (p) p.ping = Math.round(ms); }).catch(() => {});
    }, 2000);
    // biraz bekleyip ev sahibinden şehrin yıkık hâlini iste
    setTimeout(() => this.requestSnapshot(), 1400);
  }
  // Ev sahibi: odadaki en eski oyuncu (eşitlikte kimliği küçük olan). Herkes aynı sonucu hesaplar.
  hostId() {
    let best = this.selfId, bt = this.me.joinedAt;
    for (const [id, p] of this.peers) if (p.joinedAt < bt || (p.joinedAt === bt && id < best)) { best = id; bt = p.joinedAt; }
    return best;
  }
  isHost() { return !this.room || this.hostId() === this.selfId; }
  async requestSnapshot() {
    if (!this.room || this.isHost()) return;
    try {
      const data = await this.snap.request(null, { target: this.hostId(), timeoutMs: 15000 });
      if (validSnapshot(data)) this.emit('snapshot', data);
    } catch (e) { /* ev sahibi cevap vermedi: yıkımlar zaten canlı olarak gelecek */ }
  }
  setProfile(patch) {
    Object.assign(this.me, patch);
    if (this.profile) this.profile.set({ ...this.me });
  }
  sendState(arr) { if (this.stAct && this.peers.size) this.stAct.send(arr).catch(() => {}); }
  sendActs(list) { if (this.actAct && this.peers.size) this.actAct.send(list).catch(() => {}); }
  toHost(kind, data) {
    const h = this.hostId();
    if (h === this.selfId) { this.emit(kind, this.selfId, data); return; }
    (kind === 'claim' ? this.claimAct : this.deadAct).send(data, { target: h }).catch(() => {});
  }
}
