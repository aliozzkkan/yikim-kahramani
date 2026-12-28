// Çevrimdışı çalışır. Yalnızca geçici bir localhost rölesi açar.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { WebSocket } from 'ws';
import { decodeState, encodeState, validEvent, validSnapshot } from './protocol.js';
import { MotionBuffer } from '../net.js';

const frame = (seq = 1, ms = 100) =>
  [-499.234, 16, 732, 100, -77.714, 0, 2.894, 0.532, -1.45, 11, 0.9, 228.5, 5, 120.5, 0.27, 0.8, seq, ms];

test('44 baytta tüm kahramanlar, konum, hız, can ve animasyon', () => {
  for (let hero = 0; hero < 8; hero++) {
    const s = frame(65535, 0xffffffff); s[12] = hero;
    const bytes = encodeState(s);
    assert.equal(bytes.byteLength, 44);
    const result = decodeState(bytes);
    for (let i = 0; i < s.length; i++) assert.ok(Math.abs(s[i] - result[i]) < 0.04);
  }
  const corrupt = encodeState(frame());
  new DataView(corrupt).setFloat32(12, NaN);
  assert.equal(decodeState(corrupt), null);
  assert.equal(decodeState(new ArrayBuffer(1)), null);
});

test('sıra taşması, geç gelen paketler, açı geçişi ve sınırlı hız tahmini', () => {
  const b = new MotionBuffer();
  const a = frame(65535, 0xfffffff0), c = frame(0, 18);
  a[0] = 0; c[0] = 3.4; a[6] = 3.14; c[6] = -3.14;
  assert.ok(b.push(a, 500));
  assert.ok(b.push(c, 534));
  assert.equal(b.push(c, 535), false);
  assert.equal(b.push(a, 535), false);
  const mid = b.sample(517 + b.delay);
  assert.ok(Math.abs(mid[0] - 1.7) < 0.001 && Math.abs(mid[6]) > 3.13);
  assert.ok(Math.abs(b.sample(900)[0] - 10.4) < 0.001);
  assert.equal(b.sample(2050), null);
  const next = frame(1, 2000); next[9] = 32;
  b.push(next, 2100);
  assert.equal(b.sample(2100)[0], next[0]);
});

const origin = [0, 12, 0], forward = [1, 0, 0];
const moves = [
  { k:'f', c:origin, f:forward, bonus:.83 }, { k:'v', c:origin, p:[32,11,9] }, { k:'q',c:origin },
  { k: 'p', c: origin, f: forward }, { k: 's', c: origin },
  { k: 'l', d0: forward, d1: forward, o: origin, dt: 0.045, e: 300 },
  { k: 'd', a: origin, b: [18, 12, 0], dt: 0.033 },
  { k: 'k', a: origin, b: [3, 12, 0] }, { k: 'b', h: 'volta', c: origin, f: forward, ends: [[25, 12, 0]] },
  { k: 'm', p: origin, v: [86, 0, 0] }, { k: 'g', c: origin, R: 40 },
  { k: 'm', a: origin, p: [4, 12, 0], v: [86, 0, 0] },
  { k: 'g', i: 1 }, { k: 't', i: 1, p: origin, v: [120, 0, 0] }, { k: 'ko', by: 'a' },
];
const snapshot = [{ b: 0, all: 1 }, { b: 4, g: [2], it: [1, 3], gl: [] }];

test('bozuk fizik verileri ve geçersiz yıkım kayıtları reddedilir', () => {
  assert.ok(validEvent('act', moves));
  for(const bad of [{...moves[0],bonus:1.2},{...moves[0],f:[9,0,0]},{...moves[1],p:[0,0,401]},{k:'q',c:[Infinity,0,0]}])
    assert.equal(validEvent('act',[bad]),false);
  assert.equal(validEvent('act', [{ k: 'm', a: [17, 12, 0], p: origin, v: [86, 0, 0] }]), false);
  assert.equal(validEvent('act', [{ k: 'm', a: [0, NaN, 0], p: origin, v: [86, 0, 0] }]), false);
  assert.ok(validSnapshot(snapshot));
  assert.equal(validSnapshot([{ b: 2, gl: [], g: [], it: [1] }]), false);
  for (const move of [null, { k: 'k', a: origin, b: [2000, 0, 0] }, { k: 's', c: [null, 0, 0] }, { k: 'b', h: 'x' }]) {
    assert.equal(validEvent('act', [move]), false);
  }
});

function next(net, event) {
  return new Promise((resolve) => net.on(event, (...args) => resolve(args)));
}

// Önceki paketler farklı soketlerdeki olaylarla yarışmasın.
function sync(n) {
  const ts = performance.now();
  return new Promise((resolve) => {
    function handler(data, binary) {
      if (binary) return;
      const m = JSON.parse(data);
      if (m.t === 'pong' && m.ts === ts) { n.ws.off('message', handler); resolve(); }
    }
    n.ws.on('message', handler);
    n.send({ t: 'ping', ts });
  });
}

