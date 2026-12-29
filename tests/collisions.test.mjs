// node --test tests/collisions.test.mjs
// Her senaryo ayrı iş parçacığında gerçek sim.js, şehir verisi ve Rapier ile çalışır.
import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { isMainThread, Worker, workerData } from 'node:worker_threads';

const east = -Math.PI / 2;
const forward = ['KeyW'], boost = ['KeyW', 'ShiftLeft'];

if (isMainThread) {
  function scenario(id, name, options = {}) {
    test(name, { timeout: 45000 }, () => new Promise((resolve, reject) => {
      const worker = new Worker(new URL(import.meta.url), { workerData: { id, ...options } });
      worker.once('error', reject);
      worker.once('exit', code => code ? reject(Error('Worker exit ' + code)) : resolve());
    }));
  }
  scenario('gate','Eşik geçidi yerinde açar, sağlam cepheyi bozmadan döner',{hero:'esik'});
  scenario('shell','Hüküm kısa küresi giriş cephesini açar, çıkış cephesi korunur',{hero:'hukum'});
  scenario('runRoof','Vortex hareketli çatı temasından sıçrayabilir',{hero:'vortex'});
  scenario('wall', 'Normal uçuşta cephe sağlam kalır ve karakteri durdurur');
  scenario('slide', 'Çapraz uçuşta duvar boyunca kayılır');
  scenario('parallel', 'Cepheye dokunmadan paralel uçuş hasar vermez');
  scenario('landing', 'Yavaş inişte sağlam çatı yerinde kalır');
  scenario('punch', 'Yumrukla açılan delikten normal hızda geçilir');
  scenario('closePunch', 'Duvara dayandıktan sonra atılan yumruk geçit açar');
  scenario('inactive', 'Fizik kutuları açılmadan da sağlam cephe geçilmez');
  scenario('staged', 'Kurulumu devam eden Empire State katları ve kademeli geri çekilme');
  scenario('stagedRoof', 'Yüklenmekte olan kulenin üst döşemesi geçilmez');
  scenario('stagedBoost', 'Hızlı uçuş henüz kurulmayan cephenin önünde durur');
  scenario('boost', '20 Hz hızlanmada örnekler arasında kalan cam duvar');
  scenario('column', '20 Hz hızlanmada iki konum arasındaki ince kolon');
  scenario('roof', '20 Hz düşey uçuşta sağlam döşeme geçilmez');
  scenario('dash', 'Basılı V ile iki cephe de açılır');
  scenario('vortex', 'Vortex siklon dalışı iki cepheyi de deler', { hero: 'vortex' });
  scenario('hook', 'Vega çemberi hedefi cepheden geçirmez');
  scenario('knock', 'Titan darbesiyle savrulma kolonları kırar ve ağa iletilir');
  scenario('remote', 'Uzaktaki hızlanma iki örnek arasındaki cepheyi deler');
  scenario('bot', 'Yavaş hareket eden bot sağlam camın içinden süzülmez', { mode: 'arena' });
  scenario('laser', 'Lazer baş hizasına isabet eder, gövdenin yanından ıskalar');
  scenario('melee', 'Yumruk erişimi hedefin dış yüzeyinde biter');
  scenario('peer', 'Canlı oyuncu her iki yönden teması durdurur, nakavt olan geçişi engellemez');
  scenario('hip', 'İstanbul kiremit çatısında mahyaya iniş ve hızla çatıyı kırma', { map: 'istanbul' });
  scenario('round', 'Hollywood Capitol Records yuvarlak cephesinde temas ve yıkım', { map: 'hollywood' });
} else {
  const { id, mode = 'cok', hero = 'solar', map = 'manhattan' } = workerData;
  let next, state, init, result, seed = 42, time = 1000, cost = 0, elapsed = 0;
  const events = [];
  globalThis.self = globalThis;
  globalThis.fetch = async url => ({ json: async () => JSON.parse(await readFile(url, 'utf8')) });
  globalThis.setTimeout = callback => next = callback;
  globalThis.clearTimeout = () => { next = null; };
  Math.random = () => (seed = Math.imul(seed, 16807) >>> 0) / 2 ** 32;
  // Kurulum testi dışında zaman sadece açık adımlarla ilerler.
  performance.now = () => time + Math.min(40, elapsed += cost);
  globalThis.postMessage = message => {
    if (message.t === 'init') init = message;
    if (message.t === 'evalr') { assert.ifError(message.err); result = message.r; }
    if (message.t !== 'state') return;
    state = message;
    events.push(...state.mpe);
    assert.ok(state.player.pos.every(Number.isFinite));
  };
  const query = new URLSearchParams({ mod: mode, harita: map, hero, z: '2', dr: '0' });
  // Yalnızca bu yalıtılmış fizik deneyinde arşivdeki Vortex'i etkinleştir.
  if(hero==='vortex')(await import('../roster.js?v=177')).heroById(hero).inactive=false;
  await import('../sim.js?' + query);
  const send = data => self.onmessage({ data });
  // Yalnızca başlangıç koşullarını kurmak ve elemanları okumak için hata ayıklama
  // arayüzünü kullan. Çarpışmaları normal hareket ve ağ girdileri tetikler.
  async function inspect(fn, ...args) {
    await send({ t: 'eval', src: 'return (' + fn + ')(S, ...' + JSON.stringify(args) + ')' });
    return result;
  }
  async function tick({ keys = [], act = [], heat = false,yaw = east, hz = 60, work = 0 } = {}) {
    await send({ t: 'in', keys, locked: true, heat,yaw, pitch: 0, act });
    time += 1000 / hz;
    cost = work; elapsed = 0;
    const callback = next;
    next = null;
    assert.ok(callback, 'Simülasyon beklenmedik şekilde durdu');
    callback();
    cost = 0;
  }
  async function run(steps, opts) {
    for (let i = 0; i < steps; i++) await tick(opts);
  }
  async function remote(hero, action) {
    await send({ t: 'mp', k: 'acts', hero, from: 'other', rtt: 0, list: [action] });
    await tick();
  }
  await send({ t: 'set', buildR: 18, maxFreePieces: 100 });
  await tick({ act: ['start'] });
  // İstanbul'da çevresi açık, mahyasının altında tek bir orta döşeme olan ev.
  // Manhattan'da önünde açık alan olan 24x24 m binanın üçüncü katı.
  const bid = init.bspecs.findIndex(b => {
    if (id === 'round') return b.lm === 'capitol';
    if (id === 'hip') return b.roof && b.ny >= 3 && b.nx > b.nz && b.nz >= 3 && b.nx <= 7 &&
      b.nx % 2 && b.nz % 2 && !init.bspecs.some(q => q !== b && q.lm !== 'bridge' && q.ny >= b.ny &&
        Math.abs(b.cx - q.cx) < (b.nx + q.nx) * 2 + 6 && Math.abs(b.cz - q.cz) < (b.nz + q.nz) * 2 + 6);
    return b.x0 === -438.25 && b.z0 === -866.11;
  });
  assert.ok(bid >= 0);
  const { x0: x, z0, nx, ny } = init.bspecs[bid];
  const z = z0 + 10, y = 2 * 3.2 + 1.375, otherX = x + nx * 4, roof = ny * 3.2;
  async function place(pos, warmup = 35) {
    await inspect((s, p) => {
      s.player.pos.fromArray(p);
      s.player.vel.set(0, 0, 0);
      s.updatePlayer(0);
      s.step();
    }, pos);
    await run(warmup);
  }
  async function element(type = 'panel', px = x, pz = z, story = type === 'slab' ? ny - 1 : 2) {
    const item = await inspect((s, index, type, px, pz, story) => {
      const b = s.buildings[index];
      const e = b.elems.find(e => e.type === type && e.story === story
        && Math.abs(e.pos.x - px) < 0.01 && Math.abs(e.pos.z - pz) < 0.01);
      if (!e) return null;
      return {
        state: e.state, hp: e.hp, colliders: e.colliders.size, glass: e.glass?.alive,
        broken: e.items?.filter(i => !i.alive).length, active: b.active,
      };
    }, bid, type, px, pz, story);
    assert.ok(item, type + ' bulunamadı');
    return item;
  }
  function intact(p) {
    assert.equal(p.state, 'static');
    assert.equal(p.glass, true);
    assert.equal(p.broken, 0);
  }
  function cut(p) {
    assert.ok(p.state !== 'static' || (p.glass === false && p.broken > 0), 'Sağlam cephe geçildi ' + JSON.stringify(p));
  }
  if(id==='gate'||id==='shell'){
    await place([x-5,y,z]);
    await place([x-5,y,z],0);
    intact(await element());
    if(id==='gate'){
      await tick({act:['dash']});
      assert.ok(Math.abs(state.player.pos[0]-x+5)<.01);
      await run(16,{keys:forward});
      assert.ok(state.player.pos[0]<x-.2&&state.player.pos[0]>x-4);
      assert.ok(state.player.returnT);
      intact(await element());
      await tick({act:['dash']});
      assert.ok(Math.abs(state.player.pos[0]-x+5)<.01);
    }else{
      await tick({heat:true});
      await run(6);
      cut(await element());
      intact(await element('panel',otherX));
    }
  }else if(id==='runRoof'){
    await place([x+4,roof+1.7,z]);
    await run(15,{keys:['KeyW']});
    assert.ok(state.player.ground,JSON.stringify({roof,pos:state.player.pos,vel:state.player.vel,jumps:state.player.jumps}));
    await tick({keys:['KeyW','Space']});
    assert.ok(state.player.vel[1]>38,JSON.stringify(state.player));
  }else if (id === 'hip') {
    const { cx, cz, nz } = init.bspecs[bid];
    const ridge = roof + Math.min(5.5, (Math.min(nx, nz) * 4 + 1.1) * 0.3);
    await place([cx, ridge + 4, cz]);
    const root = await inspect((s, i) => s.buildings[i].hipRoot?.id, bid);
    assert.ok(Number.isInteger(root));
    let landed = false;
    for (let i = 0; i < 36; i++) {
      await tick({ keys: ['KeyC'] });
      const [, py, pz] = state.player.pos;
      if (!landed && state.player.contact) {
        assert.ok(py - ridge >= 0.25 && py - ridge < 1.5, 'Mahyaya göre yükseklik ' + (py - ridge));
        landed = true;
      }
      // Temastan sonra aşağı tuşunu tutmak eğim boyunca kaydırabilir.
      // Karakter her adımda bulunduğu yerin kiremit yüzeyi üzerinde kalmalı.
      const surface = ridge - (ridge - roof) * Math.abs(pz - cz) / (nz * 2 + 0.55);
      assert.ok(py - surface >= 0.25, 'Çatı yüzeyinin içine girildi');
    }
    assert.ok(landed);
    assert.equal(await inspect((s, i, r) => s.buildings[i].elems[r].state, bid, root), 'static');
    await run(7, { keys: ['KeyC', 'ShiftLeft'], hz: 20 });
    assert.ok(state.player.pos[1] < roof - 1, 'Karakter çatı katına giremedi');
    assert.ok(await inspect((s, i, r) => {
      const b = s.buildings[i];
      return b.ruined ? !b.hipRoot : !!b.elems[r] && b.elems[r].state !== 'static';
    }, bid, root), 'Kiremit çatının taşıyıcısı hâlâ sağlam');
  } else if (id === 'round') {
    const { cx, cz, R } = init.bspecs[bid];
    // On altı yüzlü kulenin eğik bir panelinin ortasına dışarıdan dik yaklaş.
    const a = 3 * Math.PI / 16, dx = Math.cos(a), dz = Math.sin(a);
    const yaw = Math.atan2(dx, dz), radius = R * Math.cos(Math.PI / 16);
    const face = () => element('panel', cx + radius * dx, cz + radius * dz, 8);
    const gap = () => Math.hypot(state.player.pos[0] - cx, state.player.pos[2] - cz) - radius;
    await place([cx + (radius + 6) * dx, 8 * 3.2 + 1.375, cz + (radius + 6) * dz]);
    intact(await face());
    await run(40, { keys: forward, yaw });
    assert.ok(gap() >= 0.25 && gap() < 1.5, 'Dairesel cepheye uzaklık ' + gap());
    intact(await face());
    await run(6, { keys: boost, yaw, hz: 20 });
    assert.ok(gap() < -2);
    cut(await face());
  } else if (id === 'wall' || id === 'slide') {
    const slide = id === 'slide';
    await place([x - (slide ? 4 : 8), y, z - (slide ? 4 : 0)]);
    const panel = await element();
    intact(panel);
    assert.ok(panel.active && panel.colliders > 0);
    await run(42, { keys: forward, yaw: slide ? -Math.PI * 0.75 : east });
    const [px, , pz] = state.player.pos;
    assert.ok(px > x - 2 && px < x - 0.25, 'Duvara göre yatay konum ' + (px - x));
    if (slide) assert.ok(pz > z + 2, 'Teğet hareket kesildi');
    intact(await element());
  } else if (id === 'parallel') {
    await place([x - 0.95, y, z - 5]);
    intact(await element());
    await run(36, { keys: forward, yaw: Math.PI });
    const [px, , pz] = state.player.pos;
    assert.ok(pz > z + 5 && Math.abs(px - x + 0.95) < 0.05);
    intact(await element());
  } else if (id === 'landing') {
    await place([x + 10, roof + 5, z]);
    await run(36, { keys: ['KeyC'] });
    const clearance = state.player.pos[1] - roof;
    assert.ok(clearance >= 0.25 && clearance < 1.5, 'Çatıya göre yükseklik ' + clearance);
    const slab = await element('slab', x + 10);
    assert.equal(slab.state, 'static');
    assert.equal(slab.hp, 110);
  } else if (id === 'punch' || id === 'closePunch') {
    await place([x - 2.2, y, z]);
    if (id === 'closePunch') {
      await run(55, { keys: forward });
      assert.ok(state.player.contact && state.player.pos[0] < x);
    }
    intact(await element());
    await tick({ act: ['punch'] });
    intact(await element());
    await run(6,{});
    cut(await element());
    await run(26, { keys: forward });
    assert.ok(state.player.pos[0] > x + 2, 'Açılmış cephe hâlâ oyuncuyu tutuyor');
  } else if (id === 'inactive') {
    await place([x - 0.75, y, z], 0);
    await inspect((s, index) => { s.constructBuilding(s.buildings[index]); s.player.vel.set(27, 0, 0); }, bid);
    const panel = await element();
    assert.ok(!panel.active && !panel.colliders);
    await tick({ keys: forward, hz: 20 });
    assert.ok(state.player.pos[0] < x - 0.25, 'Etkin olmayan duvar geçildi');
    intact(await element());
  } else if (id.startsWith('staged')) {
    const tower = init.bspecs.findIndex(b => b.lm === 'empire');
    const b = init.bspecs[tower], floor = 63;
    const face = b.x0 + 4 * b.foot[floor][0];
    const vertical = id === 'stagedRoof', fast = id === 'stagedBoost';
    // Alt kat sınırlarının içinde, üst katın dışındaki boşluktan yaklaş.
    const start = vertical ? [face + 2, b.ny * 3.2 + 5, b.cz - 4] : [face - 5, floor * 3.2 + 1.375, b.cz];
    // updatePlayer(0) bile yakındaki katların kurulumunu başlatır. İlk hareketten
    // önce saati durdurulmuş bir kareyle kuleyi bütünüyle kurma.
    await inspect((s, pos) => { s.player.pos.fromArray(pos); s.player.vel.set(0, 0, 0); }, start);
    assert.ok(await inspect((s, i) => !s.buildings[i].built, tower));
    const opts = { keys: vertical ? ['KeyC'] : fast ? boost : forward, hz: 20, work: 0.5 };
    await tick(opts);
    assert.ok(await inspect((s, i) => !s.buildings[i].built && !!s.buildings[i]._gen, tower));
    for (let i = 0; i < 11; i++) {
      await tick(opts);
      const offset = vertical ? b.ny * 3.2 - state.player.pos[1] : state.player.pos[0] - face;
      assert.ok(offset < -0.25, 'Kademeli yapı sınırına göre konum ' + offset);
      if (i === 10) assert.ok(offset > -2, 'Boş alanda ilerleme engellendi ' + offset);
    }
    if (fast) {
      await run(3, { ...opts, work: 0 });
      assert.ok(state.player.pos[0] > face, 'Yükleme bittikten sonra geçiş kapalı kaldı');
      assert.ok(await inspect((s, i) => s.buildings[i].built && s.buildings[i].touched, tower));
    }
  } else if (id === 'boost' || id === 'column' || id === 'roof') {
    // 50 ms adımlar çarpışma anını iki uç konumun arasında bırakır.
    const column = id === 'column', vertical = id === 'roof';
    const pos = vertical ? [x + 10, roof + 5, z] : [x - (column ? 9.07 : 9.3), y, z + (column ? 2 : 0)];
    const target = () => vertical ? element('slab', x + 10) : column ? element('col', x, z + 2) : element();
    await place(pos);
    const before = await target();
    assert.ok(before.state === 'static' && before.colliders > 0);
    await run(7, { keys: vertical ? ['KeyC', 'ShiftLeft'] : boost, hz: 20 });
    const depth = vertical ? roof - state.player.pos[1] : state.player.pos[0] - x;
    assert.ok(depth > -2, 'Çarpışma noktasına ulaşılmadı');
    const after = await target();
    assert.ok(events.some(e => e.k === 'm' && e.a && e.p &&
      (vertical ? e.a[1] >= roof && e.p[1] <= roof : e.a[0] <= x && e.p[0] >= x)));
    if (depth > -0.25) {
      if (column || vertical) assert.notEqual(after.state, 'static', 'Sağlam taşıyıcı geçildi ' + JSON.stringify({ depth, after }));
      else cut(after);
    }
  } else if (id === 'remote') {
    await remote('solar', { k: 'm', a: [x - 2, y, z], p: [x + 2.3, y, z], v: [89, 0, 0] });
    cut(await element());
  } else if (id === 'bot') {
    await place([x + 3.37, y, z], 0);
    await inspect((s, p) => {
      const bot = s.bots[0];
      bot.pos.fromArray(p);
      bot.vel.set(0, 0, 0);
      bot.wait = 5; bot.dodgeT = 4;
    }, [x - 0.55, y, z]);
    await run(70);
    const [px, , pz] = state.bots[0].pos;
    assert.ok(Math.abs(pz - z) < 1.7, 'Bot test panelinden uzaklaştı');
    if (px > x - 0.25) cut(await element());
    else intact(await element());
  } else if (id === 'peer') {
    const peers = hp => send({ t: 'mp', k: 'peers', list: [{ id: 'other', hero: 'solar', hp, pos: [x, 300, z] }] });
    for (const dir of [1, -1]) {
      await place([x - 6 * dir, 300, z]);
      await peers(135);
      const opts = { keys: forward, yaw: dir * east };
      await run(42, opts);
      const [px, py, pz] = state.player.pos;
      const gap = (x - px) * dir;
      assert.ok(gap >= 0.6 && gap < 1.7, 'Canlı oyuncuya göre mesafe ' + gap);
      assert.ok(Math.hypot(py - 300, pz - z) < 0.1);
      assert.equal(state.player.hp, state.player.maxHp);
      await peers(0);
      await run(24, opts);
      assert.ok((state.player.pos[0] - x) * dir > 2, 'Nakavt olan oyuncu yolu kapattı');
    }
  } else if (id === 'laser' || id === 'melee') {
    await place([x, 300, z]);
    const hp = state.player.hp;
    if (id === 'laser') {
      const fire = (dy, dz) => remote('solar', { k: 'l', o: [x - 6, 300 + dy, z + dz], d0: [1, 0, 0], d1: [1, 0, 0], e: 300, dt: 0.05 });
      await fire(0, 1.24);
      assert.equal(state.player.hp, hp, 'Gövdenin yanından geçen lazer hasar verdi');
      await fire(1.15, 0);
      assert.ok(state.player.hp < hp, 'Baş hizasına isabet kaydedilmedi');
    } else {
      const strike = d => remote('titan', { k: 'p', c: [x - d, 300, z], f: [1, 0, 0] });
      await strike(5.25);
      assert.equal(state.player.hp, hp);
      await strike(4.8);
      assert.equal(state.player.hp, hp - 42);
    }
  } else {
    const knock = id === 'knock', pz = z + (knock ? 2 : 0);
    await place([x - 4, y, pz]);
    // Isınma sırasında Vortex yere iner. Hücuma tam sınanacak katın hizasından başla.
    if(id==='vortex')await place([x-4,y,pz],0);
    if (knock) await remote('titan', { k: 'p', c: state.player.pos, f: [1, 0, 0] });
    else if(id==='hook'){
      await remote('vega',{k:'b',h:'vega',c:[otherX+6,y,z],f:[-1,0,0],ends:[state.player.pos]});
      await run(10,{hz:20});
      assert.ok(state.player.hp<state.player.maxHp);
      assert.ok(state.player.pos[0]<x);
      intact(await element());intact(await element('panel',otherX));
    }
    else await tick({act:['dash'],keys:['KeyV'],hz:20});
    if(id!=='hook'){
      await run(8,{hz:20,keys:['KeyV']});
      assert.ok(state.player.pos[0] > otherX + 1, 'Karakter çıkış cephesine ulaşmadı');
      assert.ok(events.some(e => e.k === (id === 'dash' ? 'd' : id==='vortex'?'v':'k')));
      if (knock) assert.notEqual((await element('col', x, pz)).state, 'static');
      else {
        cut(await element());
        cut(await element('panel', otherX));
      }
    }
  }
}
