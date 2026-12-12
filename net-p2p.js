// =====================================================================
// ÇOK OYUNCULU AĞ KATMANI — YEDEK YOL (Trystero, MIT lisanslı). VPS sunucusuna ulaşılamazsa net.js bunu kullanır.
// Sunucu yok: tarayıcılar birbirini herkese açık Nostr röleleri üzerinden bulur, sonra tüm oyun verisi
// doğrudan tarayıcıdan tarayıcıya (WebRTC) akar. Odalar en fazla 10 kişi; dolarsa sıradaki odaya geçilir.
// =====================================================================
import { joinRoom } from 'https://cdn.jsdelivr.net/npm/trystero@0.27.0/+esm';

const APP_ID = 'aliozzkkan/yikim-kahramani';
const MAX_USERS = 10;
const MAX_ROOMS = 30;

export class Net {
  constructor({ map, name, color, room }) {
    this.map = map;
    this.private = room || '';     // davet linkiyle gelinen özel oda
    this.me = { name, color, score: 0, joinedAt: Date.now() };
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
    if (this.private) { if (await this.tryRoom('oda-' + this.private)) return; this.status = 'Oda dolu, tek başına oynuyorsun'; return; }
    for (let idx = 1; idx <= MAX_ROOMS; idx++) {
      const ok = await this.tryRoom(idx);
      if (ok) return;
    }
    this.status = 'Tüm odalar dolu, tek başına oynuyorsun';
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
      setTimeout(() => { if (!settled) { settled = true; this.attach(room, roomId); resolve(true); } }, 2500);
    });
  }
  async attach(room, roomId) {
    this.room = room;
    this.roomName = roomId;
    this.selfId = (await room.getSelf()).userId;
    this.status = 'Bağlandı';
    // oyuncu başına kalıcı bilgi (isim, renk, puan): sonradan gelenlere de otomatik ulaşır
    this.profile = room.makeUserState('profile', this.me);
    this.profile.onChange((val, { userId, self, removed }) => {
      if (self) return;
      if (removed) { this.peers.delete(userId); this.emit('leave', userId); return; }
      const p = this.peers.get(userId) || { ping: 0 };
      Object.assign(p, val);
      this.peers.set(userId, p);
      this.emit('profile', userId, p);
    });
    this.profile.set({ ...this.me });   // ilk değer ancak set() ile yayınlanır
    room.onUserJoin(({ userId }) => { if (!this.peers.has(userId)) this.peers.set(userId, { name: 'Kahraman', score: 0, joinedAt: Infinity, ping: 0 }); });
    room.onUserLeave(({ userId }) => { this.peers.delete(userId); this.emit('leave', userId); });
    // anlık veriler
    const [st, act, claim, dead] = ['st', 'act', 'claim', 'dead'].map((n) => room.makeAction(n));
    this.stAct = st; this.actAct = act; this.claimAct = claim; this.deadAct = dead;
    st.onMessage((d, { userId }) => this.emit('state', userId, d));
    act.onMessage((d, { userId }) => this.emit('acts', userId, d));
    claim.onMessage((d, { userId }) => this.emit('claim', userId, d));
    dead.onMessage((d, { userId }) => this.emit('dead', userId, d));
    // odanın ortak durumu: Lois turu ve gemiler (sonradan gelenlere otomatik eşitlenir)
    this.round = room.makeState('round', { n: 0, spec: null, found: null, dead: null });
    this.round.onChange((v) => this.emit('round', v));
    this.ships = room.makeState('ships', null);
    this.ships.onChange((v) => { if (v && !this.isHost()) this.emit('ships', v); });
    // yıkık şehrin anlık görüntüsü (istek-cevap)
    this.snap = room.makeAction('snap', { kind: 'request' });
    this.snap.onRequest(() => new Promise((res) => this.emit('snapRequest', res)));
    this.emit('ready');
    // gecikme ölçümü
    this.pingTimer = setInterval(() => {
      for (const id of this.peers.keys()) room.ping(id).then((ms) => { const p = this.peers.get(id); if (p) p.ping = Math.round(ms); }).catch(() => {});
    }, 3000);
    // biraz bekleyip ev sahibinden şehrin yıkık hâlini iste
    setTimeout(() => this.requestSnapshot(), 3500);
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
      if (data) this.emit('snapshot', data);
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