test('iki istemci, eski JSON yolu, tur devri, hedefli eşitleme ve PvP', { timeout: 8000 }, async (t) => {
  const child = spawn(process.execPath, ['server.js'], {
    cwd: new URL('./', import.meta.url), env: { ...process.env, HOST: '127.0.0.1', PORT: '0' },
  });
  t.after(() => child.kill());
  const [line] = await once(child.stdout, 'data');
  const url = 'ws://' + line.toString().match(/127\.0\.0\.1:\d+/)[0];
  globalThis.location = { search: '?sunucu=' + url };
  globalThis.WebSocket = WebSocket;
  const { NetWS } = await import('../net.js?local');
  async function client(name, hero) {
    const n = new NetWS({ map: 'istanbul', name, hero });
    assert.ok(await n.connect(1000));
    t.after(() => {
      clearInterval(n.pingTimer); clearTimeout(n.snapTimer);
      n.ws.onclose = null; n.ws.close();
    });
    clearTimeout(n.snapTimer);
    assert.ok(n.binary);
    return n;
  }
  const a = await client('A', 'volta');
  a.start();
  const round = { n: 1, spec: { n: 1, bid: 3, pos: origin, ry: 0, j: 2 } };
  a.round.set(round);
  a.ships.set([[15, 0, 100]]);
  await sync(a);
  const b = await client('B', 'pulse');
  const roundReady = next(b, 'round'), shipsReady = next(b, 'ships');
  b.start();
  assert.deepEqual((await roundReady)[0], round);
  assert.deepEqual((await shipsReady)[0], [[15, 0, 100]]);
  assert.equal(a.slot, 0); assert.equal(b.slot, 1);
  assert.equal(b.hostId(), a.selfId);
  await Promise.all([sync(a), sync(b)]);
  assert.equal(a.peers.get(b.selfId).hero, 'pulse');
  const legacy = new WebSocket(url);
  t.after(() => legacy.close());
  await once(legacy, 'open');
  legacy.send(JSON.stringify({ t: 'join', map: 'istanbul', profile: { name: 'eski' } }));
  const [packet] = await once(legacy, 'message');
  const welcome = JSON.parse(packet);
  assert.equal(welcome.peers.length, 2);
  const receive = next(a, 'state');
  const legacyPacket = new Promise((resolve) => {
    legacy.on('message', (data) => {
      const m = JSON.parse(data);
      if (m.n === 'st') resolve(m.d);
    });
  });
  const spoof = encodeState(frame());
  new Uint8Array(spoof).fill(255, 0, 6);
  b.ws.send(spoof);
  const [id, state] = await receive;
  assert.equal(id, b.selfId);
  assert.deepEqual(state, decodeState(spoof));
  assert.deepEqual(await legacyPacket, state);
  // Misafirin ortak turu değiştirme girişimi sonraki geçerli mesajdan önce işlenir.
  b.send({ t: 'state', k: 'round', v: { n: 2, spec: null } });
  const attack = next(a, 'acts');
  b.sendActs([{ k: 'p', c: [1, null, 0], f: forward }]);
  b.sendActs(moves);
  assert.deepEqual(await attack, [b.selfId, moves]);
  assert.deepEqual(a.round.get(), round);
  const snap = next(b, 'snapshot');
  const city = [{ b: 9, g: Array.from({ length: 17000 }, (_, i) => i), it: [], gl: [] }, ...snapshot];
  a.on('snapRequest', (resolve) => resolve(city));
  b.requestSnapshot();
  assert.deepEqual((await snap)[0], city);
  const left = next(b, 'leave');
  a.ws.onclose = null; a.ws.close();
  assert.equal((await left)[0], a.selfId);
  assert.ok(b.isHost());
  assert.equal((await (await fetch(url.replace('ws:', 'http:') + '/lobiler')).json()).lobiler.istanbul, 2);
});

test('Volta beş hedefi zincirler, altıncı hedef ve fazla füze reddedilir',()=>{
  const chain=(h,n)=>validEvent('act',[{k:'b',h,c:origin,f:forward,ends:Array.from({length:n},(_,i)=>[i,3,4])}]);
  assert.equal(chain('volta',5),true);
  assert.equal(chain('volta',6),false);
  assert.equal(chain('pulse',4),false);
});

test('Büyü bağlantısı geçerli hedef, yön ve sınırlı iyileşme ister',()=>{
  const link={k:'s',c:[1,1,2],f:[1,0,0],op:'link',target:'peer1',release:false};
  const heal={k:'s',c:[2,3,4],op:'leech',target:'peer1',gain:1.1};
  assert.ok(validEvent('act',[link,heal]));
  for(const event of [{...link,target:''},{...link,f:[7,2,1]},{...link,release:3},{...heal,gain:-1},{...heal,gain:100}]){
    assert.equal(validEvent('act',[event]),false);
  }
});
