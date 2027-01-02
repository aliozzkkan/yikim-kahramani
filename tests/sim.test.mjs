// node --test tests/sim.test.mjs (Node 22.7+)
// Her senaryoda gerçek sim.js ve Rapier yüklenir. Yalnızca tarayıcı mesajlaşması,
// harita dosyası erişimi ve adımların zamanlayıcısı Node'a uyarlanır.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { isMainThread, Worker, workerData } from 'node:worker_threads';
import {districtZone,circle,neighborhood} from '../neighborhood.js';
import {istiklalZone} from '../istiklal.js';
import { zones, contains } from '../flight-zone.js';
import { HEROES, playableHeroes, skillRules } from '../roster.js?v=186';
import { bridgeApproaches } from '../terrain.js';

if (isMainThread) {
  function scenario(name, mode, options = {}) {
    test(name, { timeout: options.fullMatch ? 180000 : 60000 }, () => new Promise((resolve, reject) => {
      const worker = new Worker(new URL(import.meta.url), { workerData: { mode, ...options } });
      worker.once('error', reject);
      worker.once('exit', code => code === 0 ? resolve() : reject(Error('Worker exit ' + code)));
    }));
  }
  for(const hero of ['volta','pulse'])scenario('Havadan nişan · çatı, cephe, zemin ve boş gökyüzü · '+hero,'mahalle',{map:'lab',hero,aimLab:true});
  scenario('Volta · İstanbul’da eğimli çatının mahyasına isabet','serbest',{hero:'volta',map:'istanbul',roofAim:true});
  scenario('Volta · uçarken rakibe yıldırım ve menzil dışı hedef','antrenman',{hero:'volta',aimBot:true});
  scenario('Pulse · jet, plazma ısısı, sabit uçuş ve yeteneklerin enerji bedeli','antrenman',{hero:'pulse',fuel:true});
  scenario('Pasif kahraman · eski oyuncu ve düello bağlantısı','arena',{oldLink:true});
  for(const h of playableHeroes.filter(h=>h.id!=='titan'))
    scenario('Özgün beceriler · '+h.name,'antrenman',{hero:h.id,signature:true});
  scenario('Solar · kısa ses darbesi, dalga ilerlemesi, yön değiştirme ve kesme','antrenman',{hero:'solar',soundWave:true});
  scenario('Solar · çevrimiçi ses dalgası yalnızca bir hasar iletir','cok',{hero:'solar',wavePeer:true});
  scenario('Solar · ateşi kesip aynı boşluktaki soğuk demiri yeniden hedefleme','mahalle',{hero:'solar',map:'lab',reaim:true});
  scenario('Solar · aynı parçanın üç kattan düşmesi daha ağır döşeme hasarı verir','mahalle',{hero:'solar',map:'lab',drop:true});
  scenario('Solar · tek kenardan askıda kalan döşeme dönüp serbest kalır','mahalle',{hero:'solar',map:'lab',hinge:true});
  scenario('Solar · sıcak donatı ve kiriş kopması','mahalle',{hero:'solar',map:'lab',rebar:'beam'});
  scenario('Solar · Kül Meydanı DURU kolon donatısı','mahalle',{hero:'solar',rebar:'square'});
  for(const touch of [false,true])scenario('Solar · Cephe, kolon ve döşeme kesimi '+(touch?'dokunmatik':'masaüstü'),'mahalle',{hero:'solar',map:'lab',sections:true,touch});
  scenario('Solar · Koru 24 hız, ses duvarı ve çarpma','mahalle',{hero:'solar',map:'lab',flightLab:true});
  scenario('Solar · Koru 24 düşen döşemenin ikincil kırılması','mahalle',{hero:'solar',map:'lab',splitLab:true});
  scenario('Solar · Koru 24 dokunmatik kesim ve geçiş','mahalle',{hero:'solar',map:'lab',circleCut:true,touch:true});
  scenario('Solar · Koru 24 daire kesimi ve açık delikten geçiş','mahalle',{hero:'solar',map:'lab',circleCut:true});
  scenario('Solar · Koru 24 vitrin, mobilya, soğuma ve moloz fırlatma','mahalle',{hero:'solar',map:'lab',koru:true});
  scenario('Solar · havadan ses dalgasının cepheye çarpması','mahalle',{hero:'solar',map:'lab',waveWall:true});
  scenario('Solar · sürekli lazerin enerji tüketimi ve yeniden dolması','antrenman',{hero:'solar',laserDrain:true});
  scenario('Solar · botun kısa lazer atışının enerji bedeli','arena',{hero:'vega',rival:'solar',laserBot:true});
  scenario('Titan · F yükü, hücum, yarık, öfke, sıçrama ve meteor','antrenman',{hero:'titan',titanKit:true});
  scenario('Titan · rakibi sürükle, bırak, yakala ve havaya kaldır','arena',{hero:'titan',ram:true});
  for(const h of HEROES)scenario('Antrenman · sabit hedefler ve hasar · '+h.name,'antrenman',{hero:h.id});
  for(const reverse of [false,true])
    scenario('Şehirde iki eşzamanlı çöküş · '+(reverse?'B → A':'A → B'),'serbest',{dual:true,reverse,hero:'titan'});
  scenario('Şehirde yakın binanın katları ayrı zamanlarda kopar','serbest',{cityStages:true,hero:'titan'});
  for(const h of playableHeroes)scenario('Mobil joystick · '+h.name,'antrenman',{stick:true,hero:h.id});
  scenario('Fizik saati 50 ms ve kesirli adımları korur','antrenman',{clock:true});
  scenario('Çevrimiçi prova · gerçek yumruk bedeli ve kilit sınırı','antrenman',{online:true,hero:'titan'});
  for(const hero of ['vega','titan','hukum'])scenario('Kül Meydanı · iç mekânlar ve yaya merdiven çıkışı · '+hero,'mahalle',{rooms:true,hero});
  scenario('Kül Meydanı · fizik bütçesi tükendiğinde beton ancak inişte yük olur','mahalle',{overflow:true});
  scenario('Kül Meydanı · enkaz basıncı, kaçış ve nakavt','mahalle',{rubble:true,hero:'solar'});
  scenario('Kül Meydanı · betonda biriken darbe ve hücum sınırı','mahalle',{frame:true});
  scenario('Kül Meydanı · düşen döşeme ve boşluğun altında kalma','mahalle',{falling:true});
  scenario('İstiklal · tramvay teması, Galatasaray kapısı ve Çiçek Pasajı','mahalle',{map:'istiklal',hero:'vega'});
  scenario('İstiklal · vagon lazeri keser ve pasaj kat kat çöker','mahalle',{map:'istiklal',hero:'solar',passage:true});
  scenario('Yıkım laboratuvarı · Solar kesikleri, kolon birleşimleri ve balkon','mahalle',{map:'lab',hero:'solar'});
  scenario('Yıkım laboratuvarı · cephe, köşe, göçerken sıfırlama ve Titan yumruğu','mahalle',{map:'lab',hero:'titan'});
  scenario('Taksim · AKM fuayesi, meydan zemini ve Cumhuriyet Anıtı','mahalle',{map:'taksim',hero:'vega'});
  scenario('Taksim · tam maç ve sınırlar','mahalle',{map:'taksim',hero:'solar',fullMatch:true});
  scenario('İstiklal · tam maç ve sınırlar','mahalle',{map:'istiklal',hero:'solar',fullMatch:true});
  scenario('Yaya kahraman üç açık koridordan geçer','mahalle',{lanes:true,hero:'vega'});
  for(const mode of ['mahalle','arena','antrenman','gorev','hikaye','serbest','yaris'])
    scenario('Geri sayım · '+mode+' sahne hazır olana kadar bekler',mode,{draw:true});
  scenario('Eşit düelloda zorluk can ve hasar çarpanı eklemez','arena',{rival:'vega',fair:true,hero:'solar'});
  const matchHeroes=process.env.YIKIM_TUM_KAHRAMANLAR==='1'?playableHeroes.map(h=>h.id):['hukum'];
  for(const id of matchHeroes)
    scenario('Kül Meydanı · normal zorlukta tam maç · '+id,'mahalle',{fullMatch:true,hero:id});
  scenario('Şehir · kamera merkezi yanındaki dar sütun','serbest',{lens:true});
  scenario('Kül Meydanı · kamera merkezi yanındaki dar sütun','mahalle',{lens:true});
  scenario('Kül Meydanı · taşıyıcı kaybı katları sırayla koparır','mahalle',{partial:true,hero:'titan'});
  scenario('Devrilen kat karşı bloğa çarpar ve uzaktaki binayı korur','mahalle',{impact:true});
  for(const win of [false,true])scenario('Kül Meydanı · '+(win?'son kalan':'çember ve sıralama'),'mahalle',{win,hero:'esik'});
  for(const map of ['hollywood','istanbul','manhattan'])
    scenario('Hikâye rotası, muhafızlar ve bölüm sonu · '+map,'hikaye',{map,win:true});
  for(const [map,mode] of [['hollywood','cok'],['istanbul','serbest'],['manhattan','arena']])
    scenario('Uçuş sınırı, hız kesme ve savrulma · '+map,mode,{map,edge:true});
  for(const [hero,rival] of [['esik','hukum'],['hukum','esik']])scenario('Tek düello · '+hero+' / '+rival,'arena',{hero,rival});
  for(const h of HEROES)scenario(h.name+' · gerçek atış ve taktik yetenek','arena',{kit:true,hero:h.id});
  scenario('Hedef kilidiyle yaklaşma, hız kesme ve lazer', 'arena', {lock:true});
  scenario('J tekrarı tekmeye dönüşmez, K ayrı çalışır','arena',{combo:true});
  scenario('Havada tutma ve aşağı fırlatma','arena',{grip:true});
  for (const h of HEROES) scenario(h.name + ' özel gücü ve bekleme süresi', 'arena', { hero: h.id });
  for (const timing of ['front','behind','early']) {
    scenario('Arena kontrada yön ve zamanlama · '+timing,'arena',{timing});
  }
  scenario('Kontra için enerji gerekir, dron ateşi karşılanmaz','arena',{noEnergy:true});
  scenario('Çevrimiçi odada kontra enerji harcamaz','cok',{noParry:true});
  scenario('Üç dalga, altı rakip ve zafer', 'arena', { win: true });
  scenario('Düşmanlar, duraklatma ve yenilgi', 'arena', { defeat: true });
  scenario('Çok oyunculu yumruk, yıkım, nakavt ve yeniden doğma', 'cok');
  scenario('Gecikmiş isabet, arkadan darbe, tel çember ve uçuş engeli', 'cok', { hero: 'pulse' });
  scenario('İstanbul görev başlangıcı', 'gorev', { map: 'istanbul' });
  scenario('Manhattan yarış başlangıcı', 'yaris', { map: 'manhattan' });
  for (const [map, label, angle] of [['istanbul', 'İstanbul', 210], ['manhattan', 'Manhattan', 300]]) {
    scenario(label + ' arena çıkışı, ilk isabet ve botun karşı saldırısı', 'arena', { map, duel: true });
    scenario(label + ' sokaklarında savrulma, çoklu bina yıkımı ve yeniden doğma', 'cok', { map, angle });
  }
  scenario('Boğaziçi Köprüsü, vapur hasarı, ağ eşitlemesi ve su altı', 'cok', { map: 'istanbul', bridge: true });
  scenario('İstanbul iki kıyıda viyadük geçişi, eğim ve ayakların çökmesi', 'cok', { map: 'istanbul', ramps: true });
  scenario('Taşıyıcı kaybıyla gecikmeli göçme ve Rapier kütlesi','serbest',{structure:true});
  scenario('Empire State kademeli katları, uzaktan yıkım ve enkaz', 'cok', { map: 'manhattan', tower: true });
  scenario('Aynı anda araç tutma, dalış ve hız tuşları', 'cok', { actions: true });
  scenario('Serbest yıkım ve üç farklı dron', 'serbest');
} else {
  const { mode, hero = 'solar', map = 'hollywood', win, defeat } = workerData;
  let state, init, snapshot, probe, scheduled, time = 1000, seed = 42;
  const touched = new Set(), boltColors = new Set();
  globalThis.self = globalThis;
  globalThis.fetch = async url => ({ json: async () => JSON.parse(await readFile(url, 'utf8')) });
  globalThis.postMessage = m => {
    if (m.t === 'init') init = m;
    if (m.t === 'snap') snapshot = m.data;
    if (m.t === 'evalr') { assert.ifError(m.err); probe = m.r; }
    if (m.t !== 'state') return;
    state = m;
    if(mode==='hikaye'||mode==='mahalle'||workerData.win)assert.ok(m.bots.every(b=>b.hero!=='vortex'));
    for (const id of m.touched) touched.add(id);
    for (const effect of m.fx) if (effect[0] === 'bolt') boltColors.add(effect[7]);
    assert.ok(m.stats.pieces <= 120);
    assert.ok(m.player.pos.every(Number.isFinite));
  };
  Math.random = () => (seed = Math.imul(seed, 16807) >>> 0) / 2 ** 32;
  performance.now = () => time;
  globalThis.setTimeout = fn => scheduled = fn;
  globalThis.clearTimeout = () => { scheduled = null; };
  const q = new URLSearchParams({ mod: mode, hero, harita: map, z: win ? '0' : '2', dr: mode === 'serbest' ? '1' : '0' });
  if(mode==='antrenman')q.set('dr','1');
  if(workerData.fullMatch)q.set('z','1');
  if(workerData.rival){q.set('rakip',workerData.rival);q.set('dr','1');q.set('z','1');}
  if(workerData.fair){q.set('fair',1);q.set('z',0);}
  // Arşivdeki karakterin hareket testleri kendi işçisinde çalışmaya devam eder.
  if(hero==='vortex')HEROES.find(h=>h.id===hero).inactive=false;
  if(workerData.oldLink){q.set('hero','vortex');q.set('rakip','vortex');}
  await import('../sim.js?' + q);
  assert.equal(init.mode, mode);
  const send = data => self.onmessage({ data });
  const input = (act = [], opts = {}) => send({
    t: 'in', locked: true, yaw: init.player.yaw, pitch: init.player.pitch, keys: [], act, ...opts,
  });
  async function step(opts, act) {
    await input(act, opts);
    time += 1000 / 60;
    const tick = scheduled;
    scheduled = null;
    tick?.();
  }
  async function strike(action) {
    await send({ t: 'mp', k: 'acts', hero: action.k==='l'?'solar':'titan', from: 'peer1', rtt: 50, list: [action] });
    await step();
  }
  async function damage(index) {
    await send({ t: 'mp', k: 'snapReq', id: 'observer' });
    return snapshot.find(s => s.b === index)?.g ?? [];
  }
  await send({ t: 'set', buildR: 45, maxFreePieces: 120 });
  await step({syncStart:workerData.draw}, ['start']);
  assert.equal(state.player.hero, hero);
  assert.equal(state.game.state, mode === 'serbest' ? 'free' : 'play');

  if(mode==='cok'){
    await send({t:'eval',src:'return S.drivers.length'});
    assert.equal(probe,0);
  }
  if(workerData.roofAim){
    await send({t:'eval',src:'return S'});
    const S=probe,b=S.buildings.find(b=>b.hip&&b.spec.nz>=3&&b.spec.nx>=3&&b.spec.ny>=3);
    const {pos,top}=b.hip;
    S.player.pos.set(pos.x,top+15,pos.z+5);
    S.player.vel.setScalar(0);
    for(let i=0;i<45;i++)await step();
    assert.ok(b.hipRoot);
    const root=b.hipRoot,initial=root.hp;
    await step({cam:'pov',yaw:0,pitch:Math.atan2(-15.75,5)},['power']);
    const [_,x,y,z]=state.fx.find(f=>f[0]==='storm');
    assert.ok(Math.hypot(x-pos.x,y-top,z-pos.z)<.06,JSON.stringify({x,y,z,pos,top}));
    assert.ok(root.hp<initial||root.state!=='static');
  }else if(workerData.aimLab){
    for(let j=0;j<75;j++)await step();
    await send({t:'eval',src:'return S'});
    const S=probe,volta=hero==='volta';
    const point=(origin,target)=>{
      const f=target.map((x,i)=>x-origin[i]);
      return [...origin,...f.map(x=>x/Math.hypot(...f))];
    };
    const close=(actual,expected,tolerance=.045)=>{
      assert.ok(Math.hypot(...actual.map((x,i)=>x-expected[i]))<tolerance,JSON.stringify({actual,expected}));
    };
    S.player.pos.set(2,34,30);S.player.vel.setScalar(0);
    const sky={cam:'pov',yaw:0,pitch:.9};
    await step(sky,volta?['power','slam']:['power']);
    assert.equal(state.zones.length,0);
    assert.equal(state.player.powerCd,0);
    assert.equal(state.player.slamCd,0);
    assert.equal(state.energy.v,100);
    assert.ok(state.fx.some(f=>f[0]==='noTarget'));
    // Gerçekte çizilen kamera, uzaktan takipte simülasyon kamerasından
    // farklı olabilir. Aynı anda atılan B ve E farklı konumlara kaymamalı.
    const roof=[2,19.2,4],eye=[4,37,33],aim={cam:'third',yaw:.13,pitch:-.5,sight:point(eye,roof)};
    const action=volta?['slam','power']:['power'];
    await step(aim,action);
    const storm=state.zones.find(z=>z[0]===(volta?'storm':'orbit'));
    close(storm.slice(1,4),roof);
    if(volta){
      close(state.zones.find(z=>z[0]==='magnet').slice(1,4),roof);
      close(state.fx.find(f=>f[0]==='storm').slice(1,4),roof);
    }
    S.player.pos.x+=6;
    for(let i=0;i<15;i++)await step(sky);
    for(const z of state.zones)close(z.slice(1,4),roof);
    await step({},['labReset']);
    for(let i=0;i<40;i++)await step();
    // POV ışını ilk kat kolonuna, aynı doğrultudaki arka duvardan önce çarpar.
    S.player.pos.set(2,12,27);S.player.vel.setScalar(0);
    const wall=[2,7.3,8.275],pov={cam:'pov',yaw:0,pitch:Math.atan2(7.3-12.75,27-8.275)};
    await step(pov,['power']);
    close(state.zones[0].slice(1,4),wall);
    if(volta)close(state.fx.find(f=>f[0]==='storm').slice(1,4),wall);
    await step({},['labReset']);
    for(let i=0;i<40;i++)await step();
    S.player.pos.set(-14,26,25);S.player.vel.setScalar(0);
    const ground=[-14,0,14],down={cam:'pov',yaw:0,pitch:Math.atan2(-26.75,11)};
    await step(down,['power']);
    close(state.zones[0].slice(1,4),ground);
    if(volta){
      close(state.fx.find(f=>f[0]==='storm').slice(1,4),ground);
      await step(down,['pound']);
      for(let i=0;i<15&&state.player.pound;i++)await step(down);
      close(state.player.pos,[-14,1,14],.15);
      await step({},['labReset']);
      for(let i=0;i<50;i++)await step();
      S.player.pos.set(2,34,30);S.player.vel.setScalar(0);
      await step(aim,['pound']);
      for(let i=0;i<30&&state.player.pound;i++)await step(aim);
      assert.equal(state.player.pound,false);
      close(state.fx.find(f=>f[0]==='storm').slice(1,4),roof,.12);
      // Çerçeve yerindeyken kırık camı hedef kabul etme.
      await step({},['labReset']);
      for(let i=0;i<50;i++)await step();
      const wall=S.buildings[0].byStory[1].find(e=>e.mount&&e.pos.x===4&&e.pos.z===8);
      S.player.pos.set(4,wall.glass.pos.y-.75,24);S.player.vel.setScalar(0);
      const straight={cam:'pov',yaw:0,pitch:0};
      await step({...straight,heat:true});
      assert.ok(!wall.glass.alive);
      await step(straight,['slam']);
      const magnet=state.zones.find(z=>z[0]==='magnet');
      assert.ok(magnet[3]<7.5,JSON.stringify(magnet));
    }
  }else if(workerData.aimBot){
    await send({t:'eval',src:'return S'});
    const S=probe;
    S.player.pos.set(-16,30,25);S.player.vel.setScalar(0);
    const b=S.bots.find(b=>b.pos.x===-16);
    const aim={cam:'pov',yaw:0,pitch:Math.atan2(b.pos.y-30.75,25-b.pos.z)};
    await step(aim,['power']);
    assert.ok(state.training.skills.B>0);
    const bolt=state.fx.find(f=>f[0]==='storm');
    assert.deepEqual(bolt.slice(1,4),b.pos.toArray());
    const start=b.pos.clone();
    b.pos.x+=3;
    for(let j=0;j<47;j++)await step({pitch:0});
    const second=state.fx.find(f=>f[0]==='storm');
    assert.deepEqual(second.slice(1,4),b.pos.toArray());
    assert.deepEqual(state.zones[0].slice(1,4),start.toArray());
    await step({},['home']);
    S.player.pos.set(0,360,25);S.player.vel.setScalar(0);
    await step({cam:'pov',yaw:0,pitch:-1.55},['power','slam']);
    assert.equal(state.zones.length,0);
    assert.ok(!state.player.powerCd&&!state.player.slamCd);
    assert.equal(state.energy.v,100);
  }else if(workerData.fuel){
    await send({t:'eval',src:'return S'});
    const S=probe,near=(v)=>assert.ok(Math.abs(state.energy.v-v)<.02,JSON.stringify([state.energy.v,v]));
    S.player.pos.y=20;
    for(let j=0;j<60;j++)await step({keys:['Space']});
    near(97);
    for(let j=0;j<60;j++)await step({keys:['KeyA']});
    near(96);
    for(let j=0;j<90;j++)await step();
    near(100);
    let shots=0;
    for(let j=0;j<240;j++){
      await step({heat:true,pitch:.8});
      if(state.player.shotCd>1){shots++;break;}
      if(Math.abs(state.player.shotCd-.085)<1e-6)shots++;
    }
    assert.equal(shots,36);near(100-36*.42);
    await step({},['home']);
    await step({keys:['KeyE']},['slam']);near(92);
    await step({focus:state.bots[0].id},['power']);near(86);
    await step({},['pound']);near(76);
    await step({},['home']);
    S.player.pos.set(0,50,50);
    await step({keys:['KeyV'],pitch:0,yaw:0},['dash']);
    near(98-9/60);
    for(let i=1;i<24;i++)await step({keys:['KeyV'],pitch:0,yaw:0});
    near(98-9*.4);
  }else if(workerData.draw){
    const start=state.player.pos;
    const bots=state.bots.map(b=>b.pos);
    for(let i=0;i<75;i++)await step({keys:['KeyW','Space'],heat:true},['punch','power','dash']);
    assert.equal(state.staged,true);
    assert.equal(state.game.elapsed,0);
    assert.equal(state.player.hp,state.player.maxHp);
    assert.deepEqual(state.player.pos,start);
    assert.deepEqual(state.bots.map(b=>b.pos),bots);
    await send({t:'eval',src:'return [S.inp.keys.size,S.inp.heat,S.inp.waitForDraw,S.player.powerCd]'});
    assert.deepEqual(probe,[0,false,true,0]);
    await step({locked:false});
    await step();
    assert.equal(state.game.elapsed,0);
    await send({t:'set',drawn:true});
    for(let i=0;i<60;i++)await step();
    assert.equal(state.staged,false);
    if(mode!=='serbest')assert.ok(state.game.elapsed>.9);
    if(mode==='mahalle'){
      assert.equal(state.player.hp,state.player.maxHp);
      const elapsed=state.game.elapsed;
      // Çizim iş parçacığı takılırsa simülasyon arkada devam etmesin.
      for(let i=0;i<60 && scheduled;i++){
        time+=1000/60;
        const tick=scheduled;
        scheduled=null;tick();
      }
      assert.equal(scheduled,null);
      const parked=state.game.elapsed;
      assert.ok(parked>elapsed && parked-elapsed<.28);
      time+=5000;
      await step();
      assert.ok(state.game.elapsed>parked && state.game.elapsed-parked<.05);
    }
  }else if(workerData.oldLink){
    assert.equal(state.player.hero,'solar');
    assert.equal(state.game.waves,3);
    assert.ok(state.bots.every(b=>b.hero!=='vortex'));
  }else if(workerData.soundWave){
    const pov={cam:'pov',yaw:0,pitch:0},hold={...pov,keys:['KeyE']};
    const first=state.bots[0].id;
    await step(pov,['slam']);
    assert.equal(state.sonic.length,1);
    assert.ok(state.player.slamCd>2.9&&Math.abs(state.energy.v-85)<.01);
    assert.equal(state.training.total,0);
    assert.ok(state.sounds.some(a=>a[0]==='pressurePulse'));
    assert.ok(Math.abs(state.sonic[0][6]-2)<1e-5);
    await step(pov);
    assert.equal(state.player.sonic,0);
    assert.equal(state.training.total,0);
    await step(pov);
    assert.equal(state.training.targets[first],5.4);
    assert.ok(state.sounds.some(a=>a[0]==='sonicHit'));
    for(let i=0;i<26;i++)await step(pov);
    assert.equal(state.training.total,5.4);
    assert.equal(state.sonic.length,0);
    await step(pov,['home']);
    await step(hold,['slam']);
    for(let i=0;i<12;i++)await step({...hold,yaw:Math.PI/2});
    assert.equal(state.sonic.length,2);
    assert.ok(state.sonic[0][5]<-.99&&state.sonic[1][3]<-.99);
    await step(pov,['home']);
    assert.equal(state.sonic.length,0);
    assert.equal(state.training.total,0);
    let count=0;
    for(let i=0;i<210;i++){
      await step(hold,i?[]:['slam']);
      if(state.sounds.some(a=>a[0]==='pressurePulse'))count++;
    }
    assert.equal(count,15);
    assert.ok(Math.abs(state.training.total-81)<.001);
    assert.equal(state.sonic.length,0);
    assert.equal(state.player.sonic,0);
    await step(pov,['home']);
    await step({...pov,heat:true,focus:first});
    assert.ok(state.laser.on&&state.laser.gdist<5&&state.laser.gdist<state.laser.dist);
    // Düzensiz fizik adımlarında darbe sayısı sabit kalsın.
    await step(pov,['home']);
    count=0;
    for(let i=0;i<106;i++){
      await input(i?[]:['slam'],hold);
      time+=[50,23,27][i%3];
      scheduled();
      if(state.sounds.some(a=>a[0]==='pressurePulse'))count++;
    }
    assert.equal(count,15);
    assert.ok(Math.abs(state.training.total-81)<.001);
  }else if(workerData.wavePeer){
    await send({t:'eval',src:'S.player.invuln=0;S.player.vel.setScalar(0)'});
    const [x,y,z]=state.player.pos,hp=state.player.hp;
    await send({t:'mp',k:'acts',hero:'solar',from:'peer1',rtt:40,
      list:[{k:'s',c:[x,y,z+12],f:[0,0,-1]}]});
    await step();
    assert.equal(state.sonic.length,1);
    assert.equal(state.player.hp,hp);
    for(let i=0;i<30;i++)await step();
    assert.equal(state.player.hp,hp-5.4);
    assert.ok(state.player.pos[2]<z);
    assert.equal(state.sonic.length,0);
  }else if(workerData.reaim){
    await send({t:'eval',src:'return S'});
    const S=probe,b=S.buildings[0];
    const {drills,matches}=await import('../lab-guides.js');
    const t=drills.labColumn,aim={cam:'pov',yaw:.038,pitch:t.pitch};
    await step(aim,['labColumn']);
    for(let i=0;i<45;i++)await step(aim);
    const e=b.elems.find(e=>matches(e,t));
    for(let i=0;i<48&&!e.cut?.open;i++)await step({...aim,heat:true});
    const gap=e.cut.bars[1].gaps[0];
    assert.ok(gap&&!gap.broken);
    for(let i=0;i<60;i++)await step(aim);
    const cold=gap.temp;
    for(let i=0;i<5;i++)await step({...aim,heat:true});
    assert.ok(gap.temp>cold+.16,JSON.stringify({cold,gap,end:state.laser.end}));
    for(let i=0;i<26;i++)await step({...aim,heat:true});
    assert.ok(gap.broken&&e.state==='static');
  }else if(workerData.drop){
    await send({t:'eval',src:'return S'});
    const S=probe,b=S.buildings[0];
    for(let i=0;i<12;i++)await step();
    const roof=b.elems.filter(e=>e.story===5&&e.type==='slab'&&!e.stairs);
    S.breakElem(roof[0],null,0,'fall');
    const pieces=[...S.pieces.values()].filter(p=>p.kind==='slabQ');
    const targets=[roof.find(e=>e.pos.x===4&&e.pos.z===6),roof.find(e=>e.pos.x===-4&&e.pos.z===6)];
    const hp=targets.map(e=>e.hp);
    for(const [i,e] of targets.entries()){
      const p=pieces[i];
      p.body.setTranslation({x:e.pos.x,y:e.pos.y+3.2*(1+2*i),z:e.pos.z},true);
      p.body.setRotation({x:0,y:0,z:0,w:1},true);
      p.body.setAngvel({x:0,y:0,z:0},true);
      p.body.setLinvel({x:0,y:0,z:0},true);
    }
    for(let i=0;i<102;i++)await step();
    const damage=targets.map((e,i)=>hp[i]-e.hp);
    assert.ok(damage[0]>0&&damage[1]>damage[0]*1.5,JSON.stringify(damage));
  }else if(workerData.hinge){
    await send({t:'eval',src:'return S'});
    const S=probe,b=S.buildings[0];
    const {drills,matches}=await import('../lab-guides.js');
    const t=drills.labSlab,aim={cam:'pov',yaw:t.yaw,pitch:t.pitch};
    await step(aim,['labSlab']);
    for(let i=0;i<62;i++)await step({...aim,heat:i>=45});
    const e=b.elems.find(e=>matches(e,t));
    assert.ok(e.cut?.open);
    const supports=e.nbrs.filter(n=>n.type==='beam');
    assert.equal(supports.length,4);
    for(const n of supports.slice(1))S.breakElem(n,null,0,'fall');
    // Isolate gravity from the impulse of exploding beam debris.
    for(const p of S.pieces.values())p.body.setTranslation({x:28,y:1,z:p.slot},true);
    S.updateSupport(b);
    assert.ok([1,2,4,8].includes(e.cut.contact));
    S.breakElem(e,null,0,'fall');
    const piece=[...S.pieces.values()].find(p=>p.pin);
    assert.ok(piece);
    const start=piece.body.translation().y;
    const support=piece.pin.support;
    for(let i=0;i<16;i++)await step(aim);
    assert.ok(piece.pin&&piece.body.translation().y<start-.005, JSON.stringify({start,at:piece.body.translation(),rot:piece.body.rotation(),pivot:piece.pin?.pivot}));
    for(let i=0;i<48;i++)await step(aim);
    assert.ok(!piece.pin&&!support.isValid());
  }else if(workerData.rebar){
    await send({t:'eval',src:'return S'});
    const S=probe,p=S.player,square=workerData.rebar==='square';
    const {drills,matches}=await import('../lab-guides.js');
    const trial=square?null:drills.labBeam;
    const base={cam:'pov',yaw:0,pitch:trial?.pitch||0};
    if(!square)await step(base,['labBeam']);
    else {p.pos.set(10,1.39,28.19);p.vel.setScalar(0);}
    for(let i=0;i<65;i++)await step(base);
    const b=S.buildings[square?12:0];
    const e=b.elems.find(e=>square?e.type==='col'&&!e.story&&e.pos.x===10&&e.pos.z===26:matches(e,trial));
    assert.ok(e,JSON.stringify(b.spec));
    let steel=false,red=false,torn=false,carried=false;
    for(let i=-37;i<92;i++){
      const f=Math.min(1,Math.max(0,i/52))-.5;
      const x=square?.5*f:0,y=e.pos.y-p.pos.y-.75-(square?0:e.half.y),d=p.pos.z-e.pos.z+(square?-e.half.z:f*.408);
      await step({...base,yaw:-Math.atan2(x,d),pitch:Math.atan2(y,Math.hypot(x,d)),heat:i<55});
      for(const event of state.fx)if(event[0]==='steel'&&event[1]===e.id){
        steel=true;
        for(let j=0;j<event[2].length;j+=11){
          red||=event[2][j+6]>.56;
          torn||=event[2][j+8]===1;
        }
      }
      carried||=!!e.cut?.failure&&e.state==='static';
      if(e.state!=='static')break;
    }
    const msg=JSON.stringify({steel,red,torn,carried,at:p.pos,type:e.type,state:e.state,depth:e.depth,cut:e.cut?.remaining,aim:state.laser.end});
    assert.ok(steel&&red&&torn&&carried,msg);
    assert.notEqual(e.state,'static',msg);
    assert.equal(e.colliders.size,0);
    if(!square){
      await step(base,['labReset']);
      assert.equal(S.pieces.size,0);
      assert.ok(b.elems.every(e=>!e.cut));
    }
  }else if(workerData.sections){
    const {drills,matches}=await import('../lab-guides.js');
    const {occupied}=await import('../lab-cut.js');
    const {default:RAPIER}=await import('../vendor/rapier.es.js');
    const benchmark=process.env.YIKIM_LAB_BENCH==='1';
    if(workerData.touch)await send({t:'set',touch:true,maxFreePieces:108});
    await send({t:'eval',src:'return S'});
    const S=probe,b=S.buildings[0],p=S.player;
    for(const kind of ['labFacade','labColumn','labSlab']){
      const t=drills[kind];
      const base={cam:'pov',yaw:t.yaw,pitch:t.pitch};
      await step(base,[kind]);
      for(let i=0;i<50;i++)await step(base);
      const e=b.elems.find(e=>matches(e,t));
      assert.ok(e&&state.game.lab.guide,kind+JSON.stringify(state.game.lab));
      const initial=b.labLoad.carriedMass;
      let plug=false,cut=false,first,aim;
      const frames=t.line?48:114,times=[];
      for(let i=t.line?-38:-16;i<frames+8;i++){
        const phase=Math.max(0,workerData.touch?3*Math.floor(i/3):i)/frames;
        const d=new S.THREE.Vector3().fromArray(t.surface);
        const c=Math.cos(phase*2*Math.PI),s=Math.sin(phase*2*Math.PI);
        if(t.line)d.x+=.50*(Math.min(1,phase)-.5);
        else if(kind==='labSlab'){d.x+=c*t.radius;d.z-=s*t.radius;}
        else {d.x+=c*t.radius;d.y+=s*t.radius;}
        d.sub(p.pos);d.y-=.75;
        aim={cam:'pov',yaw:Math.atan2(-d.x,-d.z),pitch:Math.atan2(d.y,Math.hypot(d.x,d.z))};
        const begin=benchmark?process.hrtime.bigint():0;
        await step({...aim,heat:true});
        if(benchmark)times.push(Number(process.hrtime.bigint()-begin)/1e6);
        if(e.cut?.open){
          cut=true;
          first??=e.cut.remaining;
          assert.ok(e.cut.remaining<=first+.001);
        }
        plug||=state.fx.some(f=>f[0]==='section'&&typeof f[1]==='string'&&f[2]?.xyz.length>225);
        if(e.state!=='static')break;
      }
      if(benchmark){
        times.sort((a,b)=>a-b);
        const ms=q=>times[Math.floor(times.length*q)].toFixed(2);
        console.log(kind,workerData.touch?'dokunmatik':'masaüstü',times.length,'adım · medyan',ms(.5),'ms · p95',ms(.95),'ms');
      }
      for(let i=0;i<35;i++)await step(base);
      const details=()=>JSON.stringify({kind,cut,plug,state:e.state,remaining:e.cut?.remaining,guide:state.game.lab.guide,
        open:e.cut?.released,arcs:e.cut?.arcs,first,initial,mass:b.labLoad.carriedMass,parts:S.pieces.size});
      assert.ok(cut&&b.labLoad.carriedMass<initial,details());
      if(t.line){
        assert.notEqual(e.state,'static',details());
        assert.equal(e.colliders.size,0);
        assert.ok(plug,details());
      }else{
        assert.equal(e.state,'static',details());
        assert.ok(!occupied(e.cut,0,0)&&occupied(e.cut,1.53,0),details());
        assert.ok(e.cut.remaining<first-2,details());
        assert.equal(e.colliders.size,1);
        const n=new S.THREE.Vector3(0,0,1).applyQuaternion(e.cut.q);
        const cast=x=>e.cut.col.castRay(new RAPIER.Ray(
          e.pos.clone().addScaledVector(n,1).add(new S.THREE.Vector3(x,0,0)),n.clone().negate()),2,false);
        assert.ok(cast(0)<0&&cast(1.53)>0,details());
        if(kind==='labFacade'){
          assert.equal(e.glass.alive,false);
          assert.equal(e.decos.length,0);
          assert.ok(plug,details());
          p.pos.set(-8,4.575,9.46);p.vel.setScalar(0);
          for(let i=0;i<35;i++)await step({cam:'pov',yaw:0,pitch:0,moveY:.75});
          assert.ok(p.pos.z<7.5,JSON.stringify(p.pos));
        }else{
          assert.ok(plug,details());
          p.pos.set(4,20.7,6);p.vel.setScalar(0);
          for(let i=0;i<35;i++)await step({cam:'pov',yaw:0,pitch:0,keys:['KeyC']});
          assert.ok(p.pos.y<18.7,JSON.stringify(p.pos));
        }
      }
      assert.equal(state.game.lab.guide,false,details());
    }
    // Aynı elemanlara bu kez yan yüzden ve tavanın altından ateş et.
    for(const [drill,eye,target] of [
      ['labColumn',[12.3,2.2,8],[10.275,1.6,8]],
      ['labSlab',[4,17.92,6.72],[4,18.98,6]]
    ]){
      await step({},[drill]);
      for(let i=0;i<40;i++)await step();
      const e=b.elems.find(e=>matches(e,drills[drill]));
      p.pos.fromArray(eye);p.pos.y-=.75;p.vel.setScalar(0);
      const d=new S.THREE.Vector3().fromArray(target).sub(new S.THREE.Vector3().fromArray(eye));
      const aim={cam:'pov',yaw:Math.atan2(-d.x,-d.z),pitch:Math.atan2(d.y,Math.hypot(d.x,d.z))};
      for(let i=0;i<32&&!e.cut?.open;i++)await step({...aim,heat:true});
      assert.ok(e.cut?.open&&e.state==='static'&&!occupied(e.cut,0,0),JSON.stringify({drill,pos:p.pos,s:e.state,t:e.temperature,hit:e.cut?.last,laser:state.laser}));
      if(drill==='labColumn'){
        assert.ok(Math.abs(e.cut.q.y)>.69&&e.cut.capacity>0&&e.cut.capacity<1);
        assert.equal(e.decos.length,0);
      }
    }
    await step({},['labReset']);
    for(let i=0;i<50;i++)await step();
    assert.ok(b.elems.every(e=>!e.cut));
    assert.equal(S.pieces.size,0);
    assert.equal(S.colRef.size,b.elems.length);
  }else if(workerData.flightLab){
    await send({t:'eval',src:'return S'});
    const S=probe,input={keys:['KeyV'],pitch:0,yaw:0},p=S.player;
    const fly=async(x,y,z,frames)=>{
      p.pos.set(x,y,z);p.vel.setScalar(0);
      const samples=[];
      for(let i=0;i<frames;i++){
        await step(input,i?[]:['dash']);
        samples.push([p.pos.z,p.vel.length(),state.fx.some(f=>f[0]==='sonic'),p.crash]);
      }
      await step({pitch:0,yaw:0});
      assert.equal(p.vel.length(),0);
      return samples;
    };
    const aerial=await fly(0,24,47,19);
    const first=aerial.findIndex(a=>a[2]);
    assert.ok(first>0&&aerial[first][1]>=343&&aerial[first-1][1]<343,JSON.stringify(aerial));
    assert.equal(aerial.filter(a=>a[2]).length,1);
    assert.equal(Math.max(...aerial.map(a=>a[1])),450);
    await step({},['labReset']);
    for(let i=0;i<60;i++)await step();
    const slow=await fly(2,1.2,10,5);
    assert.ok(slow.every(a=>a[0]>=8),JSON.stringify(slow));
    const fast=await fly(2,1.2,40,13);
    assert.ok(fast.some(a=>a[3]>0&&a[1]<300),JSON.stringify(fast));
  }else if(workerData.splitLab){
    await send({t:'eval',src:'return S'});
    const S=probe,b=S.buildings[0];
    for(let i=0;i<8;i++)await step();
    const slab=b.elems.find(e=>e.story===5&&e.type==='slab'&&!e.stairs);
    S.breakElem(slab,null,0,'fall');
    const p=[...S.pieces.values()].find(p=>p.kind==='slabQ');
    const mass=p.mass;
    p.body.setTranslation({x:24,y:11,z:23},true);
    p.body.setLinvel({x:0,y:-12,z:0},true);
    let burst=false;
    for(let i=0;i<60;i++){
      await step();
      if(state.fx.some(f=>f[0]==='impactDust'&&f[1]>20)){burst=true;break;}
    }
    assert.ok(!p.alive&&burst);
    const parts=[...S.pieces.values()].filter(p=>p.split&&p.body.translation().x>20);
    assert.equal(parts.length,2);
    assert.ok(Math.abs(mass-parts[0].mass-parts[1].mass)<.0001);
  }else if(workerData.circleCut){
    if(workerData.touch)await send({t:'set',touch:true,maxFreePieces:108});
    await send({t:'eval',src:'return S'});
    await step({cam:'pov'},['labSection']);
    for(let i=0;i<50;i++)await step({cam:'pov',yaw:-Math.PI/2,pitch:-.27});
    assert.ok(state.game.lab.guide&&state.game.lab.practice);
    const S=probe,e=S.buildings[0].elems.find(p=>p.partition&&p.story===1&&p.pos.x===2&&p.pos.z===2);
    const place=(x,y,z)=>{S.player.pos.set(x,y,z);S.player.vel.setScalar(0);};
    assert.ok(S.player.pos.distanceTo(new S.THREE.Vector3(-.7,4.58,2))<.1);
    let released=false,mark=false,inside=false;
    for(let i=-9;i<=106;i++){
      // Dokunmatik ekranda nişan koordinatı üç fizik adımında bir yenilensin.
      const tick=workerData.touch?3*Math.floor(i/3):i;
      const a=Math.max(tick,0)*Math.PI/48,dx=1.03*Math.cos(a),dy=1.03*Math.sin(a)-.75;
      await step({cam:'pov',yaw:-Math.atan2(2.63,dx),pitch:Math.atan2(dy,Math.hypot(dx,2.63)),heat:true});
      released||=state.fx.some(f=>f[0]==='section'&&typeof f[1]==='string'&&f[2]?.xyz.length>200);
      mark||=state.fx.some(f=>f[0]==='labHeat');
      inside||=state.fx.some(f=>f[0]==='labHeat'&&(f[12]&2));
      if(i===50){
        const arcs=state.game.lab.arcs;
        assert.ok(arcs.includes('0')&&arcs.includes('1')&&state.game.lab.guide);
      }
    }
    assert.ok(inside);
    assert.ok(mark&&released,JSON.stringify([mark,released,e.cut?.remaining,e.state]));
    assert.ok(e.cut.remaining>1&&e.cut.remaining<e.items[0].size.x*2.71-2.3);
    assert.equal(e.colliders.size,1);
    for(let i=0;i<82;i++)await step({cam:'pov',yaw:-Math.PI/2,pitch:0});
    assert.equal(e.state,'static');
    assert.equal(state.game.lab.guide,false);
    place(-.4,4.58,2);
    for(let i=0;i<56;i++)await step({cam:'pov',yaw:-Math.PI/2,pitch:0,moveY:.78});
    assert.ok(state.player.pos[0]>2.5,JSON.stringify(state.player.pos));
    await step({},['labReset']);
    for(let i=0;i<75;i++)await step();
    assert.equal(S.pieces.size,0);
    assert.ok(S.buildings[0].elems.every(a=>!a.cut));
  }else if(workerData.koru){
    await send({t:'eval',src:'return S'});
    const S=probe,b=S.buildings[0],aim={cam:'pov',yaw:0,pitch:0};
    const place=(x,y,z)=>{S.player.pos.set(x,y,z);S.player.vel.setScalar(0);};
    async function reset(){
      await step(aim,['labReset']);
      for(let i=0;i<80;i++)await step(aim);
      assert.equal(S.held,null);
      assert.equal(S.pieces.size,0);
    }
    await reset();
    const floorY=1+3.2;
    place(0,floorY,7.05);
    for(let i=0;i<58;i++)await step({...aim,moveX:.65});
    assert.ok(state.player.pos[0]>2.6,JSON.stringify(state.player.pos));
    place(5.19,floorY,2.15);
    for(let i=0;i<65;i++)await step({...aim,moveY:.72});
    assert.ok(state.player.pos[2]<-1.2&&state.player.pos[1]>4,JSON.stringify(state.player.pos));
    await reset();
    const window=z=>b.elems.find(e=>e.mount&&!e.story&&e.pos.x===-4&&e.pos.z===z);
    const near=window(8),far=window(-8);
    const table=b.elems.find(e=>e.items?.[0]?.m==='labTable'&&e.pos.x===-4&&e.pos.z===5.75);
    place(-4,1,16);
    await step(aim,['slam']);
    for(let i=0;i<22;i++)await step(aim);
    assert.equal(near.glass.alive,false);
    assert.equal(far.glass.alive,true);
    assert.equal(table.state,'static');
    place(-4,1,7);
    const down={...aim,pitch:-.67};
    for(let i=0;i<640&&state.player.slamCd;i++)await step(down);
    assert.equal(state.player.slamCd,0);
    await step(down,['slam']);
    for(let i=0;i<22;i++)await step(down);
    assert.notEqual(table.state,'static');
    assert.ok([...S.pieces.values()].some(p=>p.kind==='labTable'));
    await reset();
    const corner=b.elems.find(e=>e.type==='col'&&!e.story&&e.pos.x===10&&e.pos.z===8);
    place(10,1,19);
    await step(aim,['labScan']);
    let glow=false;
    for(let i=0;i<15;i++){
      await step({...aim,heat:true});
      glow||=state.fx.some(f=>f[0]==='labHeat');
    }
    assert.ok(glow&&corner.temperature>0&&corner.softening>0&&corner.hp>0);
    assert.ok(state.game.lab.heat>0&&state.game.lab.tonnes>0&&state.game.lab.mm>0);
    const hp=corner.hp;
    for(let i=0;i<114;i++)await step(aim);
    assert.equal(corner.softening,0);
    assert.equal(corner.hp,hp);
    await step(aim,['power']);
    for(let i=0;i<196;i++)await step(aim);
    assert.notEqual(corner.state,'static');
    await reset();
    await step(aim,['labCorner']);
    for(let i=0;i<9;i++)await step(aim);
    const bit=[...S.pieces.values()].find(p=>p.kind==='colPart');
    assert.ok(bit);
    place(4,2,21);
    bit.body.setTranslation(new S.THREE.Vector3(4,2,19),true);
    await step(aim,['grab']);
    assert.equal(S.held?.piece,bit);
    assert.ok(state.player.rubbleKg>0&&!bit.col.isEnabled());
    await step(aim,['grab']);
    assert.ok(!S.held&&bit.launch&&bit.col.isEnabled()&&bit.body.linvel().z<0);
    for(let i=0;i<35;i++)await step(aim);
    assert.ok(!bit.launch);
    await reset();
  }else if(workerData.waveWall){
    await send({t:'eval',src:'return S'});
    const S=probe;
    S.player.pos.set(2,12,27);S.player.vel.setScalar(0);
    const pov={cam:'pov',yaw:0,pitch:Math.atan2(7.3-12.75,27-8.275)};
    await step(pov,['slam']);
    const [x,y,z,dx,dy,dz,,limit]=state.sonic[0];
    assert.ok(limit>18&&limit<21);
    assert.ok(Math.hypot(x+dx*limit-2,y+dy*limit-7.3,z+dz*limit-8.275)<.07);
    let impacts=0;
    for(let i=0;i<32;i++){
      await step(pov);
      if(state.sonic.length)assert.ok(state.sonic[0][6]<=limit);
      if(state.sounds.some(a=>a[0]==='sonicHit'))impacts++;
    }
    assert.equal(impacts,1);
    assert.equal(state.sonic.length,0);
  }else if(workerData.laserDrain){
    const fire={heat:true,focus:state.bots[0].id};
    for(let i=0;i<60;i++)await step(fire);
    assert.ok(state.laser.on && Math.abs(state.energy.v-70)<.01);
    for(let i=60;i<199;i++)await step(fire);
    assert.ok(state.laser.on && state.energy.v<1);
    for(let i=0;i<3;i++)await step(fire);
    assert.equal(state.energy.v,0);
    assert.ok(state.energy.lock && !state.laser.on);
    const damage=state.training.total;
    for(let i=0;i<25;i++)await step(fire);
    assert.equal(state.training.total,damage);
    for(let i=0;i<75;i++)await step();
    assert.ok(!state.energy.lock && state.energy.v>=15);
    await step(fire);
    assert.ok(state.laser.on && state.training.total>damage);
  }else if(workerData.laserBot){
    await send({t:'eval',src:`
      const b=S.bots[0];
      b.stamina=100;b.rest=0;
      b.attack={target:S.player,aim:S.player.pos.clone(),power:false,strike:false,duration:.01};`});
    await step();
    assert.ok(state.bots[0].laser);
    await send({t:'eval',src:'return S.bots[0].stamina;'});
    assert.ok(Math.abs(probe-(100-.49*30))<.001);
  }else if(workerData.signature){
    const frames=async(n,opts={})=>{for(let i=0;i<n;i++)await step(opts);};
    const focus=state.bots[0].id;
    const home=()=>step({},['home']);
    const probeSim=src=>send({t:'eval',src});
    if(hero==='hukum'){
      await step({heat:true,focus});
      await frames(70,{heat:true,focus});
      assert.equal(state.player.rock,1);
      assert.equal(state.training.total,0);
      await step({focus});await frames(5);
      assert.ok(state.training.skills.F>=61);
      await home();
      await probeSim('S.player.hp=120;S.player.recovery=15;');
      await step({keys:['KeyG']},['grab']);
      await frames(59,{keys:['KeyG']});
      assert.ok(Math.abs(state.training.skills.G-22)<.01);
      assert.ok(Math.abs(state.player.hp-131)<.02);
      await step();
      assert.ok(!state.player.link&&state.player.gCd>8);
      await home();
      await step({},['slam']);
      assert.ok(state.training.skills.E>=36);
      await home();
      await step({},['power']);
      await frames(410);
      assert.ok(state.player.domain&&state.player.flight&&state.energy.v===100);
      await frames(76);
      assert.ok(!state.player.domain&&state.energy.v<100);
    }else if(hero==='vega'){
      await frames(270);
      assert.ok(!state.player.hidden);
      await frames(32);
      assert.ok(state.player.hidden);
      await frames(8,{keys:['KeyD']});
      assert.ok(state.player.hidden);
      await step({},['slam']);
      assert.ok(!state.player.hidden&&state.training.skills.E>0);
      await home();
      for(let i=0;i<3;i++){
        await step({},['dash']);await frames(14);
        assert.equal(state.player.charges,2-i);
      }
      assert.ok(Math.abs(state.player.pos[2]+20)<.01);
      await step({},['dash']);assert.equal(state.player.burst,0);
      await frames(140);assert.equal(state.player.charges,1);
    }else if(hero==='esik'){
      await step({},['dash']);
      await probeSim('S.player.pos.z=35;S.bots[0].pos.z=25;');
      await frames(30);
      assert.ok(state.training.skills.V>0);
      await step({},['dash']);assert.ok(Math.abs(state.player.pos[2]-25)<.45);
      await step({focus},['slam']);await frames(12);
      assert.equal(state.zones[0][0],'gravity');
      await step({focus},['slam']);
      assert.equal(state.zones.length,0);assert.ok(state.training.skills.E>0);
    }else if(hero==='pulse'){
      await step({keys:['KeyE'],focus},['slam']);
      assert.ok(state.player.marks.length>0&&!state.shots.length);
      await step({focus});
      await probeSim('return S.shots.length;');assert.equal(probe,12);
      await frames(105,{focus});
      assert.ok(state.training.skills.E>0&&state.training.targets[focus]<=63);
      await frames(120,{focus,heat:true});
      assert.ok(state.player.shotCd<.1);
      await frames(96,{focus,heat:true});
      assert.ok(state.player.shotCd>1);
      await step({keys:['KeyG']},['grab']);
      assert.equal(state.player.ward,100);
      await step();assert.ok(!state.player.ward&&state.player.gCd>=7.9);
    }else if(hero==='solar'){
      await step({keys:['KeyE']},['slam']);await frames(30,{keys:['KeyE']});
      const e=state.training.skills.E;assert.ok(e>9);
      await frames(15);assert.equal(state.training.skills.E,e);
      await home();
      await step({focus},['power']);
      await frames(110,{focus});assert.equal(state.training.total,0);
      await frames(15,{focus});assert.ok(state.training.skills.B>0);
    }else if(hero==='volta'){
      await step({focus,heat:true});
      assert.ok(Object.keys(state.training.targets).length>=3);
      await step({},['slam']);
      assert.ok(state.zones.some(z=>z[0]==='magnet'&&z[5]===15));
      await frames(243);assert.ok(!state.zones.length&&state.training.skills.E>0);
      await home();
      // Yakında rakip varsa içinden geçmek yerine önünde durur.
      await step({focus},['dash']);
      assert.ok(state.player.pos[2]>20&&state.player.pos[2]<21);
      await home();
      // Engel ve hedef olmayan doğrultuda tam 40 m.
      await step({cam:'pov',yaw:-Math.PI/2,pitch:0},['dash']);
      assert.ok(Math.abs(state.player.pos[0]-40)<.01);
      await home();
      await probeSim('S.player.pos.y=72;');
      await step({},['pound']);assert.ok(state.player.vel[1]<=-449);
    }
  }else if(workerData.titanKit){
    const frames=async(n,opts={})=>{for(let j=0;j<n;j++)await step(opts);};
    const home=()=>step({},['home']);
    const start=state.player.pos;
    const hit=async()=>{
      await step({},['punch']);await frames(7);
      return state.training.total;
    };
    const base=await hit();
    await home();
    await step({},['power']);
    assert.ok(state.player.rageT>7.96&&state.player.powerCd>29.96);
    assert.equal(await hit(),2*base);
    await frames(29);
    assert.ok(state.player.rageT>7&&state.player.powerT===0);
    await frames(445);
    assert.equal(state.player.rageT,0);
    assert.ok(state.player.powerCd>21&&state.player.powerCd<22.1);
    await step({},['power']);
    assert.equal(state.player.rageT,0);
    await home();
    const stone=async(n,ult)=>{
      if(ult)await step({},['power']);
      await frames(n,{heat:true,focus:state.bots[0].id});
      assert.ok(state.player.rock>0&&!state.shots.length);
      await step({focus:state.bots[0].id});
      for(let i=0;i<12&&state.shots.length;i++)await step();
      assert.ok(state.training.skills.F>0&&!state.player.rock);
      const damage=500-state.bots[0].hp;
      await home();
      return damage;
    };
    const quick=await stone(1),full=await stone(75);
    assert.ok(full>quick*1.5);
    assert.ok(Math.abs(await stone(75,true)-2*full)<1e-5);
    await step({},['slam']);
    assert.equal(state.training.total,0);
    await frames(12);
    assert.equal(state.training.skills.E,32);
    await frames(35);
    assert.equal(state.training.skills.E,32);
    await home();
    await step({},['power','slam']);
    await frames(10);
    assert.equal(state.training.skills.E,64);
    await home();
    await step({},['dash']);
    await frames(28);
    assert.ok(state.player.ram&&state.player.pos[2]<start[2]-40&&state.energy.v<85);
    assert.equal(state.training.skills.V,25);
    await step({},['dash']);
    assert.ok(!state.player.ram);
    const pos=state.player.pos;
    await frames(4);
    assert.deepEqual(state.player.pos,pos);
    await step({},['dash']);
    await frames(300);
    assert.ok(!state.player.ram&&state.player.pos[2]>=-80);
    await home();
    const jump=async n=>{
      await frames(n,{keys:['Space']});
      await step();
      const speed=state.player.vel[1],scar=state.fx.some(f=>f[0]==='scar');
      await frames(12);
      assert.ok(state.player.pos[1]>2);
      await step({},['pound']);
      let crater=false;
      for(let i=0;i<35;i++){
        await step();if(state.fx.some(f=>f[0]==='scar'))crater=true;
      }
      assert.ok(crater&&state.training.skills.X);
      await home();
      return {speed,scar};
    };
    const small=await jump(2),mid=await jump(32),big=await jump(62);
    assert.ok(small.speed<mid.speed&&mid.speed<big.speed&&big.scar&&!small.scar);
    await frames(80,{keys:['Space']});
    assert.ok(state.player.pos[1]>8&&!state.player.leap);
    await home();
    assert.ok(!state.player.rageT&&!state.player.rock&&!state.player.ram&&!state.player.leap);
  }else if(workerData.ram){
    const reset=()=>send({t:'eval',src:`
      const p=S.player;p.vel.setScalar(0);p.pos.set(0,1,0);S.energy.v=100;
      const b=S.bots[0];b.pos.set(4,1,0);b.vel.setScalar(0);
      b.wait=99;b.hp=b.maxHp=500;b.knock=b.guard=b.stun=b.invuln=0;
    `});
    const opts={yaw:-Math.PI/2,pitch:0};
    await reset();await step(opts,['dash']);
    for(let i=0;i<13;i++)await step(opts);
    assert.ok(state.bots[0].pos[0]>20&&state.bots[0].hp<500);
    const hp=state.bots[0].hp;
    await step(opts,['dash']);
    assert.ok(state.bots[0].knock>0&&state.bots[0].hp===hp);
    await reset();await step(opts,['grab']);
    assert.ok(state.player.grip>0);
    await step(opts,['slam']);await step(opts);
    assert.ok(!state.player.grip&&state.bots[0].hp<500);
    await reset();
    await step(opts,['slam']);
    for(let i=0;i<6;i++)await step(opts);
    assert.ok(state.bots[0].vel[1]>12);
  }else if(workerData.fair){
    assert.equal(state.bots[0].maxHp,HEROES.find(h=>h.id==='vega').hp);
    assert.equal(state.dr,null);
    await send({t:'eval',src:`
      const b=S.bots[0];S.player.invuln=0;
      const hp=S.player.hp;S.hurt(S.player,b,20);
      return hp-S.player.hp;`});
    assert.equal(probe,20);
  }else if(workerData.rooms){
    await send({t:'eval',src:`
      for(const b of S.bots)b.wait=b.stun=1e3;
      const p=S.player;
      p.pos.set(-20,1.05,-24);p.vel.setScalar(0);p.invuln=200;
      return S.buildings.map(b=>{
        S.ensureBuilt(b);
        return [b.id,b.elems.filter(e=>e.fixture).length,b.elems.filter(e=>e.stairs).length,b.spec.ny];
      });`});
    assert.ok(probe.every(([,f,n,h])=>f>0&&n===h-1),JSON.stringify(probe));
    const trace=[];
    for(let i=0;i<100;i++){
      await step({yaw:Math.PI,keys:['KeyW']});
      if(i%8===0)trace.push(state.player.pos.map(v=>Math.round(v*100)/100));
      if(state.player.pos[2]>-17)break;
    }
    assert.ok(state.player.pos[1]>4&&state.player.pos[2]>-17,JSON.stringify(trace));
  }else if(workerData.overflow){
    await send({t:'set',maxFreePieces:0});
    await send({t:'eval',src:`
      const b=S.buildings[0];S.ensureBuilt(b);
      for(const e of b.byStory[0])if(e.type==='beam')S.breakElem(e,null,0,'slam');
      const load=()=>{
        let peak=0;
        for(let x=-28;x<-8;x++)for(let z=-28;z<-8;z++)
          peak=Math.max(peak,S.rubble.sample(x,z,0,.34));
        return peak;
      };
      const dropped=S.fallingCores.length;
      S.step(4);const before=load();
      S.step(90);
      return [dropped,before,load(),S.fallingCores.length,S.pieces.size];`});
    assert.ok(probe[0]>0&&probe[0]<=96,JSON.stringify(probe));
    assert.equal(probe[1],0);assert.ok(probe[2]>0);
    assert.deepEqual(probe.slice(3),[0,0]);
  }else if(workerData.rubble){
    await send({t:'eval',src:`
      const [b]=S.bots,p=S.player;
      b.invuln=p.invuln=0;p.pos.set(0,1,0);b.pos.set(7,1,0);
      const bury=(x,h)=>S.rubble.lay(x,0,3,3,h,.15,2.4);
      bury(0,.1);S.updateBurial(.1);const clean=S.arena.pressure;
      const hp=p.hp,hb=b.hp;
      bury(0,.46);bury(7,.56);S.updateBurial(.1);
      const light=hp-p.hp,bot=hb-b.hp;
      bury(0,.68);S.updateBurial(.1);
      const heavy=hp-p.hp-light;
      p.pos.y=4.1;b.pos.x=4;const h2=b.hp;
      S.updateBurial(.1);const upper=S.arena.pressure;
      p.pos.set(0,1,0);p.pos.z=4;S.updateBurial(.1);
      const safe=p.hp,escaped=b.hp===h2; b.hp=.01;b.pos.x=7;S.updateBurial(.1);
      return {clean,light,heavy,bot,upper,safe,hp,escaped,
        kills:S.arena.kills,debris:S.arena.feed[0]?.debris,from:S.arena.feed[0]?.from};`});
    assert.equal(probe.clean,0);
    assert.ok(probe.bot>0&&probe.light>0&&probe.heavy>probe.light,JSON.stringify(probe));
    assert.equal(probe.upper,0);assert.ok(probe.escaped);
    assert.ok(Math.abs(probe.safe-(probe.hp-probe.light-probe.heavy))<1e-6);
    assert.equal(probe.kills,0);assert.equal(probe.debris,true);assert.equal(probe.from,undefined);
  }else if(workerData.frame){
    await send({t:'eval',src:`
      const b=S.buildings[0];S.ensureBuilt(b);
      const e=b.byStory[0].find(e=>e.type==='col');
      const start=e.hp,dir=new S.THREE.Vector3(1,0,0);
      const rush=()=>S.dashCarve(e.pos.clone().addScaledVector(dir,-2),e.pos.clone().addScaledVector(dir,2));
      rush();const first=e.hp;rush();const second=e.hp;
      S.hitElem(e,300,'punch',e.pos,dir,25,1);const after=e.hp;
      for(let i=0;i<4;i++)S.hitElem(e,300,'punch',e.pos,dir,25,1);
      return {start,first,second,after,end:e.state};`});
    assert.ok(probe.first>0&&probe.first<probe.start&&probe.after>0,JSON.stringify(probe));
    assert.equal(probe.first,probe.second);
    assert.notEqual(probe.end,'static');
  }else if(workerData.falling){
    await send({t:'eval',src:`
      const b=S.buildings[0];S.ensureBuilt(b);
      const elems=b.byStory[0].filter(e=>e.type==='slab'&&!e.stairs);
      const c=S.makeChunk(b,elems);
      const p=S.player,[bot]=S.bots;
      p.invuln=bot.invuln=0;p.pos.copy(elems[0].pos).setY(1);
      bot.pos.set(-20,1,-20);
      const hp=p.hp,hb=bot.hp;
      c.body.setLinvel({x:0,y:-9,z:0},true);
      S.step(14);return [hp-p.hp,hb-bot.hp];`});
    assert.ok(probe[0]>0&&probe[0]<=42,JSON.stringify(probe));
    assert.equal(probe[1],0);
  }else if(workerData.passage){
    await send({t:'eval',src:`
      for(const b of S.bots)b.stun=1e3;
      S.player.pos.set(-.27,1.1,5);
      S.player.vel.setScalar(0);
    `});
    for(let i=0;i<4;i++)await step({cam:'pov',yaw:Math.PI,pitch:0,heat:true});
    assert.ok(state.laser.on);
    assert.ok(Math.abs(state.laser.end[2]-14.73)<.16,JSON.stringify(state.laser));
    await send({t:'eval',src:`
      const B=S.buildings.find(a=>a.spec.name==='ÇİÇEK PASAJI');
      S.constructBuilding(B);
      const arch=B.elems.find(e=>e.type==='beam'&&e.decos.filter(d=>d.m==='marquee').length===2);
      const intact=()=>B.elems.filter(e=>e.state==='static').length;
      const gallery=B.elems.filter(e=>e.type==='slab'&&Math.abs(e.pos.z+26.6)<.1);
      const gap=gallery.filter(e=>e.story===0).length;
      const ceiling=gallery.filter(e=>e.story===1&&e.decos.length>30).length;
      for(const e of B.elems.filter(e=>e.type==='col'&&e.story===0))S.breakElem(e,null,0,'stress');
      S.updateSupport(B);
      const before=intact(),waves=S.failing.get(B)?.queue.length;
      S.step(18);
      const during=intact();
      S.step(260);
      let peak=0;
      for(let x=-30;x<-7;x++)for(let z=-40;z<-17;z++)peak=Math.max(peak,S.rubble.sample(x,z,.05,.33));
      return {before,waves,during,end:intact(),arch:arch.state,peak,gap,ceiling};
    `});
    assert.ok(probe.waves>=4&&probe.during<probe.before&&probe.during>0,JSON.stringify(probe));
    assert.equal(probe.end,0);
    assert.notEqual(probe.arch,'static');
    assert.equal(probe.gap,0);
    assert.equal(probe.ceiling,6);
    assert.ok(probe.peak>.3,JSON.stringify(probe));
  }else if(map==='lab'&&hero==='solar'){
    // Solar'ın POV kamerasından gerçek ısı ışınıyla önce camı, sonra
    // çevresindeki duvarı kes. Binanın toplam canı bu hatayı gösteremez.
    for(let j=0;j<80;j++)await step();
    await send({t:'eval',src:'return S'});
    const S=probe,b=S.buildings[0];
    const cell=e=>b.cell.sm[e.pk].mesh.m.subarray(e.slot*16,e.slot*16+16);
    const columns=b.elems.filter(e=>e.type==='col');
    assert.equal(columns.length,180);
    for(const e of columns){
      const m=cell(e),box=[...e.colliders][0];
      const drawn=2.75*m[5];
      assert.ok(Math.abs(drawn-2*box.halfExtents().y)<1e-5);
      assert.ok(Math.abs(m[13]-drawn/2-e.story*3.2)<1e-5);
      assert.ok(Math.abs(m[13]+drawn/2-(e.story+1)*3.2)<1e-5);
    }
    const beams=b.elems.filter(e=>e.type==='beam');
    assert.equal(beams.length,294);
    for(const e of beams){
      const m=cell(e),width=3.45*Math.hypot(m[0],m[2]);
      assert.ok(Math.abs(width-4)<1e-5);
      assert.ok(Math.abs(width-2*[...e.colliders][0].halfExtents().x)<1e-5);
    }
    const balcony=()=>b.byStory[1].find(e=>e.mount&&e.pos.x===4&&e.pos.z===8);
    const wall=balcony();
    const deck=b.elems.find(e=>e.deck&&e.fixture===wall.mount.sill);
    assert.ok(deck&&deck.pos.z>wall.pos.z);
    assert.equal(b.elems.filter(e=>e.stairs).length,5);
    assert.equal(b.elems.filter(e=>e.items?.[0].m==='labBed').length,10);
    S.player.pos.set(4,4.12,20);S.player.vel.setScalar(0);
    await step();

    const trim=wall.decos.find(d=>d.m==='labBalcony');
    const visible=()=>b.cell.sm[trim.m].mesh.m[trim.slot*16+5]!==0;
    async function laser(point,ticks=2){
      const [x,y,z]=state.player.pos,dx=x-point.x,dz=z-point.z;
      const aim={cam:'pov',yaw:Math.atan2(dx,dz),pitch:Math.atan2(point.y-y-.75,Math.hypot(dx,dz))};
      await step(aim);
      for(let i=0;i<ticks;i++)await step({...aim,heat:true});
      await step(aim);
    }
    await laser(wall.glass.pos);
    assert.ok(!wall.glass.alive&&visible());
    assert.equal(wall.colliders.size,wall.items.length);
    const heatedCell=wall.items[0];
    await laser(heatedCell.pos,3);
    assert.ok(heatedCell.alive&&heatedCell.temperature>0&&heatedCell.temperature<1);
    const initialHeat=heatedCell.temperature;
    for(let i=0;i<25;i++)await step();
    assert.ok(heatedCell.temperature<initialHeat);
    // Lazer artık bütün hücreyi silmez. Kalan pervazları yerel
    // darbelerle söküp son hücrenin kiriş bağlantısını ayrıca sına.
    await laser(heatedCell.pos,14);
    assert.ok(wall.cut?.open&&heatedCell.remaining<1&&heatedCell.alive);
    for(const t of wall.items)if(t.alive&&(t.r||t.c!==3)){
      S.hitElem(wall,1e4,'punch',t.pos,new S.THREE.Vector3(0,0,-1),48,.01);
    }
    assert.equal(deck.state,'static');
    for(let j=0;j<30;j++)await step();
    assert.equal(wall.items.filter(t=>t.alive).length,1);
    assert.equal(wall.colliders.size,1);
    assert.equal(visible(),false);
    // Son hücreyi taşıyan kirişi kesince uzaktaki kolon onu tutamaz.
    const {sill}=wall.mount;
    S.hitElem(sill,1e4,'heat',sill.pos,null,0,0);
    for(let j=0;j<120;j++)await step();
    assert.notEqual(wall.state,'static');
    assert.equal(wall.colliders.size,0);
    assert.notEqual(deck.state,"static");
    await step({},['labReset']);
    for(let j=0;j<80;j++)await step();
    assert.equal(state.game.lab.intact,180);
    assert.equal(state.game.lab.broken,0);
    assert.equal(S.colRef.size,b.elems.length);

    // Görsel karşılaştırmadaki ön cephe kesimi. Üç aksta altışar katın
    // yan desteğini kaldır. Arka akslar hâlâ yapıyı taşıyabilmeli.
    const v=new S.THREE.Vector3(0,0,-1);
    const front=e=>Math.abs(e.pos.x-2)<=6&&e.pos.z>=5;
    const restored=b.elems.filter(e=>e.type==='col'),target=balcony();
    assert.equal(restored.length,180);
    assert.ok(target.glass.alive&&target.decos.some(d=>d.m==='labBalcony'));
    for(const e of b.elems.filter(front)){
      if(e===target){
        for(const t of e.items)if(t.r||t.c<3)S.hitElem(e,1e4,'heat',t.pos,v,0,.22);
      }else if(e.type==='beam'||e.type==='slab'||e.type==='panel'&&(e.fixture||e.story!==1)){
        S.breakElem(e,v,0,'heat');
      }
    }
    for(let j=0;j<540;j++)await step();
    assert.equal(state.game.lab.intact,162);
    assert.ok(restored.filter(front).every(e=>e.state!=='static'));
    assert.ok(restored.filter(e=>!front(e)).every(e=>e.state==='static'));
    assert.ok(b.elems.filter(e=>front(e)&&e.mount).every(e=>e.state!=='static'));
    assert.equal(state.game.lab.pending,0);
    assert.equal(state.game.lab.falling,0);
  }else if(map==='lab'){
    async function advance(frames,action,opts={}){
      for(let i=0;i<frames;i++)await step(opts,i===0&&action?[action]:[]);
    }
    // Görüntüdeki sayaçlarla birlikte gerçek Rapier gövdelerini ve yeniden
    // kurulumdan sonraki bekleyen işleri de denetle.
    async function inspect(){
      await send({t:'eval',src:`
        const [b]=S.buildings,l=b.labLoad;
        const corner=b.byStory[0].find(e=>e.type==='col'&&e.pos.x===10&&e.pos.z===8);
        return {
          buildings:S.buildings.length,elems:S.builtElems,static:b.elems.every(e=>e.state==='static'&&!e.scheduled),
          bodies:S.world.bodies.len(),colliders:S.world.colliders.len(),refs:S.colRef.size,
          stress:S.stressed.size,failing:S.failing.size,cores:S.fallingCores.length,
          tiles:S.rubble.tileCount,chunks:S.chunks.size,pieces:S.pieces.size,corner:corner.hp,score:S.score.pts,
          mass:l.groundMass,balance:Math.abs(l.groundMass-l.carriedMass)
        };`});
      assert.ok(probe.balance<1e-7);
      return probe;
    }
    await advance(80);
    const initial=await inspect(),start=state.game.lab,home=state.player.pos;
    assert.equal(state.bots.length,0);
    assert.equal(initial.buildings,1);
    assert.equal(initial.refs,initial.elems);
    assert.equal(initial.static,true);
    assert.ok(initial.mass>0);
    assert.equal(start.cols,180);
    assert.equal(start.intact,start.cols);
    assert.ok(start.load>0&&start.load<100);
    assert.equal(start.unstable,false);
    async function reset(run){
      // Önceki sıradaki son tetik ve bekleyen kopmalar için yeterli süre.
      await advance(160,'labReset');
      assert.deepEqual(state.game.lab,{...start,run});
      assert.deepEqual(await inspect(),initial);
      assert.equal(state.game.end,null);
      assert.deepEqual(state.player.pos,home);
    }
    assert.equal(start.scan,false);
    await advance(2,'labScan');
    assert.equal(state.game.lab.scan,true);
    await advance(25,'labGlass');
    assert.equal(state.game.lab.broken,1);
    assert.ok((await inspect()).mass<initial.mass);
    assert.equal(state.game.lab.intact,start.cols);
    assert.equal(state.game.lab.unstable,false);
    await advance(45,'labCorner');
    assert.equal(state.game.lab.intact,start.cols-1);
    assert.ok(state.game.lab.load>100&&state.game.lab.unstable);
    await reset(2);

    // Henüz vurulmamış beş kolona ait gecikmeli komutlar da silinmeli.
    await advance(8,'labRow');
    assert.ok(state.game.lab.pending>0);
    await reset(3);

    // Bu kez gerçek bir kat hâlâ düşerken sıfırla.
    await advance(1,'labRow');
    for(let n=0;n<360&&!state.stats.chunks;n++)await step();
    const falling=await inspect();
    assert.ok(falling.chunks>0&&falling.pieces>0,JSON.stringify(falling));
    assert.ok(falling.failing||falling.stress);
    await reset(4);

    const benchmark=process.env.YIKIM_LAB_BENCH==='1';
    if(benchmark){
      const time=[];
      let peak=0;
      for(let j=0;j<750;j++){
        const mark=process.hrtime.bigint();
        await step({},j?[]:['labRow']);
        time.push(Number(process.hrtime.bigint()-mark)/1e6);
        peak=Math.max(peak,state.stats.pieces);
      }
      time.sort((a,b)=>a-b);
      const ms=q=>time[Math.floor(time.length*q)].toFixed(2);
      console.log('Ön sıra · 750 adım · medyan',ms(.5),'ms · p95',ms(.95),'ms · p99',ms(.99),'ms · parça',peak);
    }else await advance(750,'labRow');
    const end=state.game.lab,settled=await inspect();
    assert.ok(end.intact<start.cols-6&&end.intact>start.cols/2);
    assert.ok(end.broken>1&&end.broken<end.panes);
    assert.ok(end.load<100&&!end.unstable);
    assert.ok(settled.tiles>0&&settled.mass<initial.mass);
    assert.equal(settled.chunks,0);
    assert.equal(settled.cores,0);
    assert.equal(end.pending,0);
    assert.equal(state.game.end,null);
    await reset(5);

    // Titan'ı çubuk girdisiyle sağ köşeye yürüt ve aynı taşıyıcıyı vur.
    const aim={yaw:0,pitch:0};
    for(let i=0;i<200;i++){
      const [x,,z]=state.player.pos;
      if(Math.hypot(10-x,z-10.2)<.2)break;
      const reach=Math.max(4,Math.hypot(10-x,z-10.2));
      await step({...aim,moveX:(10-x)/reach,moveY:(z-10.2)/reach});
    }
    await advance(8,null,aim);
    assert.ok(Math.hypot(10-state.player.pos[0],state.player.pos[2]-10.2)<.8,JSON.stringify(state.player.pos));
    await advance(20,'punch',aim);
    const hit=await inspect();
    assert.ok(hit.corner>0&&hit.corner<initial.corner);
    assert.ok(state.game.lab.load>start.load&&state.game.lab.broken>0);
    await advance(20,'punch',aim);
    assert.ok((await inspect()).corner<hit.corner);
    await reset(6);

    // Planlanmış son kiriş grubu ayrıldığında analiz katmanı da
    // boşalmalı. Son yük hesabı kopuştan daha önce bitmiş olabilir.
    let lastOverlay;
    for(let j=0;j<1080;j++){
      await step({},j===0?['labScan','labBase']:[]);
      for(const fx of state.fx)if(fx[0]==='labLoads')lastOverlay=fx[1];
    }
    assert.equal(state.game.lab.scan,true);
    assert.equal(lastOverlay.length,0);
    const total=await inspect();
    assert.equal(state.game.lab.pending,0);
    assert.equal(state.game.lab.intact,0);
    assert.equal(state.game.lab.tonnes,0);
    assert.ok(total.tiles>0);
    assert.equal(total.cores,0);
    assert.equal(total.chunks,0);
    assert.equal(total.mass,0);
    await reset(7);
  }else if(map==='taksim'&&!workerData.fullMatch){
    const {plazaPoint,plazaYaw,akmZ,focus}=await import('../taksim-layout.js');
    assert.equal(state.bots.length,6);
    assert.deepEqual([state.game.ringX,state.game.ringZ],focus);
    assert.equal(state.game.countdown,65);
    for(const [from,to,lo,hi] of [[9,0,3,5],[akmZ+3,akmZ,akmZ-8,akmZ-3]]){
      const [x,z]=plazaPoint(0,from);
      await send({t:'eval',src:`
        for(const b of S.bots){b.wait=1e3;b.stun=1e3;}
        S.player.pos.set(${x},1.1,${z});
        S.player.vel.setScalar(0);S.player.invuln=200;
      `});
      for(let i=0;i<100;i++)await step({yaw:plazaYaw,keys:['KeyW']});
      const [u,y,v]=state.player.pos,[ox,oz]=plazaPoint(0,0);
      const local=(u-ox)*Math.sin(plazaYaw)+(v-oz)*Math.cos(plazaYaw);
      assert.ok(y>.4&&y<2&&local>=lo&&local<=hi,JSON.stringify([from,to,local,u,y,v]));
    }
    const [x,z]=plazaPoint(-50,-168);
    await send({t:'eval',src:`S.player.pos.set(${x},1.1,${z});S.player.vel.setScalar(0);`});
    for(let i=0;i<100;i++)await step({yaw:plazaYaw+Math.PI/2,keys:['KeyW']});
    assert.ok(state.player.pos[1]>4.3&&state.player.pos[1]<5.3,JSON.stringify(state.player.pos));
  }else if(map==='istiklal'&&!workerData.fullMatch){
    assert.equal(state.bots.length,playableHeroes.length-1);
    assert.ok(Math.abs(state.player.pos[0]-2.95)<.01);
    await send({t:'eval',src:`
      for(const b of S.bots){b.wait=1e3;b.stun=1e3;}
      S.player.pos.set(-.27,1.1,25);
      S.player.invuln=0;
      S.game.elapsed=2.8;
    `});
    for(let i=0;i<75;i++)await step();
    assert.ok(state.player.hp<state.player.maxHp&&state.player.hp>=state.player.maxHp-16,state.player.hp);
    for(const [x,z,yaw,goal] of [[6,29,-Math.PI/2,14],[-4,-26.6,Math.PI/2,-31],[3,-134.4,-Math.PI/2,18],[-6,-136.8,Math.PI/2,-35]]){
      await send({t:'eval',src:`
        S.player.pos.set(${x},1.1,${z});
        S.player.vel.setScalar(0);
        S.player.invuln=200;
      `});
      for(let i=0;i<118&&state.player.pos[0]*Math.sign(goal)<Math.abs(goal);i++)await step({yaw,keys:['KeyW']});
      assert.ok(state.player.pos[0]*Math.sign(goal)>=Math.abs(goal),JSON.stringify([x,z,state.player.pos]));
    }
  }else if(workerData.lanes){
    for(const [x,z] of [[-16,-44],[-46,46],[-48,0]]){
      await send({t:'eval',src:`
        for(const b of S.bots){b.wait=1e3;b.stun=1e3;}
        S.player.pos.set(${x},1.1,${z+(x===-48?9:12)});
        S.player.vel.setScalar(0);
        S.player.invuln=200;
      `});
      for(let i=0;i<90&&state.game.state==='play';i++)await step({yaw:0,keys:['KeyW']});
      assert.ok(state.player.pos[2]<z-8,JSON.stringify([x,z,state.player.pos]));
    }
  }else if(workerData.online){
    await send({t:'set',practice:{profile:'armor',online:true}});
    await step({focus:1,yaw:0,pitch:0},['kick']);
    for(let i=0;i<16;i++)await step();
    assert.equal(state.training.total,0);
    await step({focus:1,yaw:0,pitch:0},['punch']);
    for(let i=0;i<15;i++)await step({focus:1,yaw:0,pitch:0});
    assert.ok(Math.abs(state.training.total-42*.89)<.001,state.training.total);
    await send({t:'eval',src:'return S.inp.focus'});
    assert.equal(probe,0);
  }else if(workerData.stick){
    const h=HEROES.find(v=>v.id===hero);
    const speed=['volta','esik','pulse'].includes(hero)?h.boost:h.speed;
    await send({t:'set',touch:true});
    const move={pitch:0,yaw:0,moveX:.3,moveY:.4};
    for(let i=0;i<48;i++)await step(move);
    const [x,,z]=state.player.vel;
    assert.ok(Math.abs(x/speed-.3)<.015&&Math.abs(z/speed+.4)<.015,JSON.stringify({hero,x,z,speed}));
    if(hero==='solar'){
      await step({...move,heat:true});
      assert.ok(state.laser.on&&state.player.vel[0]>0);
    }
    if(hero==='vega'){
      await step({...move,moveX:-.3},['dash']);
      assert.ok(state.player.vel[0]<0 && state.player.vel[2]<0);
      assert.ok(Math.abs(state.player.vel[0]/state.player.vel[2]-.75)<.01);
    }
    for(let i=0;i<80;i++)await step();
    assert.ok(Math.hypot(state.player.vel[0],state.player.vel[2])<.2);
    for(let i=0;i<45;i++)await step({...move,moveX:1,moveY:1});
    assert.ok(Math.hypot(...state.player.vel)<=speed+.01);
    await step({...move,locked:false});
    await send({t:'eval',src:'return [S.inp.strafe,S.inp.forward]'});
    assert.deepEqual(probe,[0,0]);
  }else if(workerData.clock){
    await send({t:'eval',src:'return S.SSUM.steps'});
    const start=probe;
    for(let i=0;i<20;i++){
      for(const delay of [50,23,27]){
        time+=delay;scheduled();
      }
    }
    await send({t:'eval',src:'return S.SSUM.steps'});
    assert.equal(probe-start,120);
  }else if(workerData.dual){
    await send({t:'eval',src:`
      const candidates=S.buildings.filter(b=>!b.spec.bridge&&!b.spec.round&&b.spec.ny>=3&&b.spec.ny<=9);
      const a=candidates[0],b=candidates.slice(1).filter(k=>k.spec.ny===a.spec.ny)
        .sort((u,v)=>Math.hypot(u.cx-a.cx,u.cz-a.cz)-Math.hypot(v.cx-a.cx,v.cz-a.cz))[0];
      S.player.pos.set((a.cx+b.cx)/2,1,(a.cz+b.cz)/2);
      const pair=${workerData.reverse?'[b,a]':'[a,b]'};
      for(const k of pair){
        S.constructBuilding(k);
        for(const e of k.elems.filter(e=>e.type==='col'&&!e.story))
          S.breakElem(e,new S.THREE.Vector3(1,0,0),39,'punch');
        S.updateSupport(k);
      }
      const stages=pair.map(k=>S.failing.get(k)?.queue.length||0);
      const counts=()=>pair.map(k=>k.elems.filter(e=>e.state==='static').length);
      const initial=counts();
      S.step(54);const mid=counts();
      S.step(90);return {stages,initial,mid,end:counts()};`});
    for(let i=0;i<2;i++){
      assert.ok(probe.stages[i]>=3,JSON.stringify(probe));
      assert.ok(probe.initial[i]>probe.mid[i]&&probe.mid[i]>probe.end[i],JSON.stringify(probe));
    }
  }else if(workerData.cityStages){
    await send({t:'eval',src:`
      const b=S.buildings.find(b=>!b.spec.bridge&&!b.spec.round&&b.spec.ny>=3&&b.spec.ny<12&&S.ensureBuilt(b)!==false&&b.elems.some(e=>e.type==='col'));
      const legs=b.elems.filter(e=>e.type==='col'&&!e.story);
      S.player.pos.copy(legs[0].pos);
      for(const e of legs)S.breakElem(e,new S.THREE.Vector3(1,0,0),39,'punch');
      S.updateSupport(b);
      const q=S.failing.get(b)?.queue||[],stages=q.length;
      const delays=q.map(s=>s.delay);
      const shock=q.some(s=>s.shock?.v.x>0);
      S.step(90);
      return {stages,delays,shock,left:S.failing.get(b)?.queue.length||0};`});
    assert.ok(probe.stages>1&&probe.shock&&probe.left<probe.stages,JSON.stringify(probe));
    assert.ok(probe.delays.at(-1)>probe.delays[0]);
  }else if(mode==='antrenman'){
    await send({t:'set',civilians:true});
    await send({t:'eval',src:'return [S.buildings.length,S.props.length,S.civs.length,S.drivers.length,S.drones.length,S.ships.length]'});
    assert.deepEqual(probe,[0,0,0,0,0,0]);
    assert.equal(state.bots.length,5);
    assert.equal(state.lois,null);
    const fixed=state.bots.map(b=>b.pos);
    const check=()=>{
      assert.deepEqual(state.bots.map(b=>b.pos),fixed);
      assert.ok(state.bots.every(b=>b.hp>0&&!b.knock&&!b.incoming&&b.vel.every(v=>v===0)));
      assert.equal(state.player.hp,state.player.maxHp);
      assert.equal(state.game.state,'play');
      assert.equal(state.game.kills,0);
    };
    const reset=async()=>{
      await step({},['reset']);
      assert.equal(state.training.total,0);
      assert.equal(state.training.second,0);
      assert.equal(state.energy.v,100);
      assert.equal(state.player.powerCd+state.player.shotCd+state.player.moveCd+state.player.slamCd,0);
      assert.ok(state.bots.every(b=>b.hp===b.maxHp));
      assert.equal(state.shots.length+state.fields.length+state.zones.length,0);
      check();
    };
    if(hero==='titan'||hero==='solar'){
      await step({},['grab']);
      assert.ok(state.player.grip>0);
      await step({},['grab']);
      assert.ok(!state.player.grip&&state.training.skills.G>0);
      check();
      await reset();
      await step({},['grab']);
      await reset();
      assert.equal(state.player.grip,0);
    }
    await step({},['punch']);
    assert.equal(state.bots[0].hp,500);
    assert.ok(state.player.punchAnim>0);
    for(let j=0;j<7;j++)await step();
    assert.ok(!state.player.grip && state.bots[0].hp<500);
    assert.equal(state.player.damage,Math.round(state.training.total*10)/10);
    assert.ok(Math.abs(state.training.total-HEROES.find(h=>h.id===hero).damage*.8)<1e-6);
    await reset();
    await step({heat:true,focus:state.bots[0].id});
    for(let i=0;i<20;i++)await step();
    assert.ok(state.bots[0].hp<500 && state.training.second>0);
    check();
    await reset();
    await step({},['power']);
    assert.ok(state.player.powerCd>0);
    await reset();
    for(let i=0;i<90;i++)await step();
    assert.equal(state.training.total,0);
    await step({},['power']);
    const pulses=[];
    for(let i=0;i<101;i++){
      if(i)await step();
      check();
      if(state.training.total!==(pulses.at(-1)?.[1]||0))pulses.push([i+1,state.training.total]);
    }
    if(['solar','pulse','hukum','titan'].includes(hero))assert.equal(pulses.length,0);
    if(hero==='volta')assert.deepEqual(pulses.map(e=>e[0]),[1,48,96]);
    if(hero==='titan')assert.ok(state.player.rageT>6&&state.bots[0].hp===500);
    if(hero==='hukum')assert.ok(state.player.domain&&state.player.flight&&state.bots[0].suppressed);
    if(hero==='esik'||hero==='vega')assert.ok(state.bots[0].hp<500);
    for(let i=0;i<390;i++)await step();
    assert.equal(state.zones.length,0);
    const total=state.training.total;
    if(['titan','hukum'].includes(hero))assert.equal(total,0);
    else assert.ok(total>60,hero+' '+total);
    if(hero==='solar')assert.equal(total,525);
    if(hero==='esik')assert.ok(total>=124);
    if(hero==='vega')assert.ok(total>=104);
    for(let i=0;i<260;i++)await step();
    assert.equal(state.training.total,total);
    assert.equal(state.training.second,0);
    assert.ok(state.bots.every(b=>b.hp===b.maxHp));
    if(hero==='hukum'&&state.player.flight)await step({},['dash']);
    for(let i=0;i<18;i++){
      await step({},['kick']);
      for(let j=0;j<31;j++)await step();
    }
    check();
    assert.ok(state.training.total>total+500);
    await reset();
    await step({},['dash']);
    for(let i=0;i<75;i++){await step();check();}
    await step({yaw:1.5,pitch:.3},['home']);
    assert.deepEqual(state.player.pos,[0,1,25]);
    assert.equal(state.training.total,0);
    await reset();
    // Üçüncü şahıs kamerasında nişangâh uzaktaki 05 numaralı gövdeyi kesiyor.
    const aim={yaw:-Math.atan2(26,55),pitch:.227,cam:'third'};
    await step(aim);
    await step({...aim,heat:true});
    for(let i=0;i<(hero==='esik'?124:42);i++)await step(aim);
    assert.ok(state.bots[4].hp<500,'Uzaktaki hedefe isabet');
    check();
  }else if(workerData.lens){
    await send({t:'eval',src:`
      S.player.pos.set(0,1,2);
      S.player.vel.set(0,0,0);
      S.world.createCollider(S.RAPIER.ColliderDesc.cuboid(.065,2,.4).setTranslation(.19,1.5,5));
      S.step(1);return true;
    `});
    await step({cam:'third',yaw:0,pitch:0});
    assert.ok(state.camK>.15&&state.camK<.5,String(state.camK));
    await step({cam:'pov',yaw:0,pitch:0});
    assert.equal(state.camK,1);
  }else if(workerData.fullMatch){
    const bounds=['istiklal','taksim'].includes(map)?istiklalZone:districtZone;
    let peak=0,broken=0;
    for(let tick=0;tick<9600&&!state.game.end;tick++){
      const p=state.player,dist=b=>Math.hypot(...b.pos.map((x,i)=>x-p.pos[i]));
      const target=state.bots.filter(b=>b.hp>0).sort((a,b)=>dist(a)-dist(b))[0];
      if(!target){await step();continue;}
      const [dx,dy,dz]=target.pos.map((x,i)=>x-p.pos[i]);
      const act=[];
      if(!p.powerCd)act.push('power');
      if(!p.moveCd && target.incoming!=null)act.push('dash');
      if(tick%25===0 && dist(target)<5)act.push('punch');
      await step({focus:target.id,yaw:Math.atan2(-dx,-dz),pitch:Math.atan2(dy,Math.hypot(dx,dz)),heat:!['hukum','titan'].includes(hero)||tick%63<54},act);
      peak=Math.max(peak,state.stats.chunks);broken=Math.max(broken,state.game.destroyed);
      for(const b of state.bots)assert.ok(b.pos.every(Number.isFinite)&&contains(bounds,b.pos[0],b.pos[2])&&b.pos[1]<=bounds.ceiling);
    }
    assert.ok(state.game.end);
    assert.equal(state.game.end.place,state.game.leftBots+1);
    assert.equal(state.game.end.won,state.game.leftBots===0);
    assert.ok(state.game.kills<=playableHeroes.length-1-state.game.leftBots);
    console.log('Tam maç',hero,Math.round(state.game.elapsed),'sn, sıra',state.game.end.place,'nakavt',state.game.kills,'en çok blok',peak,'yıkılan',broken);
  }else if(workerData.partial){
    await send({t:'eval',src:`
      const a=S.buildings[0];S.ensureBuilt(a);
      const parts=a.elems.filter(e=>e.type==='col'&&e.story===0);
      for(const e of parts)S.breakElem(e,null,0,'stress');
      S.updateSupport(a);
      const count=()=>a.elems.filter(e=>e.state==='static').length;
      const start=count(),waves=S.failing.get(a)?.queue.length;
      S.step(6);const hold=count();
      S.step(14);const during=count(),bodies=[...S.chunks].filter(c=>c.body&&c.B===a);
      const levels=bodies.map(c=>c.st.size);
      S.step(60);const end=count();
      S.step(260);
      let pressure=0;
      for(let x=-26;x<-10;x++)for(let z=-26;z<-10;z++){
        pressure=Math.max(pressure,S.rubble.sample(x,z,.05,.33));
      }
      return {start,hold,during,end,waves,levels,pressure,pending:S.failing.has(a),
        remaining:[...S.chunks].filter(c=>c.B===a).length};
    `});
    assert.ok(probe.pressure>.3,JSON.stringify(probe));
    assert.ok(probe.waves>=5,JSON.stringify(probe));
    assert.equal(probe.hold,probe.start);
    assert.ok(probe.during>0&&probe.during<probe.start,JSON.stringify(probe));
    assert.ok(probe.levels.length>0&&probe.levels.every(n=>n===1));
    assert.equal(probe.end,0);
    assert.equal(probe.pending,false);
    assert.equal(probe.remaining,0);
  }else if(workerData.impact){
    await send({t:'eval',src:`
      const [a,b,,far]=S.buildings;
      for(const B of [a,b,far])S.ensureBuilt(B);
      const e=a.byStory[2].filter(e=>e.state==='static');
      const c=S.makeChunk(a,e);
      c.body.setLinvel({x:0,y:0,z:-32},true);
      c.body.setAngvel({x:.24,y:.04,z:0},true);
      S.step(21);
      return [b.touched,far.touched,b.elems.filter(e=>e.state!=='static').length,b.supportDirty];`});
    assert.equal(probe[0],true);
    assert.equal(probe[1],false);
    assert.ok(probe[2]>0);
    assert.equal(probe[3],true);
  }else if(mode==='mahalle'){
    const run=src=>send({t:'eval',src});
    assert.equal(state.bots.length,playableHeroes.length-1);
    assert.deepEqual(new Set([hero,...state.bots.map(b=>b.hero)]),new Set(playableHeroes.map(h=>h.id)));
    assert.equal(state.dr,null);
    assert.equal(state.game.waves,1);
    await run('return [S.buildings.length,S.residents.length,S.bots.filter(b=>b.target&&b.target!==S.player).length]');
    assert.deepEqual(probe.slice(0,2),[neighborhood().buildings.length,0]);
    assert.ok(probe[2]>=4,JSON.stringify(probe));
    // Eski 128 m genişliğindeki fizik zemininin dışında, dört yolun sonunda.
    await run(`return [[82,62],[-82,-62],[-62,82],[62,-82]].map(([x,z])=>{
      const ray=new S.RAPIER.Ray({x,y:2,z},{x:0,y:-1,z:0});
      const hit=S.world.castRay(ray,4,true);
      return hit?.timeOfImpact??hit?.toi;
    })`);
    for(const distance of probe)assert.ok(Math.abs(distance-2)<.05,JSON.stringify(probe));
    for(let i=0;i<360;i++)await step();
    assert.ok(state.bots.some(b=>b.hp<b.maxHp));
    assert.equal(state.game.kills,0);
    await run('const [a,b]=S.bots;S.hurt(a,b,500); return [b.ko,S.arena.kills]');
    assert.deepEqual(probe,[1,0]);
    await run('S.player.pos.set(100,50,105);S.player.vel.set(100,100,100);S.game.elapsed=23;');
    await step();
    assert.ok(state.player.pos[0]>80 && state.player.pos[2]>80);
    assert.ok(!state.game.outside && state.game.countdown===2);
    const safeHP=state.player.hp;
    await run('S.game.elapsed=56;S.player.invuln=0;');
    await step();
    assert.ok(state.player.hp<safeHP);
    const [x,y,z]=state.player.pos;
    assert.ok(contains(districtZone,x,z) && y<=districtZone.ceiling);
    assert.ok(state.game.radius>85 && state.game.outside);
    assert.equal(state.game.phase,1);
    await run('S.player.pos.set(0,1.1,0);S.player.vel.setScalar(0);S.game.elapsed=120;');
    await step();
    assert.equal(state.game.radius,5);
    assert.equal(state.game.phase,2);
    assert.equal(state.game.outside,false);
    if(win){
      await run('for(const b of S.bots) S.hurt(b,null,500);');
      await step();
      assert.ok(state.game.end.won);
      assert.equal(state.game.end.place,1);
      assert.ok(state.game.kills>0 && state.game.kills<=6);
    }else{
      const place=state.game.leftBots+1;
      await run('S.player.hp=.01;S.player.invuln=0;S.game.elapsed='+circle.final+';');
      await step();
      assert.equal(state.game.end.place,place);
      assert.equal(state.game.end.won,false);
    }
  }else if(workerData.rival){
    assert.equal(state.game.waves,1);
    assert.equal(state.bots[0].hero,workerData.rival);
    assert.equal(state.bots[0].maxHp,HEROES.find(h=>h.id===workerData.rival).hp);
    assert.equal(state.dr,null);
    const focus=state.bots[0].id;
    for(let j=0;j<2100&&!state.game.end;j++){
      const p=state.player;
      const act=p.powerCd?[]:['power'];
      if(hero==='esik'&&!p.slamCd)act.push('slam');
      if(hero==='hukum' && p.moveCd===0 && state.bots[0]?.incoming<.25 && state.bots[0]?.incoming!=null)act.push('dash');
      await step({heat:hero!=='hukum'||(j%64)<56,focus},act);
    }
    assert.ok(state.game.end?.won,JSON.stringify({end:state.game.end,hp:state.player.hp,bot:state.bots[0]?.hp}));
    assert.equal(state.game.kills,1);
  }else if(workerData.kit){
    const h=HEROES.find(x=>x.id===hero);
    const set=src=>send({t:'eval',src});
    const atGround=async()=>{
      await set(`const a=S.player;a.pos.set(0,1,0);a.vel.set(0,0,0);a.shotCd=0;
        const b=S.bots[0];b.pos.set(14,1,0);b.vel.set(0,0,0);
        b.hp=b.maxHp=500;b.wait=99;b.stun=99;b.knock=b.guard=0;S.energy.v=100;`);
      await step({pitch:0});
    };
    await atGround();
    const shoot=async()=>{
      const energy=state.energy.v;
      await step({pitch:0,heat:true,focus:state.bots[0].id});
      if(hero==='titan'||hero==='hukum'){
        assert.ok(state.player.rock>0&&state.shots.length===0);
        await step({pitch:0,focus:state.bots[0].id});
      }
      assert.equal(state.laser.on,hero==='solar');
      if(h.jump||hero==='volta'){
        if(hero==='volta')assert.ok(state.fx.some(f=>f[0]==='arc'));
        else assert.equal(state.shots[0]?.[1],hero);
        assert.ok(state.player.shotCd>0);
        assert.equal(state.energy.v,energy-h.weapon.cost);
        for(let j=0;j<28&&state.shots.length;j++)await step();
        assert.equal(state.shots.length,0);
      }
    };
    await shoot();
    if(hero==='vega')for(let i=0;i<12;i++)await step();
    assert.ok(state.bots[0].hp<500,JSON.stringify([state.bots[0],state.player]));
    if(hero==='esik')assert.ok(state.bots[0].slowed>0);
    if(hero==='vega'){
      assert.ok(Math.abs(500-state.bots[0].hp-h.weapon.damage*skillRules.titan.armor)<1e-6);
      assert.ok(state.bots[0].vel[0]>0&&state.player.pos[0]>8);
      assert.ok(!state.player.hook);
      await set("S.player.pos.set(0,18,0);S.player.shotCd=0;S.bots[0].pos.z=32;");
      for(let j=0;j<18&&!state.player.hook;j++)await step({pitch:-.7,heat:true});
      assert.ok(state.player.hook);
      for(let j=0;j<7;j++)await step({pitch:-.7,heat:true});
      assert.ok(state.player.vel[0]>4);
      await step();
      assert.ok(!state.player.hook);
    }
    if(hero==='pulse'||hero==='volta'){
      for(let j=0;j<34;j++)await step({pitch:0,heat:true,focus:state.bots[0].id});
      assert.ok(500-state.bots[0].hp>=h.weapon.damage*4);
    }
    if(hero==='titan'){
      await set('S.hurt(S.player,S.bots[0],50)');
      await step();
      assert.ok(Math.abs(state.player.hp-(h.hp-50*.82*skillRules.titan.armor))<.01);
    }
    if(hero==='esik'||hero==='vortex'){
      await atGround();
      await step({pitch:0,focus:state.bots[0].id},['power']);
      const initial=state.bots[0].hp;
      assert.ok(initial<500);
      if(hero==='esik')assert.equal(state.zones[0][0],'void');
      else assert.equal(state.fields[0][0],hero);
      await set('S.bots[0].pos.x+=3');
      for(let j=0;j<86;j++)await step();
      assert.equal(state.fields.length,0);
      assert.ok(state.bots[0].hp<initial);
      if(hero==='esik'){
        assert.ok(state.bots[0].pos[0]<14.2);
        for(let i=0;i<285;i++)await step();
      }
    }
    await atGround();
    await step({pitch:0,keys:['KeyV']},['dash']);
    if(hero==='hukum'){
      assert.ok(state.player.flight&&!state.player.ward);
      for(let j=0;j<20;j++)await step({keys:['Space']});
      assert.ok(state.player.pos[1]>8&&state.energy.v<97);
      await step({},['dash']);
      assert.ok(!state.player.flight);
      await set('S.energy.v=.1');
      await step({},['dash']);
      assert.ok(!state.player.flight&&state.energy.v===0);
      await atGround();
      await set('S.energy.lockout=false;');
      await step({},['slam']);
      assert.ok(state.bots[0].hp<500&&state.bots[0].vel[0]>30);
      await atGround();
      await step({},['power']);
      assert.ok(state.player.domain&&state.bots[0].suppressed);
      const fuel=state.energy.v;
      await step({keys:['Space']});
      assert.equal(state.energy.v,fuel);
      await set('S.hurt(S.player,S.bots[0],50);');
      await step();
      assert.ok(Math.abs(h.hp-state.player.hp-50*.82*.8*.6)<.01);
      await set('S.bots[0].pos.x=38;');
      await step();
      assert.ok(!state.bots[0].suppressed);
    }else if(hero==='esik'){
      assert.ok(state.player.returnT>14);
      assert.deepEqual(state.player.pos,[0,1,0]);
      assert.deepEqual(state.player.anchor,[0,1,0]);
      await set('S.player.pos.x=8');
      await step({pitch:0},['dash']);
      assert.equal(state.player.returnT,0);
      assert.ok(Math.abs(state.player.pos[0])<.05);
      await step({pitch:0},['dash']);
      assert.equal(state.player.returnT,0);
    }else if(hero==='solar'||hero==='pulse'){
      await set('S.player.pos.y=290');
      for(let j=0;j<118;j++)await step({keys:['KeyV'],pitch:0});
      assert.equal(Math.round(Math.hypot(...state.player.vel)),hero==='solar'?450:250);
      await step();
      assert.ok(!state.player.dash&&Math.hypot(...state.player.vel)<.01);
    }else if(hero==='titan'){
      for(let j=0;j<24;j++)await step({pitch:0});
      assert.ok(state.player.ram&&state.bots[0].hp<500);
      await step({},['dash']);
      assert.ok(!state.player.ram);
    }else{
      assert.equal(state.player.dash,hero==='pulse');
      assert.ok(state.player.moveCd>0);
      for(let j=0;j<24;j++)await step({pitch:0});
      assert.ok(!state.player.dash&&!state.player.burst);
      assert.ok(Math.hypot(state.player.pos[0],state.player.pos[2])>6);
      if(hero==='vortex')assert.ok(state.bots[0].hp<500);
    }
  }else if(workerData.edge){
    const zone=zones[map];
    const set=src=>send({t:'eval',src:src+';return 1'});
    const check=()=>{
      for(const {pos:[x,y,z]} of [state.player,...state.bots])
        assert.ok(contains(zone,x,z)&&y<=zone.ceiling, [map,x,y,z].join(' '));
    };
    await set('S.player.pos.set('+(zone.maxX-54)+',275,0)');
    const out={yaw:-Math.PI/2,pitch:-.09,keys:['KeyW','KeyV']};
    for(let i=0;i<100;i++){
      await step(out,i===0?['dash']:[]);
      if(!i)assert.equal(state.player.dashLevel,1);
      check();
    }
    assert.ok(state.player.pos[0]>=zone.maxX-.5);
    assert.ok(state.player.pos[1]>215);
    assert.equal(state.player.dash,false);
    for(let i=0;i<45;i++)await step({...out,keys:['KeyS']});
    assert.ok(state.player.pos[0]<zone.maxX-8);
    await set('S.player.pos.set(0,'+(zone.ceiling-4)+',0)');
    for(let i=0;i<50;i++){await step({keys:['Space']});check();}
    assert.ok(state.player.pos[1]>=zone.ceiling-.5);
    await set('for(const a of [S.player,...S.bots]){a.pos.set('+(zone.minX+3)+',300,'+(zone.minZ+3)+');a.knock=1.15;a.vel.set(-350,85,-350)}');
    for(let i=0;i<45;i++){await step();check();}
    assert.ok(state.player.pos[0]<zone.minX+4 && state.player.pos[2]<zone.minZ+4);
    // Uzak mahallelerde de gerçek taşıyıcıları ve saha donanımını vur.
    await send({t:'eval',src:`
      const B=S.buildings.at(-1);
      S.constructBuilding(B);
      const slab=B.elems.find(e=>e.type==='slab');
      const goal=S.props.find(p=>p.type==='goal');
      const dir=new S.THREE.Vector3(1,1,0).normalize();
      S.hitElem(slab,9999,'slam',slab.pos,dir,14,2);
      S.hitProp(goal,9999,'slam',dir,14);
      return [B.touched,slab.state!=='static',goal.state,!!goal.body];
    `});
    assert.deepEqual(probe,[true,true,'dyn',true]);
  } else if(mode==='hikaye'){
    const traffic="return S.drivers.map(d=>[d.p.pos.x,d.p.pos.z])";
    await send({t:'eval',src:traffic});
    const parked=probe;
    assert.ok(parked.length>0 && parked.length<=112);
    for(let i=0;i<15;i++)await step();
    await send({t:'eval',src:traffic});
    assert.ok(probe.some(([x,z],i)=>Math.hypot(x-parked[i][0],z-parked[i][1])>.1));
    assert.equal(state.story.stage,'signal');
    assert.equal(state.story.index,0);
    for(let i=0;i<3400 && !state.game.end;i++){
      const signal=state.story.target;
      const target=state.bots.find(b=>b.hp>0);
      const goal=signal || target?.pos;
      if(!goal){await step();continue;}
      const [x,y,z]=goal.map((v,k)=>v-state.player.pos[k]);
      const dist=Math.hypot(x,y,z);
      const shooting=target && (!signal || (map==='istanbul' && dist<14));
      const [dx,dy,dz]=shooting?target.pos.map((v,k)=>v-state.player.pos[k]):[x,y,z];
      await step({cam:'pov',yaw:Math.atan2(-dx,-dz),pitch:Math.atan2(dy-(shooting ? .75:0),Math.hypot(dx,dz)),
        keys:!shooting && (signal && (map!=='istanbul' || dist>=14))?['KeyW']:[],
        heat:!!shooting || map==='manhattan' && !!signal});
    }
    assert.equal(state.game.end?.stage,'boss',JSON.stringify([state.story,state.player.pos,state.bots.map(b=>b.pos)]));
    assert.ok(state.game.end.won && state.game.end.story);
    assert.equal(state.game.kills,map==='hollywood'?2:3);
  } else if(workerData.lock) {
    await send({t:'eval',src:'S.bots[0].pos.copy(S.player.pos); S.bots[0].pos.x+=18; S.bots[0].stun=10;'});
    const bot=state.bots[0],input={focus:bot.id,keys:['KeyW'],yaw:-Math.PI/2,pitch:0};
    for(let i=0;i<85;i++)await step(input);
    const range=state.bots[0].pos[0]-state.player.pos[0];
    assert.ok(range>1 && range<4,range);
    await step({...input,heat:true});
    assert.ok(state.bots[0].hp<bot.hp);
  } else if(workerData.combo||workerData.grip) {
    await send({t:'eval',src:(workerData.grip?'':'S.player.pos.y=1;')+'S.bots[0].pos.copy(S.player.pos); S.bots[0].pos.x+=3; S.bots[0].wait=10;'});
    if(workerData.grip) {
      await step({},['grab']);
      assert.ok(state.bots[0].caught && state.player.grip>0);
      for(let i=0;i<22;i++) await step();
      await step({},['pound']);
      for(let j=0;j<60&&state.player.pound;j++)await step();
      assert.ok(!state.bots[0].caught && !state.player.grip && state.bots[0].vel[1]<-60);
      assert.equal(state.player.strike,'spike');
    }else{
      for(let i=1;i<=3;i++){
        await step({},['punch']);
        assert.equal(state.player.strike,'jab');
        for(let j=0;j<10;j++)await step();
        assert.equal(state.player.strike,'jab');
        assert.ok(!state.bots[0].knock);
        if(i<3)for(let j=0;j<8;j++)await step();
      }
      for(let j=0;j<9;j++)await step();
      await step({},['kick']);
      for(let j=0;j<10;j++)await step();
      assert.equal(state.player.strike,'kick');
      assert.ok(state.bots[0].knock>0);
    }
  } else if (workerData.noParry) {
    await step({},['parry']);
    assert.equal(state.player.parryCd,0);
    assert.equal(state.energy.v,100);
  } else if (workerData.noEnergy) {
    await send({t:'eval',src:'S.energy.v=7; S.energy.idle=0'});
    await step({},['parry']);
    assert.equal(state.player.parryCd,0);
    assert.equal(state.energy.v,7);
    await send({t:'eval',src:'S.energy.v=12'});
    await step({},['parry']);
    assert.ok(state.player.parry>0);
    // Dron hasarı bir yakın dövüş saldırganı taşımaz.
    await send({t:'eval',src:'S.hurt(S.player,null,9)'});
    await step();
    assert.ok(state.player.hp<state.player.maxHp);
    assert.equal(state.game.counters,0);
  } else if (workerData.timing) {
    const timing=workerData.timing;
    // İlk rakip doğal olarak yaklaşıp hedefini kilitlesin.
    for(let i=0; i<300 && state.bots[0].incoming==null; i++) await step();
    const target=state.bots[0];
    assert.ok(target.incoming>.36);
    const [x,y,z]=target.pos.map((v,i)=>v-state.player.pos[i]);
    const opts={yaw:Math.atan2(-x,-z)+(timing==='behind'?Math.PI:0),pitch:Math.atan2(y,Math.hypot(x,z))};
    if(timing!=='early'){
      while(state.bots[0].incoming>.16) await step(opts);
    }
    await step(opts,['parry','parry','power']);
    assert.equal(state.energy.v,92);
    assert.equal(state.player.powerCd,0);
    assert.ok(state.player.parry>0);
    const open=state.player.parry;
    for(let i=0;i<20;i++) await step({locked:false});
    assert.equal(state.player.parry,open);
    for(let i=0;i<65 && !state.game.counters && state.player.hp===state.player.maxHp;i++) await step(opts);
    if(timing==='front'){
      assert.equal(state.game.counters,1);
      assert.equal(state.player.hp,state.player.maxHp);
      assert.equal(state.energy.v,100);
      assert.ok(state.bots[0].stun>0 && state.bots[0].hp<target.hp);
      assert.ok(state.fx.some(f=>f[0]==='counter'));
    } else {
      assert.equal(state.game.counters,0);
      assert.ok(state.player.hp<state.player.maxHp);
    }
    assert.ok(state.player.parryCd>0 && !state.player.parry);
  } else if (workerData.ramps) {
    const routes = bridgeApproaches(JSON.parse(await readFile(new URL('../istanbul.json', import.meta.url))));
    const bid = init.bspecs.findIndex(b => b.lm === 'bridge');
    assert.equal(routes.length, 2);
    await send({ t: 'set', buildR: 15 });
    // İki kıyıda test konumu kurmak ve Rapier yüzeylerini sorgulamak için
    // mevcut simülasyon hata ayıklama arayüzünü kullan. Hareket ve darbeler normal girdilerle.
    async function inspect(fn, data) {
      await send({ t: 'eval', src: 'return (' + fn + ')(S, ' + JSON.stringify(data) + ')' });
      return probe;
    }
    for (const path of routes) {
      assert.ok(Math.abs(path.at(-1)[1]) < 0.1);
      assert.ok(path[0][1] > 65);
      const holes = await inspect((sim, route) => {
        const missing = [];
        for (let i = 0; i < route.length; i++) {
          const a = route[i], b = route[Math.min(i + 1, route.length - 1)], prev = route[Math.max(0, i - 1)];
          const dx = b[0] - prev[0], dz = b[2] - prev[2], len = Math.hypot(dx, dz);
          if (i % 12 === 0) {
            sim.player.pos.fromArray(a);
            sim.streamBuildings();
            for (let j = 0; j < 18; j++) sim.processActivation();
            sim.step();
          }
          for (const t of [0, 0.5]) for (const side of [-12, 0, 12]) {
            const x = a[0] + (b[0] - a[0]) * t - side * dz / len;
            const y = a[1] + (b[1] - a[1]) * t;
            const z = a[2] + (b[2] - a[2]) * t + side * dx / len;
            const ray = new sim.RAPIER.Ray({ x, y: y + 1.5, z }, { x: 0, y: -1, z: 0 });
            const hit = sim.world.castRay(ray, 3, false, 0, undefined, undefined, undefined,
              col => !!sim.colRef.get(col.handle)?.elem?.B.spec.bridge);
            if (!hit || Math.abs(hit.timeOfImpact - 1.66) > 0.2) missing.push([i, t, side]);
          }
        }
        return missing;
      }, path);
      assert.deepEqual(holes, []);
      const [x, y, z] = path[22], target = path[13];
      const yaw = Math.atan2(x - target[0], z - target[2]);
      await inspect((sim, pos) => { sim.player.vel.set(0, 0, 0); sim.player.pos.fromArray(pos); }, [x, y + 1.3, z]);
      for (let i = 0; i < 18; i++) await step({ yaw, pitch: 0 });
      const start = state.player.pos;
      for (let i = 0; i < 200; i++) await step({ yaw, pitch: 0, keys: ['KeyW'] });
      const [ex, ey, ez] = state.player.pos;
      assert.ok(Math.hypot(ex - x, ez - z) > 80);
      assert.ok(ey - start[1] > 4);
    }
    assert.ok(!touched.has(bid));
    let count = 0;
    for (const path of routes) {
      const [a, b] = path.slice(21, 23);
      const dx = b[0] - a[0], dz = b[2] - a[2], len = Math.hypot(dx, dz);
      const foot = side => [(a[0] + b[0]) / 2 - side * dz / len, 4, (a[2] + b[2]) / 2 + side * dx / len];
      await strike({ k: 'k', a: foot(-16), b: foot(16) });
      const next = (await damage(bid)).length;
      assert.ok(next - count >= 10 && next - count < 25);
      count = next;
      assert.ok(state.ck?.length > 16);
    }
  } else if (workerData.bridge) {
    // Köprü çapraz uzanıyor. Merkez çizgisine yakın olmayan iki ayrı bölüme
    // farklı açılardan vur. Sağlam kule, askı ve yaklaşım ayakları yerinde kalmalı.
    const { bridge } = JSON.parse(await readFile(new URL('../istanbul.json', import.meta.url)));
    const { a, b, deckY } = bridge, dx = b[0] - a[0], dz = b[1] - a[1];
    const len = Math.hypot(dx, dz), n = Math.ceil(len / 12), mid = Math.floor(n / 2);
    const point = (i, h, side) => [
      a[0] + dx * (i + 0.5) / n - dz * side / len, deckY + h,
      a[1] + dz * (i + 0.5) / n + dx * side / len,
    ];
    const bid = init.bspecs.findIndex(b => b.lm === 'bridge');
    assert.equal(init.bspecs[bid].name, 'Boğaziçi Köprüsü');
    await strike({ k: 'k', a: point(mid, 6, 11), b: point(mid, -6, 11) });
    assert.deepEqual(await damage(bid), [mid]);
    await strike({ k: 'l', o: point(mid + 5, 30, -13), d0: [0, -1, 0], d1: [0, -1, 0], dt: 1 / 60, e: 100 });
    assert.deepEqual(await damage(bid), [mid, mid + 5]);
    const vessels = init.meshProps.filter(m => m.kind === 'ship');
    assert.equal(vessels.length, 6);
    const index = vessels.findIndex(m => m.data.type === 'ferry');
    const [x, y, z] = vessels[index].m.slice(12, 15);
    const punch = h => strike({ k: 'p', c: [x, y + h, z], f: [1, 0, 0] });
    await punch(23);
    assert.equal(state.ships[index][2], 300);
    await punch(0);
    assert.equal(state.ships[index][2], 140);
    await punch(0);
    assert.deepEqual(state.ships[index].slice(1), [1, 0]);
    assert.ok(state.sounds.some(s => s[0] === 'boom'));
    const host = state.ships.map(s => s.slice());
    host[0][2] = 530;
    await send({ t: 'mp', k: 'ships', data: host });
    await step();
    assert.equal(state.ships[0][2], 530);
    // Ortaköy'den suya doğru uç. Kapsül deniz tabanının bir metre üzerinde durur.
    const dive = { yaw: Math.PI, pitch: -0.55,keys:['KeyV'] };
    await step(dive, ['dash']);
    for (let i = 0; i < 60; i++) await step(dive);
    assert.equal(state.player.pos[1], -8);
    await step();
    for (let i = 0; i < 45; i++) await step({ keys: ['Space'] });
    assert.ok(state.player.pos[1] > 0);
  } else if(workerData.structure){
    await send({t:'eval',src:`
      const B=S.buildings.find(b=>!b.spec.bridge&&!b.spec.round&&b.spec.ny>=4&&b.spec.ny<=9&&b.spec.nx>=2&&b.spec.nz>=2);
      S.constructBuilding(B);
      S.updateSupport(B);
      const intact=!S.stressed.has(B)&&!S.chunks.size;
      const cols=B.byStory[0].filter(e=>e.type==='col');
      // Birbirine komşu olmayan, az sayıdaki taşıyıcıya yük bindir.
      for(let i=0;i<cols.length;i++)if(i%4!==1)S.breakElem(cols[i],null,0,'stress');
      B.supportDirty=false;
      S.updateSupport(B);
      const risk=S.stressed.get(B);
      if(!risk)return {intact,count:cols.length};
      const delay=risk.delay;
      S.tickStress(delay-.01);
      const held=risk.e.state==='static';
      S.tickStress(.02);
      const failed=risk.e.state==='gone'&&B.supportDirty;
      for(const e of cols)if(e.state==='static')S.breakElem(e,null,0,'stress');
      S.updateSupport(B);
      const c=[...S.chunks].filter(c=>c.B===B&&c.body).sort((a,b)=>b.elems.size-a.elems.size)[0];
      const mass=[...c.st.values()].reduce((n,g)=>n+g.mass,0);
      const massError=Math.abs(c.body.mass()-mass)/mass;
      const centerError=c.O.distanceTo(c.body.worldCom());
      c.body.setAngvel({x:0,y:1,z:0},true);
      const e=[...c.elems][0], v=S.elemWorld(e).v;
      const spinError=Math.abs(v.x-(e.pos.z-c.O.z))+Math.abs(v.z+(e.pos.x-c.O.x));
      S.breakChunk(c,9);
      const ghost=[...S.chunks].find(g=>g.frozen);
      const queue=ghost?.queue.length;
      S.step(180);
      return {intact,held,failed,delay,massError,centerError,spinError,queue,
        finite:[...S.chunks].every(g=>!g.body||Number.isFinite(g.body.translation().y))};
    `});
    assert.ok(probe.intact&&probe.held&&probe.failed&&probe.delay>0,JSON.stringify(probe));
    assert.ok(probe.massError<1e-5 && probe.centerError<.001 && probe.spinError<.001,JSON.stringify(probe));
    assert.ok(probe.queue>0 && probe.finite);
  } else if (workerData.tower) {
    const bid = init.bspecs.findIndex(b => b.lm === 'empire');
    const tower = init.bspecs[bid];
    assert.equal(tower.name, 'Empire State Building');
    assert.ok(init.bspecs.some(b => b.tsq));
    const pass = z => strike({ k: 'k', a: [tower.cx - 30, 203, z], b: [tower.cx + 30, 203, z] });
    // Alt katların üzerinde, daralan tepenin dışında kalan geçiş hasar vermemeli.
    await pass(tower.cz + 19);
    assert.ok(!touched.has(bid));
    await pass(tower.cz);
    assert.ok(touched.has(bid));
    assert.ok((await damage(bid)).length > 30);
    assert.ok(state.ck?.length > 16);
  } else if (workerData.duel) {
    const p = state.player, bot = state.bots[0];
    assert.equal(state.bots.length, 1);
    const distance = Math.hypot(...bot.pos.map((x, i) => x - p.pos[i]));
    assert.ok(distance > 15 && distance < 23);
    await step({focus:bot.id,heat:true});
    assert.ok(state.bots[0].hp<bot.hp&&state.laser.on);
    for (let i = 0; i < 420 && state.player.hp === p.hp; i++) {
      await step();
      assert.ok(state.bots[0].pos.every(Number.isFinite));
    }
    assert.ok(state.player.hp < p.hp);
  } else if (workerData.actions) {
    // Araç başka bir oyuncunun elindeyken fizik gövdesi yoktur.
    await send({t:'mp',k:'acts',from:'peer1',hero:'titan',
      list:Array.from({length:160},(_,i)=>({k:'g',i}))});
    await step({}, ['grab']);
    await step({}, ['pound','dash']);
    assert.ok(state.player.pound);
    assert.equal(state.player.dash,false);
    assert.ok(state.mpe.some(e=>e.k==='k'));
  } else if (win) {
    // Namluyu her adımda en yakın canlı rakibe çevir. Botlar ve hasar
    // hesapları üretimdekiyle aynı, test hiçbir oyun değişkenine yazmaz.
    const waves = new Set();
    for (let i = 0; i < 1800 && !state.game.end; i++) {
      waves.add(state.game.wave);
      const target = state.bots.find(b => b.hp > 0);
      if (!target) { await step(); continue; }
      const [dx, dy, dz] = target.pos.map((x, k) => x - state.player.pos[k]);
      await step({
        cam: 'pov', heat: true, yaw: Math.atan2(-dx, -dz),
        pitch: Math.atan2(dy - 0.75, Math.hypot(dx, dz)),
      });
    }
    assert.equal(waves.size, 3);
    assert.equal(state.game.end?.won, true);
    assert.equal(state.game.end.kills, 6);
    assert.equal(state.game.end.counters,0);
    assert.equal(state.game.end.stars,2);
    assert.equal(state.game.end.dronesOn,false);
  } else if (defeat) {
    for (let i = 0; i < 45; i++) await step();
    const elapsed = state.game.elapsed;
    await step({ locked: false });
    assert.equal(state.game.elapsed, elapsed);
    assert.equal(scheduled, null);
    await step();
    assert.ok(state.game.elapsed > elapsed);
    for (let i = 0; i < 2700 && !state.game.end; i++) await step();
    assert.equal(state.game.end?.won, false);
    assert.equal(state.game.end.stars,0);
    assert.equal(state.player.hp, 0);
  } else if (mode === 'arena') {
    assert.equal(state.bots.length, 1);
    const initial = state.bots[0].hp;
    await step({}, ['power']);
    if(['pulse','titan','hukum','solar'].includes(hero))assert.equal(state.bots[0].hp,initial);
    else assert.ok(state.bots[0].hp<initial);
    if(hero!=='vortex')assert.ok(state.player.powerCd>29.9);
    assert.ok(state.fx.some(f => f[0] === 'power' && f[4] === hero));
    if(hero==='volta')assert.ok(state.fx.some(f=>f[0]==='storm'));
    if(hero==='titan')assert.ok(state.player.rageT>7.9&&state.player.powerCd>29.9);
    assert.ok(state.player.powerCd > 7);
    await step({}, ['power']);
    assert.equal(state.fx.some(f => f[0] === 'power'), false);
    assert.ok(Math.abs(state.energy.v-(hero==='pulse'?94:88))<.001);
    if(hero==='pulse'||hero==='solar'){
      assert.equal(state.zones[0][0],hero==='pulse'?'orbit':'star');
      for(let i=0;i<110;i++)await step();
      assert.equal(state.bots[0].hp,initial);
    }
  } else if (mode === 'cok' && hero === 'pulse') {
    const remote = (hero, action) => send({ t: 'mp', k: 'acts', hero, from: 'peer1', rtt: 55, list: [action] });
    for (let i = 0; i < 45; i++) await step({ keys: ['KeyW', 'ShiftLeft'] });
    const oldPos = state.player.pos;
    for (let i = 0; i < 6; i++) await step({ keys: ['KeyW', 'ShiftLeft'] });
    assert.ok(state.player.pos[0] - oldPos[0] > 3.2);
    await step({keys:['KeyG']},['grab']);
    await remote('titan',{k:'p',c:oldPos,f:[1,0,0]});
    await step({keys:['KeyG']});
    assert.equal(state.player.hp,state.player.maxHp-42*.85);
    assert.equal(state.player.ward,0);
    await step();
    assert.ok(state.player.gCd>7.9);
    for(let i=0;i<95;i++)await step();
    const [x,y,z]=state.player.pos;
    await remote('vega',{k:'b',h:'vega',c:[x,y+55,z],f:[0,-1,0],ends:[[x,y,z]]});
    await step();
    assert.equal(state.zones[0][0],'wire');
    for(let i=0;i<55;i++)await step({keys:['KeyW']});
    assert.ok(Math.hypot(...state.player.pos.map((v,j)=>v-[x,y,z][j]))<=13.1);
    await remote('hukum',{k:'b',h:'hukum',c:[x,y,z],f:[0,-1,0],ends:[]});
    await step();
    await step({keys:['KeyV']},['dash']);
    assert.ok(state.player.suppressed&&!state.player.dash);
  } else if (mode === 'cok') {
    const angle = (workerData.angle || 0) * Math.PI / 180;
    const f = [Math.sin(angle), 0, Math.cos(angle)];
    for (let i = 0; i < (workerData.angle ? 130 : 47); i++) await step({ keys: ['KeyC'] });
    const before = state.player.pos;
    const punch = () => send({ t: 'mp', k: 'acts', hero: 'titan', from: 'peer1', rtt: 65,
      list: [{ k: 'p', c: state.player.pos, f }] });
    await punch();
    await step();
    assert.equal(state.player.hp, state.player.maxHp - 42);
    assert.ok(state.player.knock > 0);
    assert.ok(state.mpe.some(a => a.k === 'k'));
    for (let i = 0; i < 100; i++) {
      await step();
      assert.ok(state.player.pos[1] >= 1);
    }
    assert.ok(f.reduce((d, axis, i) => d + axis * (state.player.pos[i] - before[i]), 0) > 40);
    assert.ok(touched.size >= 2, `Hasar alan bina sayısı ${touched.size}`);
    const lethalHits=Math.ceil(state.player.hp/HEROES.find(h=>h.id==='titan').damage);
    for (let i = 0; i < lethalHits; i++) { await punch(); await step(); }
    assert.ok(state.mpe.some(m => m.k === 'ko' && m.by === 'peer1'));
    assert.ok(state.player.respawn > 0);
    for (let i = 0; i < 185; i++) await step();
    assert.equal(state.player.hp, state.player.maxHp);
    assert.equal(state.player.respawn, 0);
  } else if (mode === 'serbest') {
    for (let i = 0; i < 1100; i++) await step();
    assert.deepEqual(boltColors, new Set([0xff4825, 0xffad2f, 0xd475ff]));
  } else if (mode === 'gorev') {
    assert.ok(state.lois?.alive);
    assert.equal(state.game.limit, 240);
  } else {
    assert.ok(state.game.left > 119 && state.game.left < 120);
  }
}
