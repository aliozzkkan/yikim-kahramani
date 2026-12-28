// Paylaşılan tarayıcı / röle biçimi. İlk 12 alan eski JSON istemcileriyle uyumlu.
// [x,y,z,vx,vy,vz,yaw,pitch,tilt,flags,punch,laser,hero,hp,hit,cast,seq,ms]
// WebSocket rölesi ilk 6 bayta bağlantının gerçek kimliğini yazar.
export const FRAME_BYTES = 44;
const bounded = (v, n) => Number.isFinite(v) && Math.abs(v) <= n;
const index = (v, n = 1000000) => Number.isInteger(v) && v >= 0 && v <= n;
const pos = (v) => Array.isArray(v) && v.length === 3 && v.every((x) => bounded(x, 1e6));
const velocity = (v) => pos(v) && v.every((x) => bounded(x, 1000));
const dir = (v) => pos(v) && Math.abs(Math.hypot(...v) - 1) < 0.02;
const id = (v) => typeof v === 'string' && v.length > 0 && v.length <= 128;
const delta = (v) => bounded(v, 0.2) && v >= 0;

export function validState(s) {
  if (!Array.isArray(s) || (s.length !== 12 && s.length !== 18) || !s.every(Number.isFinite)) return false;
  for (let i = 0; i < 6; i++) if (Math.abs(s[i]) > (i < 3 ? 1e6 : 1000)) return false;
  if (!bounded(s[6], 1e5) || !bounded(s[7], 2) || !bounded(s[8], 7) ||
      !index(s[9], 63) || !bounded(s[10], 1) || !bounded(s[11], 500)) return false;
  return s.length === 12 || (index(s[12], 7) && s[13] >= 0 && s[13] <= 5000 &&
    bounded(s[14], 1) && bounded(s[15], 1) && index(s[16], 65535) && index(s[17], 0xffffffff));
}

export function encodeState(s) {
  const v = new DataView(new ArrayBuffer(FRAME_BYTES));
  v.setUint16(6, s[16]);
  v.setUint32(8, s[17]);
  for (let i = 0; i < 3; i++) {
    v.setFloat32(12 + 4 * i, s[i]);
    v.setInt16(24 + 2 * i, Math.round(s[3 + i] * 32));
    v.setInt16(30 + 2 * i, Math.round(s[6 + i] * 4096));
  }
  v.setUint8(36, s[9]);
  v.setUint8(37, Math.round(s[10] * 255));
  v.setUint16(38, Math.round(s[11] * 32));
  v.setUint8(40, s[12]);
  v.setUint16(41, Math.round(s[13] * 10));
  // İki animasyon zarfı, her biri 4 bit.
  v.setUint8(43, (Math.round(s[14] * 15) << 4) | Math.round(s[15] * 15));
  return v.buffer;
}

export function decodeState(bytes) {
  if (bytes?.byteLength !== FRAME_BYTES) return null;
  const v = ArrayBuffer.isView(bytes) ? new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength) : new DataView(bytes);
  const s = [
    v.getFloat32(12), v.getFloat32(16), v.getFloat32(20),
    v.getInt16(24) / 32, v.getInt16(26) / 32, v.getInt16(28) / 32,
    v.getInt16(30) / 4096, v.getInt16(32) / 4096, v.getInt16(34) / 4096,
    v.getUint8(36), v.getUint8(37) / 255, v.getUint16(38) / 32,
    v.getUint8(40), v.getUint16(41) / 10, (v.getUint8(43) >> 4) / 15, (v.getUint8(43) & 15) / 15,
    v.getUint16(6), v.getUint32(8),
  ];
  return validState(s) ? s : null;
}

export function senderId(bytes) {
  const v = new DataView(bytes);
  return v.getUint32(0).toString(16).padStart(8, '0') + v.getUint16(4).toString(16).padStart(4, '0');
}

// Bir istemciden gelen bozuk koordinatlar fizik motoruna ulaşmasın.
export function validAction(a) {
  switch (a?.k) {
    case 'f': return pos(a.c) && dir(a.f) && bounded(a.bonus,1) && a.bonus>=0;
    case 'q': return pos(a.c);
    case 'v': return pos(a.c) && pos(a.p) && Math.hypot(...a.p.map((x,i)=>x-a.c[i]))<=400;
    case 'p': return pos(a.c) && dir(a.f);
    case 's':
      if(!pos(a.c)||(a.f!==undefined&&!dir(a.f))||(a.p!==undefined&&!pos(a.p)))return false;
      if(a.op==='link')return id(a.target)&&dir(a.f)&&typeof a.release==='boolean';
      if(a.op==='leech')return id(a.target)&&bounded(a.gain,2)&&a.gain>0;
      return a.op===undefined;
    case 'l': return pos(a.o) && dir(a.d0) && dir(a.d1) && delta(a.dt) && bounded(a.e, 500);
    case 'd': case 'k':
      return (a.k === 'k' || delta(a.dt)) && pos(a.a) && pos(a.b) &&
        Math.hypot(a.a[0] - a.b[0], a.a[1] - a.b[1], a.a[2] - a.b[2]) <= 100;
    case 'b': return pos(a.c) && dir(a.f) && id(a.h) && Array.isArray(a.ends) && a.ends.length <= (a.h==='volta'?5:3) && a.ends.every(pos);
    case 'ko': return id(a.by);
    case 'm': return pos(a.p) && velocity(a.v) && (a.a === undefined || (pos(a.a) &&
        Math.hypot(a.a[0] - a.p[0], a.a[1] - a.p[1], a.a[2] - a.p[2]) <= 16));
    case 'g': return a.R == null ? index(a.i) : pos(a.c) && a.R > 0 && bounded(a.R, 500);
    case 't': return index(a.i) && pos(a.p) && velocity(a.v);
    default: return false;
  }
}

export function validEvent(kind, data) {
  if (kind === 'st') return validState(data);
  if (kind === 'act') return Array.isArray(data) && data.length <= 16 && data.every(validAction);
  if (kind === 'claim' || kind === 'dead') return index(data?.round) && (data.reason == null || typeof data.reason === 'string');
  return false;
}

export function validRound(v) {
  if (!index(v?.n)) return false;
  const s = v.spec;
  return (!s || (index(s.bid) && index(s.j, 200) && pos(s.pos) && s.n === v.n && bounded(s.ry, 7))) &&
    (!v.found || (id(v.found.id) && typeof v.found.name === 'string')) &&
    (!v.dead || (v.dead.id == null || id(v.dead.id)) && (v.dead.name == null || typeof v.dead.name === 'string'));
}

export function validShips(v) {
  return Array.isArray(v) && v.length <= 128 && v.every((s) =>
    Array.isArray(s) && s.length === 3 && s.every((x) => bounded(x, 100000)));
}

const indices = (a) => Array.isArray(a) && a.every((i) => index(i));
export function validSnapshot(v) {
  return Array.isArray(v) && v.length <= 20000 && v.every((s) => index(s?.b, 20000) &&
    (s.all === 1 || (indices(s.g) && indices(s.gl) && indices(s.it) && !(s.it.length % 2))));
}
