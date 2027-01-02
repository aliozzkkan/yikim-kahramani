import {tornEnds,cage,expose,heatBars,advanceSteel,dose,beamCapacity} from './reinforcement.js?v=190';
import {cladding,skins,posts} from './lab-cladding.js?v=189';
import {drills,matches} from './lab-guides.js?v=190';
import {labAcceleration,sonicSpeed,transferEnergy} from './lab-speed.js?v=190';
import {tieResponse} from './lab-structure.js?v=190';
import {section,incise,occupied,skin,guideGaps,facadeSection,markSupports,columnCapacity,connectedGroups,slabEdges} from "./lab-cut.js?v=190";
import {warm,soften,dissipate} from './lab-heat.js?v=188';
import {furnishApartment} from './lab-rooms.js?v=187';
import {laboratory,labPitch,labTypes,furnishings,trials,labSnapshot} from './lab.js?v=188';
import {cells as fractureCells,hull as fractureHull} from './lab-cells.js?v=188';
import {atlasDoor,passageArch,peraFront,peraShop} from './pera-facade.js?v=182';
import {entryBay,doorway,stairSlot,staircase,furnish} from './district-rooms.js?v=182';
import {aperture} from './city-lod.js?v=172';
// =====================================================================
// SİMÜLASYON İŞ PARÇACIĞI (Web Worker)
// Fizik (Rapier) + yıkım + oyun kuralları burada çalışır. Çizim ana iş parçacığında.
// Çizim nesneleri yerine "veri modelleri" (DataMesh) kullanılır; değişen satırlar
// her adımda ana iş parçacığına gönderilir.
// =====================================================================
import {sonic,sonicAperture} from './solar-kit.js?v=186';
import {area,areas,stepArea,ringStats,sphereStats} from './skill-zones.js?v=185';
import {titan,titanForce,titanScale,jumpInput,stone} from './titan-kit.js?v=171';
import { legs } from './locomotion.js?v=166';
import { zones, fieldSize, atLimit, brake, confine, constrainActor, contains } from './flight-zone.js?v=188';
import { parkTypes, parkFurniture } from './park-props.js?v=166';
import { expandCity } from './districts.js?v=166';
import { roadNetwork, roadPosition, driverStep } from './road-flow.js?v=166';
import { chapterFor, chapters, heroRank, focusPoint } from './campaign.js?v=171';
import { resource } from './resources.js';
import * as THREE from './vendor/three.module.min.js';
import {carPose} from './carry.js?v=166';
import {contactPatch,resolveLoad,fractureTime} from './contact-load.js?v=169';
import {labLoadPaths,projectFloor, sweptMember, massOf, floorBoxes, floorProperties, outerHalf, pointVelocity, bearingRisk, firstContact, fractureStages, islands, releaseMotion, debrisMaterial, blastSpeed} from './structural.js?v=190';
import {rubbleField,rubblePressure,floorHit} from './burial.js?v=189';
import RAPIER from './vendor/rapier.es.js';
import { makeTerrain, mapFromUrl, mapFile, WATER_Y, bridgeApproaches } from './terrain.js?v=183';
import { contactTime,price,energyCost,sunlightRegen,pressureRange } from './combat.js?v=185';
import { heroById,skillRules,projectileDamage,isPlayable,playableHero } from './roster.js?v=186';
import { heroSweep, hipCollider, hitsRoof, flightPitch } from './hero-motion.js?v=189';
import { heroDimensions, makeCapsule, setHeroCapsule, rayCapsule, segmentCapsule, segmentDistanceSq } from './hero-hitbox.js?v=171';

await RAPIER.init();

const allMeshes = [];
class DataMesh {
  constructor(count, info) {
    this.id = allMeshes.length;
    this.info = info;
    this.count = count;
    this.m = new Float32Array(count * 16);
    // Önceden sıfır olan matriste yalnızca homojen koordinatı kur.
    for (let i = 15; i < this.m.length; i += 16) this.m[i] = 1;
    this.c = new Float32Array(count * 3).fill(1);
    this.dm = new Set(); this.dc = new Set();
    this.k = null; this.kr = [];      // yuva başına çöken blok numarası (gerekince açılır) ve değişen aralıklar
    // three.js InstancedMesh ile aynı arayüz (simülasyon kodu değişmeden çalışsın)
    this.instanceMatrix = { array: this.m, needsUpdate: false, addUpdateRange() {}, setUsage() {} };
    this.instanceColor = { array: this.c, needsUpdate: false };
    allMeshes.push(this);
  }
  // matrisi yazılan yuva artık hiçbir bloğa bağlı değildir (gizlendi ya da molozda yerine oturdu)
  setMatrixAt(i, mat) { mat.toArray(this.m, i * 16); this.dm.add(i); if (this.k !== null) this.k[i] = 0; }
  // Yuvayı çöken bir bloğa bağlar: matris yerinde kalır, bloğun o anki dönüşümünü ekran kartı uygular.
  setChunkAt(i, v) {
    if (this.k === null) this.k = new Float32Array(this.m.length / 16);
    this.k[i] = v;
    const r = this.kr, n = r.length;
    if (n && i >= r[n - 2] && i <= r[n - 1] + 64) { if (i > r[n - 1]) r[n - 1] = i; return; }
    if (n >= 24) {   // çok parçalandı: tek aralıkta topla
      let lo = i, hi = i;
      for (let j = 0; j < n; j += 2) { if (r[j] < lo) lo = r[j]; if (r[j + 1] > hi) hi = r[j + 1]; }
      r.length = 0; r.push(lo, hi);
      return;
    }
    r.push(i, i);
  }
  // geniş aralığı tek komutla sıfırla (tek tek yazmak + göndermek yerine)
  zeroRange(s, n) {
    this.m.fill(0, s * 16, (s + n) * 16);
    (this.zr || (this.zr = [])).push(s, n);
    if (this.k !== null) for (let i = s; i < s + n; i++) if (this.k[i] !== 0) { this.k.fill(0, s, s + n); this.kr.push(s, s + n - 1); break; }
  }
  // geniş aralık yazıldı (bina kurulumu): yuva yuva değil, tek parça gönderilir
  markRange(s, n) { (this.rr || (this.rr = [])).push(s, n); }
  getMatrixAt(i, mat) { return mat.fromArray(this.m, i * 16); }
  setColorAt(i, col) { col.toArray(this.c, i * 3); this.dc.add(i); }
  getColorAt(i, col) { return col.fromArray(this.c, i * 3); }
}
// Çizim/ses/parçacık çağrıları ana iş parçacığına olay olarak gider
const out = { particles: [], fx: [], sounds: [] };
// Oyun modu (adres çubuğundan ?mod=): 'gorev' tek kişilik Lois görevi, 'serbest' yalnızca yıkım, 'cok' çok oyunculu
import {facadeDetail} from './district-facade.js?v=166';
import { neighborhood, groundOpening, districtPlan, districtFloor, spawns, safeRadius, circle } from './neighborhood.js?v=182';
import {trainingMap,rangeZone,rangeStart,rangeCamera,rangeAim,stations,targetHP,trainingMeter} from './training.js?v=166';
const MODE = (() => { const m = new URL(import.meta.url).searchParams.get('mod'); return ['gorev', 'serbest', 'cok', 'yaris', 'arena', 'mahalle', 'hikaye', 'antrenman'].includes(m) ? m : 'gorev'; })();
const BLOCK=MODE==='mahalle', TRAINING=MODE==='antrenman';
import {createRun} from './mastery.js?v=171';
const mastery=createRun();
const practice=TRAINING?trainingMeter():null;
const STORY=MODE==='hikaye', MP = MODE === 'cok', ARENA = TRAINING || BLOCK || MODE === 'arena' || STORY;
// zorluk (z=0 kolay, 1 normal, 2 zor) ve düşman dronları (dr=0 kapalı)
const _prm = new URL(import.meta.url).searchParams;
import {istiklal,fixedParts} from './istiklal.js?v=182';
const LAB=BLOCK&&_prm.get('harita')==='lab';
const TAKSIM=BLOCK&&_prm.get('harita')==='taksim';
const ISTIKLAL=TAKSIM||BLOCK&&_prm.get('harita')==='istiklal';
const MAP = TRAINING||BLOCK?'hollywood':mapFromUrl(import.meta.url);
const chapter=chapterFor(MAP), chapterIndex=chapters.indexOf(chapter);
const rank=heroRank(STORY?_prm.get('xp'):0);
const campaign={stage:'intro',index:0,charge:0,burst:0,warning:null,route:[]};
const DIFF = Math.round(Math.max(0, Math.min(2, +(_prm.get('z') ?? 1) || 0)));
const rivalId=_prm.get('rakip');
const RIVAL=MODE==='arena' && isPlayable(rivalId)?rivalId:null;
const FAIR=!!RIVAL&&_prm.get('fair')==='1';
const DRONES_ON = !TRAINING && !BLOCK && _prm.get('dr') !== '0' && !MP && !RIVAL;
const RACE_T = 120;
// Kimin hareketi işleniyor: 'me' bu oyuncu, 'remote' başka oyuncu, 'env' çökme/zincirleme olaylar (son hasarı vereni sayar)
let curActor = 'env';
const mpOut = [];
const mpEmit = (o) => { if (MP && curActor === 'me') mpOut.push(o); };
const scene = { add() {}, remove() {} };
const camera = new THREE.PerspectiveCamera(70, 16 / 9, 0.1, 2500);
// Tam bir gökdelen çökse bile tek kareye binlerce ufak ses ve toz çağrısı yığılmasın.
function spawnParticles(at, n, color, speed, life, grav) {
  if (out.particles.length >= (n <= 8 ? 900 : 1400)) return;
  out.particles.push(at.x, at.y, at.z, n, color.r, color.g, color.b, speed, life, grav);
}
function spawnRing(at) { out.fx.push(['ring', at.x, at.y, at.z]); }
const ser = (a) => (a && a.isVector3 ? { x: a.x, y: a.y, z: a.z, v3: 1 } : a);
const soundCaps = { glass: 3, brick: 3, crack: 4, cut: 2, sizzle: 2, rumble: 3, boom: 6 };
const soundCount = {};
const Sfx = new Proxy({}, { get: (cache, name) => cache[name] ||= (...args) => {
  if (soundCaps[name] && (soundCount[name] = (soundCount[name] || 0) + 1) > soundCaps[name]) return;
  out.sounds.push([name, ...args.map(ser)]);
  return 1.5;
} });
const meshProps = [];
function placeholder(kind, data) {
  const o = { id: meshProps.length, kind, data, matrix: new THREE.Matrix4(), matrixAutoUpdate: false, matrixWorldNeedsUpdate: true };
  meshProps.push(o);
  return o;
}
const inp = { keys: new Set(), strafe:0, forward:0, locked: false, heat: false, xray: false };

// =====================================================================
// Ölçüler
// =====================================================================
const S = 4, H = 3.2, COLW = 0.55, BEAMH = 0.45, BEAMW = 0.45, SLABT = 0.22, WALLT = 0.25;
const CLEAR = H - BEAMH, PW = S - COLW;
// Deney yapısında kolon, üstündeki birleşim çekirdeğini de kapsar.
// Kiriş uçları aksa ulaşır. Kolon kırıldığında da komşu kirişler birleşir.
// Aynı ölçek, görünür geometri ve çarpışma kutularında kullanılır.
const shaft=LAB?H:CLEAR,spanLength=LAB?S:PW;
const colScale=LAB?new THREE.Vector3(1,shaft/CLEAR,1):null;
const beamScale=LAB?new THREE.Vector3(spanLength/PW,1,1):null;
const PITCH = 56, ROAD = 14, LOT = PITCH - ROAD, NB = 8, HALF_CITY = 240;
const HP = { col: 220, beam: 160, slab: 110 };
const LASER_RANGE = 300;

const G_STATIC = 1, G_BIG = 2, G_DEBRIS = 4, G_PLAYER = 8, G_CHUNK = 16;
const grp = (m, f) => ((m << 16) | f) >>> 0;
const GR_STATIC = grp(G_STATIC, 0xffff);
const GR_BIG = grp(G_BIG, G_STATIC | G_BIG | G_DEBRIS | G_PLAYER);
const GR_DEBRIS = grp(G_DEBRIS, G_STATIC | G_BIG | G_PLAYER);
const GR_PLAYER = grp(G_PLAYER, G_BIG | G_DEBRIS | G_CHUNK);
// çöken bloklar yalnızca zeminle (ve oyuncuyla) çarpışır; altındaki yapıyı içinden geçerken ezer
const GR_CHUNK = grp(G_CHUNK, G_PLAYER);

const IDQ = new THREE.Quaternion();
const Y90 = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2);
const ONE = new THREE.Vector3(1, 1, 1);
const UP = new THREE.Vector3(0, 1, 0);
const ZERO_M = new THREE.Matrix4().makeScale(0, 0, 0);
const _m = new THREE.Matrix4(), _m2 = new THREE.Matrix4(), _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _v = new THREE.Vector3(), _s = new THREE.Vector3();
const nowS = () => performance.now() / 1000;
const rnd = (a = 1) => (Math.random() - 0.5) * 2 * a;
function mulberry32(a) {
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const rng = mulberry32(90028);
const pick = (arr) => arr[Math.floor(rng() * arr.length)];
const C = (hex) => new THREE.Color(hex);

// Çizim malzemeleri ana iş parçacığında; burada yalnızca adları var
const MAT = {}, UNIT = null;
const GEO = { col: null, beam: null, slab: null };
// 'colI' / 'beamI' / 'slabI': binanın içinde kalan (cepheden görünmeyen) kolon, kiriş ve döşemeler.
// Ayrı havuzda durdukları için çizim tarafı uzaktaki hasarsız binalarda bunları hiç çizmez.
const STATIC_TYPES = ['col', 'beam', 'slab', 'colI', 'beamI', 'slabI', 'brick', 'stucco', 'metal', 'glass', 'deco', 'roof'];
if(BLOCK)STATIC_TYPES.push('marquee','roomI');
if(LAB)STATIC_TYPES.push(...labTypes,...cladding);
const concreteColor = () => C(0xb3aea5).offsetHSL(0, 0, rnd(0.04));
const slabColor = () => C(0xc4beb2).offsetHSL(0, 0, rnd(0.03));
const DUST = new THREE.Color(0xbdb5a6), SPARK = new THREE.Color(0xffa040), GLASSC = new THREE.Color(0xdff0ff), FIRE = new THREE.Color(0xff6a1a), SMOKE = new THREE.Color(0x3a3634);

// =====================================================================
// Fizik dünyası + arazi
// =====================================================================
// Gerçek Hollywood haritası (OpenStreetMap verisinden üretilmiş city.json)
const CITY = LAB?laboratory():ISTIKLAL?istiklal(TAKSIM):TRAINING?trainingMap():BLOCK?neighborhood():expandCity(MAP,await (await fetch(resource(mapFile(MAP)))).json());
const zone=TRAINING?rangeZone:BLOCK?CITY.bounds:zones[MAP];
const TERR = makeTerrain(CITY);
const approaches = bridgeApproaches(CITY);
const terrainH = TERR.terrainH;
const CB = CITY.bounds;
// Laboratuvar gövdeleri, serbest düşüş ve enkaz uçuşuyla aynı ivmeyi kullanır.
const world = new RAPIER.World({ x: 0, y: LAB ? -9.81 : -22, z: 0 });
world.timestep = 1 / 60;

let groundHandle = -1;
if(LAB){
  groundHandle=world.createCollider(RAPIER.ColliderDesc.cuboid(52,.25,52).setTranslation(0,-.25,0).setFriction(1)).handle;
}else if(ISTIKLAL){
  groundHandle=world.createCollider(RAPIER.ColliderDesc.cuboid(208,.25,575).setTranslation(0,-.25,-430).setFriction(1)).handle;
}else if(BLOCK){
  const {vertices,indices}=districtFloor();
  const floor=RAPIER.ColliderDesc.trimesh(vertices,indices,RAPIER.TriMeshFlags.FIX_INTERNAL_EDGES);
  groundHandle=world.createCollider(floor.setFriction(1)).handle;
}else{
  const HN=TRAINING?2:288, HSIZE=TRAINING?200:fieldSize;
  const heights = new Float32Array((HN + 1) * (HN + 1));
  for (let col = 0; col <= HN; col++) for (let row = 0; row <= HN; row++)
    heights[col * (HN + 1) + row] = terrainH(-HSIZE / 2 + (col * HSIZE) / HN, -HSIZE / 2 + (row * HSIZE) / HN);
  groundHandle = world.createCollider(RAPIER.ColliderDesc.heightfield(HN, HN, heights, { x: HSIZE, y: 1, z: HSIZE }).setFriction(1)).handle;
}

const colRef = new Map();
const pieces = new Map();
const chunks = new Set();
const buildings = [];
const dirtyB = new Set();
let spawnBudget = 0, spallBudget = 12;
function spall(p,v,type){
  if(spallBudget<=0||TRAINING||!BLOCK&&player.pos.distanceToSquared(p)>88**2)return false;
  spallBudget--;
  out.fx.push(['spall',p.x,p.y,p.z,v.x,v.y,v.z,type]);
  return true;
}
const SPAWN_PER_FRAME=BLOCK?30:90;

// =====================================================================
// Dinamik parçalar
// =====================================================================
const KINDS = {
  col:      { geo: GEO.col, mat: MAT.concrete, half: [COLW / 2, CLEAR / 2, COLW / 2], big: true, hp: 120, life: 45, cap: 400, split: 'colPart', offs: [[0, -CLEAR / 3, 0], [0, 0, 0], [0, CLEAR / 3, 0]] },
  beam:     { geo: GEO.beam, mat: MAT.concrete, half: [PW / 2, BEAMH / 2, BEAMW / 2], big: true, hp: 100, life: 45, cap: 400, split: 'beamHalf', offs: [[-PW / 4, 0, 0], [PW / 4, 0, 0]] },
  slab:     { geo: GEO.slab, mat: MAT.concrete, half: [(S - BEAMW) / 2, SLABT / 2, (S - BEAMW) / 2], big: true, hp: 80, life: 45, cap: 300, split: 'slabQ', offs: [[-0.9, 0, -0.9], [0.9, 0, -0.9], [-0.9, 0, 0.9], [0.9, 0, 0.9]] },
  colPart:  { geo: new THREE.BoxGeometry(COLW, CLEAR / 3, COLW), mat: MAT.concrete, half: [COLW / 2, CLEAR / 6, COLW / 2], big: true, hp: 60, life: 35, cap: 700, split: 'rubble', offs: [[0, -0.3, 0], [0, 0.05, 0.1], [0.1, 0.3, 0]] },
  beamHalf: { geo: new THREE.BoxGeometry(PW / 2, BEAMH, BEAMW), mat: MAT.concrete, half: [PW / 4, BEAMH / 2, BEAMW / 2], big: true, hp: 50, life: 35, cap: 600, split: 'rubble', offs: [[-0.45, 0, 0], [0.45, 0, 0]] },
  slabQ:    { geo: new THREE.BoxGeometry((S - BEAMW) / 2, SLABT, (S - BEAMW) / 2), mat: MAT.concrete, half: [(S - BEAMW) / 4, SLABT / 2, (S - BEAMW) / 4], big: true, hp: 40, life: 35, cap: 600, split: 'rubble', offs: [[-0.4, 0, -0.4], [0.4, 0, 0.4]] },
  rubble:   { geo: new THREE.IcosahedronGeometry(0.3, 0), mat: MAT.rubble, half: [0.21, 0.21, 0.21], big: false, hp: 12, life: 9, cap: 2500 },
  rebar:    { geo: new THREE.CylinderGeometry(0.035, 0.035, 1.8, 5), mat: MAT.steel, half: [0.04, 0.9, 0.04], big: false, hp: Infinity, life: 12, cap: 300 },
  brick:    { geo: UNIT, mat: MAT.brick, unit: true, big: false, hp: 15, life: 12, cap: 2500 },
  stucco:   { geo: UNIT, mat: MAT.stucco, unit: true, big: false, hp: 15, life: 12, cap: 2500 },
  metal:    { geo: UNIT, mat: MAT.metal, unit: true, big: false, hp: 15, life: 12, cap: 1500 },
};

if(LAB)for(const name of Object.keys(furnishings)){
  KINDS[name]={unit:true,big:false,hp:28,life:65,cap:18};
}
if(LAB)for(const shape of fractureCells){
  KINDS[shape.name]={unit:true,big:false,hp:16,life:24,cap:28,shape};
}
class DynPool {
  constructor(K) {
    this.K = K;
    this.mesh = new DataMesh(K.cap, { role: 'pool', kind: K.name });
    this.mesh.count = 0;
    this.used = new Uint8Array(K.cap);
    this.free = [];
    for (let i = K.cap - 1; i >= 0; i--) this.free.push(i);
    this.fifo = []; this.head = 0; this.high = -1; this.dirty = false; this.colorDirty = false;
  }
  alloc() {
    if (this.fifo.length > this.K.cap * 2) {
      this.fifo = this.fifo.filter(p => p.alive);
      this.head = 0;
    }
    if (!this.free.length) {
      while (this.head < this.fifo.length) { const p = this.fifo[this.head++]; if (p.alive) { removePiece(p); break; } }
      if (this.head > 2000) { this.fifo = this.fifo.slice(this.head); this.head = 0; }
    }
    if (!this.free.length) return -1;
    const s = this.free.pop();
    this.used[s] = 1;
    if (s > this.high) this.high = s;
    return s;
  }
}
for (const [name, K] of Object.entries(KINDS)) { K.name = name; K.pool = new DynPool(K); }

const physicalLimit=BLOCK?156:420;
let maxFreePieces=physicalLimit;
function spawnPiece(kind, pos, quat, vel, color, force = false, size = null, cutShape = null) {
  // Büyük parçalar için son 12 yuvayı ayır. Eşzamanlı darbeler de bütçeyi aşamaz.
  if(spawnBudget<=0)return null;
  const limit=maxFreePieces-(force?0:12);
  if(LAB&&pieces.size===limit){
    // Uzun süre dinlenmiş parçalar bütçeyi kilitlemesin.
    for(const old of pieces.values())if(old.body.isSleeping()&&old!==held?.piece&&nowS()-old.born>6){
      removePiece(old);break;
    }
  }
  if (pieces.size>=limit) return null;
  spawnBudget--;
  if(kind==='roomI')kind='metal';
  const K = KINDS[kind];
  const slot = K.pool.alloc();
  if (slot < 0) return null;
  const sc = new THREE.Vector3();
  let half;
  if (K.unit) { sc.copy(size); half = [size.x / 2, size.y / 2, size.z / 2]; }
  else {
    if(LAB&&size)sc.copy(size);
    else if(LAB&&(kind==='col'||kind==='colPart'))sc.copy(colScale);
    else if(LAB&&(kind==='beam'||kind==='beamHalf'))sc.copy(beamScale);
    else sc.setScalar(kind==='rubble' ? .6+Math.random()*.8 : 1);
    half=[K.half[0]*sc.x,K.half[1]*sc.y,K.half[2]*sc.z];
  }
  const body = world.createRigidBody(
    RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(pos.x, pos.y, pos.z)
      .setRotation({ x: quat.x, y: quat.y, z: quat.z, w: quat.w })
      .setLinvel(vel.x, vel.y, vel.z)
      .setAngvel({ x: rnd(3), y: rnd(3), z: rnd(3) })
      .setLinearDamping(0.05).setAngularDamping(K.big ? 0.3 : 0.6).setCanSleep(true)
  );
  const [rho,friction,bounce]=debrisMaterial(K.shape?'brick':kind);
  const thin=Math.min(...half);
  // Yüksek hızda bir zaman adımında ince yüzeyi aşan beton ve sac.
  if(vel.lengthSq()>(90*thin)**2)body.setSoftCcdPrediction(Math.min(.42,thin*2));
  const shell=cutShape?RAPIER.ColliderDesc.convexHull(cutShape.xyz):K.shape&&RAPIER.ColliderDesc.convexHull(fractureHull(K.shape,size));
  const col = world.createCollider(
    (shell||RAPIER.ColliderDesc.cuboid(...half)).setDensity(furnishings[kind]?furnishings[kind]/(8*half[0]*half[1]*half[2]):rho).setFriction(friction).setRestitution(bounce)
      .setCollisionGroups((K.big||cutShape) ? GR_BIG : GR_DEBRIS),
    body
  );
  const area=4*Math.max(half[0]*half[1],half[1]*half[2],half[0]*half[2]);
  const p = { kind, K, body, col, slot, area, thin, hp: K.hp, alive: true, dirty: true, born: nowS(), sc };
  if(BLOCK&&K.big){
    p.hx=half[0];p.hy=half[1];p.hz=half[2];p.lastY=pos.y;
    p.mass=8*p.hx*p.hy*p.hz*rho;
  }
  pieces.set(body.handle, p);
  colRef.set(col.handle, { piece: p });
  K.pool.mesh.setColorAt(slot, color || concreteColor());
  K.pool.colorDirty = true;
  K.pool.fifo.push(p);
  return p;
}
function removePiece(p) {
  if (!p.alive) return;
  if(LAB&&held?.piece===p)held=null;
  if(p.pin)unpin(p);
  if(p.cutId)out.fx.push(['section',p.cutId]);
  p.alive = false;
  pieces.delete(p.body.handle);
  colRef.delete(p.col.handle);
  world.removeRigidBody(p.body);
  p.K.pool.mesh.setMatrixAt(p.slot, ZERO_M);
  const pool = p.K.pool;
  pool.free.push(p.slot);
  pool.used[p.slot] = 0;
  while (pool.high >= 0 && !pool.used[pool.high]) pool.high--;
  p.K.pool.dirty = true;
}
function pushBody(body, dir, dv) {
  const m = body.mass();
  body.applyImpulse({ x: dir.x * dv * m, y: dir.y * dv * m, z: dir.z * dv * m }, true);
}
function hitPiece(p, amount, kind, dir, speed) {
  if (!p.alive) return;
  p.hp -= amount;
  const t = p.body.translation();
  const pos = new THREE.Vector3(t.x, t.y, t.z);
  if (p.hp <= 0) {
    if (p.K.split) {
      const r = p.body.rotation(), lv = p.body.linvel();
      const q = new THREE.Quaternion(r.x, r.y, r.z, r.w);
      removePiece(p);
      for (const o of p.K.offs) {
        const v = new THREE.Vector3(lv.x, lv.y, lv.z);
        if (dir) v.addScaledVector(dir, speed * (0.4 + Math.random() * 0.4));
        spawnPiece(p.K.split, new THREE.Vector3(...o).multiply(p.sc).applyQuaternion(q).add(pos), q, v.add(new THREE.Vector3(rnd(2), Math.random() * 2, rnd(2))), null, true);
      }
      spawnParticles(pos, 10, DUST, 4, 1.4, 2);
      return;
    }
    if (kind === 'heat') { spawnParticles(pos, 5, SPARK, 6, 0.5, 14); removePiece(p); return; }
  }
  if (dir && speed) pushBody(p.body, dir, speed);
}

// =====================================================================
// Detaylı binaların ortak model havuzları: her bina inşa edilince havuzdan aralık kiralar,
// sökülünce geri verir. Bina sayısı ne olursa olsun çizim çağrısı sabit kalır.
// =====================================================================
const POOL_CAP = { col: 70000, beam: 110000, slab: 55000, brick: 80000, stucco: 150000, metal: 60000, glass: 50000, deco: 20000 };
class RangeAlloc {
  constructor(n) { this.cap = n; this.free = [[0, n]]; this.used = 0; }
  // en yüksek dolu yuvanın sonu: sondaki boşluk çizilmez (boşalan gökdelen yuvaları çizimden düşer)
  get high() { const l = this.free[this.free.length - 1]; return l && l[0] + l[1] === this.cap ? l[0] : this.cap; }
  alloc(n) {
    for (let i = 0; i < this.free.length; i++) {
      const [s, len] = this.free[i];
      if (len < n) continue;
      if (len === n) this.free.splice(i, 1); else this.free[i] = [s + n, len - n];
      this.used += n;
      return s;
    }
    return -1;
  }
  merge() {
    this.free.sort((a, b) => a[0] - b[0]);
    const m = [];
    for (const r of this.free) { const l = m[m.length - 1]; if (l && l[0] + l[1] === r[0]) l[1] += r[1]; else m.push([...r]); }
    this.free = m;
  }
  release(s, n) { this.free.push([s, n]); this.used -= n; this.merge(); }
  grow(cap) { this.free.push([this.cap, cap - this.cap]); this.cap = cap; this.merge(); }
}
// Detaylı binalar 120 m'lik hücrelere ayrılır; her hücrenin kendi havuzu (ayrı çizim nesnesi) olur.
// Böylece ana iş parçacığı görüş alanı / gölge dışındaki hücreleri hiç çizmez. Havuzlar gerektikçe büyür.
const CELL = 120;
const cells = new Map();
// Çizici, aynı hücredeki farklı yapıları ayrı uzaklıklarda sadeleştirir.
// Yalnızca ilk yerleşimde ve sıkıştırma sırasında yeni aralıklar gönderilir.
const layoutChanges = new Set();
function takeLayouts(){
  const changes = [];
  for(const b of layoutChanges) if(b.built) changes.push([b.id,b.start,b.count]);
  layoutChanges.clear();
  return changes;
}
const newMeshes = [], deadMeshes = [];
function cellOf(B) {
  if (B.cell) return B.cell;
  if (B.spec.bridge) {   // köprünün kendi hücresi (tüm uzunluğu kapsayan sınır küresi)
    const c = { key: 'kopru', cx: B.cx, cz: B.cz, sm: {}, nb: 0, maxY: B.maxY, blds: [B],
      rad: Math.hypot(B.maxX - B.minX, B.maxZ - B.minZ) / 2 };
    cells.set(c.key, c);
    return (B.cell = c);
  }
  const ix = Math.floor(B.cx / CELL), iz = Math.floor(B.cz / CELL), key = ix + ',' + iz;
  let c = cells.get(key);
  if (!c) { c = { key, cx: (ix + 0.5) * CELL, cz: (iz + 0.5) * CELL, sm: {}, nb: 0, maxY: 20, blds: [] }; cells.set(key, c); }
  c.maxY = Math.max(c.maxY, B.maxY);
  c.blds.push(B);
  return (B.cell = c);
}
function cellInfo(c, t) {
  const r = c.rad ? Math.hypot(c.rad, c.maxY / 2 + 20) : Math.hypot(CELL * 0.71 + 45, c.maxY / 2 + 30);
  return { role: 'static', type: t, cell: c.key, bs: [c.cx, c.maxY / 2, c.cz, r] };
}
function disposeMesh(mesh) { allMeshes[mesh.id] = null; deadMeshes.push(mesh.id); mesh.dm.clear(); mesh.dc.clear(); mesh.kr.length = 0; }
function cellPool(c, t, need) {
  let sm = c.sm[t];
  if (!sm) {
    const cap = Math.max(256, Math.ceil(need * (need > 3000 ? 1.3 : 2)));
    sm = c.sm[t] = { mesh: new DataMesh(cap, cellInfo(c, t)), alloc: new RangeAlloc(cap), cap };
    newMeshes.push(sm.mesh);
  }
  let s0 = sm.alloc.alloc(need);
  if (s0 < 0) { // büyüt: yeni (2 kat) model oluştur, eskisini kopyala; yuva numaraları aynı kalır
    const cap = Math.max(sm.cap * 2, sm.alloc.high + need + 512);
    const nm = new DataMesh(cap, cellInfo(c, t));
    nm.m.set(sm.mesh.m); nm.c.set(sm.mesh.c);
    if (sm.mesh.k) { nm.k = new Float32Array(cap); nm.k.set(sm.mesh.k); }
    disposeMesh(sm.mesh);
    sm.alloc.grow(cap);
    sm.mesh = nm; sm.cap = cap;
    newMeshes.push(nm);
    s0 = sm.alloc.alloc(need);
  }
  return s0;
}
function releaseCell(c) {
  if (c.nb > 0) return;
  for (const t in c.sm) disposeMesh(c.sm[t].mesh);
  c.sm = {};
}
// Havuz sıkıştırma: sökülen binalardan kalan boşluklar çizimde boşuna işlenir (özellikle gökdelenlerde).
// Boşluk büyüdüğünde hücrenin kurulu binaları baştan sıraya dizilir ve havuz küçültülür.
const gcCells = new Set();
function compactCell(c) {
  const todo = [];
  for (const t in c.sm) { const a = c.sm[t].alloc, waste = a.high - a.used; if (waste > 2500 && waste > a.high * 0.35) todo.push(t); }
  if (!todo.length) return false;
  const built = c.blds.filter((B) => B.built);
  const delta = new Map();
  for (const t of todo) {
    const sm = c.sm[t];
    const list = built.filter((B) => B.count[t] > 0).sort((a, b) => a.start[t] - b.start[t]);
    let used = 0;
    for (const B of list) used += B.count[t];
    const cap = Math.max(512, Math.ceil(used * 1.25) + 256);
    const nm = new DataMesh(cap, cellInfo(c, t));
    if (sm.mesh.k) nm.k = new Float32Array(cap);
    let pos = 0;
    for (const B of list) {
      const s0 = B.start[t], n = B.count[t];
      nm.m.set(sm.mesh.m.subarray(s0 * 16, (s0 + n) * 16), pos * 16);
      if (nm.k) nm.k.set(sm.mesh.k.subarray(s0, s0 + n), pos);
      nm.c.set(sm.mesh.c.subarray(s0 * 3, (s0 + n) * 3), pos * 3);
      if (pos !== s0) { let d = delta.get(B); if (!d) delta.set(B, (d = {})); d[t] = pos - s0; }
      B.start[t] = pos; pos += n; layoutChanges.add(B);
    }
    disposeMesh(sm.mesh);
    const alloc = new RangeAlloc(cap);
    if (pos) alloc.alloc(pos);
    c.sm[t] = { mesh: nm, alloc, cap };
    newMeshes.push(nm);
  }
  // taşınan binaların elemanlarındaki yuva numaralarını kaydır
  for (const [B, d] of delta) for (const e of B.elems) {
    if (e.type === 'panel') { for (const it of e.items) if (d[it.m]) it.slot += d[it.m]; if (d.glass && e.glass) e.glass.slot += d.glass; }
    else if (d[e.pk]) e.slot += d[e.pk];
    for (const dc of e.decos) if (d[dc.m]) dc.slot += d[dc.m];
  }
  return true;
}
let gcT = 0;
function compactTick() {
  if (++gcT % 12 || !gcCells.size) return;
  for (const c of gcCells) {      // karede en fazla bir hücre
    gcCells.delete(c);
    if (c.nb > 0 && compactCell(c)) break;
  }
}
const smeshOf = (B) => B.cell.sm;
const _stM = new THREE.Matrix4();
function addInst(B, type, pos, quat, scale, color) {
  const st = B._stage[type];
  if (!st.m || st.n * 16 >= st.m.length) {
    const cap = st.m ? (st.m.length / 16) * 2 : 64;
    const m = new Float32Array(cap * 16), c = new Float32Array(cap * 3);
    if (st.m) { m.set(st.m); c.set(st.c); }
    st.m = m; st.c = c;
  }
  _stM.compose(pos, quat, scale || ONE).toArray(st.m, st.n * 16);
  color.toArray(st.c, st.n * 3);
  return st.n++;
}
function markDirty() {}
function hideStatic(B, type, slot) { B.cell.sm[type].mesh.setMatrixAt(slot, ZERO_M); }
function flushStatic() { dirtyB.clear(); }
const builtChanged = [];

// =====================================================================
// Cephe stilleri: hücre ızgarası + pencere boşluğu (cam)
// =====================================================================
const STYLE = {
  labDoor: {m:'stucco',cols:4,rows:[.04,.82,.14],win:(c,r)=>r===1&&(c===1||c===2),gap:[1,1]},
  labWall: {m:'stucco',cols:4,rows:[.24,.56,.2],win:(c,r)=>r===1&&(c===1||c===2),gap:[1,1]},
  labShop: {m:'stucco',cols:4,rows:[.08,.8,.12],win:(c,r)=>r===1,gap:[1,1]},
  brick:   { m: 'brick', cols: 4, rows: [0.25, 0.25, 0.25, 0.25], win: (c, r) => (c === 1 || c === 2) && (r === 1 || r === 2), gap: [0.97, 0.95] },
  stucco:  { m: 'stucco', cols: 3, rows: [0.32, 0.43, 0.25], win: (c, r) => c === 1 && r === 1, gap: [0.996, 0.996] },
  stuccoW: { m: 'stucco', cols: 4, rows: [0.3, 0.46, 0.24], win: (c, r) => (c === 1 || c === 2) && r === 1, gap: [0.996, 0.996] },
  deco:    { m: 'stucco', cols: 5, rows: [0.3, 0.48, 0.22], win: (c, r) => (c === 1 || c === 3) && r === 1, gap: [0.996, 0.996], fins: true },
  curtain: { m: 'metal', cols: 2, rows: [0.22, 0.78], win: (c, r) => r === 1, gap: [0.995, 0.98], mullion: true },
  store:   { m: 'stucco', cols: 3, rows: [0.14, 0.62, 0.24], win: (c, r) => r === 1, gap: [0.996, 0.996], awning: true, sign: true },
  lobby:   { m: 'metal', cols: 2, rows: [0.08, 0.92], win: (c, r) => r === 1, gap: [0.995, 0.995], mullion: true },
  parapet: { m: 'stucco', cols: 2, rows: [1], win: () => false, gap: [0.996, 0.996], cornice: true },
  // İstanbul apartmanları: denizlikli pencereler, sütun sütun balkonlar
  istA: { m: 'stucco', cols: 3, rows: [0.3, 0.5, 0.2], win: (c, r) => c === 1 && r === 1, gap: [0.996, 0.996], sill: true, balcony: true },
  istB: { m: 'stucco', cols: 5, rows: [0.28, 0.52, 0.2], win: (c, r) => (c === 1 || c === 3) && r === 1, gap: [0.996, 0.996], sill: true, balcony: true },
  istC: { m: 'brick', cols: 3, rows: [0.3, 0.5, 0.2], win: (c, r) => c === 1 && r === 1, gap: [0.97, 0.95], sill: true, balcony: true },
  // simgesel yapılar
  capitol: { m: 'stucco', cols: 2, rows: [0.3, 0.7], win: (c, r) => r === 1, gap: [0.996, 0.996], louver: true, vfin: true },
  capitolLobby: { m: 'metal', cols: 2, rows: [0.1, 0.9], win: (c, r) => r === 1, gap: [0.995, 0.995], mullion: true, louver: true },
  chinese: { m: 'stucco', cols: 2, rows: [0.5, 0.5], win: () => false, gap: [0.996, 0.996], fins: true },
  arcade: { m: 'stucco', cols: 3, rows: [0.62, 0.38], win: (c, r) => c === 1 && r === 0, gap: [0.996, 0.996], fins: true, cornice: true },
};

// =====================================================================
// Bina üretimi (kolon-kiriş iskeleti + cephe panelleri, kademeli kat planı)
// =====================================================================
// Yalnızca yakındaki katlar için fizik kümesi açılır. Eksenlere paralel
// statik elemanların sabit yönleri ortak, hareketli dönüşümler kopya kullanır.
const NO_COLLIDERS = new Set();
function makeElem(B, type, pos, quat, half, story) {
  const e = { id: B.elems.length, B, type, pk: type, pos: pos.clone(), quat: quat === IDQ || quat === Y90 ? quat : quat.clone(), half, story, hp: HP[type] || 0,
              state: 'static', nbrs: [], colliders: NO_COLLIDERS, chunk: null, slot: -1, decos: [] };
  B.elems.push(e);
  return e;
}
function link(a, b) { if (a && b) { a.nbrs.push(b); b.nbrs.push(a); } }
// eleman "sağlam" durumundan çıkıyor: kat sayacını düş (çağıran durumu hemen ardından değiştirir)
function unStatic(e) {
  if(LAB||e.cut)discharge(e);
  if(e.cracked)crackTrace(e,0);
  if(e.state!=='static')return;
  const B=e.B;
  B.nStatic[Math.min(e.story,B.nStatic.length-1)]--;
  if(curActor!=='remote')addScore(e.type==='panel'?4:10);
}
// Puan + kombo: yıkım sürdükçe çarpan büyür (x10'a kadar), 3 sn ara verilince sıfırlanır
const score = { pts: 0, combo: 1, heat: 0, t: 0 };
function addScore(n) {
  if (game.state !== 'play' && game.state !== 'free') return;
  score.heat += n; score.t = 3;
  score.combo = 1 + Math.min(9, Math.floor(score.heat / 500));
  score.pts += n * score.combo;
}

// Bina kaydı: hafif (taban, kat, renk). Detaylı yapı yalnızca yakındayken kurulur.
function makeBuildingRecord(spec) {
  const { x0, z0, ny, nx, nz } = spec;
  const B = { id: buildings.length, spec, elems: [], start: {}, count: {}, dirtyMesh: {}, supportDirty: false, active: false, touched: false,
              built: false, pinned: false, cx: x0 + (nx * S) / 2, cz: z0 + (nz * S) / 2, rad: (Math.hypot(nx, nz) * S) / 2, colors: spec.colors,
              minX: x0 - 1, maxX: x0 + nx * S + 1, minZ: z0 - 1, maxZ: z0 + nz * S + 1, maxY: ny * H + 1.5, byStory: [] };
  if(spec.lab){B.minX-=.75;B.maxX+=.75;B.minZ-=.75;B.maxZ+=.75;}
  if (spec.roof) {
    B.hip = hipCollider(spec, S, H);
    B.maxY = B.hip.top;
  }
  buildings.push(B);
  return B;
}
// Kolon-kiriş iskeleti + cephe: havuzdan aralık kiralar.
// Üreteç olarak yazıldı: her katta bir ara verir, böylece büyük gökdelenler birkaç kareye yayılarak kurulur
// (tek karede 35-60 ms'lik takılma olmaz). constructBuilding() hemen bitirir, constructStep() süre dolunca bırakır.
function constructBuilding(B) {
  if (B.built) return true;
  const g = B._gen || (B._gen = constructGen(B));
  let r;
  do { r = g.next(); } while (!r.done);
  B._gen = null;
  return true;
}
function constructStep(B, until) {
  if (B.built) return true;
  const g = B._gen || (B._gen = constructGen(B));
  let r;
  do { r = g.next(); } while (!r.done && performance.now() < until);
  if (r.done) B._gen = null;
  return r.done;
}
function abortBuild(B) { B._gen = null; B._stage = null; B.hipRoot = null; B.elems = []; }
function* constructGen(B) {
  const spec = B.spec;
  // Karşılaştırılan iki deneyde aynı çatı donanımı aynı yerde başlar.
  const roofRandom=spec.lab?mulberry32(183):rng;
  const roofOffset=spec.lab?()=>1.6*roofRandom()-.8:rnd;
  const { x0, z0, ny, foot, nx, nz } = spec;
  B._stage = Object.fromEntries(STATIC_TYPES.map((t) => [t, { n: 0, m: null, c: null }]));
  B.elems = [];
  const K = (a, b, c) => (a === 'o' ? -1 : a === 'i' ? -2 : a) * 1048576 + b * 1024 + c;
  const floors=BLOCK?new Map():null;
  const gallery=ISTIKLAL&&CITY.buildings[B.id].plot===672?Math.floor(nz/2):-1;
  const attach=(e,m,p,q,size,tint)=>e.decos.push({m,slot:addInst(B,m,p,q,size,tint)});
  // Büyük mobilya tek bir kırılabilir kutu. Raf ve kulp gibi küçük parçalar
  // aynı bağlantıya aittir ve ayrı çarpışma sorgusu gerektirmez.
  const fixture=(support,level,p,q,size,tint,m='roomI')=>{
    const half=size.clone().multiplyScalar(.5);
    const e=makeElem(B,'panel',p,q,half,level);
    e.st={cols:1,rows:[1]};e.fixture=support;e.refined=false;
    e.items=[{m,mass:furnishings[m],r:0,c:0,pos:p,size,hc:half,color:tint,alive:true,col:null,
      slot:addInst(B,m,p,q,size,tint)}];
    link(e,support);
    return e;
  };
  const cols = new Map(), bx = new Map(), bz = new Map();
  const colHalf = new THREE.Vector3(COLW / 2, shaft / 2, COLW / 2);
  const beamHalf = new THREE.Vector3(spanLength / 2, BEAMH / 2, BEAMW / 2);
  const slabHalf = new THREE.Vector3((S - BEAMW) / 2, SLABT / 2, (S - BEAMW) / 2);

  if (!spec.round && !spec.bridge) {
  for (let j = 0; j < ny; j++) {
    const [i0, i1, k0, k1] = foot[j];
    for (let i = i0; i <= i1; i++) for (let k = k0; k <= k1; k++) {
      const pos = new THREE.Vector3(x0 + i * S, j * H + shaft / 2, z0 + k * S);
      const e = makeElem(B, 'col', pos, IDQ, colHalf, j);
      if (i > i0 && i < i1 && k > k0 && k < k1) e.pk = 'colI';      // cephede olmayan kolon
      e.slot = addInst(B, e.pk, pos, IDQ, colScale, concreteColor());
      cols.set(K(i, k, j), e);
      link(e, cols.get(K(i, k, j - 1)));
    }
    yield;
  }
  const beamAt = (map, key, pos, quat, L, n1, n2, inner) => {
    const e = makeElem(B, 'beam', pos, quat, beamHalf, L - 1);
    if (inner) e.pk = 'beamI';
    if(LAB)e.clearSpan=PW;
    e.slot = addInst(B, e.pk, pos, quat, beamScale, concreteColor());
    map.set(key, e);
    for (const [a, b] of [n1, n2]) { link(e, cols.get(K(a, b, L - 1))); link(e, cols.get(K(a, b, L))); }
  };
  for (let L = 1; L <= ny; L++) {
    const [i0, i1, k0, k1] = foot[L - 1];
    const y = L * H - BEAMH / 2;
    for (let i = i0; i < i1; i++) for (let k = k0; k <= k1; k++) beamAt(bx, K(i, k, L), new THREE.Vector3(x0 + (i + 0.5) * S, y, z0 + k * S), IDQ, L, [i, k], [i + 1, k], k > k0 && k < k1);
    for (let i = i0; i <= i1; i++) for (let k = k0; k < k1; k++){
      if(L===1&&k===gallery&&i>i0&&i<i1)continue;
      beamAt(bz, K(i, k, L), new THREE.Vector3(x0 + i * S, y, z0 + (k + 0.5) * S), Y90, L, [i, k], [i, k + 1], i > i0 && i < i1);
    }
    for (let i = i0; i < i1; i++) for (let k = k0; k < k1; k++) {
      if(L===1&&k===gallery)continue;
      const pos = new THREE.Vector3(x0 + (i + 0.5) * S, L * H - SLABT / 2, z0 + (k + 0.5) * S);
      if(BLOCK&&!ISTIKLAL&&B.id===7&&Math.abs(pos.x+46)<=2&&Math.abs(pos.z-46)<=2)continue;
      const e = makeElem(B, 'slab', pos, IDQ, slabHalf, L - 1);
      const isRoof = L === ny || !(i >= foot[L][0] && i < foot[L][1] && k >= foot[L][2] && k < foot[L][3]);
      if (!isRoof) e.pk = 'slabI';                                  // çatı / teras olmayan döşeme dışarıdan görünmez
      if(BLOCK)floors.set((L-1)*100+i*10+k,e);
      if(BLOCK&&!isRoof&&(LAB?i===2&&k===1:stairSlot(B.id,i,k))){
        staircase(e,pos.x,pos.z,L-1,attach);
        e.slot=addInst(B,e.pk,e.pos,e.quat,new THREE.Vector3(e.half.x/slabHalf.x,e.half.y/slabHalf.y,e.half.z/slabHalf.z),slabColor());
      }else e.slot = addInst(B, e.pk, pos, IDQ, null, slabColor());
      for (const b of [bx.get(K(i, k, L)), bx.get(K(i, k + 1, L)), bz.get(K(i, k, L)), bz.get(K(i + 1, k, L))]) link(e, b);
      if (isRoof && !spec.roof && roofRandom() < spec.roofGear) { // çatı ekipmanı
        const s = new THREE.Vector3(1.4 + roofRandom(), 0.9 + roofRandom() * 0.6, 1.1 + roofRandom() * 0.6);
        const dp = pos.clone().add(new THREE.Vector3(roofOffset(0.8), SLABT / 2 + s.y / 2, roofOffset(0.8)));
        const hash=Math.imul(i+1,73856093)^Math.imul(k+1,19349663)^Math.imul(B.id+1,83492791);
        // Döşeme ile birlikte kopan çatı donanımı. Yön ve destek yerleşimi
        // dünya üretimindeki rastgele sayı sırasını değiştirmez.
        const equip=(at,q,size,color)=>e.decos.push({m:'metal',slot:addInst(B,'metal',at,q,size,C(color))});
        const deck=L*H;
        if((hash&7)<(MAP==='hollywood'?4:MAP==='istanbul'?3:1)){
          const panel=new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1,0,0),.31);
          equip(pos.clone().setY(deck+.52),panel,new THREE.Vector3(2.72,.062,1.67),0x334c67);
          equip(pos.clone().setY(deck+.35).add(new THREE.Vector3(0,0,-.61)),IDQ,new THREE.Vector3(2.14,.69,.13),0x59626a);
        }else{
          equip(dp,IDQ,s,0x8d9196);
          if((hash&3)===2){
            equip(pos.clone().setY(deck+.16),IDQ,new THREE.Vector3(2.94,.32,.44),0x777d7f);
          }
        }
      }
    }
    yield;
  }
  }
  // Her Blender modülünün sahibi aynı akstaki camlı panel veya kapı kirişi.
  // Sahip yer değiştirirse modül de aynı blok dönüşümünü kullanır.
  const labModule=(host,name,pos,q,out,j)=>{
    const rot=out===1?q:q.clone().multiply(new THREE.Quaternion().setFromAxisAngle(UP,Math.PI));
    const base=V3(pos.x,j*H,pos.z);
    attach(host,name,base,rot,ONE,C(0xffffff));
    if(Object.hasOwn(skins,name)){
      host.skin=name;
      if(skins[name])attach(host,skins[name],base,rot,ONE,C(0xffffff));
    }
  };
  const panel = (pos, quat, out, j, styleKey, h, links, nA, nB, pw = PW) => {
    if(LAB&&j===ny){labModule(links[0],'labCap',pos,quat,out,j);return;}
    if(BLOCK&&!j){
      if(!LAB&&!ISTIKLAL&&groundOpening(B.id,pos.x,pos.z))return;
      if(entryBay(CITY.buildings[B.id],quat===Y90,pos.x,pos.z)){
        if(LAB)labModule(links[1],'labEntry',pos,quat,out,j);
        else if(ISTIKLAL&&out>0&&CITY.buildings[B.id].plot===672)passageArch(B,links[1],pos,quat,out,attach,CITY.buildings.length);
        else if(ISTIKLAL&&out<0&&CITY.buildings[B.id].plot===150)atlasDoor(links[1],pos,quat,attach);
        else doorway(B,links[1],pos,quat,out,attach);
        return;
      }
    }
    const side=quat===Y90,bay=LAB?Math.floor((side?pos.z-z0:pos.x-x0)/S):0;
    const balcony=LAB&&j>0&&(side?(bay===1||bay===2)&&j%2===1:bay%2===1);
    const st = STYLE[balcony?'labDoor':styleKey];
    const e = makeElem(B, 'panel', pos, quat, new THREE.Vector3(pw / 2, h / 2, WALLT / 2), j);
    e.st = st; e.items = []; e.glass = null; e.refined = false;
    const cw = pw / st.cols;
    const wallCol = st.m === 'brick' ? B.colors.brick : st.m === 'metal' ? B.colors.metal : B.colors.wall;
    let y = -h / 2, wmin = null, wmax = null;
    st.rows.forEach((fr, r) => {
      const rh = fr * h;
      for (let c = 0; c < st.cols; c++) {
        const lx = -pw / 2 + (c + 0.5) * cw, ly = y + rh / 2;
        if (st.win(c, r)) {
          if (!wmin) { wmin = new THREE.Vector2(Infinity, Infinity); wmax = new THREE.Vector2(-Infinity, -Infinity); }
          wmin.min(new THREE.Vector2(lx - cw / 2, y)); wmax.max(new THREE.Vector2(lx + cw / 2, y + rh));
          continue;
        }
        const ip = new THREE.Vector3(lx, ly, 0).applyQuaternion(quat).add(pos);
        const size = new THREE.Vector3(cw * st.gap[0], rh * st.gap[1], WALLT);
        let col = wallCol.clone().offsetHSL(0, rnd(0.02), rnd(st.m === 'brick' ? 0.06 : 0.015));
        if (st.sign && r === st.rows.length - 1) col = B.colors.sign.clone();
        e.items.push({ c, r, m: st.m, pos: ip, size, hc: new THREE.Vector3(cw / 2, rh / 2, WALLT / 2), color: col,
                       slot: addInst(B, st.m, ip, quat, size, col), alive: true, col: null });
      }
      y += rh;
    });
    if (wmin) {
      const gw = wmax.x - wmin.x, gh = wmax.y - wmin.y;
      const gp = new THREE.Vector3((wmin.x + wmax.x) / 2, (wmin.y + wmax.y) / 2, 0).applyQuaternion(quat).add(pos);
      const size = new THREE.Vector3(gw, gh, 0.06);
      e.glass = { pos: gp, size, slot: addInst(B, 'glass', gp, quat, size, B.colors.glass), alive: true, col: null };
      if (st.sill) {   // pencere denizliği
        const sp = new THREE.Vector3((wmin.x + wmax.x) / 2, wmin.y - 0.06, out * 0.14).applyQuaternion(quat).add(pos);
        e.decos.push({ m: 'stucco', slot: addInst(B, 'stucco', sp, quat, new THREE.Vector3(gw + 0.3, 0.12, 0.34), B.colors.trim) });
      }
      if (st.mullion) {
        const mp = new THREE.Vector3((wmin.x + wmax.x) / 2, (wmin.y + wmax.y) / 2, out * 0.06).applyQuaternion(quat).add(pos);
        e.decos.push({ m: 'metal', slot: addInst(B, 'metal', mp, quat, new THREE.Vector3(0.08, gh, 0.12), B.colors.metal) });
      }
      if(!BLOCK && st.sign && !j && (Math.floor((Math.abs(quat.y)>.5?pos.z-z0:pos.x-x0)/S)&1)===0){
        const label=new THREE.Vector3(0,h*.5-.245,out*.21).applyQuaternion(quat).add(pos);
        e.decos.push({m:'metal',slot:addInst(B,'metal',label,quat,new THREE.Vector3(pw*.97,.508,.116),B.colors.sign)});
      }
      if(LAB){
        const shop=!side&&out>0?['labCafe','labCup',null,'labCross','labRx'][bay]:'labShop';
        labModule(e,!j?shop:balcony?'labBalcony':!side&&bay===2?'labFins':'labWindow',pos,quat,out,j);
        if(j&&(j+bay)%3)labModule(e,'labDrape',pos,quat,out,j);
        if(balcony){
          // Konsol, camdan bağımsız olarak alt kirişe bağlıdır.
          const rot=out===1?quat:quat.clone().multiply(new THREE.Quaternion().setFromAxisAngle(UP,Math.PI));
          const local=(x,y,z)=>V3(x,y,z).applyQuaternion(rot).add(V3(pos.x,j*H,pos.z));
          const deck=fixture(links[0],j-1,local(0,-.11,.94),rot,V3(3.87,.207,1.414),C(0x676967));
          deck.items[0].mass=2.67;deck.deck=true;
          attach(deck,'labDeck',local(0,0,.94),rot,ONE,C(0xffffff));
          const rail=fixture(deck,j-1,local(0,.5715,1.57),rot,V3(3.85,1.143,.1),C(0xffffff),'labRail');
          rail.guard=true;
          if((j+bay+out)%3)attach(deck,'labPlant',local((j+bay)%2?1.07:-1.07,0,1.3),rot,ONE,C(0xffffff));
        }
      }else if(BLOCK){
        const axis=quat===Y90,front=CITY.buildings[B.id].front;
        const principal=out*(axis?Math.sin(front):Math.cos(front))>.9;
        const bay=Math.floor((axis?pos.z-z0:pos.x-x0)/S);
        const dark=C(0x243138),rim=C(B.id%2?0xc99862:0xe5d1aa);
        const part=(m,x,y,z,w,dy,d,color,q=quat)=>{
          const at=V3(x,y,out*z).applyQuaternion(quat).add(pos);
          e.decos.push({m,slot:addInst(B,m,at,q,V3(w,dy,d),color)});
        };
        const pera=ISTIKLAL&&principal&&CITY.buildings[B.id];
        const custom=pera&&(!j?peraShop(pera,part,bay,quat,out,CITY.buildings.length,B.id):
          pera.plot===672&&j===1&&bay===3||pera.plot===150&&j<4);
        if(!custom)facadeDetail(part,B,j,bay,principal,out,quat,gw,gh);
        const periodFront=ISTIKLAL&&principal&&peraFront(pera,part,j,bay,quat,gw,CITY.buildings.length);
        if(!j){
          // İnce doğrama, kapı kolu, lambri ve kat boyunca uzanan saçak.
          for(const s of [-1,1]){
            part('metal',s*.88,0,.11,.054,2.27,.14,dark);
            part('metal',s*1.69,0,.12,.119,2.65,.2,rim);
          }
          part('metal',0,.43,.12,pw,.062,.14,dark);
          part('metal',.74,-.36,.19,.04,.52,.061,rim);
          part('deco',0,-1.17,.17,pw,.29,.18,dark);
          part('metal',0,1.58,.31,4,.23,.73,dark);
          part('deco',0,1.68,.69,4,.042,.049,rim);
          if(bay===1&&!principal){
            part('marquee',0,1.13,.42,3.48,.52,.16,new THREE.Color().setRGB(B.id,0,0));
          }
        }else if(principal){
          part('metal',0,-1.34,.24,4,.11,.38,rim);
          if((bay===0||bay===3)&&spec.style==='mill'){
            // Yangın kaçış platformu ve kat merdiveni.
            part('metal',0,-1.29,.73,3.57,.105,1.41,dark);
            part('metal',0,-.32,1.37,3.57,.055,.06,dark);
            for(let n=-3;n<=3;n++)part('metal',n*.56,-.79,1.37,.036,.98,.036,dark);
            for(const s of [-1,1])part('metal',1.06+s*.29,.25,1.46,.045,3.2,.06,dark);
            for(let n=0;n<8;n++)part('metal',1.06,n*.4-1.16,1.46,.56,.04,.06,dark);
          }
          else if(!periodFront){
            // Daireler deterministik, kaplamalar yıkımda kendi panelleriyle ayrılır.
            const flat=(B.id*7+bay*3+j*11)%9;
            const fabric=C([0xe5d8bc,0x7e9b97,0x935954][flat%3]);
            for(const side of [-1,1])
              part('deco',side*(1.11-flat*.047),0,-.11,.42+flat*.083,gh,.06,fabric);
            if(spec.style==='bay'&&bay%2===1){
              part('metal',0,.25,.92,.068,1.77,.06,dark);
            }else if(flat<4){
              part('deco',0,-1.12,.39,1.95,.29,.47,C(0x994932));
              for(let k=-2;k<=2;k++){
                part('deco',k*.35,-.9,.43,.39,.26+.09*Math.cos(k+j),.4,C(k%2?0x456338:0x69854d));
                if(k%2)part('deco',k*.35,-.74,.57,.18,.12,.17,C(flat%2?0xcc4253:0xf4bc52));
              }
            }else if(flat<7){
              part('metal',-.98,-.95,.38,1.07,.68,.53,C(0xccc8b8));
              for(let k=-2;k<=2;k++)part('metal',-.93,k*.09-.94,.66,.71,.042,.04,dark);
            }else{
              part('metal',0,-1.27,.58,3.4,.15,1.18,rim);
              for(let k=-3;k<=3;k++)part('metal',k*.54,-.79,1.11,.039,.93,.04,dark);
              part('metal',0,-.33,1.11,3.35,.065,.061,dark);
              for(let k=0;k<3;k++)part('deco',k*.71-.77,-.62,1.16,.61,k===1?.82:.65,.04,k===1?fabric:C(0xe6dcca));
            }
          }
          if(j===ny-1&&!spec.roof&&!periodFront){
            part('deco',0,1.66,.17,4,.36,.8,dark);
            part('metal',0,1.89,.21,4,.11,1.1,rim);
            if(!ISTIKLAL&&B.id>=16&&bay===1)part('marquee',0,2.58,.63,4.8,1.23,.24,new THREE.Color().setRGB(B.id,0,0));
          }
        }
      }
      if (st.awning && (!BLOCK||out*(quat===Y90?Math.sin(CITY.buildings[B.id].front):Math.cos(CITY.buildings[B.id].front))<.9)) {
        const tilt = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), out * 0.38);
        const ap = new THREE.Vector3(0, wmax.y + 0.05, out * 0.72).applyQuaternion(quat).add(pos);
        e.decos.push({ m: 'deco', slot: addInst(B, 'deco', ap, quat.clone().multiply(tilt), new THREE.Vector3(pw * 0.96, 0.06, 1.5), B.colors.awning) });
      }
    }
    if (st.fins) for (const sx of [-1, 1]) {
      const fp = new THREE.Vector3(sx * (pw / 2 - 0.12), 0, out * 0.2).applyQuaternion(quat).add(pos);
      e.decos.push({ m: 'stucco', slot: addInst(B, 'stucco', fp, quat, new THREE.Vector3(0.22, h, 0.3), B.colors.trim) });
    }
    if (st.cornice) {
      const cp = new THREE.Vector3(0, h / 2 + 0.12, out * 0.16).applyQuaternion(quat).add(pos);
      e.decos.push({ m: 'stucco', slot: addInst(B, 'stucco', cp, quat, new THREE.Vector3(pw + COLW + 0.02, 0.24, 0.62), B.colors.trim) });
    }
    if (st.balcony && j >= 1 && j < ny && spec.balc) {   // balkon: aynı sütunda her katta (konuma göre belirlenir)
      const hv = Math.abs(Math.sin(Math.round(pos.x * 3) * 12.9898 + Math.round(pos.z * 3) * 78.233) * 43758.5453) % 1;
      if (hv < spec.balc) {
        const L = (x, y, z) => new THREE.Vector3(x, y, z).applyQuaternion(quat).add(pos), rail = C(0x2b2c2e);
        e.decos.push({ m: 'deco', slot: addInst(B, 'deco', L(0, -h / 2 + 0.05, out * 0.68), quat, new THREE.Vector3(pw * 0.94, 0.16, 1.3), B.colors.trim) });
        e.decos.push({ m: 'metal', slot: addInst(B, 'metal', L(0, -h / 2 + 0.6, out * 1.3), quat, new THREE.Vector3(pw * 0.94, 0.95, 0.05), rail) });
        for (const sx of [-1, 1]) e.decos.push({ m: 'metal', slot: addInst(B, 'metal', L(sx * pw * 0.47, -h / 2 + 0.6, out * 0.7), quat, new THREE.Vector3(0.05, 0.95, 1.25), rail) });
      }
    }
    if (st.louver) { // yatay güneşlik (plak yığını görünümü)
      const lp = new THREE.Vector3(0, h / 2 + BEAMH * 0.5, out * 0.75).applyQuaternion(quat).add(pos);
      e.decos.push({ m: 'deco', slot: addInst(B, 'deco', lp, quat, new THREE.Vector3(pw + COLW + 0.4, 0.12, 1.5), B.colors.trim) });
    }
    if (st.vfin) {
      const fp = new THREE.Vector3(-(pw + COLW) / 2, 0, out * 0.55).applyQuaternion(quat).add(pos);
      e.decos.push({ m: 'stucco', slot: addInst(B, 'stucco', fp, quat, new THREE.Vector3(0.14, h + BEAMH, 1.1), B.colors.trim) });
    }
    if (spec.tsq && j >= 1 && styleKey !== 'parapet') {
      // sütun başına tek ekran: aynı renk birkaç kat boyunca uzanır (dikey dev ekranlar)
      const hv = Math.abs(Math.sin(Math.round(pos.x * 0.6) * 12.9898 + Math.round(pos.z * 0.6) * 78.233) * 43758.5453) % 1;
      const top = 3 + Math.floor(hv * 1000) % 7;
      if (hv < 0.4 && j <= Math.min(top, ny - 1)) {
        const SC = ['#ff2d55', '#ffcc00', '#00c3ff', '#7cff3a', '#ff7a00', '#c04dff', '#ffffff', '#00e0a0', '#ff3b30', '#2d6bff'];
        const sp = new THREE.Vector3(0, 0.2, out * 0.42).applyQuaternion(quat).add(pos);
        e.decos.push({ m: 'deco', slot: addInst(B, 'deco', sp, quat, new THREE.Vector3(pw + COLW + 0.2, h + BEAMH + 0.1, 0.18), C(SC[Math.floor(hv * 31) % SC.length])) });
      }
    }
    const a=cols.get(K(...nA,j)),b=cols.get(K(...nB,j));
    link(e,a);link(e,b);
    // Y90 yerel +X yönünü dünya -Z yönüne döndürür.
    if(LAB||BLOCK&&!ISTIKLAL&&B.id===12)e.mount={left:quat===Y90?b:a,right:quat===Y90?a:b,sill:links[0],head:links[1]};
    if(e.skin){
      const [l,r]=posts(e.skin);
      labModule(out>0?e.mount.left:e.mount.right,l,pos,quat,out,j);
      labModule(out>0?e.mount.right:e.mount.left,r,pos,quat,out,j);
    }
    for (const b of links) link(e, b);
    return e;
  };
  const facadeFor = (j) => (j === 0 && spec.ground ? spec.ground : spec.facade);
  // Yuvarlak kule (Capitol Records): dış ve iç halka kolonlar, halka + radyal kirişler, dilim döşemeler
  function buildRound() {
    const { R, N } = spec.round, cx = B.cx, cz = B.cz, Ri = R * 0.5, Ni = N / 2;
    const qT = (a) => new THREE.Quaternion().setFromAxisAngle(UP, Math.PI / 2 - a);   // yerel z dışa, x teğet
    const qR = (a) => new THREE.Quaternion().setFromAxisAngle(UP, -a);                // yerel x dışa
    const at = (r, a, y) => new THREE.Vector3(cx + r * Math.cos(a), y, cz + r * Math.sin(a));
    const ang = (i, n) => (i / n) * Math.PI * 2;
    const chord = 2 * R * Math.sin(Math.PI / N), chordI = 2 * Ri * Math.sin(Math.PI / Ni);
    const rO = R * Math.cos(Math.PI / N), rI = Ri * Math.cos(Math.PI / Ni);
    const beamE = (pos, q, len, L) => {
      const e = makeElem(B, 'beam', pos, q, new THREE.Vector3(len / 2, BEAMH / 2, BEAMW / 2), L - 1);
      e.slot = addInst(B, 'beam', pos, q, new THREE.Vector3(len / PW, 1, 1), concreteColor());
      return e;
    };
    const slabE = (pos, q, w, d, L) => {
      const e = makeElem(B, 'slab', pos, q, new THREE.Vector3(w / 2, SLABT / 2, d / 2), L - 1);
      e.slot = addInst(B, 'slab', pos, q, new THREE.Vector3(w / (S - BEAMW), 1, d / (S - BEAMW)), slabColor());
      return e;
    };
    for (let j = 0; j < ny; j++) for (const [tag, n, r] of [['o', N, R], ['i', Ni, Ri]]) for (let i = 0; i < n; i++) {
      const pos = at(r, ang(i, n), j * H + CLEAR / 2);
      const e = makeElem(B, 'col', pos, IDQ, colHalf, j);
      e.slot = addInst(B, 'col', pos, IDQ, null, concreteColor());
      cols.set(K(tag, i, j), e);
      link(e, cols.get(K(tag, i, j - 1)));
    }
    const obAll = [];
    for (let L = 1; L <= ny; L++) {
      const y = L * H - BEAMH / 2, ys = L * H - SLABT / 2, ob = [], ib = [], rb = [];
      for (let i = 0; i < N; i++) {
        const a = ang(i + 0.5, N), e = beamE(at(rO, a, y), qT(a), chord - COLW, L);
        for (const ii of [i, (i + 1) % N]) { link(e, cols.get(K('o', ii, L - 1))); link(e, cols.get(K('o', ii, L))); }
        ob.push(e);
      }
      for (let i = 0; i < Ni; i++) {
        const a = ang(i + 0.5, Ni), e = beamE(at(rI, a, y), qT(a), chordI - COLW, L);
        for (const ii of [i, (i + 1) % Ni]) { link(e, cols.get(K('i', ii, L - 1))); link(e, cols.get(K('i', ii, L))); }
        ib.push(e);
      }
      for (let i = 0; i < Ni; i++) {
        const a = ang(i, Ni), e = beamE(at((R + Ri) / 2, a, y), qR(a), R - Ri - COLW, L);
        for (const c of [K('i', i, L - 1), K('i', i, L), K('o', 2 * i, L - 1), K('o', 2 * i, L)]) link(e, cols.get(c));
        rb.push(e);
      }
      for (let i = 0; i < N; i++) {
        const a = ang(i + 0.5, N), r0 = rI - 0.3, d = rO - r0;
        const e = slabE(at((r0 + rO) / 2, a, ys + (i % 2 ? 0.006 : 0)), qT(a), chord, d, L);
        for (const b of [ob[i], ib[i >> 1], rb[i >> 1], rb[((i + 1) >> 1) % Ni]]) link(e, b);
      }
      for (let i = 0; i < Ni; i++) {
        const a = ang(i + 0.5, Ni);
        const e = slabE(at(rI / 2, a, ys + 0.003 + (i % 2) * 0.004), qT(a), chordI, rI + 0.4, L);
        link(e, ib[i]);
      }
      obAll[L] = ob;
    }
    for (let j = 0; j < ny; j++) for (let i = 0; i < N; i++) {
      const a = ang(i + 0.5, N);
      panel(at(rO, a, j * H + CLEAR / 2), qT(a), 1, j, facadeFor(j), CLEAR, [obAll[j] && obAll[j][i], obAll[j + 1][i]].filter(Boolean), ['o', i], ['o', (i + 1) % N], chord - COLW);
    }
  }
  // Asma köprü (Boğaziçi): kule bacakları, ana kablolar, eğik askı halatları, tabliye ve yan açıklık ayakları.
  // Destek zinciri: zemin -> kule/ayak -> kablo -> askı -> tabliye. Askılar kesilirse tabliye parçası düşer.
  function buildBridge() {
    const G = bridgeGeom(spec.bridge), br = spec.bridge;
    const W = br.width, DY = br.deckY, TH = br.towerH;
    const qDir = qAx(UP, Math.atan2(-G.dz, G.dx)), qSide = qDir.clone().multiply(qAx(UP, Math.PI / 2));
    const steel = C(0xdcdedb), deckC = C(0xc6c9c5), asph = C(0x303235), white = C(0xf2f2ee), conc = C(0xa9a59c);
    const story = (y) => Math.max(0, Math.floor(y / H));
    const colE = (pos, q, hw, hh, hd, color) => {
      const e = makeElem(B, 'col', pos, q, new THREE.Vector3(hw, hh, hd), story(pos.y));
      e.hp = 260;
      e.slot = addInst(B, 'col', pos, q, new THREE.Vector3((hw * 2) / COLW, (hh * 2) / CLEAR, (hd * 2) / COLW), color);
      return e;
    };
    const beamE = (pos, q, hl, hh, hd, color) => {
      const e = makeElem(B, 'beam', pos, q, new THREE.Vector3(hl, hh, hd), story(pos.y));
      e.slot = addInst(B, 'beam', pos, q, new THREE.Vector3((hl * 2) / PW, (hh * 2) / BEAMH, (hd * 2) / BEAMW), color);
      return e;
    };
    const dec = (e, m, pos, q, scale, color) => e.decos.push({ m, slot: addInst(B, m, pos, q || IDQ, scale, color) });
    const between = (a, b, r, color) => {   // iki nokta arasında eğik eleman (kablo / askı)
      const d = b.clone().sub(a), len = d.length();
      return colE(a.clone().add(b).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(UP, d.normalize()), r, len / 2, r, color);
    };
    // tabliye
    const N = Math.ceil(G.L / 12), l = G.L / N, deck = [];
    for (let i = 0; i < N; i++) {
      const sm = (i + 0.5) * l, e = beamE(G.P(sm, 0, DY), qDir, l / 2, 1.6, W / 2, deckC);
      dec(e, 'deco', G.P(sm, 0, DY + 1.66), qDir, V3(l, 0.12, W - 3), asph);
      dec(e, 'metal', G.P(sm, 0, DY + 2.1), qDir, V3(l, .78, .62), conc);
      for (const o of [-1, 1]) {
        const edge = o * (W / 2 - .3);
        dec(e, 'metal', G.P(sm, edge, DY + 2.2), qDir, V3(l, 1.1, .17), steel);
        if (i % 3 === 1) {
          dec(e, 'metal', G.P(sm, edge-o, DY+6.8), qDir, V3(.21, 10.2, .21), steel);
          dec(e, 'metal', G.P(sm, edge-2.3*o, DY+11.9), qDir, V3(.2,.22,2.8), steel);
          dec(e, 'deco', G.P(sm, edge-3.8*o, DY+11.78), qDir, V3(.66,.24,1.36), white);
        }
      }
      link(e, deck[i - 1]); deck.push(e);
    }
    const deckAt = (s) => deck[Math.max(0, Math.min(N - 1, Math.floor(s / l)))];
    // kuleler (iki bacak + üç portal kirişi) ve deniz tabanına inen temel
    const tops = [];
    for (const ts of [G.t1, G.t2]) {
      const legs = [];
      for (const side of [-1, 1]) {
        const segs = [];
        for (let y = 0; y < TH; y += 6) {
          const w = 3.4 - 1.4 * (y / TH);
          const e = colE(G.P(ts, side * (W / 2 + 2), y + 3), qDir, w * 0.8, 3, w, steel);
          link(e, segs[segs.length - 1]); segs.push(e);
        }
        dec(segs[0], 'stucco', G.P(ts, side * (W / 2 + 2), -5), qDir, V3(9, 10, 10), conc);
        dec(segs[segs.length - 1], 'deco', G.P(ts, side * (W / 2 + 2), TH + 0.7), qDir, V3(1.1, 1.1, 1.1), C(0xff2a1a));   // ikaz lambası
        legs.push(segs);
      }
      for (const hy of [DY - 4.5, 112, TH - 4]) {
        const k = Math.floor(hy / 6), e = beamE(G.P(ts, 0, hy), qSide, W / 2 + 2, 2.2, 2.4, steel);
        link(e, legs[0][k]); link(e, legs[1][k]);
        if (hy < DY) { link(e, deckAt(ts)); link(e, deckAt(ts - l)); link(e, deckAt(ts + l)); }
      }
      tops.push(legs.map((g) => g[g.length - 1]));
    }
    // yan açıklık ayakları (zeminden tabliyeye)
    const pierTops = [], hangers = [];
    for (const ps of G.piers) for (const o of [-1, 1]) {
      let prev = null;
      for (let y = 0; y < DY - 1.6; y += 8) {
        const h = Math.min(8, DY - 1.6 - y), e = colE(G.P(ps, o * (W / 2 - 4), y + h / 2), qDir, 1.6, h / 2, 1.6, conc);
        link(e, prev); prev = e;
      }
      link(prev, deckAt(ps)); link(prev, deckAt(ps - l)); link(prev, deckAt(ps + l));
      dec(prev, 'stucco', G.P(ps, o * (W / 2 - 4), -5), qDir, V3(5, 10, 5), conc);
      pierTops.push({ s: ps, e: prev });
    }
    // ana kablolar: yan açıklıklarda düz, ana açıklıkta parabol
    const cy = (s) => {
      if (s < G.t1) return DY + 3 + (TH - 2 - DY - 3) * (s - G.a0) / (G.t1 - G.a0);
      if (s > G.t2) return DY + 3 + (TH - 2 - DY - 3) * (G.a1 - s) / (G.a1 - G.t2);
      const u = (s - (G.t1 + G.t2) / 2) / ((G.t2 - G.t1) / 2);
      return DY + 4 + (TH - 2 - DY - 4) * u * u;
    };
    const pts = [];
    for (let k = 0; k <= 8; k++) pts.push(G.a0 + ((G.t1 - G.a0) * k) / 8);
    for (let k = 1; k <= 56; k++) pts.push(G.t1 + ((G.t2 - G.t1) * k) / 56);
    for (let k = 1; k <= 8; k++) pts.push(G.t2 + ((G.a1 - G.t2) * k) / 8);
    [-1, 1].forEach((side, si) => {
      const o = side * (W / 2 + 2), segs = [];
      for (let k = 0; k < pts.length - 1; k++) {
        const e = between(G.P(pts[k], o, cy(pts[k])), G.P(pts[k + 1], o, cy(pts[k + 1])), 0.5, steel);
        e.s0 = pts[k]; e.s1 = pts[k + 1];
        link(e, segs[k - 1]); segs.push(e);
        for (const [ti, ts] of [[0, G.t1], [1, G.t2]]) if (Math.abs(pts[k] - ts) < 1 || Math.abs(pts[k + 1] - ts) < 1) link(e, tops[ti][si]);
      }
      link(segs[0], deckAt(G.a0)); link(segs[segs.length - 1], deckAt(G.a1));
      // eğik askı halatları (Boğaziçi Köprüsü'nün zikzak askıları)
      let n = 0;
      for (let s = G.t1 + 12; s < G.t2 - 12; s += 18, n++) {
        const st = s + (n % 2 ? 7 : -7);
        const top = G.P(st, o, cy(st) - 0.4), bot = G.P(s, o, DY + 1.7);
        if (top.y - bot.y < 2) continue;
        const e = between(bot, top, 0.14, white);
        link(e, segs.find((c) => st >= c.s0 && st <= c.s1)); link(e, deckAt(s));
        hangers.push({ s, e, side });
      }
    });
    // her tabliye parçası en yakın askılara (ana açıklık) ya da ayaklara (yan açıklık) bağlı taşınır
    deck.forEach((e, i) => {
      const sm = (i + 0.5) * l;
      if (sm > G.t1 && sm < G.t2) {
        for (const side of [-1, 1]) {
          const near = hangers.filter((h) => h.side === side).sort((a, b) => Math.abs(a.s - sm) - Math.abs(b.s - sm)).slice(0, 2);
          for (const h of near) link(e, h.e);
        }
      } else for (const pt of pierTops.slice().sort((a, b) => Math.abs(a.s - sm) - Math.abs(b.s - sm)).slice(0, 2)) link(e, pt.e);
    });
    // Viyadük kirişleri her dört dilimde iki betonarme ayağa oturur.
    // Yol üzerindeki donatı da bağlı olduğu kirişle birlikte düşer.
    for (const [side, route] of approaches.entries()) {
      const runs = [], supports = [];
      let previous = deckAt(side ? G.L : 0);
      const pts = route.map(p => new THREE.Vector3(...p));
      const dirs = pts.slice(1).map((p, i) => p.clone().sub(pts[i]).normalize());
      for (const [i, d] of dirs.entries()) {
        const top = pts[i].clone().lerp(pts[i + 1], 0.5);
        const yaw = qAx(UP, Math.atan2(-d.z, d.x));
        const q = yaw.clone().multiply(qAx(AZ, Math.asin(d.y)));
        const local = (x, y, z) => V3(x, y, z).applyQuaternion(q).add(top);
        // Virajların dış kenarında dar üçgen boşluklar kalmasın.
        const turn = Math.max(i ? d.angleTo(dirs[i - 1]) : 0, dirs[i + 1] ? d.angleTo(dirs[i + 1]) : 0);
        const l = pts[i].distanceTo(pts[i + 1]) + 0.16 + W * Math.tan(turn / 2);
        const e = beamE(local(0, -1.72, 0), q, l / 2, 1.6, W / 2, deckC);
        link(e, previous);
        previous = e;
        runs.push(e);
        dec(e, 'deco', local(0, -0.06, 0), q, V3(l, 0.12, W - 3), asph);
        dec(e, 'metal', local(0, 0.38, 0), q, V3(l, 0.78, 0.62), conc);
        for (const o of [-1, 1]) {
          const edge = o * (W / 2 - 0.3);
          dec(e, 'metal', local(0, 0.48, edge), q, V3(l, 1.1, 0.17), steel);
          if (i % 3 === 1) {
            const foot = local(0, 0, edge - o);
            dec(e, 'metal', foot.clone().add(V3(0, 5.1, 0)), yaw, V3(0.21, 10.2, 0.21), steel);
            dec(e, 'metal', foot.clone().add(V3(0, 10.2, -1.3 * o).applyQuaternion(yaw)), yaw, V3(0.2, 0.22, 2.8), steel);
            dec(e, 'deco', foot.clone().add(V3(0, 10.08, -2.8 * o).applyQuaternion(yaw)), yaw, V3(0.66, 0.24, 1.36), white);
          }
        }
        const height = top.y - 3.25;
        if (height <= 0.1) { e.abutment = true; continue; }
        if (i % 4 !== 1) continue;
        const columns = [];
        for (const o of [-1, 1]) {
          let prev;
          const count = Math.ceil(height / 8), h = height / count;
          for (let j = 0; j < count; j++) {
            const base = V3(0, (j + 0.5) * h, o * 10.5).applyQuaternion(yaw);
            base.x += top.x; base.z += top.z;
            const col = colE(base, yaw, 1.5, h / 2, 1.7, conc);
            link(prev, col);
            prev = col;
          }
          columns.push(prev);
        }
        const cap = beamE(V3(top.x, height - 0.55, top.z), yaw, 2, 0.72, 14, conc);
        for (const col of columns) link(col, cap);
        supports.push({ i, columns });
      }
      runs.forEach((e, i) => {
        if (e.abutment) return;
        let nearest = supports[0];
        for (const s of supports) if (Math.abs(i - s.i) < Math.abs(i - nearest.i)) nearest = s;
        for (const col of nearest.columns) link(e, col);
      });
    }
  }
  if (!spec.round && !spec.bridge) {
  for (let j = 0; j < ny; j++) {
    const [i0, i1, k0, k1] = foot[j];
    const y = j * H + CLEAR / 2;
    for (let i = i0; i < i1; i++) for (const [k, out] of [[k0, -1], [k1, 1]])
      panel(new THREE.Vector3(x0 + (i + 0.5) * S, y, z0 + k * S), IDQ, out, j, facadeFor(j), CLEAR, [bx.get(K(i, k, j)), bx.get(K(i, k, j + 1))], [i, k], [i + 1, k]);
    for (let k = k0; k < k1; k++) for (const [i, out] of [[i0, -1], [i1, 1]])
      panel(new THREE.Vector3(x0 + i * S, y, z0 + (k + 0.5) * S), Y90, out, j, facadeFor(j), CLEAR, [bz.get(K(i, k, j)), bz.get(K(i, k, j + 1))], [i, k], [i, k + 1]);
    yield;
  }
  if (spec.roof) { // kiremit kırma çatı: en üst kattaki orta döşemeye bağlı (o döşeme ya da bina çökerse çatı da gider)
    const { pos: c, quat, scale } = B.hip;
    let best = null, bd = Infinity;
    for (const e of B.elems) if (e.type === 'slab' && e.story === ny - 1) { const dd = e.pos.distanceToSquared(c); if (dd < bd) { bd = dd; best = e; } }
    const col = B.colors.roof || C('#b3532f');
    B.hipRoot = best;
    if (best) best.decos.push({ m: 'roof', slot: addInst(B, 'roof', c, quat, scale, col) });
  } else { // çatı korkuluğu + saçak
    const [i0, i1, k0, k1] = foot[ny - 1];
    const ph = 1.1, y = ny * H + ph / 2;
    for (let i = i0; i < i1; i++) for (const [k, out] of [[k0, -1], [k1, 1]])
      panel(new THREE.Vector3(x0 + (i + 0.5) * S, y, z0 + k * S), IDQ, out, ny, 'parapet', ph, [bx.get(K(i, k, ny))], [i, k], [i + 1, k]);
    for (let k = k0; k < k1; k++) for (const [i, out] of [[i0, -1], [i1, 1]])
      panel(new THREE.Vector3(x0 + i * S, y, z0 + (k + 0.5) * S), Y90, out, ny, 'parapet', ph, [bz.get(K(i, k, ny))], [i, k], [i, k + 1]);
  }
  } else if (spec.round) buildRound(); else buildBridge();
  if(LAB)furnishApartment(floors,ny,attach,fixture);
  else if(BLOCK)furnish(B,CITY.buildings[B.id],floors,attach,fixture,CITY.buildings.length);
  // simgesel yapı süslemeleri (her biri en yakın taşıyıcı elemana bağlanır: o eleman yıkılınca süs de gider)
  if (spec.lm && LM_DECOR[spec.lm]) {
    const deco = (e, m, pos, quat, scale, color) => { if (e) e.decos.push({ m, slot: addInst(B, m, pos, quat || IDQ, scale, color) }); };
    const near = (p, pred) => { let best = null, bd = Infinity; for (const e of B.elems) if (!pred || pred(e)) { const d = e.pos.distanceToSquared(p); if (d < bd) { bd = d; best = e; } } return best; };
    LM_DECOR[spec.lm](B, deco, near);
  }
  // havuzdan aralık kirala (yer yoksa vazgeç, sade model kalır)
  yield;
  // buradan sonrası tek seferde biter (ara verilmez): yuvalar kiralanır ve veriler toplu kopyalanır
  const start = {}, cell = cellOf(B);
  for (const t of STATIC_TYPES) {
    const n = B._stage[t].n;
    start[t] = n ? cellPool(cell, t, n) : 0;
  }
  cell.nb++;
  for (const e of B.elems) {
    if (e.slot >= 0) e.slot += start[e.pk];
    for (const d of e.decos) d.slot += start[d.m];
    if (e.type === 'panel') { for (const it of e.items) it.slot += start[it.m]; if (e.glass) e.glass.slot += start.glass; }
  }
  for (const t of STATIC_TYPES) {
    const st = B._stage[t], sm = cell.sm[t];
    B.start[t] = start[t]; B.count[t] = st.n;
    if (!st.n) continue;
    const mats = st.m.subarray(0, st.n * 16);
    sm.mesh.m.set(mats, start[t] * 16);
    if (sm.mesh.k) sm.mesh.k.fill(0, start[t], start[t] + st.n);
    sm.mesh.c.set(st.c.subarray(0, st.n * 3), start[t] * 3);
    sm.mesh.markRange(start[t], st.n);
  }
  B._stage = null;
  B.byStory = Array.from({ length: ny + 1 }, () => []);
  // kat başına dikey sınırlar: etki hesapları (süper hız, ezilme, uzaktan darbe) yalnızca ilgili katları tarar
  const sLo = B.stLo = new Float32Array(ny + 1).fill(Infinity), sHi = B.stHi = new Float32Array(ny + 1).fill(-Infinity);
  const sTop = B.stTop = new Float32Array(ny + 1).fill(-Infinity), sRad = B.stRad = new Float32Array(ny + 1);
  const nSt = B.nStatic = new Int32Array(ny + 1);       // katta hâlâ sağlam duran eleman sayısı
  for (const e of B.elems) {
    const st = Math.min(ny, e.story), y = e.pos.y, r = Math.hypot(e.half.x, e.half.y, e.half.z);
    B.byStory[st].push(e);
    nSt[st]++;
    if (y < sLo[st]) sLo[st] = y;
    if (y > sHi[st]) sHi[st] = y;
    if (y + e.half.y > sTop[st]) sTop[st] = y + e.half.y;
    if (r > sRad[st]) sRad[st] = r;
  }
  B.built = true;
  if(LAB)B.supportDirty=true;
  builtElems += B.elems.length;
  builtChanged.push(B.id, 1); layoutChanges.add(B);
  return true;
}
// Uzaklaşınca (hasar görmemişse) sök: havuzdaki yeri boşalt
function deconstructBuilding(B) {
  if (!B.built || B.touched || B.pinned || B.active) return false;
  if (B.laserT && nowS() - B.laserT < 8) return false;   // lazerin yeni kurduğu binayı hemen sökme (kur-sök döngüsü takılma yapar)
  for (const t of STATIC_TYPES) {
    const n = B.count[t];
    if (!n) continue;
    const sm = B.cell.sm[t];
    sm.mesh.zeroRange(B.start[t], n);
    sm.alloc.release(B.start[t], n);
  }
  B.cell.nb--;
  releaseCell(B.cell);
  if (B.cell.nb > 0) gcCells.add(B.cell);
  builtElems -= B.elems.length;
  for(const e of B.elems)if(e.cracked)crackTrace(e,0);
  B.shock=B.fractureOrigin=null;failing.delete(B);
  B.elems = []; B.byStory = []; B.hipRoot = null; B.stLo = B.stHi = B.stTop = B.stRad = B.nStatic = null; B.built = false;
  for (const r of residents) if (r.B === B) r.slab = null;
  builtChanged.push(B.id, 0);
  return true;
}
// Zorunlu kurulum (lazer / süper hız / uzaktan darbe henüz kurulmamış binaya geldi): bina tek karede kurulmaz
// (gökdelen 30-120 ms sürüyordu), karede birkaç milisaniyelik dilimlerle öncelikli sırada kurulur. O sırada gelen
// etkiler binanın "bekleyenler" listesine yazılır ve kurulum biter bitmez sırayla uygulanır: sonuç aynı, takılma yok.
let forceMs = 0, forceBudget = 5;
const forceQ = new Set();
function ensureBuilt(B) {
  if (B.built) return true;
  forceQ.add(B);
  const left = forceBudget - forceMs;
  if (left <= 0.2) return false;
  const t = performance.now();
  const ok = constructStep(B, t + left);
  forceMs += performance.now() - t;
  if (ok) { forceQ.delete(B); replayPend(B); }
  return ok;
}
function pend(B, rec) {
  const q = B._pend || (B._pend = []);
  if (q.length < 240) { rec.actor = curActor; q.push(rec); }
}
function replayPend(B) {
  const q = B._pend;
  if (!q) return;
  B._pend = null;
  const act0 = curActor, seen = new Set(), cut = { n: 0, sparks: 99, dt: 1 / 60 };
  for (const p of q) {
    curActor = p.actor;
    if (p.k === 'l') laserBuilding(B, p.o, p.d, p.maxT, seen, cut);
    else if (p.k === 'c') carveBuilding(B, p.a, p.dir, p.len, p.pushV, p.radius);
    else if (p.k === 'w') waveBuilding(B, p.a, p.dir, p.len, p.kk);
    else if (p.k === 'i') impactBuilding(B, p.c, p.r, p.kind, p.dir, p.power);
    else if (p.k === 'g') poundBuilding(B, p.c, p.R,p.power);
    else if (p.k === 'blast') blastBuilding(B, p.c, p.R);
  }
  curActor = act0;
}
// Sıradaki zorunlu kurulumlar: en yakından başlayarak karedeki kalan bütçeyle sürdürülür
function processForceQ() {
  if (!forceQ.size) return;
  const list = [...forceQ].sort((a, b) => (a._d || 0) - (b._d || 0));
  for (const B of list) {
    if (!B.built) {
      const left = forceBudget - forceMs;
      if (left <= 0.2) break;
      const t = performance.now();
      const ok = constructStep(B, t + left);
      forceMs += performance.now() - t;
      if (!ok) break;
    }
    forceQ.delete(B);
    replayPend(B);
  }
}

// Bina tipi şablonları
const PAL = {
  stucco: ['#efe3cc', '#ecc7a8', '#e7b3ab', '#dcc79f', '#f3efe6', '#c6d8c8', '#d4876a', '#d3c3df', '#f0d9a0', '#bfd3df'],
  brick: ['#9c4a35', '#b0603f', '#8a3d2e', '#a8755a', '#7e4c3c'],
  awning: ['#b3262a', '#1f5f4a', '#22346b', '#c9862a', '#6b2d55', '#2e2e2e'],
  sign: ['#d9a441', '#c43c3c', '#2d6a8f', '#3a3a3a', '#e7e1d2', '#8b2f3f'],
  metal: ['#2f353b', '#454c55', '#5b4a3a', '#6e747b'],
  glassTint: ['#3f5a68', '#35505e', '#5a5040', '#2f4654', '#4a6068'],
};
if (MAP === 'manhattan') {   // New York: kireçtaşı, kahverengi taş (brownstone), koyu tuğla, cam kuleler
  PAL.stucco = ['#d9cfbd', '#cbbfa8', '#e3dccd', '#b9ad98', '#c7c2b8', '#d6c3a0', '#a99c88', '#e8e2d6', '#bfb3a0'];
  PAL.brick = ['#8a4b3a', '#7a3f30', '#9c5a44', '#6d3a2e', '#a0654e', '#5e3b33'];
  PAL.metal = ['#2c3238', '#3a4249', '#4d555c', '#23292e'];
  PAL.glassTint = ['#3e5566', '#46606e', '#2f4757', '#56707c', '#3a4f5a'];
}
if (MAP === 'istanbul') {   // İstanbul apartmanları: pastel sıva, krem, açık gri; daha az tuğla
  PAL.stucco = ['#e9dccb', '#d9c3a5', '#e4d2b5', '#bfc6c9', '#e8e1d6', '#d6b49a', '#cfd8d0', '#f0e6d6', '#c9b7a0', '#e3c9b5', '#d0d4d8'];
  PAL.brick = ['#a5583f', '#8f4a36', '#b56b4e'];
}
function colorsFor() {
  return {
    wall: C(pick(PAL.stucco)), brick: C(pick(PAL.brick)), awning: C(pick(PAL.awning)), sign: C(pick(PAL.sign)),
    metal: C(pick(PAL.metal)), glass: C(pick(PAL.glassTint)), trim: C(pick(PAL.stucco)).offsetHSL(0, -0.05, 0.06),
  };
}
// =====================================================================
// Şehir: OpenStreetMap kayıtlarından bina tanımları
// =====================================================================
function specFor(b) {
  const { x0, z0, nx, nz, ny, kind } = b;
  const flatFoot = () => Array.from({ length: ny }, () => [0, nx, 0, nz]);
  const setback = (floors) => {
    const foot = [];
    for (let j = 0; j < ny; j++) { const sb = j >= ny - floors && nx >= 4 && nz >= 4 ? 1 : 0; foot.push([sb, nx - sb, sb, nz - sb]); }
    return foot;
  };
  const base = { x0, z0, nx, nz, ny, kind, name: b.name, colors: colorsFor() };
  if(BLOCK){
    const i=CITY.buildings.indexOf(b);
    const {foot,style,top,accent,wall}=districtPlan(b,i);
    base.colors.awning=C(accent);
    base.colors.sign=C(accent);
    base.colors.wall=C(wall);
    base.colors.brick=C(wall).multiplyScalar(style==='mill'?1:.67);
    base.colors.trim=C([0xeadaba,0xc8b298,0xf0e8ce][i%3]);
    base.colors.roof=C([0xa34632,0x574a4c,0xb96342][i%3]);
    base.colors.metal=C(style==='mill'?0x303944:0x52504c);
    if(LAB)return {...base,colors:{...base.colors,glass:C(0xc6e0e9)},foot,lab:true,style,top,facade:'labWall',ground:'labShop',roofGear:0,balc:0};
    const facade={mill:'brick',ribs:'curtain',shutter:'istA',arcade:'stuccoW',bay:'istB',cinema:'deco'}[style];
    return {...base,foot,style,top,facade,roof:top==='tile',ground:'store',roofGear:.23,balc:0};
  }
  if (b.lm) return { ...base, lm: b.lm, ...LM_SPEC[b.lm](b) };
  if (MAP === 'manhattan') {
    // Times Square çevresi: cephelerde dev renkli ekranlar
    const tsq = Math.hypot(x0 + nx * 2 - TSQ[0], z0 + nz * 2 - TSQ[1]) < 150 && ny >= 3;
    if (kind === 'tower') return { ...base, foot: setback(Math.min(8, Math.floor(ny / 6))), facade: 'curtain', ground: 'lobby', roofGear: 0.4, tsq };
    if (kind === 'deco') return { ...base, foot: setback(ny >= 14 ? 3 : 1), facade: pick(['deco', 'brick', 'stuccoW']), ground: 'store', roofGear: 0.35, tsq };
    if (kind === 'shop') return { ...base, foot: flatFoot(), facade: pick(['stucco', 'brick']), ground: 'store', roofGear: 0.3, tsq };
    return { ...base, foot: flatFoot(), facade: rng() < 0.6 ? 'brick' : pick(['stucco', 'stuccoW']), ground: rng() < 0.6 ? 'store' : null, roofGear: 0.35, tsq };
  }
  if (MAP === 'istanbul' && kind !== 'tower') {
    const roof = ny <= 9 && rng() < 0.9;
    base.colors.roof = C(pick(['#b3532f', '#a9472a', '#bd6038', '#9c4529', '#b85b3a'])).offsetHSL(0, 0, rnd(0.03));
    return { ...base, foot: flatFoot(), facade: pick(['istA', 'istA', 'istB', 'istB', 'istC']), ground: kind === 'shop' || rng() < 0.3 ? 'store' : null,
             roofGear: 0.2, roof, balc: 0.2 + rng() * 0.4 };
  }
  if (kind === 'tower') return { ...base, foot: setback(3), facade: 'curtain', ground: 'lobby', roofGear: 0.35 };
  if (kind === 'deco') return { ...base, foot: setback(2), facade: 'deco', ground: 'store', roofGear: 0.2 };
  if (kind === 'shop') return { ...base, foot: flatFoot(), facade: rng() < 0.5 ? 'stucco' : 'stuccoW', ground: 'store', roofGear: 0.25 };
  if (kind === 'house') return { ...base, foot: flatFoot(), facade: 'stuccoW', ground: null, roofGear: 0.08 };
  return { ...base, foot: flatFoot(), facade: rng() < 0.4 ? 'brick' : pick(['stucco', 'stuccoW']), ground: null, roofGear: 0.3 };
}
// =====================================================================
// SİMGESEL YAPILAR: gerçek konumlarında, yıkılabilir (iskelet + cephe + bağlı süslemeler).
// Logo/marka yazısı yoktur; biçim ve renkleriyle tanınırlar.
// =====================================================================
// Köprü ekseni: a -> b; kuleler ortadaki ana açıklığın iki ucunda; yan açıklıklarda ayaklar
function bridgeGeom(br) {
  const ax = br.a[0], az = br.a[1], L = Math.hypot(br.b[0] - ax, br.b[1] - az);
  const dx = (br.b[0] - ax) / L, dz = (br.b[1] - az) / L, sx = -dz, sz = dx;
  const span = Math.min(br.span, L - 160), t1 = (L - span) / 2, t2 = t1 + span, a0 = 8, a1 = L - 8;
  const piers = [a0];
  for (let s = a0 + 50; s < t1 - 30; s += 50) piers.push(s);
  for (let s = t2 + 50; s < a1 - 30; s += 50) piers.push(s);
  piers.push(a1);
  const P = (s, o, y) => new THREE.Vector3(ax + dx * s + sx * o, y, az + dz * s + sz * o);
  return { L, dx, dz, sx, sz, t1, t2, a0, a1, piers, P };
}
function bridgeDist(B, px, pz) {
  const G = B.bridgeG || (B.bridgeG = bridgeGeom(B.spec.bridge)), br = B.spec.bridge;
  const t = Math.max(0, Math.min(G.L, (px - br.a[0]) * G.dx + (pz - br.a[1]) * G.dz));
  let d2 = (px - br.a[0] - G.dx * t) ** 2 + (pz - br.a[1] - G.dz * t) ** 2;
  if (t === 0 || t === G.L) {
    const route = approaches[t === 0 ? 0 : 1];
    for (let i = 1; i < route.length; i++) {
      const a = route[i - 1], b = route[i];
      const x = px - a[0], z = pz - a[2], dx = b[0] - a[0], dz = b[2] - a[2];
      const u = Math.max(0, Math.min(1, (x * dx + z * dz) / (dx * dx + dz * dz)));
      d2 = Math.min(d2, (x - dx * u) ** 2 + (z - dz * u) ** 2);
    }
  }
  return Math.sqrt(d2) - br.width / 2;
}
const LANDMARKS_HOLLYWOOD = [
  { lm: 'capitol', name: 'Capitol Records Building', set: { x0: 648, z0: -193, nx: 6, nz: 6, ny: 13 }, capNear: { r: 40, ny: 5 } },
  { lm: 'chinese', name: 'TCL Chinese Theatre', set: { ny: 4 }, front: 34 },
  { lm: 'elcapitan', name: 'El Capitan Theatre', set: { ny: 5 } },
  { lm: 'pantages', add: { x0: 713, z0: -46, nx: 9, nz: 7, ny: 4, kind: 'deco', name: 'Pantages Theatre' } },
  { lm: 'roosevelt', add: { x0: -800, z0: 22, nx: 8, nz: 8, ny: 12, kind: 'tower', name: 'Hollywood Roosevelt Hotel' } },
];
// İstanbul: saraylar (ibadet yerleri haritaya hiç alınmaz)
const LANDMARKS_ISTANBUL = [
  { lm: 'palace', name: 'Beylerbeyi Sarayı', set: { ny: 3 } },
  { lm: 'palace', name: 'Çırağan Sarayı', set: { ny: 3 } },
];
// Manhattan: Empire State ve Chrysler kademeli gövdeleriyle yeniden kurulur; uzun kulelere anten
const TSQ = [-399, -285];   // Times Square
const LANDMARKS_MANHATTAN = [
  { lm: 'empire', add: { x0: 40, z0: 619, nx: 24, nz: 13, ny: 70, kind: 'tower', name: 'Empire State Building' } },
  { lm: 'chrysler', add: { x0: 664, z0: -110, nx: 12, nz: 12, ny: 62, kind: 'deco', name: 'Chrysler Building' } },
  { lm: 'spire', name: 'One Vanderbilt', set: {} },
  { lm: 'spire', name: 'Bank of America Tower', set: {} },
  { lm: 'palace', name: 'Grand Central Terminal', set: { ny: 8 } },
];
const LANDMARKS = MAP === 'istanbul' ? LANDMARKS_ISTANBUL : MAP === 'manhattan' ? LANDMARKS_MANHATTAN : LANDMARKS_HOLLYWOOD;
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const qAx = (ax, a) => new THREE.Quaternion().setFromAxisAngle(ax, a);
const AX = V3(1, 0, 0), AZ = V3(0, 0, 1);
function lmColors(wall, trim, glass, metal) {
  const c = colorsFor();
  c.wall = C(wall); c.trim = C(trim); if (glass) c.glass = C(glass); if (metal) c.metal = C(metal);
  c.awning = C(trim); c.sign = C(trim);
  return c;
}
const LM_SPEC = {
  capitol: (b) => ({ round: { R: 12, N: 16 }, foot: Array.from({ length: b.ny }, () => [1, 5, 1, 5]), facade: 'capitol', ground: 'capitolLobby', roofGear: 0, colors: lmColors('#e9e6de', '#f3f1eb', '#2b4656', '#8f979e') }),
  chinese: (b) => ({ foot: Array.from({ length: b.ny }, () => [0, b.nx, 0, b.nz]), facade: 'chinese', ground: 'chinese', roofGear: 0, colors: lmColors('#b24a35', '#d6ad5c', '#3a3530') }),
  elcapitan: (b) => ({ foot: Array.from({ length: b.ny }, () => [0, b.nx, 0, b.nz]), facade: 'arcade', ground: 'store', roofGear: 0, colors: lmColors('#efe5cf', '#d2ad62', '#3d4f5a') }),
  pantages: (b) => ({ foot: Array.from({ length: b.ny }, () => [0, b.nx, 0, b.nz]), facade: 'deco', ground: 'store', roofGear: 0, colors: lmColors('#e6dac0', '#c8a256', '#33454f') }),
  empire: (b) => ({ foot: Array.from({ length: b.ny }, (_, j) => (j < 5 ? [0, 24, 0, 13] : j < 25 ? [4, 20, 2, 11] : j < 60 ? [7, 17, 3, 10] : [9, 15, 4, 9])),
    facade: 'deco', ground: 'store', roofGear: 0, colors: lmColors('#d8cebb', '#e9e2d3', '#30414c') }),
  chrysler: (b) => ({ foot: Array.from({ length: b.ny }, (_, j) => (j < 16 ? [0, 12, 0, 12] : j < 50 ? [2, 10, 2, 10] : [3, 9, 3, 9])),
    facade: 'deco', ground: 'store', roofGear: 0, colors: lmColors('#d9d6ce', '#b9bec4', '#2e3e49') }),
  spire: (b) => ({ foot: Array.from({ length: b.ny }, (_, j) => (j >= b.ny - 6 && b.nx >= 4 && b.nz >= 4 ? [1, b.nx - 1, 1, b.nz - 1] : [0, b.nx, 0, b.nz])),
    facade: 'curtain', ground: 'lobby', roofGear: 0, colors: lmColors('#9aa6ad', '#d7dde1', '#5d7685', '#5f6a72') }),
  palace: (b) => ({ foot: Array.from({ length: b.ny }, () => [0, b.nx, 0, b.nz]), facade: 'arcade', ground: 'arcade', roofGear: 0, colors: lmColors('#f2eee6', '#ffffff', '#3a4f5c') }),
  roosevelt: (b) => ({ foot: Array.from({ length: b.ny }, (_, j) => (j >= b.ny - 2 ? [1, b.nx - 1, 1, b.nz - 1] : [0, b.nx, 0, b.nz])), facade: 'stuccoW', ground: 'arcade', roofGear: 0, colors: lmColors('#ebdfc4', '#b4613d', '#3a4c58') }),
};
// Eğik saçaklı çatı katmanı (Çin tapınağı / kiremit çatı)
function hipRoof(deco, e, cx, y, cz, W, D, top, edge, tilt = 0.42) {
  deco(e, 'deco', V3(cx, y, cz), IDQ, V3(W, 0.5, D), top);
  const ov = 2.6, dy = -Math.sin(tilt) * ov / 2 - 0.1, dz = Math.cos(tilt) * ov / 2;
  deco(e, 'deco', V3(cx, y + dy, cz + D / 2 + dz), qAx(AX, tilt), V3(W + ov * 2, 0.26, ov), edge);
  deco(e, 'deco', V3(cx, y + dy, cz - D / 2 - dz), qAx(AX, -tilt), V3(W + ov * 2, 0.26, ov), edge);
  deco(e, 'deco', V3(cx + W / 2 + dz, y + dy, cz), qAx(AZ, -tilt), V3(ov, 0.26, D), edge);
  deco(e, 'deco', V3(cx - W / 2 - dz, y + dy, cz), qAx(AZ, tilt), V3(ov, 0.26, D), edge);
}
function mast(deco, e, x, y, z, h, metal, tip) {   // tepe anteni: kademeli taban + incelen direk + ikaz lambası
  deco(e, 'metal', V3(x, y + 2, z), IDQ, V3(4, 4, 4), metal);
  deco(e, 'metal', V3(x, y + 5, z), IDQ, V3(2.2, 3, 2.2), metal);
  deco(e, 'metal', V3(x, y + 6.5 + h * 0.35, z), IDQ, V3(1.1, h * 0.7, 1.1), metal);
  deco(e, 'metal', V3(x, y + 6.5 + h * 0.85, z), IDQ, V3(0.45, h * 0.3, 0.45), metal);
  deco(e, 'deco', V3(x, y + 6.5 + h + 0.4, z), IDQ, V3(0.8, 0.8, 0.8), tip);
}
const LM_DECOR = {
  empire(B, deco, near) {
    const s = B.spec, top = s.ny * H, cx = B.cx, cz = B.cz;
    const e = near(V3(cx, top, cz), (q) => q.type === 'slab' && q.story === s.ny - 1);
    const stone = B.colors.wall, metal = C(0xb9bec2);
    deco(e, 'stucco', V3(cx, top + 4, cz), IDQ, V3(18, 8, 14), stone);        // taç kademeleri
    deco(e, 'stucco', V3(cx, top + 10, cz), IDQ, V3(12, 5, 10), stone);
    deco(e, 'metal', V3(cx, top + 15, cz), IDQ, V3(7, 5, 7), metal);
    mast(deco, e, cx, top + 17, cz, 52, metal, C(0xff2a1a));
  },
  chrysler(B, deco, near) {
    const s = B.spec, top = s.ny * H, cx = B.cx, cz = B.cz;
    const e = near(V3(cx, top, cz), (q) => q.type === 'slab' && q.story === s.ny - 1);
    const steel = C(0xd2d6da), dark = C(0x3a4148);
    for (let k = 0; k < 7; k++) {                                              // paslanmaz çelik taç: daralan kemer halkaları
      const w = 23 - k * 3, y = top + 1.6 + k * 3.4;
      deco(e, 'metal', V3(cx, y, cz), IDQ, V3(w, 3.2, w), steel);
      deco(e, 'deco', V3(cx, y + 0.3, cz), qAx(UP, Math.PI / 4), V3(w * 0.72, 1.2, w * 0.72), dark);   // üçgen pencere bandı
    }
    deco(e, 'metal', V3(cx, top + 26 + 14, cz), IDQ, V3(1.6, 28, 1.6), steel);   // sivri tepe
    deco(e, 'metal', V3(cx, top + 26 + 31, cz), IDQ, V3(0.6, 8, 0.6), steel);
  },
  spire(B, deco, near) {
    const s = B.spec, top = s.ny * H, cx = B.cx, cz = B.cz;
    const e = near(V3(cx, top, cz), (q) => q.type === 'slab' && q.story === s.ny - 1);
    mast(deco, e, cx, top, cz, 60, C(0xc9cfd4), C(0xff2a1a));
  },
  capitol(B, deco, near) {
    const ny = B.spec.ny, top = ny * H, cx = B.cx, cz = B.cz;
    const roofE = near(V3(cx, top, cz), (e) => e.type === 'slab' && e.story === ny - 1);
    const wall = B.colors.wall, white = B.colors.trim, metal = C(0x9aa1a8);
    for (let i = 0; i < 12; i++) {                         // çatı köşkü: 12 kenarlı silindir + güneşlik halkası
      const a = (i / 12) * Math.PI * 2, q = qAx(UP, Math.PI / 2 - a);
      deco(roofE, 'stucco', V3(cx + 5.1 * Math.cos(a), top + 1.8, cz + 5.1 * Math.sin(a)), q, V3(2.75, 3.6, 0.35), wall);
      deco(roofE, 'deco', V3(cx + 5.7 * Math.cos(a), top + 3.65, cz + 5.7 * Math.sin(a)), q, V3(3.3, 0.14, 1.4), white);
    }
    deco(roofE, 'stucco', V3(cx, top + 3.7, cz), IDQ, V3(10.2, 0.3, 10.2), wall);
    deco(roofE, 'stucco', V3(cx, top + 3.72, cz), qAx(UP, Math.PI / 4), V3(10.2, 0.3, 10.2), wall);
    const sb = top + 3.85;                                   // tepe direği (anten) + kırmızı ikaz lambası
    deco(roofE, 'metal', V3(cx, sb + 1.2, cz), IDQ, V3(1.3, 2.4, 1.3), metal);
    deco(roofE, 'metal', V3(cx, sb + 2.4 + 12, cz), IDQ, V3(0.36, 24, 0.36), metal);
    for (const h of [6, 12, 18]) {
      deco(roofE, 'metal', V3(cx, sb + 2.4 + h, cz), IDQ, V3(2.6 - h * 0.08, 0.12, 0.12), metal);
      deco(roofE, 'metal', V3(cx, sb + 2.4 + h, cz), IDQ, V3(0.12, 0.12, 2.6 - h * 0.08), metal);
    }
    deco(roofE, 'deco', V3(cx, sb + 26.8, cz), IDQ, V3(0.75, 0.75, 0.75), C(0xff2414));
  },
  chinese(B, deco, near) {
    const s = B.spec, top = s.ny * H, cx = B.cx, z1 = s.z0 + s.nz * S, w = s.nx * S;
    const roofE = near(V3(cx, top, z1 - 7), (e) => e.type === 'slab' && e.story === s.ny - 1);
    const copper = C(0x4d7a5b), copperD = C(0x2e5040), red = C(0xb3362a), gold = C(0xd8b25a), fz = z1 - 6;
    hipRoof(deco, roofE, cx, top + 1.2, fz, 21, 12, copper, copperD, 0.45);
    deco(roofE, 'stucco', V3(cx, top + 3.7, fz), IDQ, V3(14, 4.6, 8.5), red);
    hipRoof(deco, roofE, cx, top + 6.3, fz, 15, 9.5, copper, copperD, 0.5);
    deco(roofE, 'stucco', V3(cx, top + 8.3, fz), IDQ, V3(8, 3.4, 5.5), red);
    hipRoof(deco, roofE, cx, top + 10.3, fz, 9, 6.5, copper, copperD, 0.55);
    deco(roofE, 'metal', V3(cx, top + 12.6, fz), IDQ, V3(0.4, 4, 0.4), gold);
    const frontE = near(V3(cx, 2, z1), (e) => e.type === 'panel' && e.story === 0);
    for (const sx of [-1, 1]) deco(frontE, 'stucco', V3(cx + sx * 5, 5.5, z1 + 2.6), IDQ, V3(1.3, 11, 1.3), red);
    deco(frontE, 'deco', V3(cx, 11.4, z1 + 2.6), IDQ, V3(13.5, 1.1, 1.8), red);
    deco(frontE, 'deco', V3(cx, 12.2, z1 + 2.6), IDQ, V3(15, 0.3, 3.4), copperD);
    for (const sx of [-1, 1]) {                              // ön avlu dikilitaşları
      const e = near(V3(cx + sx * (w / 2 - 2), 2, z1), (q) => q.type === 'panel' && q.story === 0);
      deco(e, 'stucco', V3(cx + sx * (w / 2 - 1.5), 4.5, z1 + 9), IDQ, V3(1.4, 9, 1.4), copperD);
      deco(e, 'metal', V3(cx + sx * (w / 2 - 1.5), 9.7, z1 + 9), IDQ, V3(0.9, 1.4, 0.9), gold);
    }
  },
  elcapitan(B, deco, near) {
    const s = B.spec, top = s.ny * H, cx = B.cx, z0 = s.z0, w = s.nx * S;
    const e0 = near(V3(cx, 3, z0), (e) => e.type === 'panel' && e.story === 0);
    const eT = near(V3(cx, top, z0), (e) => e.type === 'panel' && e.story >= s.ny - 1);
    deco(e0, 'deco', V3(cx, 4.3, z0 - 1.7), IDQ, V3(w * 0.6, 1.5, 3.2), C(0xf3cf63));   // ışıklı saçak
    deco(e0, 'deco', V3(cx, 3.45, z0 - 1.7), IDQ, V3(w * 0.6 + 0.2, 0.3, 3.4), C(0xc0302a));
    deco(eT, 'deco', V3(cx, top - 3, z0 - 1.6), IDQ, V3(0.7, 10, 2.8), C(0xc8342c));      // dikey tabela (yazısız)
    deco(eT, 'stucco', V3(cx, top - 3, z0 - 1.6), IDQ, V3(0.8, 9, 2.0), B.colors.trim);
    deco(eT, 'stucco', V3(cx, top + 2.2, z0 + 0.5), IDQ, V3(14, 4.5, 0.9), B.colors.wall);
    for (const sx of [-1, 0, 1]) deco(eT, 'metal', V3(cx + sx * 7, top + 5.2, z0 + 0.5), IDQ, V3(0.6, 2.2, 0.6), C(0xd8b25a));
  },
  pantages(B, deco, near) {
    const s = B.spec, top = s.ny * H, cx = B.cx, z1 = s.z0 + s.nz * S, w = s.nx * S;
    for (let i = 0; i < 9; i++) {                            // Art Deco dikey kanatlar (çatıyı aşar)
      const x = cx + (i - 4) * 2.8, e = near(V3(x, top / 2, z1), (q) => q.type === 'panel'), h = top + 3 + (4 - Math.abs(i - 4)) * 0.9;
      deco(e, 'stucco', V3(x, (5 + h) / 2, z1 + 0.4), IDQ, V3(0.45, h - 5, 0.8), B.colors.trim);
    }
    const eT = near(V3(cx, top, z1 - 2), (e) => e.type === 'slab' && e.story === s.ny - 1);
    deco(eT, 'stucco', V3(cx, top + 4, z1 - 1.5), IDQ, V3(6, 8, 3), B.colors.wall);
    deco(eT, 'stucco', V3(cx, top + 9.5, z1 - 1.5), IDQ, V3(4, 3, 2.4), B.colors.trim);
    const e0 = near(V3(cx, 3, z1), (e) => e.type === 'panel' && e.story === 0);
    deco(e0, 'deco', V3(cx, 4.2, z1 + 1.8), IDQ, V3(w * 0.55, 1.3, 3.6), C(0xf0e2b0));
    deco(e0, 'deco', V3(cx, 3.45, z1 + 1.8), IDQ, V3(w * 0.55 + 0.2, 0.3, 3.8), C(0x2c2a6b));
  },
  roosevelt(B, deco, near) {
    const s = B.spec, top = s.ny * H, cx = B.cx, cz = B.cz, z0 = s.z0, w = s.nx * S, d = s.nz * S;
    const roofE = near(V3(cx, top, cz), (e) => e.type === 'slab' && e.story === s.ny - 1);
    hipRoof(deco, roofE, cx, top + 1.3, cz, w - 10, d - 10, C(0xa5482c), C(0x8a3a24), 0.5);
    deco(roofE, 'deco', V3(cx, top + 2.6, cz), IDQ, V3((w - 10) * 0.55, 0.4, (d - 10) * 0.55), C(0xa5482c));
    for (const sx of [-1, 1]) deco(roofE, 'metal', V3(cx + sx * 7, top + 3, z0 + 6), IDQ, V3(0.3, 6, 0.3), C(0x3a3a3a));
    deco(roofE, 'deco', V3(cx, top + 5, z0 + 6), IDQ, V3(15, 2.6, 0.25), C(0x8b2a22));
    deco(roofE, 'stucco', V3(cx, top + 3.6, z0 + 6), IDQ, V3(15.4, 0.25, 0.4), B.colors.trim);
  },
};
// Uzak silueti aynı saçak, giriş ve anten tarifinden çıkar. Sadece birkaç
// simgesel yapıda kullanılır, fizik elemanı ve bağlantı üretmez.
function landmarkTrim(B){
  const recipe=LM_DECOR[B.spec.lm];
  if(MAP!=='hollywood'||!recipe)return;
  const parts=[];
  recipe(B,(_,kind,p,q,size,color)=>{
    parts.push([p.toArray(),q.toArray(),size.toArray(),color.getHex()]);
  },()=>null);
  return parts;
}
// Hasar ve görüş sorgularında şehrin tamamını her ışın için taramaya gerek yok.
// Bina köşeleri birden fazla hücreye girebildiğinden sorgu damgası ile tekilleştir.
const GRID = 64, footprints = new Map();
let queryId = 0;
function nearbyBounds(x0, z0, x1, z1) {
  const list = [], id = ++queryId;
  for (let i = Math.floor(x0 / GRID); i <= Math.floor(x1 / GRID); i++) {
    for (let j = Math.floor(z0 / GRID); j <= Math.floor(z1 / GRID); j++) {
      const cell = footprints.get(i * 65536 + j);
      if (!cell) continue;
      for (const B of cell) if (B.queryId !== id && !B.ruined && x0 <= B.maxX && x1 >= B.minX && z0 <= B.maxZ && z1 >= B.minZ) {
        B.queryId = id;
        list.push(B);
      }
    }
  }
  return list;
}
function nearbyRay(o, d, len, pad = 0) {
  const x = o.x + d.x * len, z = o.z + d.z * len;
  return nearbyBounds(Math.min(o.x, x) - pad, Math.min(o.z, z) - pad, Math.max(o.x, x) + pad, Math.max(o.z, z) + pad);
}
function loadCity() {
  for (const L of TRAINING||BLOCK?[]:LANDMARKS) {
    let b;
    if (L.add) { b = { ...L.add }; CITY.buildings.push(b); }
    else { b = CITY.buildings.find((q) => q.name === L.name); if (!b) continue; Object.assign(b, L.set); }
    b.lm = L.lm;
    // üst üste binen sıradan binaları kaldır
    const x1 = b.x0 + b.nx * S, z1 = b.z0 + b.nz * S + (L.front || 0);   // ön avlu boş kalsın
    CITY.buildings = CITY.buildings.filter((q) => q === b || q.lm || !(q.x0 < x1 - 0.5 && q.x0 + q.nx * S > b.x0 + 0.5 && q.z0 < z1 - 0.5 && q.z0 + q.nz * S > b.z0 + 0.5));
    if (L.capNear) for (const q of CITY.buildings) if (q !== b && Math.hypot(q.x0 + q.nx * 2 - (b.x0 + b.nx * 2), q.z0 + q.nz * 2 - (b.z0 + b.nz * 2)) < L.capNear.r) q.ny = Math.min(q.ny, L.capNear.ny);
  }
  // köprü ayaklarının ve kulelerinin oturduğu yerdeki binaları kaldır
  if (CITY.bridge) {
    const G = bridgeGeom(CITY.bridge), r = CITY.bridge.width / 2 + 10;
    const sup = [G.t1, G.t2, ...G.piers].map((s) => G.P(s, 0, 0));
    const line = approaches.flat(), clearance = CITY.bridge.width / 2 + 3.5;
    CITY.buildings = CITY.buildings.filter(q => {
      const x1 = q.x0 + q.nx * S, z1 = q.z0 + q.nz * S;
      if (sup.some(p => p.x > q.x0 - r && p.x < x1 + r && p.z > q.z0 - r && p.z < z1 + r)) return false;
      return !line.some(p => {
        const dx = Math.max(q.x0 - p[0], 0, p[0] - x1);
        const dz = Math.max(q.z0 - p[2], 0, p[2] - z1);
        return dx * dx + dz * dz < clearance * clearance;
      });
    });
  }
  for (const b of CITY.buildings) makeBuildingRecord(specFor(b));
  if (CITY.bridge) {
    const br = CITY.bridge, m = br.width + 10;
    const line = approaches.flat(), xs = line.map(p => p[0]), zs = line.map(p => p[2]);
    const x0 = Math.min(...xs) - m, z0 = Math.min(...zs) - m;
    const nx = Math.ceil((Math.max(...xs) + m - x0) / S), nz = Math.ceil((Math.max(...zs) + m - z0) / S), ny = Math.ceil(br.towerH / H) + 1;
    const B = makeBuildingRecord({ x0, z0, nx, nz, ny, kind: 'bridge', lm: 'bridge', name: 'Boğaziçi Köprüsü', bridge: br,
      foot: Array.from({ length: ny }, () => [0, nx, 0, nz]), facade: 'parapet', roofGear: 0, colors: colorsFor() });
    B.pinned = true;
    B.rad = 0;
  }
  // Ek mahalleler için mevcut bina ve köprü numaralarını koru.
  for (const b of CITY.extension) makeBuildingRecord(specFor(b));
  for (const B of buildings) {
    cellOf(B);
    for (let i = Math.floor(B.minX / GRID); i <= Math.floor(B.maxX / GRID); i++) {
      for (let j = Math.floor(B.minZ / GRID); j <= Math.floor(B.maxZ / GRID); j++) {
        if (B.spec.bridge && bridgeDist(B, (i + 0.5) * GRID, (j + 0.5) * GRID) > GRID * 0.71 + 7) continue;
        const key = i * 65536 + j;
        if (!footprints.has(key)) footprints.set(key, []);
        footprints.get(key).push(B);
      }
    }
  }
}

// =====================================================================
// Duvar paneli: tuğla/sıva/metal hücrelere ayrılır
// =====================================================================
const glassHalf = (g) => new THREE.Vector3(g.size.x / 2, g.size.y / 2, 0.05);
function refinePanel(e) {
  if (e.refined || e.state !== 'static' || !e.B.active) return;
  e.refined = true;
  if (!e.colliders.size) return;      // katın fiziği kapalı: kutular kat açılınca parça parça eklenir
  removeElemColliders(e);
  for (const it of e.items) if (it.alive) it.col = addCollider(e, it.hc, it.pos, e.quat, { elem: e, item: it });
  if (e.glass && e.glass.alive) e.glass.col = addCollider(e, glassHalf(e.glass), e.glass.pos, e.quat, { elem: e, glass: true });
}
function shatterGlass(e, at, nParts = 22) {
  const g = e.glass;
  if (!g || !g.alive) return;
  g.alive = false;
  if(LAB){
    e.B.supportDirty=true;
    out.fx.push(['labGlass',...(at||g.pos).toArray(),.8,...g.pos.toArray()]);
    // Camı kaldırınca tek parça duvar kutusu açıklığı kapatmamalı.
    refinePanel(e);
  }
  if(BLOCK)e.B.touched=true;
  if (g.col) { colRef.delete(g.col.handle); e.colliders.delete(g.col); world.removeCollider(g.col, true); g.col = null; }
  hideStatic(e.B, 'glass', g.slot);
  if (nParts) spawnParticles(at || g.pos, nParts, GLASSC, 5, 1.2, 18);
  Sfx.glass(at || g.pos);
}
function knockItem(e, it, kind, dir, speed, origin) {
  if (!it.alive) return;
  it.alive = false;
  if(LAB){
    e.B.supportDirty=true;
    if(it.mark!==undefined)out.fx.push(['labCool',it.mark]);
    if(e.guard)out.fx.push(['shear',...it.pos.toArray(),.46]);
    else if(furnishings[it.m]&&it.m!=='labHvac')out.fx.push(['wood',...it.pos.toArray(),.91]);
  }
  e.B.touched = true;
  if (it.col) { colRef.delete(it.col.handle); e.colliders.delete(it.col); world.removeCollider(it.col, true); it.col = null; }
  hideStatic(e.B, it.m, it.slot);
  if(e.cut?.open){
    const w=e.cut;
    // Bir sonraki yumruk eski, dolu tuğlayı ortaya çıkarmasın.
    const groups=connectedGroups(w,e.partition?null:it);
    for(const group of groups)releaseSection(e,group,dir?dir.clone().multiplyScalar(Math.min(12,speed||1)):V3(0,-.5,0));
    for(const c of w.cells)if((c.owner===it||e.partition)&&c.live){c.live=false;w.remaining-=c.area;}
    for(const group of connectedGroups(w))if(!group.some(c=>c.anchor)){
      releaseSection(e,group,V3(0,-.5,0));
      for(const c of group){c.live=false;w.remaining-=c.area;}
    }
    refreshSection(e);return;
  }
  if (kind === 'heat') { spawnParticles(it.pos, 3, SPARK, 5, 0.5, 14); Sfx.sizzle(it.pos); return; }
  Sfx.brick(it.pos);
  const v = new THREE.Vector3();
  if (kind === 'fall') v.set(rnd(0.5), 0, rnd(0.5));
  else if (dir) v.copy(dir).multiplyScalar(speed * (0.55 + Math.random() * 0.5)).add(new THREE.Vector3(rnd(2), Math.random() * 2, rnd(2)));
  else v.copy(it.pos).sub(origin).normalize().add(new THREE.Vector3(0, 0.4, 0)).multiplyScalar(speed);
  if(LAB&&it.m==='stucco'&&spawnBudget>=fractureCells.length&&pieces.size+fractureCells.length<=maxFreePieces-12){
    for(const c of fractureCells){
      const offset=V3(it.size.x*c.cx,it.size.y*c.cy,0).applyQuaternion(e.quat);
      const vel=v.clone().multiplyScalar(.52).addScaledVector(offset,4);
      vel.y+=1.6;
      spawnPiece(c.name,it.pos.clone().add(offset),e.quat,vel,C(0xffffff),false,it.size);
    }
    out.fx.push(['labDust',...it.pos.toArray(),1.7,.84,v.x,v.z]);
    return;
  }
  if (!spawnPiece(it.m, it.pos, e.quat, v, it.color, false, it.size)) spawnParticles(it.pos, 2, DUST, 3, 1.2, 2);
}
function hideDecos(e) { for (const d of e.decos) hideStatic(e.B, d.m, d.slot); e.decos = []; }
function settlePanel(e) {
  const nC = e.st.cols, nR = e.st.rows.length;
  const grid = new Array(nC * nR).fill(null);
  let alive = 0;
  for (const it of e.items) if (it.alive) { grid[it.r * nC + it.c] = it; alive++; }
  const seen = new Uint8Array(grid.length), st = [];
  for (let i = 0; i < grid.length; i++) {
    const c = i % nC, r = (i / nC) | 0;
    if (grid[i] && (c === 0 || r === 0 || c === nC - 1 || r === nR - 1)) { seen[i] = 1; st.push(i); }
  }
  while (st.length) {
    const i = st.pop(), c = i % nC, r = (i / nC) | 0;
    for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nc = c + dc, nr = r + dr;
      if (nc < 0 || nr < 0 || nc >= nC || nr >= nR) continue;
      const n = nr * nC + nc;
      if (grid[n] && !seen[n]) { seen[n] = 1; st.push(n); }
    }
  }
  for (let i = 0; i < grid.length; i++) if (grid[i] && !seen[i]) { knockItem(e, grid[i], e.refined ? 'fall' : 'heat'); alive--; }
  if (alive <= 0) { shatterGlass(e); hideDecos(e); removeElemColliders(e); unStatic(e); e.state = 'gone'; }
}
// İlk darbenin yüzü kesim düzlemini seçer. Aynı düzlemdeki delik
// iki yüzden de görünür, fizik ağı da aynı koordinatları kullanır.
// Only hot or yielding cages need stepping. Cold spans remain on the GPU.
const steel=new Set(),exposedCages=new Set();
function advanceCages(dt){
  for(const e of steel){
    const w=e.cut;
    if(!w||e.state!=='static'){steel.delete(e);continue;}
    const stress=e.B.labLoad?.ratios[e.id]??.58;
    const {count,active}=advanceSteel(w,dt,stress,(b,g)=>{
      const at=V3(b.vertical?b.k:g.spot,b.vertical?g.spot:b.k,b.z).applyQuaternion(w.q).add(e.pos);
      if(!w.chime||w.chime<game.elapsed){
        w.chime=game.elapsed+.062;
        out.fx.push(['tear',...at.toArray(),.54+g.temp],['spall',...at.toArray(),.34,0,1,'column']);
        Sfx.sizzle(at);
      }
      spawnParticles(at,inp.touch?3:7,SPARK,4,.4,6);
    });
    if(w.failure&&!count){
      breakElem(e,null,0,'heat');continue;
    }
    w.reinforced=count;
    if(!active||!w.publish||game.elapsed>=w.publish){
      w.publish=game.elapsed+(inp.touch?.05:.033);
      const spans=[];
      for(const b of w.bars)for(const g of b.gaps)
        spans.push(+b.vertical,b.k,b.z,g.lo,g.hi,b.r,g.temp,g.neck,+g.broken,g.age,g.spot);
      out.fx.push(['steel',e.id,new Float32Array(spans),...e.pos.toArray(),...w.q.toArray()]);
    }
    if(!active&&!w.failure)steel.delete(e);
  }
}
function sectionTrial(e){
  return LAB||BLOCK&&!ISTIKLAL&&e?.B.id===12&&player.hero==='solar'&&
    (e.type==='col'||e.type==='beam'||e.type==='slab'||e.mount);
}
function startSection(e,d){
  const col=e.type==='col',slab=e.type==='slab';
  const q=e.quat.clone(),h=e.half;
  const underside=e.type==='beam'&&Math.abs(d?.y)>.707;
  if(underside||slab)q.multiply(new THREE.Quaternion().setFromAxisAngle(V3(1,0,0),-Math.PI/2));
  if(col&&Math.abs(d?.x)>Math.abs(d?.z))q.copy(Y90);
  const width=h.x*2,height=2*(slab||underside?h.z:h.y);
  const pitch=(col||e.type==='beam')?(inp.touch?.083:.068):inp.touch?.185:.151;
  const w=e.mount?facadeSection(width,height,e.st,e.items,e.id,pitch):section(width,height,e.id,pitch);
  if(!e.mount)markSupports(w,e.type);
  w.q=q;w.inv=q.clone().invert();w.depth=2*(slab||underside?h.y:h.z);
  if(!e.items)cage(w,e.type);
  w.surface=col?'col':e.type==='beam'?'beam':slab?(e.story===e.B.spec.ny-1?'roof':Math.abs(e.pos.x)<1?'tile':'wood'):'wall';
  w.tint=e.items?e.items[0].color:new THREE.Color().fromArray(e.B.cell.sm[e.pk].mesh.c,3*e.slot);
  w.rho=col||e.type==='beam'?2.4:slab?2.25:1.38;
  w.original=w.remaining;
  return w;
}
function sectionPoint(e,x,y){
  return V3(x,y,0).applyQuaternion(e.cut.q).add(e.pos);
}
// Location is in the original slab's local plane. Both joint bodies use
// the same frame so the hinge cannot flip on a north/south edge.
function pinSlab(p,w,side,u,v,pos){
  const edge=side<4?V3(side===1?-w.width/2-u:w.width/2-u,0,0):
    V3(0,side===4?-w.height/2-v:w.height/2-v,0);
  const axis=side<4?V3(0,1,0):V3(1,0,0);
  const pivot=edge.clone().applyQuaternion(w.q).add(pos);
  const support=world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setRotation(w.q).setTranslation(pivot.x,pivot.y,pivot.z));
  world.createImpulseJoint(RAPIER.JointData.revolute(V3(),edge,axis),support,p.body,true);
  p.pin={support,pivot,until:game.elapsed+Math.min(.9,.36+.6/(1+p.mass*edge.length()))};
}
function unpin(p){
  world.removeRigidBody(p.pin.support);
  p.pin=null;
}
// Use the actual Rapier contact pair, not the storey directly below an
// estimated centre. A chunk falling through a previous hole transfers no load.
function transmitImpact(p,energy){
  const floors=new Set();
  world.contactPairsWith(p.col,col=>{
    const e=colRef.get(col.handle)?.elem;
    if(e?.type==='slab'&&!e.stairs&&e.state==='static')floors.add(e);
  });
  if(!floors.size)return;
  const at=V3().copy(p.body.translation()),dir=V3(0,-1,0);
  for(const slab of floors){
    const work=energy/floors.size;
    const damage=work*2.36/Math.max(.36,slab.cut?.capacity??1);
    hitElem(slab,damage,'fall',at,dir,Math.min(18,Math.sqrt(work)),0);
    slab.B.supportDirty=true;
    out.fx.push(['impactDust',...at.toArray(),Math.min(1.6,work*.014),0,0]);
  }
}
function releaseSection(e,group,velocity){
  const w=e.cut;
  let area=0,u=0,v=0,x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity;
  for(const c of group){
    area+=c.area;u+=c.p[0]*c.area;v+=c.p[1]*c.area;
    for(const [x,y] of c.ring){x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);}
  }
  if(area<.002)return;
  u/=area;v/=area;
  const shell=skin(group,w.depth,u,v),pos=sectionPoint(e,u,v);
  // The corner columns are 10 cm wider than the beams. Leave clearance
  // around their shafts so a loose slab can rotate out of its frame.
  let hull=shell;
  if(e.type==='slab'){
    const pts=[];
    for(const c of group)for(const [x,y] of c.ring){
      const dx=w.width*.5-Math.abs(x),dy=w.height*.5-Math.abs(y);
      const bevel=Math.max(0,.15-dx-dy)*.5;
      const a=x-Math.sign(x)*(Math.max(0,.022-dx)+bevel)-u;
      const b=y-Math.sign(y)*(Math.max(0,.022-dy)+bevel)-v;
      pts.push(a,b,w.depth*.5,a,b,-w.depth*.5);
    }
    hull={xyz:new Float32Array(pts)};
  }
  const p=spawnPiece('stucco',pos,w.q,velocity,w.tint,true,V3(x1-x0,y1-y0,w.depth),hull);
  if(!p){spawnParticles(pos,4,DUST,2,.6,1);return;}
  p.cutId='plug'+p.slot;
  // Dışbükey çarpışma kabuğu deliğin kütlesini geri eklememeli.
  p.mass=area*w.depth*w.rho;
  p.col.setMass(p.mass);
  p.hx=(x1-x0)*.5;p.hy=(y1-y0)*.5;p.hz=w.depth*.5;p.lastY=pos.y;
  p.body.setAngvel(V3(.33,.07,-.47),true);
  if(e.type==='slab'&&p.mass>.22){
    const side=group.reduce((s,c)=>s|c.sides,0)&(w.contact??15);
    if(side&&!(side&(side-1)))pinSlab(p,w,side,u,v,pos);
    else if(!side&&w.bars.some(b=>b.gaps.some(g=>g.loose&&!g.broken))){
      // Resist motion until the last bridging rod tears.
      p.tether=w;p.body.setGravityScale(.12,true);
      p.body.setLinvel(velocity.clone().multiplyScalar(.08),true);
    }
  }
  out.fx.push(['section',p.cutId,shell,w.tint.toArray(),...pos.toArray(),...w.q.toArray(),w.surface]);
  if((e.type==='col'||e.type==='beam')&&area>.04){
    const ends=tornEnds(w,group,u,v);
    if(ends.length)out.fx.push(['steel',p.cutId,ends,...pos.toArray(),...w.q.toArray()]);
  }
}
function openSection(e){
  const w=e.cut;
  if(w.open)return;
  w.open=true;
  if(w.bars)exposedCages.add(e);
  for(const it of e.items||[e])if(it.mark!==undefined)out.fx.push(['labCool',it.mark]);
  if(e.items){
    for(const it of e.items)hideStatic(e.B,it.m,it.slot);
    e.refined=true;
    if(!e.mount)hideDecos(e);
    else if(skins[e.skin]){
      e.decos=e.decos.filter(d=>{
        if(d.m!==skins[e.skin])return true;
        hideStatic(e.B,d.m,d.slot);return false;
      });
    }
  }else{
    hideStatic(e.B,e.pk,e.slot);
    if(e.type==='col'||e.type==='beam')hideDecos(e);
    if(e.type==='slab'){
      // Aynı yuvaya bağlı zemin katını ve çatının tesisatını koru.
      e.decos=e.decos.filter(d=>{
        const m=e.B.cell.sm[d.m].mesh.m,y=m[16*d.slot+13];
        if(Math.abs(y-e.pos.y)>.42)return true;
        hideStatic(e.B,d.m,d.slot);return false;
      });
    }
  }
  removeElemColliders(e);
}
function refreshSection(e){
  const w=e.cut,live=w.cells.filter(c=>c.live);
  e.B.touched=e.B.supportDirty=true;
  if(w.col){
    colRef.delete(w.col.handle);e.colliders.delete(w.col);
    world.removeCollider(w.col,true);w.col=null;
  }
  if(e.mount){
    for(const t of w.patches){
      const it=t.item;
      const a=t.cells.reduce((s,c)=>s+(c.live?c.area:0),0);
      it.remaining=a/(t.width*t.height);
      if(!a&&it.alive){
        it.alive=false;
        if(it.mark!==undefined)out.fx.push(['labCool',it.mark]);
      }
    }
  }else if(e.partition){
    e.items[0].remaining=w.remaining/w.original;
  }else if(e.type==='col'||e.type==='beam'){
    const col=e.type==='col';
    const sectionLeft=col?columnCapacity(w):beamCapacity(w,connectedGroups(w));
    if(!sectionLeft){
      w.failure??={at:col?w.last.y:w.last.x,vertical:col};
      steel.add(e);
    }
    w.concrete=sectionLeft;
    // Axial reinforcement temporarily bridges the breached cross section.
    w.capacity=.23+.77*sectionLeft;
  }else{
    w.edges=slabEdges(w);
    w.capacity=Math.sqrt(Math.max(0,w.remaining/w.original));
  }
  if(!live.length||w.remaining<.012){
    if(e.glass?.alive)shatterGlass(e);
    hideDecos(e);removeElemColliders(e);
    for(const it of e.items||[])it.alive=false;
    unStatic(e);e.state='gone';return;
  }
  const trial=drills[labPractice];
  if(e.mount||e.type==='slab')w.groups=connectedGroups(w);
  if(matches(e,trial))w.arcs=guideGaps(w,trial);
  w.mesh=skin(live,w.depth);
  out.fx.push(['section',e.id,w.mesh,w.tint.toArray(),...e.pos.toArray(),...w.q.toArray(),w.surface]);
  if(e.B.active)cutCollider(e);
}
function cutPanel(e,point,dir,radius,heat=false,dt=0,flux=1){
  const w=e.cut??=startSection(e,dir);
  const at=point.clone().sub(e.pos).applyQuaternion(w.inv);
  const {x,y}=at;
  if(Math.abs(at.z)>radius+w.depth*.5+.12||Math.abs(x)>w.width*.5+radius||Math.abs(y)>w.height*.5+radius)return;
  const prev=heat&&w.last&&game.elapsed-w.last.time<.22&&Math.hypot(w.last.x-x,w.last.y-y)<.86?w.last:null;
  const {broken,islands}=incise(w,x,y,radius,prev);
  if(heat){w.last={x,y,time:game.elapsed};weld=e;}
  if(w.bars){
    if(broken.length){
      expose(w,broken,x,y);
      for(const group of islands){
        expose(w,group,x,y);
        for(const b of w.bars)for(const g of b.gaps)if(g.hi-g.lo>radius*2.3)g.loose=true;
      }
    }
    heatBars(w,x,y,dt,flux);steel.add(e);
  }
  if(!broken.length)return;
  openSection(e);
  const normal=V3(0,0,1).applyQuaternion(w.q);
  if(dir&&dir.dot(normal)<0)normal.negate();
  for(const group of islands){
    if(group.length>7){
      if(group.some(c=>c.p[0]**2+c.p[1]**2<.25))w.released=true;
      for(const it of e.items||[e])if(it.mark!==undefined)out.fx.push(['labCool',it.mark]);
    }
    releaseSection(e,group,normal.clone().multiplyScalar(heat?1.9:6));
  }
  const step=Math.ceil(broken.length/(heat?2:9));
  for(let j=0;j<broken.length;j+=step){
    const cell=broken[j],a=Math.sqrt(cell.area);
    const velocity=normal.clone().multiplyScalar(heat?.95:5+Math.random()*6).add(V3(rnd(2),rnd(2),rnd(2)));
    if(LAB&&e.type==='panel')spawnPiece('masonry'+(cell.i%fractureCells.length),sectionPoint(e,...cell.p),w.q,velocity,C(0xffffff),false,V3(a,a,w.depth));
    else spawnParticles(sectionPoint(e,...cell.p),3,DUST,2,.47,3);
  }
  const atWorld=sectionPoint(e,x,y);
  out.fx.push(['labDust',...atWorld.toArray(),heat?.52:1.38,heat?.23:.8,normal.x,normal.z]);
  if(e.mount&&e.glass){
    const g=e.glass,ix=Math.abs(x)-g.size.x*.5,iy=Math.abs(y+e.pos.y-g.pos.y)-g.size.y*.5;
    if(Math.max(ix,iy)<radius+.06){
      shatterGlass(e,point);hideDecos(e);
    }
  }
  if(!heat){
    Sfx.brick(atWorld);
    const it=e.items[0];
    it.mark??=e.id*32+1;
    out.fx.push(['fracture',...atWorld.clone().addScaledVector(normal,-w.depth*.5-.011).toArray(),...normal.toArray(),radius,it.mark]);
  }
  refreshSection(e);
}
function cutCollider(e){
  const w=e.cut,m=w.mesh;
  const desc=RAPIER.ColliderDesc.trimesh(m.xyz,m.index).setTranslation(e.pos.x,e.pos.y,e.pos.z)
    .setRotation(w.q).setCollisionGroups(GR_STATIC).setFriction(.83);
  w.col=world.createCollider(desc);
  colRef.set(w.col.handle,{elem:e});
  if(e.colliders===NO_COLLIDERS)e.colliders=new Set();
  e.colliders.add(w.col);
  if(e.glass?.alive&&!e.glass.col)e.glass.col=addCollider(e,glassHalf(e.glass),e.glass.pos,e.quat,{elem:e,glass:true});
  return e.colliders.size;
}
function throughCut(e,o,d,hit){
  const w=e.cut;
  if(!hit||!w?.open)return hit;
  if(w.col){
    const t=w.col.castRay(new RAPIER.Ray(o,d),hit[1]+.001,false);
    return t>=0?[t,hit[1]]:null;
  }
  const p=o.clone().addScaledVector(d,hit[0]).sub(e.pos).applyQuaternion(w.inv);
  return occupied(w,p.x,p.y)?hit:null;
}
function hitPanel(e, point, radius, kind, dir, speed) {
  if (curActor !== 'env') e.B.lastActor = curActor;
  if (e.state !== 'static') return;
  if(e.partition&&(kind==='punch'||kind==='smash'&&radius<2))
    return cutPanel(e,point,dir,kind==='punch'?.48:Math.min(.7,radius*.51));
  let any=false,chipped=false;
  const refine=()=>{
    if(LAB||kind!=='heat')refinePanel(e);
    e.B.touched=true;
  };
  if(!BLOCK)refine();
  if(e.glass?.alive&&e.glass.pos.distanceTo(point)<radius+Math.max(e.glass.size.x,e.glass.size.y)*.5){
    refine();shatterGlass(e,point);any=true;
  }
  for(const it of e.items){
    if(!it.alive)continue;
    const distance=it.pos.distanceTo(point),reach=radius+Math.max(it.size.x,it.size.y)*.25;
    if(distance>=reach)continue;
    if(BLOCK&&!e.fixture&&kind!=='heat'){
      // Darbe merkezinden uzak hücreler önce ezilir. Sağlam kaldıkça
      // yeni fizik kutusu açmaya gerek yok. Camın kendi kırılma yolu var.
      const strength=it.m==='brick'?1.36:it.m==='metal'?1.18:1.06;
      it.stress=(it.stress||0)+(.52+Math.min(1,speed/35))*(1-.65*distance/reach);
      if(it.stress<strength){
        if(!it.bruised){
          it.bruised=chipped=e.B.touched=true;
          e.B.cell.sm[it.m].mesh.setColorAt(it.slot,it.color.clone().multiplyScalar(.67));
        }
        continue;
      }
    }
    if(!any)refine();
    knockItem(e,it,kind,dir,speed,point);any=true;
  }
  if(chipped)spawnParticles(point,5,DUST,3,.55,1.3);
  if (any&&e.state==='static'&&!e.cut?.open) settlePanel(e);
}

// =====================================================================
// Çarpıştırıcılar ve etkinleştirme (sadece yakındaki binalarda fizik)
// =====================================================================
const SHRINK = 0.04;
// Bina kutuları bir gövdeye bağlanmaz (doğrudan dünyada sabit durur). Eskiden her binanın kutuları tek sabit gövdeye
// bağlıydı; gövdeye tek kutu eklemek/çıkarmak bile fizik motoruna gövdedeki BÜTÜN kutuları yeniden işletiyordu
// (uçarken kutular sürekli açılıp kapandığı için fizik adımı 0,5 ms yerine 5-10 ms sürüyordu).
function addCollider(e, half, pos, quat, ref, groups = GR_STATIC) {
  const k = groups === GR_STATIC && !LAB && !(BLOCK&&!ISTIKLAL&&e.B.id===12) ? SHRINK : 0;
  const c = world.createCollider(
    RAPIER.ColliderDesc.cuboid(Math.max(0.02, half.x - k), Math.max(0.02, half.y - k), Math.max(0.02, half.z - k))
      .setTranslation(pos.x, pos.y, pos.z)
      .setRotation({ x: quat.x, y: quat.y, z: quat.z, w: quat.w })
      .setCollisionGroups(groups).setFriction(0.85)
  );
  colRef.set(c.handle, ref);
  if (e.colliders === NO_COLLIDERS) e.colliders = new Set();
  e.colliders.add(c);
  return c;
}
// Kutu silme kare başına bütçeyle yapılır; bekleyen kutular referanssızdır (sorgular yok sayar)
const pendingRemove = [];
function flushRemovals(budget = 150) {
  while (pendingRemove.length && budget-- > 0) { const c = pendingRemove.pop(); try { world.removeCollider(c, true); } catch (err) { /* gövdesiyle silinmiş */ } }
}
function removeElemColliders(e) {
  if (e.colliders === NO_COLLIDERS) return;
  if(e.cut)e.cut.col=null;
  for (const c of e.colliders) { colRef.delete(c.handle); pendingRemove.push(c); }
  e.colliders = NO_COLLIDERS;
  if (e.type === 'panel') { for (const it of e.items) it.col = null; if (e.glass) e.glass.col = null; }
}
// Fizik (çarpışma kutuları) yalnızca oyuncunun yakınında açılır: yatayda ACT_H metre içindeki binalar,
// dikeyde ACT_V metre içindeki katlar. Gökdelenin tüm katlarına kutu açmak fizik adımını kilitliyordu
// (33 bin kutu = boşta bile 7-8 ms). Uzaktaki etkiler (lazer, patlama, süper hız) kutusuz, bina iskeletinden hesaplanır.
const ACT_BUDGET = 80;
// Kahramanların ve mermilerin sürekli taraması yapı verisi üzerinden yapılır.
// Meydanda yalnız yakındaki katlar serbest parçalar için Rapier kutusu ister.
// Laboratuvarda her kat, uzaktan izlenen çöküşlerde bile düşen parçalarla çarpışmalı.
const ACT_H=LAB?100:BLOCK?15:20,DEACT_H=LAB?100:BLOCK?23:36,ACT_V=LAB?100:BLOCK?7.6:14,DEACT_V=LAB?100:BLOCK?13:22;
const actList = new Set();
const actC = new THREE.Vector3();          // etkinleştirme merkezi: oyuncunun biraz ilerisi
function rectDist(B, x, z) { return Math.hypot(Math.max(B.minX - x, x - B.maxX, 0), Math.max(B.minZ - z, z - B.maxZ, 0)); }
function activate(B) {
  if (B.active) return;
  B.active = true;
  B.stCur = new Int32Array(B.byStory.length);    // kat başına: kutusu eklenen eleman sayısı
  B.stOn = new Uint8Array(B.byStory.length);     // 0 kapalı, 1 ekleniyor, 2 tamam
  actList.add(B);
}
function addElemColliders(e) {
  if (e.state !== 'static' || e.colliders.size) return 0;
  if(e.cut?.open)return cutCollider(e);
  if (e.type !== 'panel' || !e.refined) { addCollider(e, e.half, e.pos, e.quat, { elem: e }); return 1; }
  let n = 0;
  for (const it of e.items) if (it.alive) { it.col = addCollider(e, it.hc, it.pos, e.quat, { elem: e, item: it }); n++; }
  if (e.glass && e.glass.alive) { e.glass.col = addCollider(e, glassHalf(e.glass), e.glass.pos, e.quat, { elem: e, glass: true }); n++; }
  return n;
}
function retireStory(B, st) {
  const cols = [];
  for (const e of B.byStory[st]) {
    if (!e.colliders.size) continue;
    if(e.cut)e.cut.col=null;
    for (const c of e.colliders) { colRef.delete(c.handle); cols.push(c); }
    e.colliders = NO_COLLIDERS;
    if (e.type === 'panel') { for (const it of e.items) it.col = null; if (e.glass) e.glass.col = null; }
  }
  if (cols.length) retireQ.push({ cols });
  B.stOn[st] = 0; B.stCur[st] = 0;
}
function processActivation() {
  let budget = ACT_BUDGET;
  const y = actC.y;
  const list = [...actList].sort((a, b) => a._rd - b._rd);        // en yakın bina önce
  for (const B of list) {
    const n = B.byStory.length;
    const lo2 = Math.floor((y - DEACT_V) / H), hi2 = Math.floor((y + DEACT_V) / H);
    for (let st = 0; st < n; st++) if (B.stOn[st] && (st < lo2 || st > hi2)) retireStory(B, st);
    const lo = Math.max(0, Math.floor((y - ACT_V) / H)), hi = Math.min(n - 1, Math.floor((y + ACT_V) / H));
    if (budget <= 0 || lo > hi || B._rd > ACT_H) continue;
    const ps = Math.min(hi, Math.max(lo, Math.floor(y / H)));
    for (let k = 0; k <= hi - lo && budget > 0; k++) {             // oyuncunun katından başlayıp dışa doğru
      for (const st of k ? [ps - k, ps + k] : [ps]) {
        if (st < lo || st > hi || B.stOn[st] === 2 || budget <= 0) continue;
        const el = B.byStory[st];
        let i = B.stCur[st];
        while (i < el.length && budget > 0) budget -= addElemColliders(el[i++]) || 0.05;
        B.stCur[st] = i; B.stOn[st] = i >= el.length ? 2 : 1;
      }
    }
  }
  return budget<=0;
}
function deactivate(B) {
  actList.delete(B);
  const cols = [];
  for (const e of B.elems) {
    if (!e.colliders.size) continue;
    if(e.cut)e.cut.col=null;
    for (const c of e.colliders) { colRef.delete(c.handle); cols.push(c); }
    e.colliders = NO_COLLIDERS;
    if (e.type === 'panel') { for (const it of e.items) it.col = null; if (e.glass) e.glass.col = null; }
  }
  // Binlerce kutuyu tek adımda silmek fizik adımını kilitler: kareler boyunca azar azar sil
  if (cols.length) retireQ.push({ cols });
  B.active = false;
  B.stCur = B.stOn = null;
}
const retireQ = [];
function flushRetire(budget = 90) {
  while (retireQ.length && budget > 0) {
    const r = retireQ[0];
    while (r.cols.length && budget-- > 0) { try { world.removeCollider(r.cols.pop(), false); } catch (err) { /* zaten silinmiş */ } }
    if (!r.cols.length) retireQ.shift();
  }
}
let BUILD_R = BLOCK?85:160, UNBUILD_R = BUILD_R+55;
// Aynı anda ayrıntılı kurulu parça (eleman) sınırı: aşılırsa en uzaktaki hasarsız binalar sökülür
const ELEM_BUDGET = 260000;
let builtElems = 0;
let curBuild = null;
function streamBuildings() {
  const px = player.pos.x, pz = player.pos.z, t0 = performance.now(), now = nowS();
  const cand = [];
  const chunkB = new Set();
  for (const c of chunks) chunkB.add(c.B);
  // etkinleştirme merkezi: oyuncunun 0,3 sn sonraki konumu (hızlı uçarken kutular önden açılsın)
  const speed=player.vel.length();
  const lead = Math.min(BLOCK?12:25,speed*.3)/(speed||1);
  actC.copy(player.pos).addScaledVector(player.vel, lead);
  for (const B of buildings) {
    // Uzak ve henüz kurulmamış mahalleleri kare başına karekök almadan ele.
    if(!B.built && !B.spec.bridge && (Math.abs(B.cx-px)>BUILD_R+B.rad || Math.abs(B.cz-pz)>BUILD_R+B.rad)){
      B._d=Infinity;
      continue;
    }
    const d = B.spec.bridge ? bridgeDist(B, px, pz) : Math.hypot(B.cx - px, B.cz - pz) - B.rad;
    B._d = d;
    // Ayrıntılı kurulum mesafesi binanın büyüklüğüne göre: gökdelenler ancak yaklaşınca kurulur (bellek ve takılma)
    const est = B.est || (B.est = (B.spec.nx + 1) * (B.spec.nz + 1) * B.spec.ny * 4);
    const br = Math.min(BUILD_R, Math.max(55, BUILD_R * Math.sqrt(5000 / est)));
    B._br = br;
    if (!B.built) { if (B.spec.bridge || (d < br && !(B.buildFail && now - B.buildFail < 3) && (builtElems < ELEM_BUDGET * 0.85 || d < 40))) cand.push(B); continue; }
    // hasarlı binalar da uzaklaşınca fizikten çıkar (yıkık hâli korunur); yoksa çarpışma kutuları birikir
    const rd = B._rd = B.spec.bridge ? bridgeDist(B, actC.x, actC.z) : rectDist(B, actC.x, actC.z);
    if (B.active) { if (rd > DEACT_H && !chunkB.has(B)) deactivate(B); continue; }
    if (d > br + (UNBUILD_R - BUILD_R) || (builtElems > ELEM_BUDGET && d > br * 0.6 && d > 40)) { deconstructBuilding(B); continue; }
    if (rd < ACT_H && !B.ruined) activate(B);
  }
  // en yakından başlayarak, karede ~3 ms'lik dilimlerle inşa et (gökdelenler birkaç kareye yayılır)
  // Köprünün uzaktan çizilen kutu modeli yok. Kıyıdaki ayrıntılar yüklenirken de görünmeli.
  cand.sort((a, b) => Number(b.pinned) - Number(a.pinned) || a._d - b._d);
  if (curBuild && (curBuild.built || !cand.includes(curBuild))) { if (!curBuild.built && !forceQ.has(curBuild)) abortBuild(curBuild); curBuild = null; }
  const until = t0 + 3;
  let ci = 0;
  do {
    if (!curBuild) { while (ci < cand.length && cand[ci].built) ci++; if (ci >= cand.length) break; curBuild = cand[ci++]; }
    if (!constructStep(curBuild, until)) break;
    curBuild = null;
  } while (performance.now() < until);
  return cand.length>0;
}

// =====================================================================
// Taşıyıcı eleman kırılması
// =====================================================================
function chunkMatrix(c, out = new THREE.Matrix4()) {
  if (c.frozen) return out.copy(c.frozen.W);
  const t = c.body.translation(), r = c.body.rotation();
  _p.set(t.x, t.y, t.z); _q.set(r.x, r.y, r.z, r.w);
  out.compose(_p, _q, ONE);
  return out.multiply(_m2.makeTranslation(-c.O.x, -c.O.y, -c.O.z));
}
function elemWorld(e) {
  if (e.state !== 'chunk') return { W: new THREE.Matrix4(), q: e.quat.clone(), v: new THREE.Vector3() };
  const c = e.chunk;
  const f=c.frozen, W=f?f.W:chunkMatrix(c);
  const r=f?f.q:c.body.rotation();
  const v=pointVelocity(e.pos.clone().applyMatrix4(W),f?f.center:c.body.worldCom(),
    f?f.v:c.body.linvel(),f?f.omega:c.body.angvel());
  return {W,q:new THREE.Quaternion(r.x,r.y,r.z,r.w).multiply(e.quat),v};
}
function detachFromChunk(e) {
  const c = e.chunk;
  if (!c) return;
  c.elems.delete(e);
  e.chunk = null;
  if (c.elems.size === 0) removeChunk(c);
}
function forEachInst(e, fn) {
  if (e.type === 'panel') {
    for (const it of e.items) if (it.alive) fn(it.m, it.slot);
    if (e.glass && e.glass.alive) fn('glass', e.glass.slot);
  } else fn(e.pk, e.slot);
  for (const d of e.decos) fn(d.m, d.slot);
}
function breakElem(e, dir, speed, kind) {
  if (curActor !== 'env') e.B.lastActor = curActor;
  if (e.state !== 'static' && e.state !== 'chunk') return;
  e.B.touched = true;
  const { W, q, v: baseV } = elemWorld(e);
  const wp = e.pos.clone().applyMatrix4(W);
  const wasStatic = e.state === 'static',before=pieces.size;
  if(kind!=='heat')spall(wp,dir&&speed?baseV.clone().addScaledVector(dir,speed*.6):baseV,e.type);
  if(wasStatic&&(e.type==='col'||LAB&&(e.type==='beam'||e.type==='slab'))){
    e.B.fractureOrigin=e.pos;
    // Dışarıdan gelen momenti yalnız sonradan ayrılan yakın döşemelere aktar.
    if(dir&&speed)e.B.shock={p:wp,v:dir.clone().normalize().multiplyScalar(Math.min(speed,90)),time:game.elapsed};
  }
  removeElemColliders(e);
  const vel = () => {
    const v = baseV.clone().add(new THREE.Vector3(rnd(2.5), Math.random() * 2, rnd(2.5)));
    if (dir && speed) v.addScaledVector(dir, speed * (0.45 + Math.random() * 0.5));
    return v;
  };
  const at = (x, y, z) => new THREE.Vector3(x, y, z).applyQuaternion(q).add(wp);
  if (kind === 'heat') Sfx.cut(wp); else Sfx.crack(wp);
  if (kind === 'heat') {
    // Sıcak kesit laboratuvarda dağılırken kentteki düşük maliyetli kesik yalnız kıvılcım üretir.
    spawnParticles(wp, 14, SPARK, 4, 0.9, 12);
    spawnParticles(wp, 4, FIRE, 1.5, 0.6, -1);
    if (!LAB&&Math.random() < 0.15) spawnPiece('rebar', at(rnd(0.15), 0, rnd(0.15)), q, vel(), null);
    if(LAB)out.fx.push(['labDust',...wp.toArray(),1.66,.71,0,0]);
  }
  if(e.cut?.open){
    // Yük yolunu kaybeden parçalar kesilmeden önceki dolu kutulara dönmez.
    for(const group of connectedGroups(e.cut)){
      releaseSection(e,group,baseV.clone().addScaledVector(dir||UP,dir?Math.min(7,speed||0):-.26));
    }
    if(e.glass?.alive)shatterGlass(e);
  }else if (kind!=='heat'||LAB){
    if (e.type === 'panel') {
      for (const it of e.items) if (it.alive) {
        const ip = it.pos.clone().applyMatrix4(W);
        if (!spawnPiece(it.m, ip, q, vel(), it.color, false, it.size)) spawnParticles(ip, 1, DUST, 3, 1.2, 2);
      }
      if (e.glass && e.glass.alive) spawnParticles(e.glass.pos.clone().applyMatrix4(W), 15, GLASSC, 5, 1.2, 18);
    } else if (e.type === 'col') {
      for (const y of [-1, 0, 1]) {
        const pq = q.clone().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(rnd(0.6), 0, rnd(0.6))));
        spawnPiece('colPart', at(rnd(0.25), (y * shaft) / 3, rnd(0.25)), pq, vel().add(new THREE.Vector3(rnd(3), 0, rnd(3))), null, true);
      }
      for (const s of [-1, 1]) {
        const rq = q.clone().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(rnd(0.5), 0, rnd(0.5))));
        spawnPiece('rebar', at(s * 0.14, 0, s * 0.14), rq, vel(), null, true);
      }
      for (let i = 0; i < 3; i++) spawnPiece('rubble', at(rnd(0.3), rnd(1), rnd(0.3)), q, vel(), null);
    } else if (e.type === 'beam') {
      for (const x of [-1, 1]) spawnPiece('beamHalf', at((x * spanLength) / 4, 0, 0), q, vel(), null, true);
      for (let i = 0; i < 2; i++) spawnPiece('rubble', at(rnd(0.5), 0, 0), q, vel(), null);
    } else if (e.type === 'slab') {
      const o = (S - BEAMW) / 4;
      for (const [x, z] of [[-o, -o], [o, -o], [-o, o], [o, o]]) spawnPiece('slabQ', at(x, 0, z), q, vel(), slabColor(), true);
      spawnPiece('rubble', at(0, 0, 0), q, vel(), null);
    }
  }
  // Fizik havuzu dolduğunda son beton çekirdeği kaybetme. Ayrı bir
  // gövde açmadan kendi çizim yuvasını yere ulaşana dek kullanır.
  if(BLOCK&&!e.cut?.open&&(LAB||kind!=='heat')&&e.type!=='panel'&&pieces.size===before){
    hideDecos(e);
    const impulse=baseV.clone();
    if(dir&&speed)impulse.addScaledVector(dir,Math.min(14,speed*.55));
    settleInst(e.B,e.pk,e.slot,wp,impulse);
  }else forEachInst(e, (type, slot) => hideStatic(e.B, type, slot));
  if (e.type === 'panel') { for (const it of e.items) it.alive = false; if (e.glass) e.glass.alive = false; }
  e.decos = [];
  detachFromChunk(e);
  unStatic(e);
  e.state = 'gone';
  if (kind !== 'heat') spawnParticles(wp, e.type === 'panel' ? 8 : 26, DUST, 6, 1.6, 2);
  if (wasStatic) { e.B.supportDirty = true; if (e.B.active) wakeArea(wp, 3.5); }
}

// Mahallede görsel parça ve yük aynı konum ve doğrultuyu paylaşır.
const rubble=BLOCK?rubbleField():null;
// Kinematik kırıntılarda Rapier teması yerine kısa bir serbest düşüş ve
// zemin yüksekliği kullanılır. Yük sadece inişte kaydedilir.
const fallingCores=[];
const flightTime=(vy,height)=>(vy+Math.sqrt(vy*vy+19.62*height))/9.81;
function stepCores(dt){
  for(let i=fallingCores.length-1;i>=0;i--){
    const f=fallingCores[i],mesh=f.B.cell.sm[f.pk].mesh;
    f.t+=dt;
    // Düşerken altına başka bir kiriş inmiş olabilir. Yığının içinden
    // zemine kadar inip son karede yukarı sıçramasın.
    if(LAB&&f.origin.y+f.vy*f.t-4.905*f.t*f.t<=f.ground+rubble.maxHeight){
      const y=f.ground+rubble.baseAt(f.end.x,f.end.z,f.w,f.depth,f.yaw);
      if(y>f.end.y){
        f.end.y=y;
        f.time=y>=f.origin.y?f.t:flightTime(f.vy,f.origin.y-y);
      }
    }
    const t=Math.min(1,f.t/f.time);
    _p.lerpVectors(f.origin,f.end,t);
    _p.y+=4.905*f.t*Math.max(0,f.time-f.t);
    _q.slerpQuaternions(f.rotation,f.rest,t);
    if(t===1){
      _p.y=f.ground+rubble.lay(f.end.x,f.end.z,f.w,f.depth,f.h,f.yaw,f.rho);
      fallingCores[i]=fallingCores[fallingCores.length-1];fallingCores.pop();
    }
    mesh.setMatrixAt(f.slot,_m.compose(_p,_q,f.scale));
  }
}
const pile = new Map();
const _eul = new THREE.Euler(), _zeroV = new THREE.Vector3(), _idM = new THREE.Matrix4();
const DYN_P = { col: 0.15, beam: 0.12, slab: 0.1, item: 0.06 };
function settleInst(B, pk, slot, wp, velocity) {
  const sm = B.cell.sm[pk], type = pk.charCodeAt(pk.length - 1) === 73 ? pk.slice(0, -1) : pk;
  // ölçek = matris sütunlarının boyu (tam ayrıştırma gerekmez)
  const a = sm.mesh.m, o = slot * 16;
  _s.set(Math.hypot(a[o], a[o + 1], a[o + 2]), Math.hypot(a[o + 4], a[o + 5], a[o + 6]), Math.hypot(a[o + 8], a[o + 9], a[o + 10]));
  const scale=LAB?1:BLOCK?.5+Math.random()*.28:1;
  const h = scale*(type === 'col' ? COLW : type === 'beam' ? BEAMH : type === 'slab' ? SLABT : Math.min(_s.x, _s.y, _s.z));
  _s.multiplyScalar(scale);
  const travel=Math.min(.32,Math.sqrt(Math.max(0,wp.y)*.14),5/Math.max(1,Math.hypot(velocity.x,velocity.z)));
  const x = wp.x + velocity.x*travel + rnd(1.25), z = wp.z + velocity.z*travel + rnd(1.25);
  // Büyük tabliye ve kablo parçaları denizin üstünde kaldırım molozuna dönüşmesin.
  if (B.spec.bridge && TERR.waterAt(x, z) > 0.5) {
    hideStatic(B, pk, slot);
    return;
  }
  if(BLOCK){
    const half=KINDS[type]?.half;
    const w=_s.x*(half?2*half[0]:1),y=_s.y*(half?2*half[1]:1),d=_s.z*(half?2*half[2]:1);
    const side=y>d,thickness=side?d:y,yaw=Math.random()*Math.PI*2;
    const depth=side?y:d,rho=furnishings[type]?furnishings[type]/(w*y*d):debrisMaterial(type)[0],targetY=terrainH(x,z)+thickness*.5;
    _q.setFromEuler(_eul.set((side?Math.PI/2:0)+rnd(.11),yaw,rnd(.11),'YXZ'));
    const height=wp.y-targetY;
    // Tek deney binasında her taşıyıcı bu listeye en çok bir kere girer.
    // Rapier bütçesine dokunmadan bütün büyük parçaların düşüşünü göster.
    if((half||LAB&&furnishings[type])&&height>1.2&&(LAB||fallingCores.length<96)){
      const vy=Math.min(2,velocity.y);
      const base=LAB?rubble.baseAt(x,z,w,depth,yaw):0;
      const time=flightTime(vy,Math.max(.001,height-base));
      const rotation=new THREE.Quaternion();
      _m.fromArray(a,o).decompose(_p,rotation,_v);
      fallingCores.push({B,pk,slot,w,depth,h:thickness,yaw,rho,t:0,time,rotation,vy,ground:targetY,
        origin:wp.clone(),end:new THREE.Vector3(x,targetY+base,z),scale:_s.clone(),rest:_q.clone()});
      sm.mesh.setMatrixAt(slot,_m.compose(wp,rotation,_s));
      return;
    }
    const base=rubble.lay(x,z,w,depth,thickness,yaw,rho);
    _m.compose(_p.set(x,targetY+base,z),_q,_s);
    sm.mesh.setMatrixAt(slot,_m);
    return;
  }
  const k = (Math.round(x) + 32768) * 65536 + Math.round(z) + 32768;
  const base = pile.get(k) || 0;
  pile.set(k,Math.min(5,base+h*.55));
  const q = _q.setFromEuler(_eul.set((type === 'col' ? Math.PI / 2 : 0) + rnd(0.35), Math.random() * Math.PI * 2, rnd(0.35)));
  _m.compose(_p.set(x, terrainH(x,z) + base + h / 2, z), q, _s);
  sm.mesh.setMatrixAt(slot, _m);
  markDirty(B, type);
}
function shatterElem(e, allowDyn = true, push = null) {
  if (curActor !== 'env') e.B.lastActor = curActor;
  if (e.state !== 'static' && e.state !== 'chunk') return;
  if(e.cut?.open)return breakElem(e,push?.clone().normalize(),push?.length()||0,'fall');
  if(BLOCK)e.B.touched=true;
  const isSt = e.state === 'static';           // sağlam eleman zaten dünya konumunda: dönüşüm gerekmez
  const { W, q, v } = isSt ? { W: _idM, q: e.quat, v: _zeroV } : elemWorld(e);
  const wp = isSt ? e.pos : e.pos.clone().applyMatrix4(W);
  const chipped=spall(wp,push||v,e.type);
  if (e.colliders.size) removeElemColliders(e);
  const vel = () => { const w = v.clone().add(new THREE.Vector3(rnd(3), Math.random() * 3, rnd(3))); if (push) w.addScaledVector(push, 0.6 + Math.random() * 0.6); return w; };
  hideDecos(e);
  if (e.type === 'panel') {
    for (const it of e.items) if (it.alive) {
      const ip = isSt ? it.pos : it.pos.clone().applyMatrix4(W);
      if (allowDyn && Math.random() < DYN_P.item && spawnPiece(it.m, ip, q, vel(), it.color, false, it.size)) hideStatic(e.B, it.m, it.slot);
      else if(chipped)hideStatic(e.B,it.m,it.slot);
      else settleInst(e.B, it.m, it.slot, ip, push||v);
      it.alive = false;
    }
    if (e.glass && e.glass.alive) { e.glass.alive = false; hideStatic(e.B, 'glass', e.glass.slot); spawnParticles(e.glass.pos.clone().applyMatrix4(W), 6, GLASSC, 4, 1, 18); }
  } else {
    if (allowDyn && !e.stairs && Math.random() < DYN_P[e.type] && spawnPiece(e.type, wp, q, vel(), e.type === 'slab' ? slabColor() : null)) hideStatic(e.B, e.pk, e.slot);
    // Yere ulaşan taşıyıcının göbeği enkaz yığınında kalsın.
    else if(!BLOCK&&chipped&&wp.y>4.5)hideStatic(e.B,e.pk,e.slot);
    else settleInst(e.B, e.pk, e.slot, wp, push||v);
  }
  detachFromChunk(e);
  unStatic(e);
  e.state = 'rubble';
  spawnParticles(wp, 4, DUST, 5, 2.4, 1.5);
}
function hitElem(e, amount, kind, point, dir, speed, radius) {
  if (e.state !== 'static') return;
  if (e.type === 'panel') return hitPanel(e, point, radius, kind, dir, speed);
  e.B.touched = true;
  damageMember(e,amount);
  if (e.hp <= 0) breakElem(e, dir, speed, kind);
}

// =====================================================================
// Statik denge
// =====================================================================
function crackTrace(e,risk){
  if(e.B.spec.bridge||e.type!=='col'||risk&&player.pos.distanceToSquared(e.pos)>110**2)return;
  e.cracked=!!risk;
  out.fx.push(['crackTrace',e.B.id+'@'+e.id,...e.pos.toArray(),e.half.x,risk]);
}
function damageMember(e,amount){
  const before=e.hp;
  // Mahalle karkası patlama ve sürekli ateşe daha uzun dayanır.
  // Taşıyıcısız kalan katların gerçek göçme hesabı değişmez.
  if(BLOCK)amount*=e.type==='col'?.19:e.type==='beam'?.27:.42;
  e.hp-=amount;
  if(e.type==='col'&&before>HP.col*.8&&e.hp<=HP.col*.8&&e.hp>0)crackTrace(e,.48);
  if(e.type==='col'&&before>HP.col*.53&&e.hp<=HP.col*.53&&e.hp>0){
    crackTrace(e,1);out.fx.push(['strain',...e.pos.toArray(),1.2]);
  }
  // Sürekli lazer hasarı her karede bütün bir bina hesabını tetiklemesin.
  if(LAB&&HP[e.type]&&Math.floor(before*10/HP[e.type])!==Math.floor(e.hp*10/HP[e.type]))e.B.supportDirty=true;
  if(e.type==='col'&&e.hp>0&&Math.floor(before/22)!==Math.floor(e.hp/22))e.B.supportDirty=true;
}

const stressed=new Map();
function trackStress(B,support){
  const previous=stressed.get(B);
  const risk=bearingRisk(B,support,HP.col,BLOCK?2.48:2.08);
  if(BLOCK&&!LAB&&risk)risk.delay*=1.35;
  if(!risk){stressed.delete(B);return;}
  if(previous?.e===risk.e){
    previous.delay=Math.min(previous.delay,risk.delay);
    if(LAB)previous.followers=risk.followers;
    return;
  }
  stressed.set(B,risk);
  crackTrace(risk.e,1.24);
  const p=risk.e.pos;
  Sfx.crack(p);
  out.fx.push(['strain',p.x,p.y,p.z,Math.min(3,risk.ratio-1)]);
}
function tickStress(dt){
  let budget=2;
  for(const [B,risk] of stressed){
    if(!B.built||B.ruined||risk.e.state!=='static'){stressed.delete(B);continue;}
    if(B.supportDirty)continue;
    risk.delay-=dt;
    if(risk.delay>0||!budget||risk.e.cut?.failure)continue;
    budget--;
    stressed.delete(B);
    breakElem(risk.e,null,0,'stress');
    if(LAB)for(const e of risk.followers??[])if(e.state==='static')breakElem(e,null,0,'stress');
  }
}

// Çatlayan katlar ayrılana dek sahnede ve çarpışma sorgularında kalır.
// Zamanı gelen kiriş ve döşemelerin tek fizik sahibi makeChunk olur.
const failing=new Map();
function scheduleFailure(B,parts){
  const origin=B.fractureOrigin||parts[0].pos;
  const plan=failing.get(B)||{age:0,queue:[]};
  for(const e of parts)e.scheduled=true;
  const shock=B.shock&&game.elapsed-B.shock.time<.42?B.shock:null;
  const stages=fractureStages(parts,origin,B,shock);
  for(const stage of stages){
    stage.delay+=plan.age;
    stage.origin??=origin;
    stage.shock=shock;
    plan.queue.push(stage);
  }
  plan.queue.sort((a,b)=>a.delay-b.delay);
  failing.set(B,plan);
  if(parts.length>=12){
    Sfx.crack(origin);
    out.fx.push(['strain',...origin.toArray(),2.5]);
  }
}
// Ayrılmadan hemen önce şekil değiştirme. Rapier devralırken ilk matrise dön.
function flex(stage,progress){
  for(const e of stage.list){
    if(e.cut?.open||e.state!=='static'||(e.type!=='beam'&&(!e.B.spec.lab||e.stairs||!['col','slab'].includes(e.type))))continue;
    const mesh=e.B.cell.sm[e.pk].mesh;
    _stM.fromArray(mesh.m,e.slot*16);
    if(e.B.spec.lab&&stage.pivot&&e.type!=='beam'){
      e.restMatrix??=_stM.clone();
      _stM.copy(e.restMatrix);
      const m=_stM.elements;
      const dx=e.pos.x-stage.pivot.x,dz=e.pos.z-stage.pivot.z;
      const arm=Math.max(1,Math.hypot(dx,dz));
      const sag=progress*stage.sag*Math.min(1,arm/4);
      if(e.type==='col'){
        // Alt uç sabitken ezilme ve yana burkulma.
        m[5]-=sag/2.75;m[13]-=sag*.5;
        m[4]=sag*dx/arm*.35;m[6]=sag*dz/arm*.35;
        m[12]+=m[4]*1.375;m[14]+=m[6]*1.375;
      }else{
        m[13]-=sag;
        m[1]=-sag*dx/(arm*4);m[9]=-sag*dz/(arm*4);
      }
      if(!progress)delete e.restMatrix;
    }else if(e.B.spec.lab&&stage.pivot){
      // Kirişin yerel X uçlarının kalan desteğe göre sehimleri farklı.
      // Her karede özgün eksenden ölç. Bir önceki eğimi tekrar ekleme.
      const m=_stM.elements,p=stage.pivot;
      const x=e.pos.x-p.x,z=e.pos.z-p.z,h=e.half.x;
      const dx=m[0]*h,dz=m[2]*h;
      const a=Math.hypot(x-dx,z-dz),b=Math.hypot(x+dx,z+dz);
      const drop=progress*stage.sag/Math.max(2*h,a,b);
      m[13]=e.pos.y-drop*(a+b)*.5;
      m[1]=drop*(a-b)/(2*h);
    }else{
      const d=e.pos.distanceTo(stage.origin);
      _stM.elements[13]=e.pos.y-progress*.07/(1+.07*d);
    }
    mesh.setMatrixAt(e.slot,_stM);
  }
}
function advanceFailures(dt){
  let budget=6;
  for(const [B,plan] of failing){
    plan.age+=dt;
    if(B.ruined||!B.built){failing.delete(B);continue;}
    const stage=plan.queue[0];
    const yieldTime=B.spec.lab?.235:.14;
    if(stage.delay-plan.age<yieldTime){
      const k=THREE.MathUtils.clamp(1-(stage.delay-plan.age)/yieldTime,0,1);
      flex(stage,k*k);
      if(!stage.creak&&stage.list.length>=12){
        stage.creak=true;Sfx.crack(stage.p);
        out.fx.push(['strain',...stage.p.toArray(),.55]);
      }
    }
    if(!budget||stage.delay>plan.age)continue;
    // İki şehir binası aynı karede çözülürken ilk yapının küçük
    // adacıkları ikinci binanın bütün payını tüketmesin.
    let share=!BLOCK&&failing.size>1?3:budget;
    flex(stage,0);
    const list=stage.list.filter(e=>{
      if(e.state!=='static')return false;
      if(!e.cut?.open)return true;
      breakElem(e,null,0,'fall');return false;
    });
    plan.queue.shift();
    if(list.length){
      const groups=islands(list);
      for(let i=0;i<groups.length;i++){
        const part=groups[i];
        if(!budget||!share){
          // Ertelenen gruplar başka bir darbeyle yeniden ayrılabilir.
          plan.queue.unshift({...stage,list:groups.slice(i).flat()});
          break;
        }
        if(part.length<4){
          for(const e of part)shatterElem(e,true);
          continue;
        }
        budget--;share--;
        const c=makeChunk(B,part);
        if(!c)continue;
        c.staged=true;bindSteel(c,part);
        const motion=releaseMotion(part,stage.origin,c.st.values().next().value.properties,stage.shock);
        c.body.setAngvel(motion.angular,true);
        c.body.setLinvel(motion.v,true);
        c.prevV.copy(motion.v);
        if(part.length>8){
          const p=motion.edge;
          out.fx.push(['shear',...p.toArray(),Math.min(3,motion.mass/36)]);
          if(part.length>24)Sfx.rumble(p,.44);
        }
      }
    }
    if(!plan.queue.length)failing.delete(B);
  }
}

function updateSupport(B) {
  if(B.spec.lab){
    const shock=B.shock&&game.elapsed-B.shock.time<.42?B.shock:null;
    const state=B.labLoad=labLoadPaths(B,HP,shock);
    for(const {e,loose,trim,fragments} of state.wallCuts){
      if(!trim){
        shatterGlass(e);
        hideDecos(e);
      }
      if(fragments?.length){
        for(const group of fragments){
          releaseSection(e,group,V3(0,-.5,0));
          for(const c of group){c.live=false;e.cut.remaining-=c.area;}
        }
        refreshSection(e);
      }
      if(loose.length){
        refinePanel(e);
        for(const cell of loose)knockItem(e,cell,'fall');
      }
    }
    const fresh=state.unsupported.filter(e=>!e.scheduled);
    if(fresh.length)scheduleFailure(B,fresh);
    trackStress(B,state.support);
    return;
  }
  const n = B.elems.length, sup = new Uint8Array(n);
  const isS = (x) => x.state === 'static';
  const st0 = [];
  // Köprü ayakları 8 m'lik parçalar. En alttakinin merkezi bile ikinci kat
  // hizasında olduğu için desteği parça merkezine göre sınamak tüm yan açıklığı düşürür.
  for (const e of B.elems) if (isS(e)) {
    if (e.abutment) sup[e.id] = 2;
    if (e.type === 'col' && e.pos.y - e.half.y <= 0.01) { sup[e.id] = 1; st0.push(e); }
  }
  while (st0.length) { const e = st0.pop(); for (const nb of e.nbrs) if (nb.type === 'col' && isS(nb) && !sup[nb.id]) { sup[nb.id] = 1; st0.push(nb); } }
  const st1 = [];
  for (const e of B.elems) if (sup[e.id] === 1) for (const nb of e.nbrs) if (nb.type === 'beam' && isS(nb) && !sup[nb.id]) { sup[nb.id] = 2; st1.push(nb); }
  while (st1.length) { const e = st1.pop(); for (const nb of e.nbrs) if (nb.type === 'col' && isS(nb) && !sup[nb.id]) { sup[nb.id] = 2; st1.push(nb); } }
  const U = [];
  for (const e of B.elems) {
    if (!isS(e)) continue;
    if (e.type === 'col' || e.type === 'beam') { if (!sup[e.id]) U.push(e); }
    else if(e.fixture){
      const slab=e.fixture;
      if(!isS(slab)||!slab.nbrs.some(nb=>sup[nb.id]))U.push(e);
    }
    else if (!e.nbrs.some((nb) => (nb.type === 'col' || nb.type === 'beam') && sup[nb.id])) U.push(e);
  }
  if (!U.length) { trackStress(B,sup); return; }
  const nearCity=!MP&&!B.spec.bridge&&!B.spec.round&&B.spec.ny<=15&&
    (failing.has(B)||(failing.size<2&&B.fractureOrigin&&B.fractureOrigin.distanceToSquared(player.pos)<80**2&&U.length>=10));
  if(BLOCK||nearCity){
    // Bekleyen adaları yeniden planlama. Yük aktarmaya devam eden kolonlar
    // için normal eğilme ve ezilme hesabı sürer.
    const fresh=U.filter(e=>!e.scheduled);
    if(fresh.length)scheduleFailure(B,fresh);
    trackStress(B,sup);
    return;
  }
  // Büyük çöküşlerde dizinin ortasından tek tek silmek karesel maliyetli.
  let kept = 0;
  for (const e of U) {
    if (e.type === 'panel' && !e.nbrs.some((nb) => nb.type === 'col' && isS(nb))) shatterElem(e);
    else U[kept++] = e;
  }
  U.length = kept;
  const inU = new Set(U), done = new Set();
  for (const e of U) {
    if (done.has(e)) continue;
    const comp = [], st = [e];
    done.add(e);
    while (st.length) { const x = st.pop(); comp.push(x); for (const nb of x.nbrs) if (inU.has(nb) && !done.has(nb)) { done.add(nb); st.push(nb); } }
    if (comp.length < (B.spec.bridge ? 2 : 10)) { for (const x of comp) shatterElem(x, false); continue; }
    const block=makeChunk(B,comp);
    if(block && !B.spec.bridge && block.st.size>1){
      // Kütle merkezini en alttaki kalan taşıyıcıların merkezine göre
      // değerlendir. Simetrik bir bloğa kendiliğinden dönme verme.
      const base=block.st.get(Math.min(...block.st.keys()));
      let sx=0,sz=0,num=0;
      for(const part of base.list)if(part.type==='col'){
        sx+=part.pos.x;sz+=part.pos.z;num++;
      }
      const rx=block.O.x-(num?sx/num:(base.x0+base.x1)*.5);
      const rz=block.O.z-(num?sz/num:(base.z0+base.z1)*.5);
      const lever=Math.max(3,block.O.y-base.y0);
      const scale=Math.min(.31/Math.max(.001,Math.hypot(rx,rz)),1.26/lever);
      block.body.setAngvel({x:rz*scale,y:0,z:-rx*scale},true);
    }
  }
  trackStress(B,sup);
}

// =====================================================================
// Çöken bloklar (kat kat çökme)
// =====================================================================
// Blok dönüşüm tablosu: her düşen blok bir satır kiralar. Bloktaki parçaların matrisleri değişmez;
// ana iş parçacığına her adımda yalnızca bu küçük tablo gider ve dönüşümü ekran kartı uygular
// (eskiden bloktaki on binlerce parçanın matrisi her adımda tek tek yeniden hesaplanıp gönderiliyordu).
const CHUNK_MAX = 1024;
let chunkM = new Float32Array(256 * 16), chunkHigh = 1, chunkTabDirty = false;
const chunkUsed = [true];            // 0. satır: "bloğa bağlı değil"
function chunkSlotAlloc() {
  let i = 1;
  while (chunkUsed[i]) i++;
  if (i >= CHUNK_MAX) return 0;
  chunkUsed[i] = true;
  if (i >= chunkHigh) chunkHigh = i + 1;
  if (chunkHigh * 16 > chunkM.length) { const n = new Float32Array(chunkM.length * 2); n.set(chunkM); chunkM = n; }
  return i;
}
function chunkSlotFree(i) {
  if (!i) return;
  chunkUsed[i] = false;
  while (chunkHigh > 1 && !chunkUsed[chunkHigh - 1]) chunkHigh--;
}
function setChunkIdx(e, idx) {
  const sm = e.B.cell.sm;
  if (e.type === 'panel') {
    for (const it of e.items) if (it.alive) sm[it.m].mesh.setChunkAt(it.slot, idx);
    if (e.glass && e.glass.alive) sm.glass.mesh.setChunkAt(e.glass.slot, idx);
  } else sm[e.pk].mesh.setChunkAt(e.slot, idx);
  for (const d of e.decos) sm[d.m].mesh.setChunkAt(d.slot, idx);
}
// Elemanın parçalarının matrislerini verilen dönüşümle kalıcı olarak çarpar (donmuş kalıntılar için)
function bakeElem(e, W) {
  const sm = e.B.cell.sm;
  forEachInst(e, (type, slot) => {
    const mesh = sm[type].mesh;
    _m2.fromArray(mesh.m, slot * 16).premultiply(W);
    mesh.setMatrixAt(slot, _m2);
  });
}
function chunkBounds(c) {
  c.lmin = Infinity; c.lmax = -Infinity; c.lx0 = Infinity; c.lx1 = -Infinity; c.lz0 = Infinity; c.lz1 = -Infinity;
  for (const g of c.st.values()) {
    c.lmin = Math.min(c.lmin, g.y0 - c.O.y); c.lmax = Math.max(c.lmax, g.y1 - c.O.y);
    c.lx0 = Math.min(c.lx0, g.x0 - c.O.x); c.lx1 = Math.max(c.lx1, g.x1 - c.O.x);
    c.lz0 = Math.min(c.lz0, g.z0 - c.O.z); c.lz1 = Math.max(c.lz1, g.z1 - c.O.z);
  }
}
function makeChunk(B, elems) {
  const slot = chunkSlotAlloc();
  if (!slot) { for (const e of elems) shatterElem(e, false); return null; }   // tablo dolu (aşırı durum): doğrudan moloz
  const O = new THREE.Vector3();
  let mass=0;
  for(const e of elems){
    const m=Math.max(.005,massOf(e));
    mass+=m;O.addScaledVector(e.pos,m);
  }
  O.divideScalar(mass);
  const body = world.createRigidBody(
    RAPIER.RigidBodyDesc.dynamic().setTranslation(O.x, O.y, O.z).setAngularDamping(0.3).setCanSleep(true)
  );
  // st: kat -> { o kattaki elemanlar, sınır kutusu, çarpışma kutusu }
  const c = { body, O, B, elems: new Set(), st: new Map(), age: 0, prevV: new THREE.Vector3(), queue: null, renderDirty: true, slot };
  chunks.add(c);
  for (const e of elems) {
    removeElemColliders(e);
    unStatic(e);
    e.state = 'chunk'; e.chunk = c; c.elems.add(e);
    setChunkIdx(e, slot);
    const {x:hx,y:hy,z:hz}=outerHalf(e,_s), p=e.pos;
    let g = c.st.get(e.story);
    if (!g) c.st.set(e.story, (g = { list: [], x0: Infinity, y0: Infinity, z0: Infinity, x1: -Infinity, y1: -Infinity, z1: -Infinity }));
    g.list.push(e);
    if (p.x - hx < g.x0) g.x0 = p.x - hx;
    if (p.y - hy < g.y0) g.y0 = p.y - hy;
    if (p.z - hz < g.z0) g.z0 = p.z - hz;
    if (p.x + hx > g.x1) g.x1 = p.x + hx;
    if (p.y + hy > g.y1) g.y1 = p.y + hy;
    if (p.z + hz > g.z1) g.z1 = p.z + hz;
  }
  for (const g of c.st.values()) {
    const properties=floorProperties(g.list);
    g.properties=properties;
    g.mass=properties.mass;
    g.boxes=floorBoxes(g);
    g.colliders=[];
    for(const b of g.boxes){
      const center=_p.set((b.x0+b.x1)/2,(b.y0+b.y1)/2,(b.z0+b.z1)/2);
      const desc=RAPIER.ColliderDesc.cuboid(Math.max(.1,(b.x1-b.x0)/2),Math.max(.1,(b.y1-b.y0)/2),Math.max(.1,(b.z1-b.z0)/2))
        .setTranslation(center.x-O.x,center.y-O.y,center.z-O.z)
        .setFriction(.8).setRestitution(.045).setCollisionGroups(GR_CHUNK);
      // Bütün katın kütle özelliklerini yalnızca ilk kutuya bağla.
      if(g.colliders.length)desc.setDensity(0);
      else desc.setMassProperties(g.mass,properties.center.clone().sub(center),properties.inertia,IDQ);
      const collider=world.createCollider(desc,body);
      g.colliders.push(collider);
      colRef.set(collider.handle,{chunk:c});
    }
  }
  chunkBounds(c);
  c.lastSweep=new THREE.Matrix4();
  chunkMatrix(c, _m).toArray(chunkM, slot * 16); chunkTabDirty = true;
  return c;
}
function removeChunk(c) {
  if (!chunks.has(c)) return;
  chunks.delete(c);
  if (c.st) for (const g of c.st.values()) for(const col of g.colliders)colRef.delete(col.handle);
  for (const e of c.elems) { forEachInst(e, (type, slot) => hideStatic(e.B, type, slot)); e.state = 'gone'; e.chunk = null; }
  c.elems.clear();
  if (c.body) world.removeRigidBody(c.body);
  chunkSlotFree(c.slot);
}
// Temas eden katları ayır, kalan kola aynı gövdeyle devam et.
function breakChunk(c, dv) {
  const W=chunkMatrix(c),contact=firstContact(c.st,W),p=contact.point;
  const center=c.body.worldCom(),omega=c.body.angvel(),lv=c.body.linvel();
  const energy=.5*contact.floor.mass*dv*dv;
  if(dv>3){
    const intensity=Math.min(3,Math.sqrt(energy/4800));
    Sfx.rumble(p,.45+intensity*.85);
    if(dustLeft-->0){
      const size=THREE.MathUtils.clamp(Math.max(c.lx1-c.lx0,c.lz1-c.lz0),6,40);
      const front=pointVelocity(p,center,lv,omega);
      out.fx.push(['collapse',p.x,p.y,p.z,size,.45+intensity*.85,front.x,front.z]);
    }
  }
  let _t = performance.now();
  if (dv > 7 && crushLeft > 0) crushBelow(c,dv,p,contact.floor,W,energy);
  sect('bkCrush', _t); _t = performance.now();
  let peel=(BLOCK||c.staged)?1:c.B.poundT&&nowS()-c.B.poundT<90?5:1+(dv>12&&energy>9000?1:0)+(dv>21&&energy>45000?1:0);
  let next=contact;
  while (c.st.size) {
    const g=next.floor;
    c.st.delete(next.index);
    for(const col of g.colliders){colRef.delete(col.handle);world.removeCollider(col,true);}
    sect('bkCol', _t); _t = performance.now();
    const bottom=g.list.filter(e=>e.chunk===c);
    if(bottom.length){
      makeGhost(c,bottom,next.point,center,omega,lv,dv);
      if(--peel<=0)break;
    }
    if(c.st.size)next=firstContact(c.st,W);
  }
  sect('bkGhost', _t);
  if (!c.elems.size) { removeChunk(c); return; }
  chunkBounds(c);
  const v = c.body.linvel();
  c.age = 0; c.still=0; c.prevV.set(v.x, v.y, v.z);
  c.body.wakeUp();
}
function makeGhost(from,elems,point,center,omega,lv,dv){
  const r=from.body.rotation(), W=chunkMatrix(from);
  const g={body:null,B:from.B,O:from.O,elems:new Set(),age:0,renderDirty:false,slot:0,
    frozen:{W,q:new THREE.Quaternion(r.x,r.y,r.z,r.w),center,omega,v:new THREE.Vector3(lv.x,lv.y*.3,lv.z)}};
  chunks.add(g);
  g.staged=!!from.staged;
  g.impactSpeed=dv;
  const rings=Array.from({length:32},()=>[]);
  for(const e of elems){
    from.elems.delete(e);e.chunk=g;g.elems.add(e);bakeElem(e,W);
    const delta=_v.copy(e.pos).applyMatrix4(W).sub(point);
    const release=fractureTime(delta.x,delta.y,delta.z,e.type,dv,lv);
    const band=Math.floor(release*32);
    rings[band].push(e);
  }
  g.queue=[];
  g.release=new Uint8Array(elems.length);
  for(let i=rings.length-1;i>=0;i--)for(const e of rings[i]){
    g.release[g.queue.length]=i;
    g.queue.push(e);
  }
  return g;
}
function hitChunk(c, dir, dv) {
  if (!chunks.has(c) || !c.body) return;
  const m = c.body.mass();
  c.body.applyImpulse({ x: dir.x * dv * m, y: dir.y * dv * m, z: dir.z * dv * m }, true);
  if (c.age > 0.1) breakChunk(c, 0);
}
function crushBelow(c,dv,low,floor,W,energy) {
  if(!c.B.active && dv<9)return;
  const samples=contactPatch(floor,W,low,dv);
  const R=3.2,candidates=[];
  let x0=Infinity,z0=Infinity,x1=-Infinity,z1=-Infinity;
  for(const {point:p,radius:r} of samples){
    x0=Math.min(x0,p.x-r);z0=Math.min(z0,p.z-r);
    x1=Math.max(x1,p.x+r);z1=Math.max(z1,p.z+r);
  }
  // Yakın kutuları bir defa bul. Yüksek kulelerde yalnızca temas
  // katlarını incele, harita çapında aday listesi oluşturma.
  collect:for(const B of nearbyBounds(x0,z0,x1,z1)){
    if(!B.built||B.maxY<low.y-4.2)continue;
    const bs=B.byStory;
    for(let j=0;j<bs.length;j++){
      if(!B.nStatic[j]||B.stHi[j]+B.stRad[j]<low.y-4.2||B.stLo[j]-B.stRad[j]>low.y+5.1)continue;
      for(const e of bs[j]){
        if(e.state!=='static')continue;
        const pad=e.half.x+e.half.z;
        if(e.pos.x+pad<x0||e.pos.x-pad>x1||e.pos.z+pad<z0||e.pos.z-pad>z1)continue;
        candidates.push(e);
        if(candidates.length>=512)break collect;
      }
    }
  }
  const loads=resolveLoad(samples,candidates,elemDist,energy*.64);
  const push=new THREE.Vector3();
  for(const [e,work] of loads){
    if(!crushLeft)break;
    if(work<1.4||e.state!=='static')continue;
    const mass=Math.max(.12,massOf(e));
    const impulse=Math.sqrt(2*work/mass);
    const B=e.B;
    B.touched=true;
    if(e.type==='panel'){
      if(impulse<3.2)continue;
    }else{
      damageMember(e,Math.min(28*dv,impulse*14));
      if(e.hp>0)continue;
    }
    B.supportDirty=true;
    push.subVectors(e.pos,low);push.y=.28;
    push.normalize().multiplyScalar(Math.min(12,impulse*.43));
    shatterElem(e,crushLeft>123,push);crushLeft--;
  }
  if(samples.length>1&&dustLeft>0&&dv>10){
    const edge=samples.reduce((a,b)=>a.point.distanceToSquared(low)>b.point.distanceToSquared(low)?a:b);
    const at=edge.point;
    if(at.distanceToSquared(low)>16){
      dustLeft--;
      out.fx.push(['shear',at.x,at.y,at.z,Math.min(2.5,dv*.1)]);
    }
  }
  const down = new THREE.Vector3(0, -1, 0);
  for (const pr of props) {
    if (pr.state === 'gone' || Math.abs(pr.pos.x - low.x) > R + 3 || Math.abs(pr.pos.z - low.z) > R + 3) continue;
    if ((pr.state === 'static' || pr.body) && propCenter(pr).distanceTo(low) < R + 1.5) hitProp(pr, 200, 'crush', down, 4);
  }
  shake = Math.max(shake, Math.min(1.2, dv / 25) * Math.max(0, 1 - camera.position.distanceTo(low) / 80));
}
// Karede ezilerek moloza dönen eleman bütçesi: aynı anda onlarca blok düşerken iş karelere yayılır
// Yanal devrilme. Rapier her katı bir gövde üzerinde taşır. Kırılabilen
// yapıların hücre dizinini yalnızca bloğun geçtiği hacimde sorgula.
const sweptOld={center:V3(0,0,0),half:V3(0,0,0)},sweptNew={center:V3(0,0,0),half:V3(0,0,0)};
const sweptW=new THREE.Matrix4(),oldInv=new THREE.Matrix4(),newInv=new THREE.Matrix4();
let sideBudget=0;
function sideImpact(c){
  const W=chunkMatrix(c,sweptW),prev=c.lastSweep;
  if(!prev){c.lastSweep=W.clone();return;}
  if(!sideBudget)return;
  const center=c.body.worldCom(),v=c.body.linvel(),spin=c.body.angvel();
  const r=Math.hypot(c.lx1-c.lx0,c.lmax-c.lmin,c.lz1-c.lz0);
  if(Math.hypot(v.x,v.z)+r*Math.hypot(spin.x,spin.y,spin.z)<1.4){
    prev.copy(W);return;
  }
  oldInv.copy(prev).invert();newInv.copy(W).invert();
  let peak=0,at,dir,spent=0;
  const inertia=c.body.principalInertia();
  const available=.5*(c.body.mass()*(v.x*v.x+v.y*v.y+v.z*v.z)+
    inertia.x*spin.x**2+inertia.y*spin.y**2+inertia.z*spin.z**2);
  const budget=available*.32;
  sweep:for(const floor of c.st.values()){
    const {center:p,half:h}=projectFloor(floor,prev,sweptOld);
    const {center:q,half:k}=projectFloor(floor,W,sweptNew);
    const left=Math.min(p.x-h.x,q.x-k.x),right=Math.max(p.x+h.x,q.x+k.x);
    const back=Math.min(p.z-h.z,q.z-k.z),front=Math.max(p.z+h.z,q.z+k.z);
    const bottom=Math.min(p.y-h.y,q.y-k.y),top=Math.max(p.y+h.y,q.y+k.y);
    for(const B of nearbyBounds(left,back,right,front)){
      if(B===c.B||!B.built||bottom>B.maxY||top<0)continue;
      for(let j=0;j<B.byStory.length;j++){
        if(!B.nStatic[j]||B.stTop[j]<bottom||B.stLo[j]-B.stRad[j]>top)continue;
        for(const e of B.byStory[j]){
          if(e.state!=='static'||c.impacted?.has(e))continue;
          if(!sideBudget||!crushLeft||spent>=budget)break sweep;
          sideBudget--;
          if(!sweptMember(e,oldInv,newInv,floor.boxes))continue;
          const velocity=pointVelocity(e.pos,center,v,spin);
          const speed=velocity.length();
          if(speed<2)continue;
          // İndirgenmiş kütle ile temas enerjisi. Aynı kolon bloğun içinde
          // birkaç kare kalsa bile tek çarpışma olarak sayılır.
          const mass=massOf(e);
          const energy=Math.min(budget-spent,.5*floor.mass*mass/(floor.mass+mass)*speed*speed);
          if(energy<1)continue;
          (c.impacted??=new Set()).add(e);
          spent+=energy;
          B.touched=true;
          if(e.type!=='panel')damageMember(e,energy*1.65);
          if(e.type==='panel'?energy>=8:e.hp<=0){
            B.supportDirty=true;
            shatterElem(e,crushLeft>116,velocity.clone().clampLength(0,16));
            crushLeft--;
          }
          if(energy>peak){peak=energy;at=e.pos;dir=velocity.normalize();}
        }
      }
    }
  }
  prev.copy(W);
  if(peak){
    const force=Math.min(2.4,Math.sqrt(spent/330));
    const impulse=Math.min(c.body.mass()*1.5,spent/Math.max(3,Math.hypot(v.x,v.y,v.z)));
    c.body.applyImpulseAtPoint(dir.multiplyScalar(-impulse),at,true);
    if(dustLeft>0&&spent>12){
      dustLeft--;
      Sfx.crack(at);Sfx.rumble(at,force);
      out.fx.push(['collapse',at.x,at.y,at.z,2+force*2,force]);
      shake=Math.max(shake,force*.38*Math.max(0,1-camera.position.distanceTo(at)/60));
    }
  }
}
let crushLeft = 0, dustLeft = 0;
// Son mesnette kalan donatı, düşen kütlenin yalnız bağlantı noktasını tutar.
function bindSteel(c,part){
  if(!LAB||part.length<4)return;
  let anchor,root;
  for(const e of part){
    if(e.type!=='slab'&&e.type!=='beam')continue;
    for(const n of e.nbrs)if(n.state==='static'&&!n.scheduled&&n.type!=='panel'){
      if(!anchor||n.pos.distanceToSquared(c.O)<anchor.pos.distanceToSquared(c.O)){anchor=n;root=e;}
    }
  }
  if(!anchor)return;
  const fixed=root.pos.clone().lerp(anchor.pos,.74);
  c.tie={fixed,anchor,age:0,slip:0,bars:root.type==='beam'?3:2};
}
function yielding(c,dt){
  const t=c.tie,end=t.fixed.clone().applyMatrix4(chunkMatrix(c));
  const link=t.fixed.clone().sub(end),length=link.length();
  if(length>1e-5)link.divideScalar(length);
  const vel=pointVelocity(end,c.body.worldCom(),c.body.linvel(),c.body.angvel());
  const j=t.anchor.state==='static'&&!t.anchor.scheduled?
    tieResponse(t,length,-vel.dot(link),c.body.mass(),dt):-1;
  if(j<0){
    if(length>.062)out.fx.push(['tear',...end.toArray(),Math.min(1.5,length*3)]);
    c.tie=null;
  }else if(j>0){
    c.body.applyImpulseAtPoint(link.multiplyScalar(j),end,true);
    out.fx.push(['strand',...t.fixed.toArray(),...end.toArray(),t.slip]);
  }
}
function updateChunks(dt) {
  if(fallingCores.length)stepCores(dt);
  tickStress(dt);
  if(failing.size)advanceFailures(dt);
  crushLeft = 140; dustLeft = 2; sideBudget=2200;
  let tq = 0, tb = 0, tc = 0, breaks = 0, fragments=220;          // karede en fazla 8 blok kırılır (kalanı sonraki karede)
  for (const c of chunks) {
    c.age += dt;
    if (c.queue) {
      const _t = performance.now();
      // Temas cephesi düşen kat boyunca ilerler. Hız çizim hızından bağımsız.
      const phased=BLOCK||c.staged;
      if(phased)c.credit=Math.min(24,(c.credit||0)+dt*(BLOCK?104:166)*(1+Math.min(.55,c.impactSpeed*.024)));
      let wave=phased?Math.floor(c.credit):44;
      const band=c.age*32;
      while(c.queue.length&&spawnBudget>0&&wave>0&&fragments>0){
        if(c.release[c.queue.length-1]>band)break;
        if(phased)c.credit--;
        wave--;fragments--;
        const e=c.queue.pop();
        if(e.chunk===c)shatterElem(e);
      }
      if(phased&&c.queue.length&&c.age>.035&&(c.nextDust||0)<=c.age&&dustLeft>0){
        const e=c.queue.at(-1);
        if(e.chunk===c){
          const pt=e.pos.clone().applyMatrix4(c.frozen.W);
          out.fx.push(['shear',...pt.toArray(),1.28]);
          dustLeft--;c.nextDust=c.age+.115;
        }
      }
      if (chunks.has(c) && !c.queue.length) removeChunk(c);
      tq += performance.now() - _t;
      continue;
    }
    const v = c.body.linvel();
    if(c.tie)yielding(c,dt);
    if(BLOCK)fallingFloor(c,Math.max(-v.y,-c.prevV.y),dt);
    if(!c.B.spec.bridge && crushLeft && sideBudget)sideImpact(c);
    const dv = Math.hypot(v.x - c.prevV.x, v.y - c.prevV.y, v.z - c.prevV.z);
    c.prevV.set(v.x, v.y, v.z);
    const sp = Math.hypot(v.x, v.y, v.z);
    // Yüksekten düşen bloğu sabit süre sonunda havada parçalama.
    // Dönüşün tepesinde düşey hız bir an sıfır olabilir. Teması doğrula.
    const resting=sp<.3 && Math.abs(c.body.angvel().y)<.15 && c.age>.5;
    c.still=resting?(c.still||0)+dt:0;
    if (((c.age > 0.12 && dv > 3.5) || c.still>.22 || c.body.isSleeping()) && breaks++ < 8) { const _t = performance.now(); breakChunk(c, dv); tb += performance.now() - _t; continue; }
    if (v.y < -0.5 && crushLeft > 0 && ((SSUM.n + c.slot) & 1)) { const _t = performance.now(); crushOverlap(c); tc += performance.now() - _t; }
  }
  const z = performance.now();
  sect('ucQueue', z - tq); sect('ucBreak', z - tb); sect('ucCrush', z - tc);
}
// Düşen katın izini kendi koordinatlarında sınayıp eğimli bir bloğun
// altında boş kalan köşelerdeki kolonları koru.
const inverseFall=new THREE.Matrix4();
function crushOverlap(c){
  const W=chunkMatrix(c),{floor,point}=firstContact(c.st,W);
  const B=c.B,bs=B.byStory,top=B.stTop,lo=B.stLo,rad=B.stRad;
  const bottom=point.y+.05;
  const speed=Math.abs(c.prevV.y);
  const pressure=Math.min(1.45,Math.sqrt(floor.mass/95));
  const damage=(6+speed*speed*1.4)*pressure;
  const inv=inverseFall.copy(W).invert();
  // Kat altındaki bir sonraki fizik adımını da tara (hızlı hareket).
  const margin=Math.min(2.4,.15+speed/60);
  const ceil=bottom+Math.hypot(floor.x1-floor.x0,floor.y1-floor.y0,floor.z1-floor.z0);
  let n=0;
  for(let st=0;st<bs.length&&n<60&&crushLeft>0;st++){
    if(!B.nStatic[st]||top[st]+margin<bottom||lo[st]-rad[st]>ceil)continue;
    for(const e of bs[st]){
      if(e.state!=='static'||e.pos.y+e.half.y+margin<bottom)continue;
      const p=_v.copy(e.pos).applyMatrix4(inv);
      if(p.x<floor.x0-.2||p.x>floor.x1+.2||p.z<floor.z0-.2||p.z>floor.z1+.2)continue;
      if(p.y+e.half.y<floor.y0-margin||p.y-e.half.y>floor.y1+.2)continue;
      if(floor.boxes.length>1&&!floor.boxes.some(b=>p.x>=b.x0-.2&&p.x<=b.x1+.2&&p.z>=b.z0-.2&&p.z<=b.z1+.2))continue;
      B.touched=true;
      if(e.type!=='panel')damageMember(e,damage);
      if(e.hp>0)continue;
      B.supportDirty=true;
      shatterElem(e,false);
      crushLeft--;n++;
      if(n>=60||!crushLeft)break;
    }
  }
  if(n){
    Sfx.rumble(point,.6);
    shake=Math.max(shake,.35*Math.max(0,1-camera.position.distanceTo(point)/90));
  }
}
function syncChunks() {
  for (const c of chunks) {
    if (!c.body || (!c.renderDirty && c.body.isSleeping())) continue;
    c.renderDirty = false;
    chunkMatrix(c, _m).toArray(chunkM, c.slot * 16);
    chunkTabDirty = true;
  }
}

const PROP_TYPES = {
  palm: { half: new THREE.Vector3(0.35, 6, 0.35), cap: 4200, hp: 60 },
  car:  { half: new THREE.Vector3(2.2, 0.75, 0.92), cap: 3000, hp: 50 },
  lamp: { half: new THREE.Vector3(0.15, 3.75, 0.15), cap: 3000, hp: 40 },
};
for(const [name,{half,hp}] of Object.entries(parkTypes))
  PROP_TYPES[name]={half:new THREE.Vector3(...half),hp,cap:32};
for (const [name, T] of Object.entries(PROP_TYPES)) { T.mesh = new DataMesh(T.cap, { role: 'prop', ptype: name }); T.mesh.count = 0; }

const props = [];
const dynProps = new Set();
const propBody = world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
const CAR_COLORS = MAP === 'manhattan'   // New York: arabaların yarısından fazlası sarı taksi
  ? ['#f2b600', '#f2b600', '#f0b400', '#f2b600', '#e9ad00', '#141414', '#f2f2f2', '#9ea3a8', '#1d3f7a', '#3b3b3b']
  : ['#f2f2f2', '#141414', '#9ea3a8', '#b3191c', '#1d3f7a', '#e8c21a', '#3b3b3b', '#d8d8d8', '#5b6e4f', '#7a1f2b'];

function addProp(type, pos, yaw, scale = 1, color = null, mesh = null, half = null) {
  const quat = new THREE.Quaternion().setFromAxisAngle(UP, yaw);
  const T = type ? PROP_TYPES[type] : null;
  if (T && T.mesh.count >= T.cap) return null;
  const sc = new THREE.Vector3(scale, scale, scale);
  const h = (half || T.half).clone().multiplyScalar(scale);
  const p = { type, T, pos: pos.clone(), quat, sc, half: h, hp: (T ? T.hp : 200) * scale, state: 'static', col: null, body: null, mesh, slot: -1, fire: 0 };
  if (T) {
    p.slot = T.mesh.count++;
    T.mesh.setMatrixAt(p.slot, _m.compose(pos, quat, sc));
    T.mesh.setColorAt(p.slot, color || new THREE.Color(1, 1, 1));
  } else {
    mesh.matrixAutoUpdate = false;
    mesh.matrix.compose(pos, quat, sc);
    mesh.matrixWorldNeedsUpdate = true;
  }
  props.push(p);   // çarpışma kutusu oyuncu yaklaşınca açılır (streamProps)
  return p;
}
function propStaticCollider(p, on) {
  if (on && !p.col) {
    const center = new THREE.Vector3(0, p.half.y, 0).applyQuaternion(p.quat).add(p.pos);
    p.col = world.createCollider(
      RAPIER.ColliderDesc.cuboid(p.half.x, p.half.y, p.half.z).setTranslation(center.x, center.y, center.z)
        .setRotation({ x: p.quat.x, y: p.quat.y, z: p.quat.z, w: p.quat.w }).setCollisionGroups(GR_STATIC),
      propBody
    );
    colRef.set(p.col.handle, { prop: p });
  } else if (!on && p.col) { colRef.delete(p.col.handle); world.removeCollider(p.col, false); p.col = null; }
}
let propIdx = 0;
function streamProps() {
  let changes = 0;                       // karede en fazla ~30 kutu ekle/sil (fizik adımı takılmasın)
  let n=0;
  for (; n < Math.min(500,props.length) && changes < 30; n++) {
    const p = props[(propIdx = (propIdx + 1) % props.length)];
    if (p.state !== 'static') continue;
    const d = Math.hypot(p.pos.x - player.pos.x, p.pos.z - player.pos.z);
    if (d < 110) { if (!p.col) { propStaticCollider(p, true); changes++; } }
    else if (d > 150 && p.col) { propStaticCollider(p, false); changes++; }
  }
  return n;
}
function propToDynamic(p, vel, ang) {
  if (p.state !== 'static') return;
  p.state = 'dyn';
  if (p.col) { colRef.delete(p.col.handle); world.removeCollider(p.col, false); }
  const center = new THREE.Vector3(0, p.half.y, 0).applyQuaternion(p.quat).add(p.pos);
  p.body = world.createRigidBody(
    RAPIER.RigidBodyDesc.dynamic().setTranslation(center.x, center.y, center.z)
      .setRotation({ x: p.quat.x, y: p.quat.y, z: p.quat.z, w: p.quat.w })
      .setLinvel(vel.x, vel.y, vel.z).setAngvel(ang || { x: 0, y: 0, z: 0 })
      .setLinearDamping(0.1).setAngularDamping(0.4).setCanSleep(true)
  );
  p.col = world.createCollider(
    RAPIER.ColliderDesc.cuboid(p.half.x, p.half.y, p.half.z).setDensity(p.type === 'car' ? 0.6 : 0.4).setFriction(0.7).setCollisionGroups(GR_BIG),
    p.body
  );
  colRef.set(p.col.handle, { prop: p });
  dynProps.add(p);
}
function propCenter(p) { return p.state === 'static' ? new THREE.Vector3(0, p.half.y, 0).applyQuaternion(p.quat).add(p.pos) : new THREE.Vector3().copy(p.body.translation()); }
function explodeCar(p) {
  if (p.exploded) return;
  p.exploded = true;
  addScore(60);
  const c = propCenter(p);
  if (p.state === 'static') propToDynamic(p, new THREE.Vector3(rnd(3), 11 + Math.random() * 5, rnd(3)), { x: rnd(4), y: rnd(2), z: rnd(4) });
  else { p.body.setLinvel({ x: rnd(3), y: 11 + Math.random() * 5, z: rnd(3) }, true); p.body.setAngvel({ x: rnd(4), y: rnd(2), z: rnd(4) }, true); }
  p.T.mesh.setColorAt(p.slot, new THREE.Color(0.08, 0.07, 0.06));
  p.T.mesh.instanceColor.needsUpdate = true;
  p.fire = 6;
  spawnParticles(c, 60, FIRE, 10, 0.9, -2);
  spawnParticles(c, 40, SMOKE, 5, 2.5, -3);
  Sfx.boom(c,1,'fuel');
  areaHarmCivs(c, 7);
  areaThreat(c, 7, `Patlayan araba ${RESCUE_NAME}'i öldürdü!`);
  shake = Math.max(shake, Math.max(0, 1 - camera.position.distanceTo(c) / 60));
  const res = collect(c, 7);
  for (const pr of res.props) if (pr !== p) {
    const dir = propCenter(pr).sub(c).normalize(); dir.y += 0.6;
    hitProp(pr, 25, 'blast', dir.normalize(), 9);
  }
  sweepDebris(c,7,15,res);
  for (const e of res.panels) hitPanel(e, c, 2.2, 'blast', null, 10);
}
function hitProp(p, amount, kind, dir, speed) {
  if (!p || p.state === 'gone') return;
  p.hp -= amount;
  if (p.type === 'car' && p.hp <= 0 && (kind === 'heat' || kind === 'blast' || kind === 'slam' || kind === 'crush')) return explodeCar(p);
  if (p.state === 'static') {
    if (kind === 'heat' && p.hp > 0) return;
    const v = dir ? dir.clone().multiplyScalar(speed) : new THREE.Vector3();
    propToDynamic(p, v, p.type !== 'car' && dir ? { x: dir.z * 1.5, y: 0, z: -dir.x * 1.5 } : { x: rnd(1), y: rnd(1), z: rnd(1) });
    if (p.type !== 'car' && dir) {
      const t = p.body.translation(), m = p.body.mass();
      p.body.applyImpulseAtPoint({ x: dir.x * speed * m * 0.5, y: 0, z: dir.z * speed * m * 0.5 }, { x: t.x, y: t.y + p.half.y * 0.8, z: t.z }, true);
    }
  } else if (dir && speed) pushBody(p.body, dir, speed);
}
function syncProps(dt) {
  const touched = new Set();
  for (const p of dynProps) {
    if (p.fire > 0) {
      p.fire -= dt;
      const t = p.body.translation();
      if (Math.random() < 0.6) spawnParticles(_p.set(t.x, t.y + 0.8, t.z), 2, Math.random() < 0.5 ? FIRE : SMOKE, 1.5, 1.6, -3);
    }
    if (p.body.isSleeping() && p.fire <= 0) continue;
    const t = p.body.translation(), r = p.body.rotation();
    _p.set(t.x, t.y, t.z); _q.set(r.x, r.y, r.z, r.w);
    _m.compose(_p, _q, p.sc).multiply(_m2.makeTranslation(0, -p.half.y / p.sc.y, 0));
    if (p.T) { p.T.mesh.setMatrixAt(p.slot, _m); touched.add(p.T); }
    else { p.mesh.matrix.copy(_m); p.mesh.matrixWorldNeedsUpdate = true; }
    if (t.y < -30) { p.state = 'gone'; dynProps.delete(p); }
  }
  for (const T of touched) T.mesh.instanceMatrix.needsUpdate = true;
  for (const p of supportedProps) {
    if (p.state !== 'static') continue;
    const B = p.supportB;
    if (!B.built) { p.support = null; continue; }
    if (!B.touched) continue;
    if (!p.support) {
      let best = null, bd = Infinity;
      for (const e of B.byStory[B.spec.ny - 1] || []) if (e.type === 'slab') { const d = Math.hypot(e.pos.x - p.pos.x, e.pos.z - p.pos.z); if (d < bd) { bd = d; best = e; } }
      p.support = best;
    }
    if (!p.support || p.support.state !== 'static') propToDynamic(p, new THREE.Vector3(rnd(2), 0, rnd(2)), { x: rnd(1), y: 0, z: rnd(1) });
  }
}
const supportedProps = [];

// Yol boyunca: büyük caddelerde palmiye, her yolda lamba, yan sokaklarda park etmiş araba
function placeStreetProps() {
  const bgrid = new Map(), cell = 40, key = (x, z) => Math.floor(x / cell) + ',' + Math.floor(z / cell);
  for (const B of buildings) for (let gx = Math.floor(B.minX / cell); gx <= Math.floor(B.maxX / cell); gx++) for (let gz = Math.floor(B.minZ / cell); gz <= Math.floor(B.maxZ / cell); gz++) {
    if (B.spec.bridge && bridgeDist(B, (gx + 0.5) * cell, (gz + 0.5) * cell) > cell * 0.71 + 7) continue;
    const k = gx + ',' + gz;
    if (!bgrid.has(k)) bgrid.set(k, []);
    bgrid.get(k).push(B);
  }
  const blocked = (x, z, r) => (bgrid.get(key(x, z)) || []).some(B => B.spec.bridge
    ? bridgeDist(B, x, z) < r + 4
    : x > B.minX - r && x < B.maxX + r && z > B.minZ - r && z < B.maxZ + r);
  // kavşak noktaları (en az iki yolun paylaştığı düğümler)
  const nodeCount = new Map();
  for (const r of CITY.roads) if (r.c !== 'foot') for (const [x, z] of r.pts) { const k = Math.round(x) + ',' + Math.round(z); nodeCount.set(k, (nodeCount.get(k) || 0) + 1); }
  const jgrid = new Map();
  for (const [k, n] of nodeCount) if (n >= 2) { const [x, z] = k.split(',').map(Number); const g = key(x, z); if (!jgrid.has(g)) jgrid.set(g, []); jgrid.get(g).push([x, z]); }
  const nearJunction = (x, z, r) => { for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) for (const [jx, jz] of jgrid.get((Math.floor(x / cell) + dx) + ',' + (Math.floor(z / cell) + dz)) || []) if (Math.hypot(jx - x, jz - z) < r) return true; return false; };
  for (const [x,z] of CITY.groves) if(!blocked(x,z,1))addProp('palm',V3(x,0,z),rng()*6.28,.82+rng()*.48);
  const inside = (x, z) => x > CB.minX && x < CB.maxX && z > CB.minZ && z < CB.maxZ;
  for (const r of CITY.roads) {
    if (r.c === 'foot' || r.c === 'service') continue;
    const major = r.c === 'major';
    let acc = rng() * 10, lampAcc = rng() * 20;
    for (let i = 0; i < r.pts.length - 1; i++) {
      const [ax, az] = r.pts[i], [bx, bz] = r.pts[i + 1];
      const L = Math.hypot(bx - ax, bz - az);
      if (L < 0.5) continue;
      const dx = (bx - ax) / L, dz = (bz - az) / L, nx = -dz, nz = dx, yaw = Math.atan2(-dx, -dz);
      for (let t = 0; t < L; t += 1) {
        acc += 1; lampAcc += 1;
        const x = ax + dx * t, z = az + dz * t;
        if (!inside(x, z) || nearJunction(x, z, r.w / 2 + 8)) continue;
        for (const side of [-1, 1]) {
          const kx = x + nx * side * (r.w / 2 + 1.3), kz = z + nz * side * (r.w / 2 + 1.3);
          if (major && acc >= 15 && !blocked(kx, kz, 1.2)) addProp('palm', new THREE.Vector3(kx, 0, kz), rng() * 6.28, 0.9 + rng() * 0.4);
          if (lampAcc >= 30 && side === (i % 2 ? 1 : -1) && !blocked(kx, kz, 0.8)) addProp('lamp', new THREE.Vector3(kx, 0, kz), yaw + (side > 0 ? -Math.PI / 2 : Math.PI / 2));
          const cx = x + nx * side * (r.w / 2 - 1.3), cz = z + nz * side * (r.w / 2 - 1.3);
          if (acc % 7 === 0 && rng() < (major ? 0.08 : 0.3) && !blocked(cx, cz, 1.5)) addProp('car', new THREE.Vector3(cx, 0, cz), yaw + (side > 0 ? Math.PI : 0) + Math.PI / 2, 1, C(pick(CAR_COLORS)));
        }
        if (acc >= 15) acc = 0;
        if (lampAcc >= 30) lampAcc = 0;
      }
    }
  }
  // otopark alanları
  const inPoly = (x, z, pts) => { let c = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const [xi, zi] = pts[i], [xj, zj] = pts[j]; if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c; } return c; };
  for (const a of CITY.areas) {
    if (a.k !== 'parking') continue;
    const xs = a.pts.map((p) => p[0]), zs = a.pts.map((p) => p[1]);
    for (let x = Math.min(...xs) + 3; x < Math.max(...xs) - 3; x += 2.8) for (let z = Math.min(...zs) + 3; z < Math.max(...zs) - 3; z += 6)
      if (rng() < 0.5 && inPoly(x, z, a.pts) && !blocked(x, z, 1.5)) addProp('car', new THREE.Vector3(x, 0, z), (rng() < 0.5 ? 0 : Math.PI) + Math.PI / 2, 1, C(pick(CAR_COLORS)));
  }
  for (const [x, z] of CITY.trees) if (!blocked(x, z, 1)) addProp('palm', new THREE.Vector3(x, 0, z), rng() * 6.28, 0.9 + rng() * 0.4);
  if (MAP === 'manhattan') {
    // Times Square ve tiyatroların önündeki duraklar. Her taksi hasar alabilir,
    // fizik simülasyonuna ve oyuncular arasındaki araç aktarımına katılır.
    const cars=props.filter(p=>p.type==='car');
    for(const road of CITY.roads){
      if(road.name!=='7th Avenue')continue;
      for(let i=1;i<road.pts.length;i++){
        const [ax,az]=road.pts[i-1],[bx,bz]=road.pts[i];
        const len=Math.hypot(bx-ax,bz-az);
        if(len<38 || Math.abs(az+285)>255)continue;
        const side=az<-275?1:-1;
        for(const offset of [-9,-3,3,9]){
          const t=.5+offset/len;
          const x=ax+(bx-ax)*t+side*(road.w*.5-1.48),z=az+(bz-az)*t;
          if(nearJunction(x,z,13)||blocked(x,z,2.3)||cars.some(c=>(c.pos.x-x)**2+(c.pos.z-z)**2<5.5**2))continue;
          const car=addProp('car',V3(x,0,z),-Math.PI/2+Math.atan((bx-ax)/(bz-az)),1,C(offset===9?0x303843:0xffb513));
          if(!car)break;
          cars.push(car);
        }
      }
    }
  }
}

// Yakındaki araçlar da park etmiş arabalarla aynı nesne ve çarpışma
// kutusunu kullanır. Darbe veya tutma sonrası direksiyonu fizik devralır.
function streetDrivers(){
  if(MP)return [];
  const lanes=roadNetwork(CITY.roads), fleet=[];
  const slots=lanes.filter(l=>l.length>31);
  for(const lane of slots){
    const x=START.p[0]-lane.from.x,z=START.p[2]-lane.from.z;
    lane.rank=x*x+z*z;
  }
  slots.sort((a,b)=>a.rank-b.rank);
  for(let i=0;i<slots.length && fleet.length<112;i++){
    if(i>=28 && (i-28)%Math.max(1,Math.floor((slots.length-28)/84)))continue;
    const lane=slots[i],distance=lane.length*(.17+.63*((i*.618)%1));
    const point=roadPosition(lane,distance,{});
    if(TERR.waterAt(point.x,point.z)>.25 || terrainH(point.x,point.z)>.32)continue;
    const p=addProp('car',V3(point.x,.035,point.z),point.yaw,1,C(CAR_COLORS[i%CAR_COLORS.length]));
    if(!p)break;
    fleet.push({p,lane,distance,point,cruise:8+(i%5)*1.3,speed:6});
  }
  return fleet;
}
let roadTime=0,trafficStep=0;
function moveTraffic(dt) {
  if(!drivers.length)return;
  roadTime+=dt; trafficStep+=dt;
  if(trafficStep<1/32)return;
  const step=trafficStep; trafficStep=0;
  for(const car of drivers) {
    const {p,point}=car;
    if(p.state!=='static'||p.pos.distanceToSquared(player.pos)>350**2)continue;
    let gap=Infinity;
    for(const other of drivers) {
      if(other===car || other.p.state!=='static')continue;
      if(other.lane===car.lane && other.distance>car.distance)gap=Math.min(gap,other.distance-car.distance);
      else if(other.lane===car.lane.next && !car.lane.end)gap=Math.min(gap,car.lane.length-car.distance+other.distance);
    }
    driverStep(car,step,roadTime,player.pos,gap);
    if(p.pos.x===point.x && p.pos.z===point.z)continue;
    p.pos.set(point.x,.035,point.z);
    p.quat.setFromAxisAngle(UP,point.yaw);
    if(p.col) {
      p.col.setTranslation({x:point.x,y:p.half.y+.035,z:point.z});
      p.col.setRotation(p.quat);
    }
    p.T.mesh.setMatrixAt(p.slot,_m.compose(p.pos,p.quat,p.sc));
    p.T.mesh.instanceMatrix.needsUpdate=true;
  }
}

const ADS_N = 7;
function placeBillboards() {
  const shops = buildings.filter((B) => B.spec.ground === 'store' && B.spec.ny <= 3 && B.spec.nx >= 2);
  for (let i = 0; i < 60; i++) {
    const B = shops[Math.floor(rng() * shops.length)];
    if (!B || B.billboard) continue;
    B.billboard = true;
    const { x0, z0, nx, nz, ny } = B.spec;
    const g = placeholder('billboard', { ad: Math.floor(rng() * ADS_N) });
    const pos = new THREE.Vector3(x0 + (Math.floor(nx / 2) + 0.5) * S, ny * H, z0 + (Math.floor(nz / 2) + 0.5) * S);
    const p = addProp(null, pos, rng() < 0.5 ? 0 : Math.PI / 2, 1, null, g, new THREE.Vector3(4, 3, 0.4));
    p.supportB = B; p.support = null;
    supportedProps.push(p);
  }
}
function placeSign() {
  const word = 'YIKIMWOOD';
  const startX = -((word.length - 1) * 11) / 2;
  [...word].forEach((ch, li) => {
    const mesh = placeholder('letter', { ch });
    const x = startX + li * 11 + 250, z = CB.minZ - 300 + Math.sin(li * 0.9) * 4;
    const p = addProp(null, new THREE.Vector3(x, terrainH(x, z) - 0.5, z), rnd(0.06), 1, null, mesh, new THREE.Vector3(4.3, 6, 0.6));
    p.hp = 250;
  });
}

// =====================================================================
// Sorgular
// =====================================================================
function collect(center, r) {
  const res = { panels: new Set(), elems: new Set(), pieces: new Set(), chunks: new Set(), props: new Set(), ships: new Set() };
  world.intersectionsWithShape(center, IDQ, new RAPIER.Ball(r), (col) => {
    const ref = colRef.get(col.handle);
    if (!ref) return true;
    if (ref.ship) res.ships.add(ref.ship);
    else if (ref.piece) res.pieces.add(ref.piece);
    else if (ref.chunk) res.chunks.add(ref.chunk);
    else if (ref.prop) res.props.add(ref.prop);
    else if (ref.elem.type === 'panel') res.panels.add(ref.elem);
    else res.elems.add(ref.elem);
    return true;
  });
  return res;
}
// Darbe başına sınırlı sayıda gövdeyi uyandır. Rapier geniş fazının
// sonucunu kullan, şehirdeki bütün parçaları yeniden tarama.
function sweepDebris(center,r,strength,near=collect(center,r)){
  const dir=new THREE.Vector3(),arm=new THREE.Vector3();
  let limit=32;
  for(const p of near.pieces){
    if(!p.alive)continue;
    const pos=p.body.translation();
    dir.copy(pos).sub(center);
    const mass=p.body.mass();
    const dv=blastSpeed(dir.length(),r,p.area,mass,strength);
    if(dv<.36)continue;
    dir.normalize();
    dir.y=Math.max(.18,dir.y+.28);
    const impulse=dir.normalize().multiplyScalar(mass*dv);
    // Uygulama noktası merkezden kayınca cisim takla atabilir.
    arm.set(pos.x,pos.y+p.thin*.48,pos.z);
    p.body.applyImpulseAtPoint(impulse,arm,true);
    if(dv>p.thin*90)p.body.setSoftCcdPrediction(Math.min(.42,p.thin*2));
    if(!--limit)break;
  }
}
function wakeArea(center, r) {
  const res = collect(center, r);
  for (const p of res.pieces) p.body.wakeUp();
  for (const c of res.chunks) if (c.body) c.body.wakeUp();
  for (const p of res.props) if (p.body) p.body.wakeUp();
}

// =====================================================================
// Kahraman
// =====================================================================
// İstanbul'da başlangıç: Ortaköy kıyısı, köprüye bakarak
const START = MAP === 'istanbul' ? { p: [-610, 42, -235], yaw: -1.62 } : MAP === 'manhattan' ? { p: [-399, 15, -285], yaw: Math.PI } : { p: [0, 22, 0], yaw: -Math.PI / 2 };
// İlk arena çatışmasını çatıların altına, sokağa yaklaştır.
if (ARENA) START.p[1] = MAP === 'hollywood' ? 7.5 : MAP === 'manhattan' ? 11 : 12;
if(BLOCK){const [x,z]=(CITY.spawns??spawns)[0];START.p=[x,1.1,z];START.yaw=CITY.spawnYaw??0;}
if(TRAINING){START.p=rangeStart;START.yaw=0;}
const player = { pos: new THREE.Vector3(...START.p), vel: new THREE.Vector3(), yaw: START.yaw, pitch: LAB?labPitch:TRAINING?0:TAKSIM?.152:ISTIKLAL?.075:BLOCK?.035:MAP === 'istanbul' ? -0.05 : -0.12, tilt: 0 };
// ---------------------------------------------------------------------
// Dövüş. Oyuncu ve bot aynı hasarı, zırhı, yetenekleri ve savrulmayı kullanır.
// Ağda darbe, hedefin kendi bilgisayarında son konum geçmişiyle sınanır.
// ---------------------------------------------------------------------
const bots = [];
let peerId=null,peers = [], spawnSlot = 0, botSerial = 0;
const [ringX,ringZ]=CITY.circleCenter??[0,0];
// Bir yaya kahraman diğer başlangıç noktasına ulaşmadan meydanı kapatma.
const crossingTime=ISTIKLAL?40:0;
const openingRadius=ISTIKLAL?Math.ceil(Math.max(...zone.outline.map(([x,z])=>Math.hypot(x-ringX,z-ringZ,zone.ceiling-circle.centerY)))):BLOCK?Math.ceil(Math.hypot(Math.max(-zone.minX,zone.maxX),Math.max(-zone.minZ,zone.maxZ),zone.ceiling-circle.centerY)):86;
const arena = { wave: 0, waves: BLOCK?1:3, radius:openingRadius, feed:[], waveT: 0, kills: 0, counters: 0 };
if(BLOCK)Object.assign(arena,{ringX,ringZ,phase:0,countdown:circle.start+crossingTime,outside:false});
if(STORY)arena.waves=2;
if(RIVAL)arena.waves=1;
const history = Array.from({ length: 18 }, () => ({ t: -1, pos: new THREE.Vector3() }));
let historyCursor = 0;
function initFighter(a, id, hpScale = 1) {
  const spec = heroById(id);
  Object.assign(a, {
    spec, hero: spec.id, hp: Math.round(spec.hp * hpScale), maxHp: Math.round(spec.hp * hpScale),
    hit: 0, hitSeq:0, impactX:0, impactZ:0, knock: 0, powerCd: 0, powerT: 0, respawn: 0, invuln: 0,
    flight:false,ult:0,domain:false,suppressed:false,capacitor:0,staticT:0,stacks:0,
    heat:0,still:0,hidden:false,charges:3,sonic:0,sonicBeat:0,marks:null,gCd:0,link:null,liftObjects:false,payload:null,
    zip:null,rageT:0,ram:null,leap:0,rock:0,seismic:0,thrownFighter:null,
    jumpHeld:false,jumps:spec.jumps,jet:1,grace:.09,lift:false,thrust:false,land:0,landedOnce:false,
    moveCd:0,returnT:0,anchor:null,burst:null,ward:0,wardT:0,slowed:0,shotCd:0,shotT:0,hook:null,exit:null,volley:0,
    release:0,stamina:100,rest:1,contact: false, blocked: 0, recovery: 0, guard: 0, stun: 0, charge: 0, ko: 0, windup: 0, wallT: 0,
  });
  return a;
}
initFighter(player, playableHero(_prm.get('hero')).id);
if(STORY)player.hp=player.maxHp+=rank.hp;
// Tuş basılı tutulduğunda dahi aynı hedefin tek bir geçişte tekrar tekrar hasar almasını önle.
function fighterTimers(a, dt) {
  a.contact = false;
  for(const key of ['moveCd','returnT','wardT','slowed','shotT','shotCd','land'])a[key]=Math.max(0,a[key]-dt);
  if(!a.wardT&&a.ward){
    if(a.hero==='pulse')a.gCd=8;
    a.ward=0;Sfx.shieldEnd(a.pos,false);
    out.fx.push(['shieldEnd',...a.pos.toArray(),false]);
  }
  kitTick(a,dt);
  a.volley=Math.max(0,a.volley-dt);
  a.hit = Math.max(0, a.hit - dt * 3.8);
  a.powerCd = Math.max(0, a.powerCd - dt);
  if(a.castAge!==undefined)a.castAge+=dt;
  if(a.rageT)a.rageT=Math.max(0,a.rageT-dt);
  if(a.sonicBeat)a.sonicBeat=Math.max(0,a.sonicBeat-dt);
  if(a.seismic)a.seismic=Math.max(0,a.seismic-dt);
  a.powerT = Math.max(0, a.powerT - dt);
  a.invuln = Math.max(0, a.invuln - dt);
  a.recovery = Math.max(0, a.recovery - dt);
  a.guard = Math.max(0, a.guard - dt);
  a.stun = Math.max(0, a.stun - dt);
  a.wallT = Math.max(0, a.wallT - dt);
}
function canAttack(a) {
  return a.hp > 0 && !a.knock && !a.stun && !a.charge;
}
// Yatay bir yüzeye inişten sonra hız sıfırlanınca yeni bir çarpışma
// raporlanmayabilir. Ayağın altındaki parça ayrılırsa poz hemen çözülür.
const landings=new WeakMap();
function fighterState(a) {
  const support=landings.get(a);
  const onDeck=support&&support.part.state==='static'&&support.part.B.built&&
    support.pos.distanceToSquared(a.pos)<.18**2;
  if(support&&!onDeck)landings.delete(a);
  const dimensions=heroDimensions(a.hero);
  const clearance=a.pos.y-terrainH(a.pos.x,a.pos.z);
  return { ...(a.hero==='titan'?{rageT:a.rageT,ram:!!a.ram,leap:a.leap}:{}),
    hero: a.hero, hp: a.hp, maxHp: a.maxHp, powerCd: a.powerCd, powerT: a.powerT, hit: a.hit, hitSeq:a.hitSeq,impactX:a.impactX,impactZ:a.impactZ,
    collapse:a.hero==='esik'&&a.ult<.42?a.ult:0,flight:a.flight,ult:a.ult,domain:a.domain,suppressed:a.suppressed,capacitor:a.capacitor,static:a.stacks,
    heat:a.heat,hidden:a.hidden,still:a.still,charges:a.charges,marks:a.marks?.map(b=>b.id),
    sonic:a.sonic,sonicBeat:Math.max(0,a.sonicBeat),link:a.link?.pos.toArray(),linkT:a.link?a.linkT:0,gCd:a.gCd,rock:a.rock,seismic:a.seismic,
    zip:a.zip?.pos.toArray(),liftObjects:a.liftObjects,
    tension:a.hook?.tension||0,release:a.release||0,
    jumps:a.spec.jump?a.jumps:undefined,jet:a.jet,thrust:a.thrust,land:a.land,moveCd:a.moveCd,ward:a.ward,wardT:a.wardT,returnT:a.returnT,
    anchor:a.returnT?a.anchor.toArray():null,slowed:a.slowed,shotT:a.shotT,shotCd:a.shotCd,burst:a.burst?.left||0,hook:a.hook?.point.toArray(),exit:a.returnT?a.exit.toArray():null,
    ground:clearance<1.14||!!onDeck,
    soleDrop:onDeck?dimensions.halfLength+dimensions.radius-dimensions.offset:1,
    contact: !!a.contact, knock: a.knock, stun: a.stun, ko: a.ko, respawn: a.respawn };
}
function recentPose(rtt) {
  const t = nowS() - Math.min(0.18, 0.045 + Math.max(0, rtt || 0) / 1000);
  let best = null, diff = 0.1;
  for (const h of history) {
    const d = Math.abs(t - h.t);
    if (d < diff) { best = h; diff = d; }
  }
  return best;
}
// Ağ gecikmesini telafi ederken eski konumla birlikte eski uçuş açısını kullan.
const hurtVolume = makeCapsule();
function shotHit(a, o, f, len, pad, past) {
  return rayCapsule(o, f, setHeroCapsule(hurtVolume, a), pad, len) !== Infinity ||
    (past && rayCapsule(o, f, setHeroCapsule(hurtVolume, past), pad, len) !== Infinity);
}
function bodyDistance(a, p, past) {
  const c = setHeroCapsule(hurtVolume, a);
  const d = Math.max(0, Math.sqrt(segmentDistanceSq(p, p, c.a, c.b)) - c.radius);
  return past ? Math.min(d, bodyDistance(past, p)) : d;
}
// Yalnızca Arena botlarının doğrulanmış isabetleri karşılanabilir.
// Geri itmeye karşı kısa koruma (guard) ile bu aktif hamle birbirinden bağımsız.
const matchStats={incoming:[],dealt:{},zone:0,last:null};
function logDamage(a,by,key,amount){
  if(a===player){
    if(by==='zone')matchStats.zone+=amount;
    else if(by?.hero)matchStats.last=by.hero;
    const source=by==='rubble'?'Enkaz':by==='tram'?'Tramvay':by==='zone'?'Çember':by?.spec?.name||'Dron';
    const top=matchStats.incoming[0];
    if(top&&top.source===source&&key===top.key&&game.elapsed-top.at<.35){
      top.amount+=amount;top.at=game.elapsed;
    }else{
      matchStats.incoming.unshift({source,amount,key,at:game.elapsed});
      matchStats.incoming.length=Math.min(3,matchStats.incoming.length);
    }
  }else if(!by)matchStats.dealt[key]=(matchStats.dealt[key]||0)+amount;
}
const parry = { open: 0, cooldown: 0, success: 0 };
let swing=null;
const melee={kick:0, kind:'', grip:0, held:null, last:0, flash:0, damage:0};
function inReach(radius,cone,targets=bots) {
  const f=lookDir();
  let best=null,score=-Infinity;
  for(const b of targets) {
    if(b.hp<=0||b.hidden)continue;
    const ray=b.pos.clone().sub(player.pos), d=ray.length(), dot=ray.normalize().dot(f);
    if(d>radius || dot<cone || !clearShot(player.pos,ray,d))continue;
    if(dot-d*.025>score){best=b;score=dot-d*.025;}
  }
  return best;
}
function recordStrike(b,kind,damage) {
  melee.flash=.62;
  melee.damage=TRAINING?Math.round(damage*10)/10:Math.ceil(damage);
  melee.kind=kind;
  const pos=b.pos.clone();
  if(kind!=='throw'&&kind!=='spike')out.fx.push(['pressure',...player.pos.toArray(),...pos.toArray(),player.spec.color,kind==='kick']);
  out.fx.push(['strike',pos.x,pos.y,pos.z,player.spec.color,kind,1,player.pos.distanceToSquared(pos)>pressureRange**2]);
  shake=Math.max(shake,kind==='jab' ? .28:.66);
}
function releaseRival(throwing,down=false) {
  const b=melee.held;
  if(!b)return;
  melee.held=null; melee.grip=0;
  b.caught=false;
  if(!throwing || b.hp<=0){ if(!b.dummy)b.stun=.18;return; }
  const dir=down?new THREE.Vector3(0,-1,0):lookDir();
  dir.y=down?-1:dir.y+.05;
  b.guard=0;
  const before=b.hp;
  const power=titanForce(player);
  const hit=hurt(b,null,player.spec.damage*(down?1.72:1.38)*power,dir.normalize(),(down?138:player.spec.force*1.35)*power,.25,'G');
  if(hit&&!b.dummy&&player.hero==='titan')b.thrownFighter={power,down};
  if(down&&!b.dummy)b.spiked=true;
  recordStrike(b,down?'spike':'throw',b.dummy?b.lastDamage:before-b.hp);
  punchAnim=1; punchCd=.36;
  Sfx.punch(b.pos.clone(),true,player.hero);
}
function grabTarget(){
  const b=inReach(5.8,.32);
  return b&&(!b.dummy||TRAINING&&!practice.stats.online)&&!b.boss&&!b.charge&&!(b.hero==='pulse'&&b.ward)?b:null;
}
function canGrab(){
  if(['pulse','hukum','esik','volta','vega'].includes(player.hero))return true;
  if(!inp.touch||practice?.stats.online)return false;
  if(melee.held||held)return true;
  if(!(inp.grabTime>game.elapsed)){
    inp.grabTime=game.elapsed+.1;
    inp.near=!!((ARENA&&!dash.on&&!pound.on&&grabTarget())||nearestCar()||nearestPerson()||looseTarget());
  }
  return inp.near;
}
function tryGrab() {
  const b=grabTarget();
  if(!b)return false;
  if(!useEnergy(10))return true;
  b.thrownFighter=null;b.spiked=false;melee.held=b; melee.grip=2.25; b.caught=true;
  b.stun=0; b.knock=0; b.attack=null; b.windup=0; b.vel.set(0,0,0);
  Sfx.grab();
  return true;
}
function followGrip(b,dt) {
  // Sabit mankende G ile yakalama süresini ve hasarı ölç, konumunu koru.
  if(!b.dummy){
    const holdAt=player.pos.clone().addScaledVector(lookDir(),1.6);
    holdAt.y=Math.max(holdAt.y,terrainH(holdAt.x,holdAt.z)+1.1);
    const diff=holdAt.sub(b.pos);
    b.vel.set(0,0,0);
    slideFighter(b,diff.multiplyScalar(1-Math.exp(-dt*30)));
    b.tilt*=Math.exp(-dt*11); b.yaw=player.yaw+Math.PI;
  }
  if(!pound.on)melee.grip-=dt;
  if(!canAttack(player)||player.hp<=0||b.hp<=0||b.pos.distanceTo(player.pos)>7) releaseRival(false);
  else if(melee.grip<=0)releaseRival(true);
}
function closeStrike(b,kick) {
  const finish=kick;
  const dir=lookDir();
  const before=b.hp;
  if(finish){
    dir.y+=.2;
    b.guard=0;
    if(!melee.kick)melee.kick=.31;
  }
  const scale=finish?1.26:.8;
  const power=titanForce(player)*(player.hero==='solar'?1+Math.min(1,player.vel.length()/250):1);
  if(hurt(b,null,player.spec.damage*scale*power,dir.normalize(),finish?player.spec.force*1.22*power:0,finish ? .14:.37,finish?'K':'J')){
    if(!finish && !b.dummy && b.stun){b.vel.multiplyScalar(.12); b.vel.y=.7; b.knock=0;}
    recordStrike(b,finish?'kick':'jab',b.dummy?b.lastDamage:before-b.hp);
    return true;
  }
  return false;
}

function startParry() {
  if (player.ram || !ARENA || TRAINING || game.state !== 'play' || parry.cooldown || held || melee.held || dash.on || pound.on) return;
  if (!useEnergy(price.parry)) return;
  reveal(player);parry.open = .36;
  parry.cooldown = 1.8;
}
function deflect(bot, damage) {
  if (!parry.open || !canAttack(player) || !bots.includes(bot) || bot.hp <= 0) return false;
  const toward = bot.pos.clone().sub(player.pos).normalize();
  if (toward.dot(lookDir()) < .5) return false;
  parry.open = 0;
  parry.success = .72;
  arena.counters++;
  energy.v = Math.min(energy.max, energy.v + 16);
  slamCd = 0;
  const at = player.pos.clone().addScaledVector(toward, 1.15);
  out.fx.push(['counter', at.x, at.y, at.z, player.spec.color]);
  bolt(at, bot.pos, player.spec.color);
  Sfx.punch(at,true,player.hero);Sfx.deflect(at);
  shake = Math.max(shake, .38);
  hurt(bot, null, THREE.MathUtils.clamp(damage * .7, 12, 34)*titanForce(player), null, 0, 1);
  return true;
}
function hurt(a, by, damage, dir = null, speed = 0, stun = 0, ability='J') {
  if (a.hp <= 0 || a.invuln || game.state !== 'play') return false;
  const debris=by==='rubble',tram=by==='tram',environment=debris||tram||by==='zone';
  const source=environment?null:caster(by);
  if(!environment){
    if(source?.domain||typeof by==='string'&&zonesActive.some(z=>z.type==='dome'&&z.by===by&&source&&source.pos.distanceTo(z.p)<=z.radius))damage*=1.4;
    if(source?.hero==='volta'&&source.ult)damage*=1.3;
    if(source?.hero==='vega'&&source.pos.clone().sub(a.pos).normalize().dot(V3(-Math.sin(a.yaw),0,-Math.cos(a.yaw)))<-.25)damage*=1.25;
    if(a.domain)damage*=.6;
  }
  const hard = a.hero === 'titan';
  const isBotAttack = ARENA && a === player && !environment;
  if (isBotAttack && deflect(by, damage)) return false;
  if (isBotAttack) {
    parry.open=0;
    if(melee.held)releaseRival(false);
  }
  const scale = isBotAttack&&!FAIR ? ((RIVAL||BLOCK)?[.58,.82,1]:[.38,.58,.82])[DIFF] : 1;
  const crowd=BLOCK && !environment?.74:1;
  const protection=environment?1:skillRules[a.hero]?.armor??1;
  let incoming=damage*protection*crowd*scale;
  const front=a===player?lookDir():V3(-Math.sin(a.yaw),0,-Math.cos(a.yaw));
  if(a.ward>0&&!environment&&(dir?dir.dot(front)<0:!source||source.pos.clone().sub(a.pos).dot(front)>0)){
    const absorbed=Math.min(a.ward,incoming);
    a.ward-=absorbed;
    if(a===player)mastery.event(a.hero,'ward',game.elapsed,null,absorbed);
    if(!a.ward){
      a.gCd=8;a.wardT=0;
      Sfx.shieldEnd(a.pos,true);
      out.fx.push(['shieldEnd',...a.pos.toArray(),true]);
    }
    incoming-=absorbed;
    spawnParticles(a.pos,11,C(a.spec.color),6,.4,3);
    if(!incoming)return false;
  }
  if(!by&&a!==player&&incoming>0){
    const amount=player.hero==='solar'?damage/player.spec.beam:Math.hypot(player.vel.x,player.vel.z);
    mastery.event(player.hero,ability,game.elapsed,a.id,amount);
  }
  if((BLOCK||RIVAL)&&!a.dummy)logDamage(a,by,environment?'':ability,Math.min(incoming,a.hp));
  if(a.dummy){
    const rule=practice.stats.profile;
    incoming*=rule==='block'?.74:rule==='armor'?skillRules.titan.armor:1;
    a.lastDamage=incoming;
    practice.hit(a,incoming,game.elapsed,ability);
  }
  else{
    a.hp=Math.max(0,a.hp-incoming);
    if(a.hero==='hukum'&&!environment){
      if(a===player)mastery.event('hukum','ward',game.elapsed,null,incoming*.25);
      a.capacitor=Math.min(100,a.capacitor+incoming*.85);
      if(a===player)energy.v=Math.min(energy.max,energy.v+incoming*.28);
    }
  }
  if(BLOCK && !environment){
    a.attacker=by||player;
    a.attackedAt=game.elapsed;
  }
  a.recovery = 5;
  if ((a.hit <= 0 || speed) && !environment) {
    spawnParticles(a.pos, speed ? 15 : 5, SPARK, 9, 0.45, 6);
    if (a === player) {
      const jolt = speed ? 0.8 : 0.23;
      shake = Math.max(shake, jolt);
      if (MP) pvpHit = Math.max(pvpHit, jolt);
    }
    a.hit = 1;
    if(!environment){
      const source=by?.pos||(a===player?null:player.pos);
      const dx=dir?.x??(source?a.pos.x-source.x:0);
      const dz=dir?.z??(source?a.pos.z-source.z:0);
      const force=Math.min(1,.25+incoming/55+speed/310)/Math.max(.01,Math.hypot(dx,dz));
      a.impactX=(dx*Math.cos(a.yaw)-dz*Math.sin(a.yaw))*force;
      a.impactZ=(dx*Math.sin(a.yaw)+dz*Math.cos(a.yaw))*force;
      a.hitSeq++;
    }
  }
  if(a.dummy)return true; // Sabit hedefe darbe kaydedilir, hız aktarılmaz.
  // Titan hücum sırasında hasar alır ama küçük bir itiş koşuyu kesmez.
  if (stun && !a.ram) {
    a.stun = Math.max(a.stun, stun);
    a.charge = 0;
    if (a === player) { endDash(); pound.on = false; }
  }
  if (speed > 0 && dir && !a.guard && !a.ram) {
    if (a === player) { endDash(); pound.on = false; }
    a.charge = 0;
    a.guard = 0.65;
    const impulse = speed * (hard?.68:a.hero==='hukum'?.5:1);
    a.vel.copy(dir);
    if (a.vel.lengthSq() < 1e-4) a.vel.set(0, 1, 0);
    a.vel.normalize().y += 0.065;
    a.vel.normalize().multiplyScalar(impulse);
    a.knock = Math.min(1.45, 0.34 + impulse / 180);
    spawnRing(a.pos);
    Sfx.punch(a.pos,true,by?.hero);
  }
  if (a.stun || a.knock) { a.rock=a.leap=0;a.zip=a.hook=null;a.volley=0;a.burst=null; a.windup = 0; a.attack = null; }
  if (a.hp === 0) {
    if(a.ram)stopRam(a);
    a.rageT=a.rock=a.leap=0;
    if(BLOCK){
      const killer=debris||tram?null:environment?(game.elapsed-a.attackedAt<4?a.attacker:null):by||player;
      if(killer)killer.ko++;
      if(killer===player){arena.kills++;addScore(600);}
      arena.feed.unshift({from:killer?.hero,to:a.hero,at:game.elapsed,debris,tram});
      arena.feed.length=Math.min(arena.feed.length,3);
    }
    if (melee.held===a) releaseRival(false);
    if (a === player) {
      if (MP) {
        player.respawn = 3;
        endDash(); pound.on = false;
        if (by) mpOut.push({ k: 'ko', by });
        if (held) {
          // Elindeki aracın serbest kaldığını da diğer oyunculara ilet.
          const owner = curActor;
          curActor = 'me';
          energy.lockout = false; energy.v = Math.max(energy.v, COST.throw);
          throwHeld();
          curActor = owner;
        }
      } else if(LAB){
        labPractice=false;resetPractice(true);player.invuln=1;player.pressure=0;
        out.fx.push(['labHome']);
      } else finishArena(false);
    } else {
      if(!BLOCK){arena.kills++;player.ko++;addScore(600);}
      a.fallT = Math.min(0.65, a.knock);
    }
    spawnParticles(a.pos, 45, C(a.spec.color), 16, 1.1, 8);
    Sfx.boom(a.pos.clone(), 0.8);
  }
  return true;
}
// Bir ışının isabeti aynı taramanın alt örnekleri arasında tek defa sayılır.
function beamHits(victims, by, spec, o, f, len, dt, seen, past) {
  let nearest=Infinity;
  for (const a of victims) {
    if(a.hp<=0)continue;
    const hit=rayCapsule(o,f,setHeroCapsule(hurtVolume,a),.5,len);
    nearest=Math.min(nearest,hit);
    if(seen.has(a))continue;
    if(hit!==Infinity||(past&&rayCapsule(o,f,setHeroCapsule(hurtVolume,past),.5,len)!==Infinity)){
      seen.add(a);
      hurt(a, by, spec.beam * dt,null,0,0,'F');
    }
  }
  return nearest;
}
function meleeHits(victims, by, spec, center, f, past) {
  const power=attackPower(by);
  let landed = false;
  const reach = spec.id === 'titan' ? 4.6 : 3.6;
  const origin=center.clone().addScaledVector(f,-2.2);
  for (const a of victims) if (bodyDistance(a, center, past) <= reach) {
    if(MP||practice?.stats.online){
      const visible=pose=>{
        if(!pose||bodyDistance(pose,center)>reach)return false;
        const v=pose.pos.clone().sub(origin),d=v.length();
        return v.normalize().dot(f)>=.42&&clearShot(origin,v,d);
      };
      if(!visible(a)&&!visible(past))continue;
    }
    if (hurt(a, by, spec.damage*power, f, spec.force*power)){
      landed=true;
      if(by?.pos)out.fx.push(['pressure',...by.pos.toArray(),...a.pos.toArray(),spec.color,true]);
    }
  }
  return landed;
}
function shockHits(victims, by, center, radius, damage, force, past, ability='E') {
  for (const a of victims) {
    const d = bodyDistance(a, center, past);
    if (d > radius) continue;
    const k = 1 - 0.48 * d / radius;
    hurt(a, by, damage * k, a.pos.clone().sub(center).normalize(), force * k,0,ability);
  }
}
function speedHits(victims, by, a, b, damage, force, r, past, ability='V') {
  const f = b.clone().sub(a), len = f.length();
  if (len < 0.01) return;
  f.divideScalar(len);
  for (const victim of victims) if (!victim.guard && shotHit(victim, a, f, len, r, past)) {
    // Zırh savrulmayı önlese de aynı geçiş her fizik adımında tekrar hasar vermesin.
    if (hurt(victim, by, damage, f, force,0,ability)) victim.guard = .65;
  }
}
// Uçan gövde hızına bağlı sürüklenir. Yolun tamamı kapsül olarak taranır, böylece
// düşük FPS'te bile ince katlar atlanmaz ve hız taşıyıcıları kırarken azalır.
function moveKinetic(a, dt) {
  const knocked = a.knock > 0;
  if (!knocked && !a.charge) return false;
  const before = a.pos.clone();
  if (knocked) {
    a.vel.y -= 18 * dt;
    a.vel.multiplyScalar(Math.exp(-0.83 * dt));
    a.knock = Math.max(0, a.knock - dt);
  }
  brake(zone,a.pos,a.vel,dt);
  const goal = confine(zone,a.pos.clone().addScaledVector(a.vel, knocked ? dt : Math.min(dt, a.charge)));
  if (knocked && TERR.hasWater && before.y >= WATER_Y && goal.y < WATER_Y && TERR.waterAt(goal.x, goal.z) > 0.5) {
    const splash = goal.clone().setY(WATER_Y);
    spawnRing(splash);
    spawnParticles(splash, 25, GLASSC, 10, 0.8, 17);
    a.vel.multiplyScalar(0.56);
  }
  const ground = terrainH(goal.x, goal.z) + 1;
  if (goal.y < ground) {
    goal.y = ground;
    if(a.spiked) {
      a.spiked=false;
      out.fx.push(['pound',goal.x,goal.y,goal.z,13]);
      const k=a.thrownFighter?.power||1;
      remoteImpact(goal,6,'punch',new THREE.Vector3(0,-1,0),185*k);
      if(a.thrownFighter)impactCrater(goal.clone().setY(ground-.97),11,k);
      Sfx.boom(goal.clone(),1.6,'kinetic');
    }
    if (a.vel.y < -22) {
      spawnRing(goal);
      Sfx.rumble(goal, 1.1);
      a.vel.y *= -0.24;
      a.vel.multiplyScalar(0.7);
    } else a.vel.y = 0;
  }
  const actor = curActor;
  curActor = a === player ? 'me' : 'remote';
  const hits = breakThrough(a, goal);
  if (a === player) mpEmit({ k: 'k', a: before.toArray(), b: a.pos.toArray() });
  curActor = actor;
  if(knocked&&a.thrownFighter){
    const {power,down}=a.thrownFighter;
    // Hızlı fırlatmada iki fizik karesi arasındaki ilk gövdeye çarp.
    let other=null,d=Infinity;
    for(const b of bots)if(b!==a&&b.hp>0&&!b.invuln){
      const contact=segmentCapsule(before,a.pos,setHeroCapsule(hurtVolume,b),.65);
      if(contact<d){other=b;d=contact;}
    }
    if(other){
      hurt(other,null,29*power,a.vel.clone(),91*power,.18,'G');
      out.fx.push(['impact',...other.pos.toArray(),0xff7933,3.2]);
      Sfx.boom(other.pos,.65,'kinetic');
      a.vel.multiplyScalar(.6);
    }
    if(other||!a.knock||(down&&!a.spiked))a.thrownFighter=null;
  }
  if (knocked && hits) {
    a.vel.multiplyScalar(Math.exp(-Math.min(hits, 20) * 0.004));
    if (!a.wallT) {
      a.wallT = 0.14;
      out.fx.push(['dust', a.pos.x, a.pos.y, a.pos.z, 5]);
      Sfx.rumble(a.pos, Math.min(1.8, hits * 0.15 + 0.35));
    }
  }
  if (a.charge && (a.charge = Math.max(0, a.charge - dt)) === 0) a.vel.multiplyScalar(0.15);
  if (knocked && !a.knock) { a.spiked=false; a.vel.multiplyScalar(0.35); }
  return true;
}
function bolt(a,b,color,slot=-1,local=false) {
  out.fx.push(['bolt',a.x,a.y,a.z,b.x,b.y,b.z,color,slot,local]);
}
// Tek ışın yalnızca en öndeki fiziksel teması döndürür. Katları
// fizik motorunda kapalı olan uzaktaki binaları da yapı verisinden tara.
function roofDistance(B,ray,limit){
  const roof=B.hip;
  if(!roof||B.built&&B.hipRoot?.state!=='static')return Infinity;
  const d=roof.shape.castRay(ray,roof.pos,roof.quat,limit,true);
  return d>=0?d:Infinity;
}
function pendingDistance(B,o,f,limit){
  if(B.spec.bridge)return Infinity;
  // Geniş arama kutusu cepheden 1 m, çatıdan 1,5 m dışarı taşar.
  // Henüz ayrıntıları yüklenmeyen yapılarda çizilen kat planını kullan.
  let best=Infinity;
  const {foot,x0,z0}=B.spec;
  for(let j=0;j<foot.length;j++){
    const [l,r,a,b]=foot[j];
    const span=rayBox(o,f,x0+l*S,j*H,z0+a*S,x0+r*S,(j+1)*H,z0+b*S,limit);
    if(span)best=Math.min(best,span[0]);
  }
  return best;
}
function surfaceDistance(o,f,limit){
  const ray=new RAPIER.Ray(o,f);
  const hit=world.castRay(ray,limit,true,undefined,undefined,undefined,playerBody,c=>{
    const ref=colRef.get(c.handle);
    return c.handle===groundHandle||streetHandles.has(c.handle)||!!(ref?.ship||ref?.prop||ref?.chunk);
  });
  let best=hit?(hit.timeOfImpact??hit.toi):Infinity;
  // Yükseklik alanının iki üçgeni arasına denk gelen ışın.
  if(!hit&&f.y<0&&o.y+f.y*limit<=terrainH(o.x+f.x*limit,o.z+f.z*limit)){
    let lo=0,hi=limit;
    for(let i=0;i<16;i++){
      const d=(lo+hi)*.5;
      if(o.y+f.y*d>terrainH(o.x+f.x*d,o.z+f.z*d))lo=d;
      else hi=d;
    }
    best=hi;
  }
  for(const B of nearbyRay(o,f,Math.min(limit,best))){
    const maxT=Math.min(limit,best);
    const span=rayBox(o,f,B.minX,-.5,B.minZ,B.maxX,B.maxY,B.maxZ,maxT);
    if(!span)continue;
    best=Math.min(best,roofDistance(B,ray,maxT));
    if(!B.built&&!ensureBuilt(B)){
      best=Math.min(best,pendingDistance(B,o,f,maxT));
      continue;
    }
    const hits=[];
    traceStructure(B,o,f,maxT,span,hits,false,true);
    for(const h of hits)best=Math.min(best,h.toi);
  }
  return best;
}
function crosshair(range,requireHit=false){
  const o=camera.position.clone(),f=camera.getWorldDirection(V3());
  if(inp.sight){
    const eye=V3().fromArray(inp.sight),dir=V3().fromArray(inp.sight,3);
    if(eye.distanceToSquared(player.pos)<36**2&&dir.lengthSq()>.99&&dir.lengthSq()<1.01){
      o.copy(eye);f.copy(dir).normalize();
    }
  }
  const lock=focusTarget();
  if(lock&&player.pos.distanceTo(lock)<=range){
    const line=lock.clone().sub(o);
    if(surfaceDistance(o,line.clone().normalize(),line.length())===Infinity)return lock.clone();
  }
  const limit=range+o.distanceTo(player.pos);
  let best=surfaceDistance(o,f,limit),target=null;
  for(const a of [...bots,...peers]){
    if(a.hp<=0||a.hidden||a.pos.clone().sub(player.pos).dot(f)<=0)continue;
    const d=rayCapsule(o,f,setHeroCapsule(hurtVolume,a),0,Math.min(best,limit));
    if(d<best){best=d;target=a.pos;}
  }
  const point=target?.clone()||o.clone().addScaledVector(f,Math.min(best,limit));
  if(!Number.isFinite(best)||point.clone().sub(player.pos).dot(f)<=0||
     point.distanceTo(player.pos)>range+.001||requireHit&&!contains(zone,point.x,point.z)){
    // Serbest mermi menzilinin sonuna gidebilir. Sabit bir alan ise
    // boş havaya veya menzilin yapay bitiş noktasına bırakılamaz.
    return requireHit?null:player.pos.clone().addScaledVector(f,range);
  }
  return point;
}
function markPoint(range){
  const point=crosshair(range,true);
  if(!point)out.fx.push(['noTarget',range]);
  return point;
}
const zonesActive=[],soundWaves=[];
let raining=false;
function spawnArea(type,p,owner,by,dir,origin){
  if(zonesActive.length>=48)return;
  const z=area(type,p,owner,by,dir,raining&&['magnet','storm'].includes(type)?1.2:1,origin);
  if(type==='wire')for(const a of victimsFor(by))if(bodyDistance(a,p)<=z.radius)z.inside.add(a);
  zonesActive.push(z);
  return z;
}
function endsAt(by,type){
  return zonesActive.find(z=>z.by===by&&z.type===type);
}
function caster(by){
  return typeof by==='string'?peers.find(p=>p.id===by):by||player;
}
function burstAt(p,r,by,damage,force,key,color,stress){
  shockHits(victimsFor(by),by,p,r,damage,force,null,key);
  hitDrones(p,r);
  if(stress)remoteImpact(p,r*.64,'shot',null,stress);
  sweepDebris(p,r,Math.min(force*.36,32));
  out.fx.push(['nova',...p.toArray(),r,color]);
  Sfx.boom(p,Math.min(1.4,r*.1),'electric');
}
function pullObjects(p,r,magnetic=false){
  const near=collect(p,r);
  let left=32;
  for(const obj of [...near.props,...near.pieces]){
    if(left<=0)break;
    if(obj.state==='static'&&obj.type==='car')hitProp(obj,20,'slam',V3(0,1,0),6);
    if(!obj.body||!obj.body.isValid())continue;
    const vel=p.clone().sub(obj.body.translation());
    if(magnetic)vel.y+=5;
    obj.body.setLinvel(vel.multiplyScalar(3).clampLength(0,33),true);
    left--;
  }
}
function electric(a,by){
  if(a.dummy||!a.hp)return;
  a.staticT=2;
  if(a===player)energy.v=Math.max(0,energy.v-1.2);
  else a.stamina=Math.max(0,a.stamina-1.2);
  if(++a.stacks>=5){
    a.stacks=0;
    a.stun=1;a.attack=null;
    out.fx.push(['storm',...a.pos.toArray(),0]);
  }
}
function pulseZone(z,i){
  const {p,by,type,radius:r,owner}=z;
  const victims=victimsFor(by);
  if(type==='star'){
    const aim=owner===player?crosshair(300):null;
    z.contact=aim&&aim.distanceToSquared(p)<299.999**2?aim:null;
    const f=aim?aim.clone().sub(p).normalize():z.dir;
    if(typeof by==='string'&&owner){
      const cp=Math.cos(owner.pitch||0);
      f.set(-Math.sin(owner.yaw)*cp,Math.sin(owner.pitch||0),-Math.cos(owner.yaw)*cp);
    }
    z.dir.copy(f);
    if(!i)Sfx.ignition(p);
    for(const a of victims)if(shotHit(a,p,f,300,r))hurt(a,by,10.5,f,0,0,'B');
    if(LAB){
      z.contact=starBurn(p,f,z)||z.contact;
    }else for(const B of nearbyRay(p,f,300,r)){
      const span=rayBox(p,f,B.minX,-.5,B.minZ,B.maxX,B.maxY,B.maxZ,300);
      if(!span)continue;
      const c=p.clone().addScaledVector(f,span[0]+Math.min(3,(span[1]-span[0])*.5));
      impactStructures(c,5,'shot',f,520);
      if(!i||i%4===0)spawnParticles(c,10,SPARK,12,.4,4);
    }
    hitDronesRay(p,f,300,r);
    if(i%6===0)Sfx.rumble(p,.7);
    return;
  }
  if(type==='orbit'){
    const ang=i*2.39996,offset=(i%4)*3.2;
    const q=p.clone().add(V3(Math.cos(ang)*offset,0,Math.sin(ang)*offset));
    if(offset){
      // Çatının dışına taşan bombardıman boşlukta patlamasın.
      const above=q.clone().addScaledVector(UP,2);
      const drop=surfaceDistance(above,V3(0,-1,0),Math.max(4,above.y+50));
      if(!Number.isFinite(drop))return;
      q.y=above.y-drop;
    }
    out.fx.push(['skyfall',...q.toArray(),i]);
    burstAt(q,9,by,15,18,'B',0x6fffff,460);
    return;
  }
  const inside=victims.filter(a=>a.hp>0&&bodyDistance(a,p)<=r);
  if(type==='storm'){
    // Doğrudan seçilen rakip alanı terk edene kadar önceliklidir.
    // Bir yüzey seçildiyse ilk darbe oraya iner, sonraki darbeler
    // yakındaki rakiplere sıçrar. Yıkılan cephe altında yeni temas ara.
    if(!i)z.primary=inside.find(a=>bodyDistance(a,p)<.01);
    let q=p;
    if(i&&z.primary&&inside.includes(z.primary))q=z.primary.pos.clone();
    else if(i&&inside.length&&i%2)q=inside[((i-1)/2)%inside.length].pos.clone();
    else if(i){
      const start=p.clone().addScaledVector(z.dir,-.35);
      if(surfaceDistance(start,z.dir,.7)===Infinity){
        const down=V3(0,-1,0),drop=surfaceDistance(p,down,Math.max(1,p.y+50));
        if(!Number.isFinite(drop))return;
        q=p.clone().addScaledVector(down,drop);
      }
    }
    out.fx.push(['storm',...q.toArray(),0]);
    burstAt(q,5,by,10*z.damageScale,0,'B',0xaf91ff,375);
    for(const a of inside)if(bodyDistance(a,q)<=5)electric(a,by);
    return;
  }
  if(type==='void'||type==='gravity'||type==='magnet'){
    pullObjects(p,r,type!=='void');
    if(type==='void'&&!(i%3))impactStructures(p,r*.67,'shot',V3(0,1,0),120);
  }
  if(type==='wire')out.fx.push(['blades',...p.toArray(),r]);
  for(const a of inside){
    switch(type){
      case 'wire': hurt(a,by,13,null,0,0,'B');break;
      case 'void': hurt(a,by,5,null,0,0,'B');break;
      case 'blades': hurt(a,by,6,null,0,0,'E');break;
      case 'magnet':
        a.slowed=.52;
        if(hurt(a,by,4*z.damageScale,null,0,0,'E'))electric(a,by);
        break;
      case 'portal':
        if(hurt(a,by,15,null,0,0,'V'))out.fx.push(['nova',...p.toArray(),3,0x56ffbd]);
        break;
    }
  }
  if(type==='blades'||type==='magnet')hitDrones(p,r);
}
function closeZone(z){
  const {p,by,radius:r}=z;
  if(z.type==='void')burstAt(p,r,by,64,120,'B',0x75ffd5,710);
  if(z.type==='gravity'){
    for(const a of victimsFor(by))if(bodyDistance(a,p)<r+1){
      if(!a.dummy)slideFighter(a,V3(0,-Math.max(0,a.pos.y-terrainH(a.pos.x,a.pos.z)-1),0));
      hurt(a,by,47,V3(0,-1,0),72,.45,'E');
    }
    remoteImpact(p,7,'slam',null,400);
    out.fx.push(['nova',...p.toArray(),r,0x73ffee]);Sfx.slam();
  }
}
function advanceAreas(dt){
  for(let i=zonesActive.length-1;i>=0;i--){
    const z=zonesActive[i],{by,type,p,radius:r}=z;
    curActor=by===null?'me':typeof by==='string'?'remote':'env';
    if(typeof by==='string')z.owner=caster(by);
    if(z.cancel||z.owner?.hp<=0){zonesActive.splice(i,1);continue;}
    if(type==='star'&&z.owner===player&&z.t<z.delay)camera.getWorldDirection(z.dir);
    const done=stepArea(z,dt,pulseZone);
    if(type==='wire'||type==='gravity'||type==='void'){
      for(const a of victimsFor(by)){
        if(a.dummy||!a.hp||a.invuln)continue;
        const v=p.clone().sub(a.pos),d=v.length();
        if(type==='wire'){
          if(d<=r)z.inside.add(a);
          if(!z.inside.has(a)||d<=r-.8)continue;
          v.setLength(d-r+.8);a.vel.multiplyScalar(.2);
        }else{
          if(d>r)continue;
          if(type==='gravity'){v.x=v.z=0;v.y+=5;a.stun=.1;a.vel.set(0,0,0);}
          v.multiplyScalar(1-Math.exp(-dt*(type==='void'?5:7)));
        }
        slideFighter(a,v);
        constrainActor(zone,a);
        if(a===player)playerBody.setNextKinematicTranslation(a.pos);
      }
    }
    if(done){closeZone(z);zonesActive.splice(i,1);}
  }
}
function applyPower(source,by,spec,o,f,points,victims,past){
  const hero=spec.id;
  out.fx.push(['power',...o.toArray(),hero,...f.toArray()]);
  spawnParticles(o,28,C(spec.color),7,.75,2);
  if(hero==='titan'){
    if(source)source.rageT=titan.duration;
    else remoteRage.set(by,game.elapsed+titan.duration);
    out.fx.push(['fault',...o.toArray(),5]);Sfx.rumble(o,1.35);
    return;
  }
  if(hero==='vortex'){
    const end=points[0]||o.clone().addScaledVector(f,72);
    speedHits(victims.filter(a=>bodyDistance(a,end,past)>17),by,o,end,42,116,6,past,'B');
    openCyclone(spec,end,by,victims,o);
    return;
  }
  const type={solar:'star',vega:'wire',volta:'storm',pulse:'orbit',esik:'void',hukum:'dome'}[hero];
  const p=['wire','orbit','void','storm'].includes(type)?points[0]||o:o;
  spawnArea(type,p,source,by,f,o);
  if(source){
    source.ult=areas[type].duration;
    if(hero==='hukum')source.flight=true;
  }
  Sfx.rumble(p,1.1);
}
function castPower(a,f,aim=null){
  if(!canAttack(a)||a.powerCd)return;
  if(a===player){
    updateCamera();
    const range=a.spec.ranges?.power;
    aim=range?markPoint(range):crosshair(125);
    if(!aim||!useEnergy(energyCost(a.spec,'power')))return;
    if(['volta','esik'].includes(a.hero))mastery.reset();
    reveal(a);endDash();pound.on=false;
    f=aim.clone().sub(a.pos).normalize();
  }
  a.burst=null;a.hook=null;a.volley=0;
  a.powerCd=a.spec.cooldown;a.castAge=0;a.powerT=.55;
  const points=aim?[aim]:[];
  if(a===player){
    mpEmit({k:'b',c:a.pos.toArray(),f:f.toArray(),h:a.hero,ends:points.map(p=>p.toArray())});
    shake=Math.max(shake,.7);
  }
  applyPower(a,a===player?null:a,a.spec,a.pos,f,points,victimsFor(a));
}
// Bir darbenin yönü çıkış anında sabitlenir. Sonraki nişan hareketi
// yalnızca yeni darbeleri yönlendirir. Tuş bırakıldığında yoldakiler sürer.
const roomEchoes=[];
function emitSonic(by,p,dir){
  if(soundWaves.length>=sonic.capacity||dir.lengthSq()<.99)return;
  const limit=Math.min(sonic.range,surfaceDistance(p,dir,sonic.range));
  if(LAB){
    // Two side paths estimate how confined this pulse is. Delay a short
    // reflection instead of playing it at the same instant as the source.
    const side=V3(-dir.z,0,dir.x).normalize();
    if(side.lengthSq()>.9){
      const a=surfaceDistance(p,side,12),b=surfaceDistance(p,side.negate(),12);
      const gap=Math.min(a,b);
      if(gap<11)roomEchoes.push({at:game.elapsed+.032+gap*2/343,p:p.clone(),gain:.32*(1-gap/12)});
    }
  }
  soundWaves.push({by,p,dir,limit,age:0,reach:0,scanned:0,seen:new Set()});
  Sfx.pressurePulse(p);
}
function stepSonic(dt){
  const saved=curActor,v=V3();
  for(let i=soundWaves.length-1;i>=0;i--){
    const w=soundWaves[i],{by,p,dir,limit,seen}=w;
    w.age+=dt;
    if(w.age>=limit/sonic.speed+sonic.tail){soundWaves.splice(i,1);continue;}
    const prev=w.reach;
    if(prev>=limit)continue;
    curActor=by===null?'me':'remote';
    w.reach=Math.min(limit,w.age*sonic.speed);
    // Her adımda kat edilen aralığı tara. Bir hedef, dalgayla birlikte
    // uzaklaşsa dahi bu darbenin hasarını ve itişini yalnız bir kez alır.
    function crosses(obj,pos,from=prev,pad=0){
      if(seen.has(obj))return false;
      v.copy(pos).sub(p);
      const d=v.length();
      if(d+pad<from||d-pad>w.reach||v.dot(dir)<d*sonic.cosine)return false;
      if(!clearShot(p,v.normalize(),Math.max(0,d-pad)))return false;
      seen.add(obj);return true;
    }
    for(const a of victimsFor(by)){
      if(!a.hp||!crosses(a,a.pos,prev,.3))continue;
      if(hurt(a,by,sonic.damage,dir,29,0,'E')){
        if(!a.dummy)a.vel.addScaledVector(dir,4);
        Sfx.sonicHit(a.pos);
      }
    }
    for(const d of drones)if(d.alive&&crosses(d,d.pos,prev,1.3))killDrone(d);
    // Enkaz için geniş faz sorgusunu darbe başına en çok beş kez çalıştır.
    if(w.reach-w.scanned>=7||w.reach>=limit){
      const mid=(w.scanned+w.reach)*.5;
      const radius=Math.hypot(w.reach*sonicAperture,mid-w.scanned*sonic.cosine);
      const near=collect(v.copy(p).addScaledVector(dir,mid),radius);
      if(LAB){
        // Camla engellenen ilk darbe, arkadaki mobilyayı da devirmesin.
        // Sorgular bittiğinde aynı dalga cephesindeki parçaları birlikte bırak.
        const impacted=[];
        for(const e of buildings[0].elems){
          if(e.state!=='static'||e.type!=='panel')continue;
          const item=e.items[0],glass=e.glass?.alive;
          if(!glass&&(e.guard||!furnishings[item?.m]||item.mass>.15))continue;
          const at=glass?e.glass.pos:e.pos;
          const pad=glass?Math.min(1.52,e.glass.size.x*.46):e.half.length();
          if(crosses(e,at,w.scanned,pad))impacted.push(e);
        }
        for(const e of impacted){
          if(e.glass){
            out.fx.push(['strain',...e.glass.pos.toArray(),.44]);
            shatterGlass(e,e.glass.pos);
          }else{
            refinePanel(e);
            const offset=e.pos.clone().sub(p);
            const pressure=Math.pow(Math.max(0,offset.normalize().dot(dir)),4)/(1+p.distanceTo(e.pos)*.068);
            const force=Math.min(14,1.66*pressure/e.items[0].mass);
            out.fx.push(['labDust',...e.pos.toArray(),1.8,pressure,dir.x*force,dir.z*force]);
            knockItem(e,e.items[0],'sonic',dir,force,p);
            settlePanel(e);
          }
        }
      }
      for(const pr of near.props)if(pr.state!=='gone'&&crosses(pr,propCenter(pr),w.scanned,pr.half.length()))
        hitProp(pr,6,'shot',dir,10);
      let budget=16;
      for(const pc of near.pieces)if(pc.alive&&crosses(pc,pc.body.translation(),w.scanned,.25)){
        pushBody(pc.body,dir,LAB?Math.min(14,5.3/Math.sqrt(.16+pc.body.mass())):9);
        if(!--budget)break;
      }
      w.scanned=w.reach;
    }
    if(w.reach===limit&&limit<sonic.range)Sfx.sonicHit(p.clone().addScaledVector(dir,limit));
  }
  curActor=saved;
}
// E ve G basılı tutma davranışları. Kısa basış da ilk fizik adımında çözülür.
function areaSkill(id,by,p,dir,point){
  const owner=caster(by);
  if(id==='hukum'){
    burstAt(p,16,by,43,126,'E',0x46ff98,430);
    out.fx.push(['impact',...p.toArray(),0x67ffaf,11]);
  }else if(id==='vega')spawnArea('blades',p,owner,by);
  else if(id==='volta')spawnArea('magnet',point,owner,by,dir,p);
  else if(id==='esik'){
    const g=endsAt(by,'gravity');
    if(g){g.t=g.duration;g.index=Math.ceil(g.duration/g.interval);}
    else spawnArea('gravity',point,owner,by);
  }else if(id==='solar')emitSonic(by,p,dir);
}
function doExtra(){
  const a=player,id=a.hero;
  if(id==='esik'&&endsAt(null,'gravity')){
    areaSkill('esik',null,a.pos);
    mpEmit({k:'s',c:a.pos.toArray(),p:a.pos.toArray()});return;
  }
  if(slamCd)return;
  updateCamera();
  const range=a.spec.ranges?.slam;
  const mark=range?markPoint(range):null;
  if((range&&!mark)||!useEnergy(energyCost(a.spec,'slam')))return;
  reveal(a);
  slamCd=({hukum:5,vega:7,volta:10,esik:10,pulse:10,solar:3})[id];
  if(id==='solar'){a.sonic=sonic.duration;a.sonicBeat=0;a.pulses=0;return;}
  a.seismic=.5;
  if(id==='pulse'){a.marks=[];return;}
  const p=mark||crosshair(90),f=p.clone().sub(a.pos).normalize();
  areaSkill(id,null,a.pos,f,p);
  mpEmit({k:'s',c:a.pos.toArray(),p:p.toArray(),f:f.toArray()});
  Sfx.crack(a.pos);
}
function salvoAt(by,p,aim,marks){
  const spec=heroById('pulse'),hits=new Map();
  const w={...spec.weapon,speed:118,blast:4.5,radius:.64,range:310,stress:235,damage:9};
  for(let i=0;i<12&&shots.length<80;i++){
    const target=marks[i%marks.length],dest=target?.pos||aim;
    const v=dest.clone().sub(p).normalize();
    v.x+=(i%2?1:-1)*.57;v.y+=.45+(i%3)*.14;
    shots.push({id:++shotSerial,spec,by,origin:p.clone(),p:p.clone(),v:v.normalize().multiplyScalar(65),
      left:w.range,bonus:0,w,power:1,missile:true,hits,delay:i*.058,target,dest:dest.clone()});
  }
  Sfx.weapon(p,'pulse');
}
function channelG(){
  const a=player,id=a.hero;
  if(a.gCd||a.link||a.ward)return;
  if(id==='pulse'){
    a.ward=100;a.wardT=.16;Sfx.grab();return;
  }
  const b=inReach(id==='esik'?60:id==='hukum'?30:25,.79,MP?peers:bots);
  if(id==='hukum'||id==='vega'||(id==='esik'&&b)){
    if(!b||!useEnergy(7))return;
    reveal(a);
    a.link=b;a.linkSend=0;a.linkT=id==='hukum'?4:id==='vega'?.45:2;
    a.gCd=id==='hukum'?10:7;
    if(id==='hukum')Sfx.latch(b.pos,1);
    else Sfx.grab();
    return;
  }
  if(id==='volta'||id==='esik'){
    a.liftObjects=true;a.gCd=5;a.gather=0;a.payload=[];
    Sfx.grab();return;
  }
  grabOrThrow();
}
function channels(dt){
  const a=player,ok=inp.locked&&canAttack(a),g=ok&&inp.keys.has('KeyG');
  if(a.sonic){
    const initial=a.sonic===sonic.duration;
    if(!ok||(!initial&&!inp.keys.has('KeyE')))a.sonic=0;
    else{
      if(sonic.duration-a.sonic+1e-6>=a.pulses*sonic.interval){
        const p=a.pos.clone().addScaledVector(UP,.43);
        const f=crosshair(sonic.range).sub(p).normalize();
        a.sonicBeat=sonic.interval;a.pulses++;
        emitSonic(null,p,f);
        mpEmit({k:'s',c:p.toArray(),f:f.toArray()});
      }
      a.sonic=a.sonic<=dt+1e-6?0:a.sonic-dt;
    }
  }
  if(a.marks){
    if(!ok){a.marks=null;return;}
    const f=lookDir();
    for(const b of [...bots,...peers]){
      if(!b.hp||b.hidden||a.marks.includes(b)||a.marks.length>=6)continue;
      const v=b.pos.clone().sub(a.pos),d=v.length();
      if(d<=300&&(v.normalize().dot(f)>.92||inp.focus===b.id)&&clearShot(a.pos,v,d))a.marks.push(b);
    }
    if(!inp.keys.has('KeyE')){
      const p=crosshair(300);
      salvoAt(null,a.pos,p,a.marks);
      mpEmit({k:'s',c:a.pos.toArray(),p:p.toArray()});
      a.marks=null;
    }
  }
  if(a.hero==='pulse'&&a.ward){
    if(g)a.wardT=.15;
    else{a.ward=a.wardT=0;a.gCd=8;}
  }
  if(a.link){
    const b=MP?peers.find(p=>p.id===a.link.id):a.link;
    if(!b||b.hidden){a.link=null;return;}
    a.link=b;
    const v=b.pos.clone().sub(a.pos),d=v.length(),drain=a.hero==='hukum',chain=a.hero==='vega';
    const connected=ok&&b.hp&&d<=(drain?30:60)&&clearShot(a.pos,v.normalize(),d);
    const release=(a.linkT-=dt)<=0||(!chain&&!g);
    if(connected&&MP){
      if((a.linkSend-=dt)<=0||release){
        a.linkSend+=.1;
        mpEmit({k:'s',op:'link',target:b.id,c:a.pos.toArray(),f:lookDir().toArray(),release});
      }
    }else if(connected){
      if(drain){
        const before=b.hp,amount=Math.min(22*dt,b.hp);
        if(hurt(b,null,amount,null,0,0,'G')){
          a.hp=Math.min(a.maxHp,a.hp+(b.dummy?b.lastDamage:before-b.hp)*.5);
          if(!b.dummy)b.stamina=Math.max(0,b.stamina-dt*12);
        }
      }else if(release){
        const f=lookDir().multiplyScalar(chain?-1:1);f.y+=.32;
        b.guard=0;hurt(b,null,chain?32:39,f,93,.22,'G');
      }else if(!b.dummy){
        const goal=a.pos.clone().addScaledVector(lookDir(),chain?1.8:6);
        if(!chain)goal.y+=2;
        b.stun=.12;b.vel.set(0,0,0);
        slideFighter(b,goal.sub(b.pos).multiplyScalar(1-Math.exp(-dt*12)));
      }
    }
    if(!connected||release)a.link=null;
  }
  if(a.liftObjects){
    const goal=a.pos.clone().addScaledVector(lookDir(),5);goal.y+=2;
    if((a.gather-=dt)<=0){
      a.gather=.16;
      const near=collect(a.pos,a.hero==='esik'?60:22);
      for(const obj of [...near.props,...near.pieces]){
        if(a.payload.length>=8)break;
        if(a.payload.includes(obj))continue;
        if(obj.type==='car'&&obj.state==='static')hitProp(obj,5,'shot',V3(0,1,0),7);
        if(obj.body&&obj.body.isValid())a.payload.push(obj);
      }
    }
    const end=g?null:crosshair(60);
    for(const obj of a.payload){
      if(!obj.body?.isValid())continue;
      const pos=obj.body.translation();
      const v=g?goal.clone().sub(pos).multiplyScalar(6).clampLength(0,55):end.clone().sub(pos).setLength(108);
      if(!g)v.y+=4.905*Math.min(.6,end.distanceTo(pos)/108);
      obj.body.setLinvel(v,true);
      if(!g&&obj.type==='car')Object.assign(obj,{thrown:true,thrownT:0,prevV:v.clone(),prevPos:propCenter(obj),thrownBy:'me',thrower:null,throwPower:1});
    }
    if(!g){
      if(ok&&(a.payload.length||TRAINING)){
        const dir=end.clone().sub(a.pos).normalize();
        const possible=bots.filter(b=>clearShot(a.pos,dir,a.pos.distanceTo(b.pos)));
        speedHits(possible,null,a.pos,end,34,60,2,null,'G');
        bolt(a.pos,end,a.spec.color);
      }
      a.payload=null;a.liftObjects=false;
    }
  }
}
function reveal(a){a.hidden=false;a.still=0;}
function kitTick(a,dt){
  for(const k of ['gCd','ult','staticT'])a[k]=Math.max(0,a[k]-dt);
  if(!a.staticT)a.stacks=0;
  a.suppressed=false;a.domain=false;
  for(const z of zonesActive)if(z.type==='dome'&&a.pos.distanceToSquared(z.p)<=z.radius*z.radius){
    if(z.owner===a)a.domain=true;
    else a.suppressed=true;
  }
  if(a.hero==='vega'){
    if(a.charges<3&&a.moveCd===0&&++a.charges<3)a.moveCd=3;
    if(!a.hidden){
      if(a.vel.lengthSq()>.04||a.burst||a.hook||a.attack||a.link||endsAt(a===player?null:a,'blades'))a.still=0;
      else if((a.still+=dt)>=5-1e-8)a.hidden=true;
    }
  }
  if(a.hero==='pulse'){
    if(a.hp>0&&!a.recovery)a.hp=Math.min(a.maxHp,a.hp+dt*5);
    if(a.shotCd<=0&&(a!==player||!inp.heat))a.heat=Math.max(0,a.heat-dt*.57);
  }
  if(a.hero==='hukum'&&a.capacitor>=100&&a.hp>0){
    a.capacitor=0;
    burstAt(a.pos,10,a===player?null:a,25,59,'passive',a.spec.color,140);
  }
}
// Boğaz'ın büyük kısmı köprünün sınır kutusu içinde. Köprü için sadece gerçek
// taşıyıcıları, gökdelenler için bulunduğumuz katın kademeli planını denetle.
function structureOverlap(B, p, pad) {
  if (B.maxY < p.y - pad || p.y < -pad) return false;
  if (B.spec.bridge) {
    if (bridgeDist(B, p.x, p.z) > pad + 6) return false;
    for (const e of B.elems) if (e.state === 'static' && elemDist(e, p) < pad) return true;
    return false;
  }
  const { x0, z0, foot } = B.spec;
  const [x1, x2, z1, z2] = foot[THREE.MathUtils.clamp(Math.floor((p.y - pad) / H), 0, foot.length - 1)];
  return p.x >= x0 + x1 * S - pad && p.x <= x0 + x2 * S + pad &&
    p.z >= z0 + z1 * S - pad && p.z <= z0 + z2 * S + pad;
}
// Boş bir çıkış noktası ara. Sokak kalmadıysa en yakın çatının üstüne çık.
function clearSpawn(p, opponent = false) {
  p=confine(zone,p.clone(),opponent?15:3);
  const pos = p.clone();
  let roof = Math.max(p.y, terrainH(p.x, p.z) + 3), fallback = null;
  for (let i = 0; i < 19; i++) {
    pos.set(p.x + Math.sin(i * 2.4) * i * 1.6, p.y, p.z + Math.cos(i * 2.4) * i * 1.6);
    confine(zone,pos,3);
    pos.y = Math.max(pos.y, terrainH(pos.x, pos.z) + 3);
    let blocked = ships.some(sh => shipOverlap(sh, pos, 2));
    for (const B of nearbyBounds(pos.x - 1.5, pos.z - 1.5, pos.x + 1.5, pos.z + 1.5)) {
      if (!structureOverlap(B, pos, 1.5)) continue;
      blocked = true;
      if (!i) roof = Math.max(roof, B.maxY + 3);
    }
    if (blocked) continue;
    if (opponent) {
      if (bots.some(b => b.hp > 0 && b.pos.distanceToSquared(pos) < 36)) continue;
      const line = pos.clone().sub(player.pos), distance = line.length();
      if (distance < 9) continue;
      if (!BLOCK && !clearShot(player.pos, line.normalize(), distance)) {
        fallback ||= pos.clone();
        continue;
      }
    }
    return pos;
  }
  return fallback || pos.copy(p).setY(roof);
}
function deployPlayer() {
  const angle = spawnSlot * 2.4;
  const offset = spawnSlot ? 10 + spawnSlot * 0.7 : 0;
  const p = new THREE.Vector3(...START.p).add(new THREE.Vector3(Math.cos(angle) * offset, spawnSlot * 0.65, Math.sin(angle) * offset));
  player.pos.copy(clearSpawn(p));
  player.vel.set(0, 0, 0);
  playerBody.setTranslation(player.pos, true);
  playerBody.setNextKinematicTranslation(player.pos);
  for (const h of history) h.t = -1;
}
const remoteRage=new Map();
function attackPower(by){
  if(typeof by==='string')return remoteRage.get(by)>game.elapsed?titan.multiplier:1;
  return titanForce(by||player);
}
function updateCombat(dt) {
  for(const [id,until] of remoteRage)if(until<=game.elapsed)remoteRage.delete(id);
  fighterTimers(player, dt);
  if(player.release)player.release=Math.max(0,player.release-dt);
  if (ARENA) {
    melee.flash=Math.max(0,melee.flash-dt);
    melee.kick=Math.max(0,melee.kick-dt);
    parry.open = Math.max(0, parry.open - dt);
    parry.cooldown = Math.max(0, parry.cooldown - dt);
    parry.success = Math.max(0, parry.success - dt);
  }
  if (player.respawn > 0) {
    player.respawn = Math.max(0, player.respawn - dt);
    if (!player.respawn) {
      deployPlayer();
      initFighter(player, player.hero);
      player.invuln = 2;
      energy.v = 100; energy.lockout = false;
      spawnRing(player.pos);
    }
  }
  if (MP) {
    const sample = history[historyCursor++ % history.length];
    sample.t = nowS(); sample.pos.copy(player.pos);
    sample.hero = player.hero; sample.yaw = player.yaw; sample.tilt = player.tilt;
  }
  if (!BLOCK && (ARENA || MP) && player.hp > 0 && !player.recovery) player.hp = Math.min(player.maxHp, player.hp + dt * (player.hero==='pulse'?0:MP ? 9 : 4));
}
function finishArena(won) {
  if (game.state !== 'play') return;
  game.state = won ? 'won' : 'lost';
  if (won) Sfx.win(); else Sfx.lose();
  Sfx.laser(false);
  const stars = won ? 1 + Number(arena.counters>=3) + Number(game.elapsed<=120) : 0;
  game.endInfo = { stats:matchStats,arena: true, place:1+bots.filter(b=>b.hp>0).length, story:STORY, stage:campaign.stage, health:player.hp/player.maxHp, won, stars, dronesOn:DRONES_ON, wave: arena.wave, kills: arena.kills, counters: arena.counters, drones: game.dronesDown || 0,
    time: game.elapsed, elapsed: game.elapsed, score: Math.round(score.pts) };
}
function resetPractice(home){
  if(melee.held)releaseRival(false);
  mastery.reset();
  practice?.reset(game.elapsed);
  player.castAge=undefined;player.chainAim=null;
  out.fx.length=out.particles.length=0;
  for(const b of bots){
    b.hp=b.maxHp;
    b.hit=b.guard=b.damage=b.slowed=b.stacks=b.staticT=0;
    b.hitAt=-10;
  }
  // Önceki denemenin gecikmiş alan darbeleri ve mermileri yeni sayaca girmesin.
  endDash();
  shots.length=fields.length=waves.length=soundWaves.length=zonesActive.length=fissures.length=0;
  pound.on=false;
  swing=null;
  punchCd=slamCd=punchAnim=flashT=shake=0;
  melee.kick=melee.flash=melee.damage=0;
  player.vel.set(0,0,0);
  if(home){
    player.pos.fromArray(LAB?START.p:rangeStart);
    player.prev.copy(player.pos);
    player.yaw=LAB?START.yaw:0;player.pitch=LAB?labPitch:0;player.tilt=inp.focus=0;
    playerBody.setTranslation(player.pos,true);
    playerBody.setNextKinematicTranslation(player.pos);
  }
  initFighter(player,player.hero);
  inp.trigger=false;
  energy.v=energy.max;
  energy.lockout=false;
  energy.idle=0;
  updateHeat(0,false);
}
function spawnTargets(){
  for(const [x,z] of stations){
    const b=initFighter({id:++botSerial,dummy:true,pos:V3(x,1,z),vel:V3(0,0,0),
      yaw:Math.atan2(x-rangeStart[0],z-rangeStart[2]),tilt:0,punchAnim:0},'solar');
    // Nötr, zırhsız standart gövde. Düşman yapay zekâsı çalıştırılmaz.
    b.hero='dummy';
    b.hp=b.maxHp=targetHP;
    b.damage=0;
    b.hitAt=-10;
    bots.push(b);
  }
}
function spawnWave() {
  if(LAB)return;
  const wave = ++arena.wave;
  const order = ['titan','solar','esik','hukum','vega','volta','vortex','pulse'].filter(isPlayable);
  if(BLOCK){
    order.filter(id=>id!==player.hero).forEach((id,i)=>{
      const [x,z]=(CITY.spawns??spawns)[i+1];
      const b=opponent(id,V3(x,3,z),[.82,1,1.12][DIFF],i);
      b.wait=1.68+i*.14;
      b.powerCd=3+i*.97;
      b.yaw=Math.atan2(x,z);
    });
    return;
  }
  if(wave===3 && Math.random()<.5)order.push(...order.splice(3,2));
  const other = order.filter(id => id !== player.hero);
  const f = lookDir(), right = new THREE.Vector3(Math.cos(player.yaw), 0, -Math.sin(player.yaw));
  for (let i = 0; i < wave; i++) {
    const id = RIVAL || other[((wave - 1) * wave / 2 + i) % other.length];
    const p = player.pos.clone().addScaledVector(f, 19 + i * 5).addScaledVector(right, (i - (wave - 1) / 2) * 15);
    const b=opponent(id,p,FAIR?1:(RIVAL?[.82,1,1.16]:[.39,.55,.74])[DIFF],i);
    if(RIVAL){b.wait=.65;b.powerCd=1.55;}
  }
}
// Bölüm hedeflerini dünya koordinatlarında tut. Çok hızlı uçuşta halkayı
// kaçırmamak için önceki konumdan yeni konuma kadar tüm yolu denetle.
function startChapter() {
  const forward = new THREE.Vector3(-Math.sin(player.yaw),0,-Math.cos(player.yaw));
  const side = new THREE.Vector3(-forward.z,0,forward.x);
  campaign.route = chapter.route.map(([along,y,offset]) => {
    const p=player.pos.clone().addScaledVector(forward,along).addScaledVector(side,offset);
    p.y=player.spec.jump ? terrainH(p.x,p.z)+3 : y;
    return clearSpawn(p);
  });
  campaign.stage='signal';
  campaign.target=campaign.route[0].toArray();
  player.invuln=2;
}
function opponent(id,location,scale,i=0) {
  const b=initFighter({
    id: ++botSerial, pos: clearSpawn(location,true), vel: new THREE.Vector3(), yaw:player.yaw+Math.PI,
    tilt:0, punchAnim:0, turn:i%2?1:-1, wait:1.25+i*.75, dodge:0, dodgeT:2+i, fallT:0,
  },id,scale);
  b.powerCd=4.5+i*1.5;
  bots.push(b);
  return b;
}
function showBoss() {
  campaign.stage='boss';
  campaign.target=null;
  campaign.timer=3;
  player.hp=Math.min(player.maxHp,player.hp+player.maxHp*.45);
  energy.v=100; energy.lockout=false;
  const start=player.pos.clone().addScaledVector(lookDir(),24);
  const b=opponent(chapter.body,start,[1.18,1.6,2][DIFF]+chapterIndex*.28);
  b.boss=true; b.wait=2.8;
  b.powerCd=6;
  campaign.bossId=b.id;
  arena.wave=2;
  Sfx.rumble(b.pos.clone(),1.1);
}
function stepObjective(dt) {
  const route=campaign.route;
  const p=route[campaign.index];
  const track=new THREE.Line3(player.prev,player.pos);
  const d=track.distanceSq()<1e-9 ? player.pos.distanceTo(p) : track.closestPointToPoint(p,true,new THREE.Vector3()).distanceTo(p);
  if (chapterIndex===1) {
    const near=player.pos.distanceTo(p)<18;
    campaign.inZone=near;
    if (near) {
      if (!campaign.ambush) {
        campaign.ambush=true;
        opponent('vega',p.clone().add(new THREE.Vector3(26,4,8)),.62);
      }
      campaign.charge=Math.min(12,campaign.charge+dt);
      if (campaign.charge>=6 && !campaign.second) {
        campaign.second=true;
        opponent(isPlayable('vortex')?'vortex':'pulse',p.clone().add(new THREE.Vector3(32,6,-12)),.63,1);
      }
    }
    if(campaign.charge<12)return;
  } else if(chapterIndex===2) {
    if(laserState.on){
      const beam=new THREE.Line3(camera.position,new THREE.Vector3().fromArray(laserState.end));
      const closest=beam.closestPointToPoint(p,true,new THREE.Vector3());
      const ray=p.clone().sub(player.pos),dist=ray.length();
      if(closest.distanceTo(p)<3.8 && dist<125 && clearShot(player.pos,ray.normalize(),dist))
        campaign.charge+=dt*1.8;
    }
    if(d>4.8 && campaign.charge<1)return;
    campaign.charge=0;
    Sfx.boom(p.clone(),.8);
  } else if(d>7.5)return;
  out.fx.push(['counter',p.x,p.y,p.z,0x52ffdd]);
  Sfx.grab();
  energy.v=Math.min(100,energy.v+22);
  const next=route[++campaign.index];
  campaign.target=next?next.toArray():null;
  if(!next){
    campaign.stage='guards';
    if(chapterIndex!==1) {
      const f=lookDir();
      for(let i=0;i<(chapterIndex===0?1:2);i++){
        opponent(i?'solar':chapterIndex===0&&isPlayable('vortex')?'vortex':'vega',
          player.pos.clone().addScaledVector(f,23+i*7).add(new THREE.Vector3(0,i*4,0)),.64,i);
      }
    }
  }
}
// Fay yatay bir basınç dalgası, Yankı dikey bir yıldırım, Karartı art arda
// üç küresel patlama gönderir. Kilit anından sonra işaret oyuncuyu izlemez.
function bossAttack(b,dt) {
  if(!b || b.hp<=0){campaign.warning=null;return;}
  const rage=b.hp<=b.maxHp*.5;
  if(rage && !campaign.rage) {
    campaign.rage=true;
    campaign.timer=Math.min(campaign.timer,1.2);
    out.fx.push(['counter',...b.pos.toArray(),chapter.hue]);
    b.powerCd=Math.min(1.4,b.powerCd);
  }
  const warning=campaign.warning;
  if(!warning){
    if((campaign.timer-=dt)>0 || !canAttack(b) || b.attack)return;
    const duration=(chapterIndex===2?1.26:1.68)*(rage ? .83:1);
    const spot=player.pos.clone();
    let radius=[22,10,8][chapterIndex],cue='',cover=false;
    if(rage){
      if(chapterIndex===0){
        // Fay gerilimi en yakın sağlam cepheye aktarır. Üst kat güvenli.
        let near=18;
        for(const B of buildings){
          if(B.ruined||B.spec.bridge)continue;
          const x=THREE.MathUtils.clamp(player.pos.x,B.minX,B.maxX);
          const z=THREE.MathUtils.clamp(player.pos.z,B.minZ,B.maxZ);
          const d=Math.hypot(x-player.pos.x,z-player.pos.z);
          if(d<near){near=d;spot.set(x,0,z);}
        }
        spot.y=terrainH(spot.x,spot.z)+1;radius=19;
        cue='Fay hattı · Üst kata çık';
      }else if(chapterIndex===1){
        // Dikey iletkenlik yalnızca göğe açık hedeflerde çalışır.
        cue='Yıldırım · Saçak altına gir';radius=16;
      }else{
        // Üç atış boyunca hareketi öngör. Duvarın arkasında hasar yok.
        const lead=player.vel.clone().multiplyScalar(.28+.13*campaign.burst).clampLength(0,7);
        spot.add(lead);radius=11;cue='Takip salvosu · Görüşü kes';
      }
      cover=chapterIndex!==0;
    }
    const center=spot.toArray();
    campaign.warning={center,kind:chapterIndex,radius,time:duration,duration,cue,cover};
    b.wait=duration+.65;
    bolt(b.pos,player.pos,chapter.hue);
    return;
  }
  const p=new THREE.Vector3().fromArray(warning.center), delta=player.pos.clone().sub(p);
  const horizontal=Math.hypot(delta.x,delta.z);
  let inside=warning.kind===0 ? horizontal<warning.radius && Math.abs(delta.y)<4 :
    warning.kind===1 ? horizontal<warning.radius : delta.length()<warning.radius;
  if(inside&&warning.cover){
    if(warning.kind===1)inside=clearShot(player.pos,UP,90);
    else{
      const df=player.pos.clone().sub(b.pos),d=df.length();
      inside=clearShot(b.pos,df.normalize(),d);
    }
  }
  // Uyarı ve isabet aynı hacmi ve kontra açısını kullansın.
  warning.inside=inside;
  warning.counter=inside && !parry.cooldown && !held && !melee.held && !dash.on && !pound.on &&
    canAttack(player) && !energy.lockout && energy.v>=8 && b.pos.clone().sub(player.pos).normalize().dot(lookDir())>=.5;
  if((warning.time-=dt)>0)return;
  if(inside) {
    const push=player.pos.clone().sub(b.pos).normalize();
    hurt(player,b,35+chapterIndex*4,push,46);
  }
  if(warning.cover){
    const source=warning.kind===1?p.clone().addScaledVector(UP,90):b.pos;
    const trace=p.clone().sub(source),length=trace.length();
    trace.normalize();
    // Şimşek ve füze siperin arkasında patlamasın.
    if(!clearShot(source,trace,length)){
      let lo=0,hi=length;
      for(let i=0;i<9;i++){
        const mid=(lo+hi)*.5;
        if(clearShot(source,trace,mid))lo=mid;else hi=mid;
      }
      p.copy(source).addScaledVector(trace,lo);
    }
    bolt(source,p,chapter.hue);
  }else if(warning.kind===1)bolt(p.clone().addScaledVector(UP,130),p,chapter.hue);
  out.fx.push(['pound',p.x,p.y,p.z,warning.radius]);
  Sfx.boom(p.clone(),1.15);
  remoteImpact(p,Math.min(9,warning.radius),'punch',new THREE.Vector3(0,-1,0),130);
  campaign.warning=null;
  campaign.burst=(campaign.burst+1)%3;
  campaign.timer=chapterIndex===2 && campaign.burst ? .3 : rage?3.7:5.6;
}
function playChapter(dt) {
  if(campaign.stage==='signal')stepObjective(dt);
  else if(campaign.stage==='guards' && !bots.length)showBoss();
  else if(campaign.stage==='boss') {
    bossAttack(bots.find(b=>b.id===campaign.bossId),dt);
    if(!bots.length)finishArena(true);
  }
}

function clearShot(from, f, d) {
  if (d < 1e-3) return true;
  if (world.castRay(new RAPIER.Ray(from, f), d, false, RAPIER.QueryFilterFlags.EXCLUDE_DYNAMIC,
    undefined, undefined, undefined, col => col.handle === groundHandle || streetHandles.has(col.handle) || !!colRef.get(col.handle)?.ship)) return false;
  // Rapier kutuları oyuncuya yakın katlarla sınırlı. Daha uzaktaki binalar da
  // mermileri durdurur; hasarlı bir cephede açılan delik ise görüşü geri verir.
  for (const B of nearbyRay(from, f, d)) {
    const span = rayBox(from, f, B.minX, 0, B.minZ, B.maxX, B.maxY, B.maxZ, d);
    if (!span) continue;
    if (B.built) {
      if (B.spec.bridge && bridgeDist(B, from.x, from.z) > d + 6) continue;
      if (traceStructure(B,from,f,d,span,null,false,true))return false;
    } else if (!B.spec.bridge) {
      const { x0, z0, foot } = B.spec;
      const ya = from.y + f.y * span[0], yb = from.y + f.y * span[1];
      const last = Math.min(foot.length - 1, Math.floor(Math.max(ya, yb) / H));
      for (let st = Math.max(0, Math.floor(Math.min(ya, yb) / H)); st <= last; st++) {
        const [x1, x2, z1, z2] = foot[st];
        if (rayBox(from, f, x0 + x1 * S, st * H, z0 + z1 * S, x0 + x2 * S, st * H + H, z0 + z2 * S, d)) return false;
      }
    }
  }
  return true;
}
// Karar ile saldırı arasında nişan noktası kilitlenir. Yana kaçmak ve engelin
// arkasına geçmek işe yarar. Farklı sınıflar farklı mesafelerde baskı kurar.
function victimsFor(source){
  if(!source||source===player)return bots;
  return BLOCK?[player,...bots.filter(b=>b!==source)]:[player];
}
function chooseRival(b,dt){
  if(b.attack){
    if(b.attack.target.hp>0&&!b.attack.target.hidden)return b.attack.target;
    b.attack=null;b.windup=0;
  }
  if(b.target?.hp>0 && !b.target.hidden && (b.seek-=dt)>0)return b.target;
  b.seek=.32+.03*b.id;
  let best=Infinity, next=null;
  for(const t of victimsFor(b)){
    if(t.hp<=0||t.hidden)continue;
    const ray=t.pos.clone().sub(b.pos),distance=ray.length();
    let cost=distance+(clearShot(b.pos,ray.normalize(),distance)?0:24);
    if(b.hero==='volta')for(const other of bots)
      if(other!==t&&other!==b&&other.hp>0&&other.pos.distanceToSquared(t.pos)<16**2)cost-=6;
    if(t===b.target)cost*=.8;
    if(t===b.attacker && game.elapsed-b.attackedAt<3)cost*=.55;
    if(cost<best){best=cost;next=t;}
  }
  return b.target=next;
}
function closeCircle(dt){
  const ringTime=game.elapsed-crossingTime;
  arena.radius=safeRadius(ringTime,openingRadius);
  arena.countdown=Math.max(0,Math.ceil(circle.start-ringTime));
  const phase=ringTime>=circle.final?3:arena.radius<=15?2:arena.countdown?0:1;
  if(phase && phase!==arena.phase){arena.phase=phase;Sfx.circle(phase);}
  if(!phase)return;
  for(const a of [...bots,player]){
    const d=Math.hypot(a.pos.x-ringX,a.pos.z-ringZ,a.pos.y-circle.centerY);
    const outside=d>arena.radius;
    if(a===player)arena.outside=outside;
    if(outside||phase===3){
      const loss=phase===3?.16:.055;
      hurt(a,'zone',a.maxHp*dt*loss);
    }
  }
}
// Aynı saldırı bedelleri. Çevre ve oyuncu hızından bağımsız yenilenme.
function payBot(b,amount){
  if(b.stamina<amount){b.wait=Math.max(.56,b.wait);return false;}
  b.stamina-=amount;b.rest=0;
  return true;
}
function positionBot(b,target,d,travel,side){
  if(!BLOCK&&!RIVAL)return;
  const low=b.stamina<14;
  const hero=b.hero;
  // Bot her karede bütün alanı taramaz. İki yandaki üçer adımlık
  // yaklaşma hattından siper sağlayan noktayı seçer.
  if((low||hero==='titan'&&d>13)&&game.elapsed>=(b.thinkAt||0)){
    b.thinkAt=game.elapsed+.49;
    let best=Infinity;
    for(const sign of [-1,1]){
      const p=b.pos.clone().addScaledVector(side,sign*6);
      const ray=target.pos.clone().sub(p),len=ray.length();
      const cost=(clearShot(p,ray.normalize(),len)?9:0)+(b.turn===sign?0:1);
      if(cost<best){best=cost;b.flank=sign;}
    }
  }
  if(low){travel.multiplyScalar(-.46).addScaledVector(side,11*(b.flank||b.turn));return;}
  if(hero==='titan'&&d>13)travel.addScaledVector(side,(b.flank||1)*6);
  if(hero==='solar'&&d<18)travel.y+=6;
  if(hero==='pulse'&&b.powerT)travel.addScaledVector(side,b.turn*10);
  if(hero==='vortex'&&d>9)travel.addScaledVector(side,8*b.turn);
  if(hero==='vega'&&d>13&&!b.moveCd&&b.stamina>24&&game.elapsed>=(b.scanAt||0)){
    b.scanAt=game.elapsed+.57;
    const dir=target.pos.clone().sub(b.pos).normalize().addScaledVector(side,.54*b.turn);
    dir.y=.65;dir.normalize();
    let nearest=32,point=null;
    for(const B of nearbyRay(b.pos,dir,32)){
      if(!B.built)continue;
      const span=rayBox(b.pos,dir,B.minX,0,B.minZ,B.maxX,B.maxY,B.maxZ,32);
      if(!span)continue;
      const hits=[];traceStructure(B,b.pos,dir,32,span,hits);
      for(const hit of hits)if(hit.toi<nearest&&hit.toi>6){nearest=hit.toi;point=hit.ref.elem;}
    }
    if(point&&payBot(b,b.spec.weapon.cost)){
      b.hook={point:b.pos.clone().addScaledVector(dir,nearest),anchor:point,left:.55};
      b.vel.y=13;b.moveCd=3;
    }
  }
}
function updateBot(b, dt) {
  b.rest+=dt;if(b.rest>.5)b.stamina=Math.min(100,b.stamina+dt*14);
  fighterTimers(b, dt);
  if(b.beamTime>0)b.beamTime=Math.max(0,b.beamTime-dt);
  if(b.rider?.ram)return;
  if (b.caught) {followGrip(b,dt);return;}
  b.punchAnim = Math.max(0, b.punchAnim - dt * 4);
  if (moveKinetic(b, dt)) { b.tilt = b.knock ? 0.8 : -1.45; return; }
  if (b.hp <= 0) return;
  const target=BLOCK?chooseRival(b,dt):player;
  if(!target||target.hidden){b.attack=null;b.windup=0;return;}
  const v = target.pos.clone().sub(b.pos);
  const d = v.length(), f = v.normalize();
  if (d > 380) {
    b.pos.copy(clearSpawn(target.pos.clone().addScaledVector(lookDir(), 75), true));
    b.vel.set(0, 0, 0); b.attack = null; b.windup = 0; b.wait = 1.5;
    return;
  }
  const melee = b.hero === 'titan' || b.hero === 'vortex';
  const ideal = melee?3.1:({vega:15,solar:28,volta:18,pulse:21,esik:25,hukum:20}[b.hero]||23);
  const side = new THREE.Vector3(-f.z, 0, f.x).normalize();
  const yaw = Math.atan2(-f.x, -f.z);
  b.yaw += Math.atan2(Math.sin(yaw - b.yaw), Math.cos(yaw - b.yaw)) * Math.min(1, dt * 11);
  b.wait -= dt;
  b.dodge -= dt;
  if ((b.dodgeT -= dt) <= 0 && !b.attack) {
    b.turn *= -1;
    b.dodge = 0.26;
    b.dodgeT = 2.4 + Math.random() * 2;
  }
  const approach = THREE.MathUtils.clamp((d - ideal) * 2.1, -13, d > 70 ? 63 : b.spec.speed * 0.88);
  const travel = f.clone().multiplyScalar(approach);
  travel.addScaledVector(side, b.turn * (b.dodge > 0 ? 17 : melee ? 1.3 : 6));
  travel.y += Math.sin(game.elapsed * 1.7 + b.id) * (melee ? 0.6 : 3.2);
  for (const other of bots) if (other !== b && other.hp > 0 && b.pos.distanceToSquared(other.pos) < 25) {
    travel.addScaledVector(b.pos.clone().sub(other.pos).normalize(), 7);
  }
  if(!b.stun&&!b.attack)positionBot(b,target,d,travel,side);
  if(b.hook){
    if((b.hook.left-=dt)<0||b.hook.anchor.state!=='static')b.hook=null;
    else travel.addScaledVector(b.hook.point.clone().sub(b.pos).normalize(),26);
  }
  if(BLOCK && arena.phase){
    const r=Math.hypot(b.pos.x-ringX,b.pos.z-ringZ);
    if(r>arena.radius*.72)travel.lerp(V3(ringX-b.pos.x,0,ringZ-b.pos.z).normalize().multiplyScalar(18),Math.min(.94,(r-arena.radius*.72)*.16));
    if(b.pos.y>arena.radius*.6)travel.y=-14;
  }
  if(BLOCK&&b.pressure>0&&!b.attack&&!b.stun){
    // Enkaz altında kalan bot da açık bir yöne kaçmaya çalışır.
    if(!(b.escapeUntil>game.elapsed)){
      let best=Infinity;
      b.escape??=new THREE.Vector3();
      for(let i=0;i<8;i++){
        const x=Math.cos(i*Math.PI/4),z=Math.sin(i*Math.PI/4);
        const px=b.pos.x+3*x,pz=b.pos.z+3*z;
        const cost=rubble.sample(px,pz,0,.36)+Math.max(0,Math.hypot(px-ringX,pz-ringZ)-arena.radius)*2
          -.01*(x*travel.x+z*travel.z);
        if(cost<best){best=cost;b.escape.set(x*14,9,z*14);}
      }
      b.escapeUntil=game.elapsed+.26;
    }
    travel.copy(b.escape);
  }
  if (b.attack || b.stun) travel.set(0, 0, 0);
  if((RIVAL||BLOCK)&&b.hero==='esik'&&!b.moveCd&&b.hit>.25&&!b.stun&&!b.attack&&payBot(b,price.move)){
    const from=b.pos.clone();
    slideFighter(b,side.clone().multiplyScalar(b.turn*8).addScaledVector(f,-6));
    constrainActor(zone,b);
    b.moveCd=b.spec.mobilityCd;
    out.fx.push(['gate',...from.toArray(),...b.pos.toArray()]);
    Sfx.grab();
  }
  if(b.hero==='hukum'&&b.hit>.4&&!b.stun&&!b.gCd&&d<=16&&payBot(b,price.slam)){
    b.gCd=5;areaSkill('hukum',b,b.pos);
  }
  if(b.suppressed){travel.multiplyScalar(.5);travel.y=-15;}
  if(b.hero==='volta'&&b.ult)travel.multiplyScalar(1.4);
  if(b.slowed)travel.multiplyScalar(.58);
  if(b.hero==='hukum'&&b.flight&&!b.domain&&(b.stamina-=dt*12)<=0)b.flight=false;
  if(['vega','titan','vortex'].includes(b.hero)||b.hero==='hukum'&&!b.flight){
    travel.y=0;travel.clampLength(0,b.spec.boost);
    const leap=!b.stun&&!b.attack&&(target.pos.y>b.pos.y+12||b.blocked>.28||b.pressure>6);
    walk(b,travel,dt,leap,false);
  }else{
  b.vel.lerp(travel.clampLength(0,b.spec.boost), 1 - Math.exp(-dt * 8));
  b.tilt += (-1.25 * Math.min(1, b.vel.length() / 21) - b.tilt) * (1 - Math.exp(-dt * 6));
  brake(zone,b.pos,b.vel,dt);
  const desired = b.vel.clone().multiplyScalar(dt);
  if (b.vel.lengthSq() > 41 ** 2) breakThrough(b, desired.add(b.pos), BOOST_R);
  else slideFighter(b, desired);
  b.pos.y = Math.max(b.pos.y, terrainH(b.pos.x, b.pos.z) + 1.1);
  }
  // Takipte uzun süre aynı duvara dayanan bot yumrukla yol açabilir.
  b.blocked = b.contact && !b.stun && !b.attack && approach > 5 ? b.blocked + dt : 0;
  if (b.blocked > 0.5) {
    const c = b.pos.clone().addScaledVector(f, 1.4);
    remoteImpact(c, 2.2, 'punch', f, b.hero === 'titan' ? 235 : 95);
    b.punchAnim = 1; b.blocked = 0; Sfx.punch(c,true,b.hero);
  }
  if (b.stun || (b.boss && campaign.warning)) return;
  if(b.volley>0){
    if(!b.shotCd)fireWeapon(b,target.pos.clone().sub(b.pos).normalize());
    return;
  }
  if (!b.attack) {
    if (b.stamina<10 || b.wait > 0 || d > (b.hero==='titan'?b.spec.weapon.range*.92:70)) return;
    const power = !b.powerCd && (b.hero !== 'titan' || d < skillRules.titan.reach*.81);
    const strike = d < 5.7;
    if (!power && !strike && melee && d < 32 && Math.abs(target.pos.y-b.pos.y)<4.5) return;
    const aim = target.pos.clone().addScaledVector(target.vel, [0.02, 0.09, 0.16][DIFF]);
    const duration = (power ? 0.95 : strike ? 0.46 : 0.7) * [1.2, 1, 0.85][DIFF];
    reveal(b);b.attack = { target, aim, power, strike, duration };
    return;
  }
  const { aim, power, strike, duration } = b.attack;
  b.windup = Math.min(1, b.windup + dt / duration);
  if (b.windup < 1) return;
  b.attack = null; b.windup = 0;
  b.wait = (BLOCK?.85+Math.random()*.6:RIVAL?.42+Math.random()*.45:1.45 + Math.random() * 0.85) * [1.3, 1, 0.82][DIFF];
  b.punchAnim = 1;
  const line = aim.clone().sub(b.pos), dist = line.length();
  line.normalize();
  const pierces = power && (b.hero === 'solar' || b.hero === 'vortex' || b.hero === 'titan');
  if (!pierces && !clearShot(b.pos, line, dist)) {
    b.wait = 0.55;
    b.vel.addScaledVector(side, b.turn * 15);
    return;
  }
  // Bot tek atışta 0,49 saniyelik ışın hasarı verir ve o kadar enerji harcar.
  const beamSeconds=.49;
  if((power||strike||b.hero==='solar')&&!payBot(b,power?energyCost(b.spec,'power'):strike?price.punch:b.spec.weapon.cost*beamSeconds))return;
  if (power) castPower(b, line, aim);
  else if (strike) {
    const center = b.pos.clone().addScaledVector(line, 2.4);
    if (meleeHits(BLOCK?victimsFor(b):[target], b, b.spec, center, line)) remoteImpact(center, 2.4, 'punch', line, 115*titanForce(b));
  } else if(b.hero!=='solar'){
    fireWeapon(b,line);
    if(b.spec.weapon.period<.1)b.volley=.52;
  }
  else {
    // Hasar ve isabet bu adımda kalır. Kısa görsel iz miğferle hareket eder.
    b.beamTime=.23;
    b.beamTarget=aim.toArray();
    for(const victim of BLOCK?victimsFor(b):[target])
      if (shotHit(victim, b.pos, line, dist, 0.65)) hurt(victim, b, b.spec.beam * beamSeconds,null,0,0,'F');
  }
}
// Yakın katlar aynı darbe sırasında üst üste hasar yazmasın.
const fallingWorld=new THREE.Matrix4();
let burialTime=0;
function debrisImpact(a,damage){
  if(!(damage>0)||a.crushUntil>game.elapsed)return;
  if(!hurt(a,'rubble',damage))return;
  a.crushUntil=game.elapsed+.28;
  if(a===player){
    shake=Math.max(shake,.56);arena.crushedAt=game.elapsed;
    Sfx.crack(a.pos);
  }
}
function fallingFloor(c,speed,dt){
  if(speed<3.5||game.state!=='play')return;
  chunkMatrix(c,fallingWorld);
  const check=a=>{
    if(a.hp>0&&!(a.crushUntil>game.elapsed))debrisImpact(a,floorHit(a,c,fallingWorld,speed,dt));
  };
  check(player);
  for(const b of bots)check(b);
}
// Deney düzeneği doğrudan sonuç atamaz. Kahramanlarla aynı hasar ve
// taşıyıcı yolunu kullanarak camlı bir göze veya zemin kolonlarına vurur.
let labPractice=false;
let trialQueue=[],trialStart=0,labClock=0,labRun=1;
let labScan=false,lastScan,lastScanCount=0;
function labStep(dt){
  dissipate(hotParts,dt);
  for(let j=roomEchoes.length-1;j>=0;j--)if(game.elapsed>=roomEchoes[j].at){
    const echo=roomEchoes.splice(j,1)[0];
    out.fx.push(['roomEcho',...echo.p.toArray(),echo.gain]);
  }
  player.castRubble=Math.max(0,(player.castRubble||0)-dt);
  const b=buildings[0];
  if(!b?.built)return;
  if(b.shock&&game.elapsed-b.shock.time>=.42){
    b.shock=null;b.supportDirty=true;
  }
  while(trialQueue.length&&trialQueue[0].time<=game.elapsed-trialStart){
    const {point,type}=trialQueue.shift(),p=V3(...point);
    const e=b.byStory[0].find(e=>e.type===type&&!e.fixture&&e.pos.distanceToSquared(p)<.12);
    if(e?.state!=='static')continue;
    const impulse=V3(-.34,.07,-1).normalize();
    if(type==='col')hitElem(e,1240,'punch',p,impulse,16,.56);
    else {
      shatterGlass(e,p);
      refinePanel(e);
      const it=e.items.find(i=>i.alive&&i.r===2&&i.c===1);
      if(it)knockItem(e,it,'punch',impulse,9,p);
      settlePanel(e);
    }
    out.fx.push(['labDust',...p.toArray(),type==='col'?3.2:1.3,type==='col'?1.6:.48,-1,2]);
    out.fx.push(['impact',...p.toArray(),0xffba6e,1.5]);
    Sfx.punch(p,true,'titan');
    labClock=0;
  }
  labClock-=dt;
  if(labClock>0)return;
  labClock=b.labLoad ? .12 : 0;
  let intact=0,cols=0,broken=0,panes=0,standing=0;
  for(const e of b.elems){
    if(labScan&&e.state==='static'&&e.type!=='panel'&&!e.fixture)standing++;
    if(e.type==='col'){
      if(e.state==='static')intact++;
      cols++;
    }
    if(e.glass){panes++;if(!e.glass.alive||e.state!=='static')broken++;}
  }
  const peak=b.labLoad?.peak||0;
  // Göçme sırasına giren elemanların yükü hemen kalkar, ama kendileri
  // daha sonra ayrılır. Son ayrılma için yeni bir yük çözümü gerekmeyebilir.
  if(labScan&&b.labLoad&&(b.labLoad!==lastScan||standing!==lastScanCount)){
    lastScan=b.labLoad;lastScanCount=standing;
    out.fx.push(['labLoads',labSnapshot(b)]);
  }
  let shift=0,thermal=0;
  if(labScan&&b.labLoad){
    for(const d of b.labLoad.deflection)shift=Math.max(shift,d);
    for(const p of hotParts)thermal=Math.max(thermal,p.temperature);
  }
  const demo=labPractice&&b.elems.find(e=>matches(e,drills[labPractice]));
  const cut=demo?.cut;
  arena.lab={scan:labScan,run:labRun,practice:!!labPractice,drill:labPractice,arcs:cut?.arcs,
    ties:cut?.failure?cut.reinforced:null,depth:demo?.hotTip&&game.elapsed-demo.hotTip.at<.13?Math.min(100,Math.round(100*demo.depth)):null,
    remaining:cut?.open?Math.round(100*cut.remaining/cut.original):null,
    bearing:cut?.capacity!=null?Math.round(100*(cut.concrete??cut.capacity)):null,guide:!!(demo&&demo.state==='static'&&!cut?.released&&(!cut?.arcs||cut.arcs.includes('1'))),cols,intact,broken,panes,
    tonnes:Math.round(b.labLoad?.carriedMass||0),mm:Math.round(shift*10000)*.1,heat:Math.round(thermal*100),
    load:Math.min(999,Math.round(peak*100)),
    pending:trialQueue.length,falling:chunks.size,unstable:failing.has(b)||stressed.has(b)};
}
function rebuildLab(sectionMode=false){
  const b=buildings[0];
  if(!b?.built)return;
  hotParts.clear();roomEchoes.length=0;steel.clear();exposedCages.clear();weld=null;player.castRubble=0;player.crash=0;dash.supersonic=false;
  sentTouched.delete(b.id);
  roomCheck=-1;trialQueue=[];labRun++;labClock=0;labScan=false;lastScan=null;burialTime=0;
  Object.assign(score,{pts:0,combo:1,heat:0,t:0});
  resetPractice(true);
  labPractice=sectionMode;
  if(sectionMode){
    const trial=drills[sectionMode];
    player.pos.fromArray(trial.start);player.prev.copy(player.pos);
    inp.yaw=player.yaw=trial.yaw;inp.pitch=player.pitch=trial.pitch;
  }
  landings.delete(player);
  player.pressure=arena.pressure=player.load=0;
  for(const p of pieces.values())removePiece(p);
  for(const c of chunks)removeChunk(c);
  fallingCores.length=0;
  rubble.clear();
  stressed.delete(b);
  if(b.active)deactivate(b);
  while(retireQ.length)flushRetire();
  flushRemovals();
  b.pinned=b.touched=b.ruined=false;
  b.laserT=b.poundT=0;
  deconstructBuilding(b);
  b.labLoad=null;b.intact=1;
  constructBuilding(b);
  activate(b);
  game.destroyed=0;
  out.fx.push(['labReset']);
}

function updateBurial(dt){
  burialTime+=dt;
  if(burialTime<.1)return;
  const actors=[player,...bots.filter(b=>b.hp>0)];
  rubblePressure(rubble,actors,pieces,terrainH,burialTime,debrisImpact);
  arena.pressure=player.pressure;
  for(const a of actors)if(a.pressure>0)hurt(a,'rubble',a.pressure*burialTime);
  burialTime=0;
}
function updateArena(dt) {
  if (!ARENA || game.state !== 'play') return;
  game.elapsed += dt;
  if(TRAINING){
    for(const b of bots)fighterTimers(b,dt);
    if(melee.held)followGrip(melee.held,dt);
    practice.step(bots,game.elapsed);
    return;
  }
  if(BLOCK){
    if(LAB){labStep(dt);updateBurial(dt);return;}
    if(ISTIKLAL)moveTram();
    updateBurial(dt);
    if(game.state!=='play')return;
    closeCircle(dt);
    if((game.destT-=dt)<=0){updateDestruction();game.destT=.6;}
    if(game.state!=='play')return;
    if(!bots.some(b=>b.hp>0)){finishArena(true);return;}
  }
  if (STORY) { playChapter(dt); if(!bots.length || game.state!=='play')return; }
  if (!bots.length) {
    if (arena.wave === arena.waves) { finishArena(true); return; }
    if ((arena.waveT = Math.max(0, arena.waveT - dt)) === 0) spawnWave();
    return;
  }
  curActor = 'remote';
  for (let i = bots.length - 1; i >= 0; i--) {
    const b = bots[i];
    if (b.hp <= 0 && (b.fallT -= dt) <= 0) {
      bots.splice(i, 1);
      if (!bots.length && !STORY) {
        if (arena.wave === arena.waves) finishArena(true);
        else {
          arena.waveT = 3.5;
          player.hp = Math.min(player.maxHp, player.hp + player.maxHp * 0.4);
          energy.v = 100; energy.lockout = false;
        }
      }
    } else {
      updateBot(b,dt);
      constrainActor(zone,b);
    }
    if (game.state !== 'play') break;
  }
  curActor = 'env';
}

const playerBody = world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(player.pos.x, player.pos.y, player.pos.z));
const playerSize = heroDimensions(player.hero);
let bodyScale=1;
const playerCollider=world.createCollider(RAPIER.ColliderDesc.capsule(playerSize.halfLength, playerSize.radius)
  .setTranslation(0, playerSize.offset, 0).setCollisionGroups(GR_PLAYER), playerBody);

// Dar faz hem oyuncu hem botlar için aynı. Statik elemanlar doğrudan kat
// dizininden alınır. Rapier dünya sorguları yüklemeyi bir adım geriden izleyebilir.
const sweep = heroSweep(S, H);
// Sabit çevre ve hareketli vagon, kahraman taraması ile Rapier ışınlarında
// aynı kutuyu paylaşır. Bina elemanı olmadıkları için enkaz listesine girmezler.
const streetSolids=[],streetHandles=new Set();
function streetBox(x,y,z,w,h,d,moving=false,yaw=0,roll=0){
  const pos=V3(x,y,z),half=V3(w/2,h/2,d/2),quat=new THREE.Quaternion();
  const body=moving?world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(x,y,z)):null;
  const desc=RAPIER.ColliderDesc.cuboid(half.x,half.y,half.z);
  if(yaw)quat.setFromAxisAngle(UP,yaw);
  if(roll)quat.multiply(new THREE.Quaternion().setFromAxisAngle(V3(0,0,1),roll));
  if(!body)desc.setTranslation(x,y,z).setRotation(quat);
  const col=world.createCollider(desc,body??undefined);
  streetHandles.add(col.handle);
  const part={pos,half,quat,body,stairs:!!roll};
  streetSolids.push(part);
  return part;
}
let tram;
if(ISTIKLAL){
  for(const part of fixedParts)streetBox(...part);
  const start=CITY.tramAt(0);
  tram=streetBox(start.x,1.8,start.z,2.22,3.48,8.56,true);
}
function moveTram(){
  const {x,z,yaw,dir,speed}=CITY.tramAt(game.elapsed);
  tram.pos.set(x,1.8,z);
  tram.quat.setFromAxisAngle(UP,yaw);
  tram.body.setNextKinematicTranslation(tram.pos);
  tram.body.setNextKinematicRotation(tram.quat);
  if(speed<2)return;
  const c=Math.cos(yaw),s=Math.sin(yaw);
  for(const a of [player,...bots]){
    if(a.hp<=0||a.pos.y>4.1||a.tramUntil>game.elapsed)continue;
    const dx=a.pos.x-x,dz=a.pos.z-z,lateral=dx*c-dz*s,along=dir*(dz*c+dx*s);
    if(Math.abs(lateral)>1.52||along<3.6||along>4.88)continue;
    if(hurt(a,'tram',speed*2.5,V3(lateral<0?-.85:.85,.28,dir),speed*2.55,.23))
      a.tramUntil=game.elapsed+1.5;
  }
}
function sweepCity(a, delta, pendingOnly) {
  const hit = sweep.begin(a, delta);
  const { low, high } = hit;
  if(ISTIKLAL)for(const p of streetSolids){
    const reach=p.half.x+p.half.z+4;
    if(Math.abs(a.pos.x-p.pos.x)>reach+Math.abs(delta.x)||Math.abs(a.pos.z-p.pos.z)>reach+Math.abs(delta.z))continue;
    sweep.cuboid(p.pos,p.half,p.quat,p);
  }
  for (const B of nearbyBounds(low.x, low.z, high.x, high.z)) {
    if (low.y > B.maxY + 1) continue;
    if (!B.built && !ensureBuilt(B)) sweep.pending(B);
    else if (!pendingOnly) sweep.building(B);
    else if(BLOCK)sweep.building(B,true);
  }
  return hit;
}
function sweepFighters(a) {
  for (const other of bots) if (other !== a) sweep.fighter(other);
  if (a !== player) sweep.fighter(player);
  if (MP) for (const other of peers) sweep.fighter(other);
}
function slideFighter(a, remaining) {
  // Bir köşede birden fazla normal bulunabilir. İterasyon biterse sınanmayan
  // hareketi at. Hiçbir durumda son konuma denetimsiz atlama.
  for (let i = 0; i < 4; i++) {
    const hit = sweepCity(a, remaining, false);
    for (const sh of ships) sweep.ship(sh);
    sweepFighters(a);
    if (!hit.part) { a.pos.add(remaining); break; }
    a.contact = true;
    const n = hit.normal;
    a.pos.addScaledVector(remaining, hit.time);
    if (hit.depth) a.pos.addScaledVector(n, Math.min(0.4, hit.depth + 0.003));
    if(n.y>(hit.part.stairs?.65:.78)&&hit.part.B&&hit.part.state==='static'){
      let support=landings.get(a);
      if(!support){support={pos:new THREE.Vector3()};landings.set(a,support);}
      support.part=hit.part;support.pos.copy(a.pos);
    }
    remaining.multiplyScalar(1 - hit.time);
    remaining.addScaledVector(n, -Math.min(0, remaining.dot(n)));
    a.vel.addScaledVector(n, -Math.min(0, a.vel.dot(n)));
    if(hit.part.stairs&&n.y>.65&&a.vel.y>0)a.vel.y=0;
    if (!hit.depth && remaining.lengthSq() < 1e-10) break;
  }
}
// Henüz kurulmayan bir yapı önünde dur. Tamamlandığında önce yolu aç,
// ardından konumu değiştir. Böylece görünür bir duvarın öbür tarafında
// hasar kuyruğunu bekleyen bir kahraman olmaz.
const BOOST_R = 1.12; // En büyük gövdenin, dönüş dahil, azami uzanımı + pay
// Düşük kare hızında da önündeki ilk sağlam yüzeyden sonraya ışınlanma.
// Her kopmadan sonra kalan yol ve hız ile yeni bir kapsül taraması yap.
function driveThrough(a,goal){
  confine(zone,goal);
  const line=goal.clone().sub(a.pos);
  let remaining=line.length(),speed=a.vel.length(),hits=0;
  if(!remaining)return hits;
  line.divideScalar(remaining);
  for(let i=0;i<8&&remaining>.0001;i++){
    const delta=line.clone().multiplyScalar(remaining),hit=sweepCity(a,delta,false);
    const e=hit.part;
    if(!e){a.pos.add(delta);break;}
    const travel=Math.max(0,hit.time*remaining-.004);
    a.pos.addScaledVector(line,travel);remaining-=travel;
    if(!e.B||speed<26)break;
    const glass=e.glass?.alive&&Math.abs(e.glass.pos.y-a.pos.y)<.5*e.glass.size.y+.07;
    const kind=glass?'glass':e.type!=='panel'?'frame':e.partition?'partition':e.fixture?'fixture':'wall';
    const local=a.pos.clone().sub(e.pos).applyQuaternion(_inv.copy(e.quat).invert());
    const normal=V3();
    let face='z';
    for(const k of ['x','y'])if(Math.abs(local[k])-e.half[k]>Math.abs(local[face])-e.half[face])face=k;
    normal[face]=Math.sign(local[face])||1;normal.applyQuaternion(e.quat);
    const cosine=Math.abs(line.dot(normal));
    const fraction=e.cut?.capacity??(e.cut?.open?e.cut.remaining/e.cut.original:1);
    const strike=transferEnergy(speed,kind,massOf(e),cosine,fraction,pound.on);
    if(cosine<.34&&speed>42){
      const skim=line.clone().addScaledVector(normal,-normal.dot(line)).normalize();
      a.vel.copy(skim).multiplyScalar(speed*.62);a.contact=true;a.crash=.48;
      out.fx.push(['labDust',...a.pos.toArray(),1,.65,skim.x*6,skim.z*6]);
      return hits;
    }
    if(!strike.perforates||e.ramUntil>game.elapsed){
      if(pound.on&&e.type==='slab')damageMember(e,strike.damage*.31);
      a.crash=Math.min(1,speed/170);speed=0;break;
    }
    const at=a.pos.clone().addScaledVector(line,.39);
    hits++;
    if(glass)shatterGlass(e,at);
    else if(e.type==='panel'){
      if(e.partition)cutPanel(e,at,line,1.09);
      else shatterElem(e,true,line.clone().multiplyScalar(Math.min(32,speed*.081)));
    }else{
      e.ramUntil=game.elapsed+.22;
      hitElem(e,strike.damage,'smash',at,line,Math.min(53,speed*.114),0);
    }
    if(kind!=='glass'){
      a.crash=Math.max(a.crash||0,Math.min(1,speed/220));
      out.fx.push(['labDust',...at.toArray(),Math.min(5,speed/59),Math.min(1.7,speed/180),line.x*9,line.z*9]);
      shake=Math.max(shake,Math.min(.82,speed/380));
    }
    remaining*=strike.exit/speed;
    speed=strike.exit;
    if(kind==='frame'&&e.state==='static'){speed=0;break;}
  }
  if(hits||speed===0){
    a.contact=true;a.vel.copy(line).multiplyScalar(speed);
    if(dash.on)dash.t=Math.max(0,(speed-60)/labAcceleration);
  }
  return hits;
}
function breakThrough(a, goal, radius = DASH_R,power=1) {
  if(LAB&&a===player&&a.hero==='solar'&&!a.knock)return driveThrough(a,goal);
  confine(zone,goal);
  const delta = goal.clone().sub(a.pos);
  const hit = sweepCity(a, delta, true);
  // Hızlanmanın ilk adımlarında henüz darbe etkisi yok. Rakibin gövdesi
  // bu sırada da geçilmez. Hız artınca aynı yol speedHits ile taranır.
  if (radius === BOOST_R && a.vel.lengthSq() <= 48 ** 2) sweepFighters(a);
  if (hit.part) {
    a.contact = true;
    // Yüksek hızda bir karede birkaç aks geçilebilir. İlk taşıyıcı
    // sağlamken arkasındaki odaları delme. Temasta küçük bir pay bırak
    // ki bir sonraki hücum sıfır uzunluklu bir ışınla kaybolmasın.
    const reach=BLOCK&&hit.part.B?Math.min(1,hit.time+.22/Math.max(.001,delta.length())):hit.time;
    goal.copy(a.pos).addScaledVector(delta,reach);
  }
  const momentum=BLOCK&&a.knock?Math.min(1,a.vel.length()/55):1;
  if(momentum<.25){
    slideFighter(a,delta);
    return 0;
  }
  const hits = dashCarve(a.pos,goal,radius,power*momentum);
  if (hits) a.contact = true;
  if (a === player && MP && radius === BOOST_R && a.pos.distanceToSquared(goal) > 1e-6) {
    mpEmit({ k: 'm', a: a.pos.toArray(), p: goal.toArray(), v: a.vel.toArray() });
  }
  if(BLOCK&&(hits||hit.part))slideFighter(a,goal.clone().sub(a.pos));
  else a.pos.copy(goal);
  return hits;
}
// =====================================================================
// Yetenekler
// =====================================================================
let strikePoint=null;
let punchCd = 0, slamCd = 0, punchAnim = 0, shake = 0;
function lookDir() {
  const cp = Math.cos(player.pitch);
  return new THREE.Vector3(-Math.sin(player.yaw) * cp, Math.sin(player.pitch), -Math.cos(player.yaw) * cp);
}
function punch(kick=false) {
  if (punchCd > 0 || (kick&&!ARENA)) return;
  if (held) { punchCd = 0.3; throwHeld(); return; }
  if (!useEnergy(kick?price.kick:price.punch)) return;
  reveal(player);
  const candidate=ARENA&&!practice?.stats.online && inReach(kick?6.5:5.8,.42);
  const finish=kick;
  melee.kind=finish?'kick':'jab';
  melee.kick=finish?.46:0;
  punchCd=finish?.48:.28;
  strikePoint=candidate?candidate.pos.clone():null;
  punchAnim=1;
  swing={kick,remaining:contactTime(player.hero,finish)};
}
// Temas karesinde, o anda oyuncunun baktığı yönde tekrar tara. Bölgeden
// çıkan rakip, sonradan giren bir duvar ve karşı darbe sonucu değiştirebilir.
function advanceStrike(dt){
  if(!swing)return;
  if(!canAttack(player)||held||parry.open||melee.held||game.endInfo){
    swing=null;punchAnim=melee.kick=0;return;
  }
  swing.remaining-=dt;
  if(swing.remaining>1e-6)return;
  const {kick}=swing;swing=null;
  const f = lookDir();
  const center = player.pos.clone().addScaledVector(f, 2.2);
  mpEmit({ k: 'p', c: center.toArray(), f: f.toArray() });
  const practiceHit=practice?.stats.online&&meleeHits(bots,null,player.spec,center,f);
  const rival=ARENA&&!practice?.stats.online && inReach(kick?6.5:5.8,.42);
  const landed=rival && closeStrike(rival,kick);
  strikePoint=landed?rival.pos.clone():null;
  hitDrones(center, 2.6);
  const res = collect(center, 2.0);
  const wall = impactStructures(center, 2.4, 'punch', f, player.hero === 'titan' ? 235*titanForce(player) : 95);
  for (const p of res.pieces) hitPiece(p, 40, 'punch', f, 30);
  for (const c of res.chunks) hitChunk(c, f, 12);
  for (const p of res.props) hitProp(p, 40, 'punch', new THREE.Vector3(f.x, f.y + 0.25, f.z).normalize(), 28);
  for (const sh of res.ships) damageShip(sh, 160, center);
  areaHarmCivs(center, 2.2);
  areaThreat(center, 2.2, `Yumruğun ${RESCUE_NAME}'e isabet etti!`);
  const hitAny = landed || practiceHit || wall || res.pieces.size + res.chunks.size + res.props.size + res.ships.size > 0;
  const surface=landed?(rival.hero==='titan'?'stone':'armor'):wall?(res.panels.size?'glass':'stone'):res.props.size?'armor':null;
  Sfx.punch(landed?rival.pos:center,!!hitAny,player.hero,surface);
  if (hitAny) {
    for (const p of collect(center, 2.6).pieces) if (p.alive) pushBody(p.body, f, 12);
    shake = Math.max(shake, 0.6);
    spawnParticles(center, 25, DUST, 7, 1.3, 3);
  }
}
// Titan'ın hücumu tek bir hareket. Temas listesi yön değiştirirken aynı
// rakibe saniyede onlarca kez hasar yazılmasını engeller.
function stopRam(a){
  const ram=a.ram;
  if(!ram)return;
  a.ram=null;
  for(const b of ram.carried){
    b.rider=null;
    if(b.hp<=0)continue;
    b.vel.copy(ram.dir).multiplyScalar(61*titanForce(a));b.vel.y=9*titanForce(a);
    b.knock=.55;b.guard=.65;
  }
  a.vel.x=a.vel.z=0;
  a.tilt=0;
  if(a===player)mpEmit({k:'v',c:a.pos.toArray(),p:a.pos.toArray(),stop:true});
  Sfx.rumble(a.pos,.57);
}
function toggleRam(){
  const a=player;
  if(a.ram)return stopRam(a);
  if(held||a.stun||a.knock||pound.on||!useEnergy(price.move))return;
  a.leap=a.rock=0;
  a.ram={dir:V3(-Math.sin(a.yaw),0,-Math.cos(a.yaw)),hit:new Set(),carried:[],dust:0};
  a.vel.y=Math.min(0,a.vel.y);
  Sfx.sonic(a.pos.clone(),'titan');
  out.fx.push(['sonic',...a.pos.toArray(),...a.ram.dir.toArray()]);
}
function advanceRam(dt){
  const a=player,ram=a.ram,from=a.pos.clone(),power=titanForce(a);
  const step=Math.min(dt,energy.v/titan.ramDrain);
  if(!step||!a.hp)return stopRam(a);
  drainEnergy(titan.ramDrain,dt);
  // Yalnızca yatay bakış açısı kullanılır. Bir uçurumdan koşarak uçulamaz.
  const f=ram.dir.set(-Math.sin(a.yaw),0,-Math.cos(a.yaw));
  a.tilt=-.19;
  const vy=Math.min(0,a.vel.y)-36*step;
  a.vel.copy(f).multiplyScalar(titan.ramSpeed);a.vel.y=vy;
  const goal=from.clone().addScaledVector(a.vel,step);
  const floor=terrainH(goal.x,goal.z)+1;
  if(goal.y<floor){goal.y=floor;a.vel.y=0;}
  breakThrough(a,goal,1.65*power,power);
  const reach=1.8*titanScale(a.rageT);
  const front=a.pos.clone().addScaledVector(f,reach);
  for(const b of bots){
    if(b.hp<=0||ram.hit.has(b)||segmentCapsule(from,front,setHeroCapsule(hurtVolume,b),1.35*power)===Infinity)continue;
    ram.hit.add(b);
    if(!hurt(b,null,titan.ramHit*power,null,0,.15,'V'))continue;
    out.fx.push(['impact',...b.pos.toArray(),a.spec.color,2.4]);
    if(!b.dummy&&!(b.hero==='pulse'&&b.ward)&&b.hp>0){
      b.rider=a;b.knock=b.charge=0;
      ram.carried.push(b);
    }
  }
  for(const b of ram.carried)if(b.hp>0){
    b.vel.copy(a.vel);
    b.stun=.16;
    breakThrough(b,front.clone(),1.24*power,power);
    constrainActor(zone,b);
  }
  if((ram.dust-=step)<=0){
    ram.dust=.09;
    out.fx.push(['dust',a.pos.x,a.pos.y-.91,a.pos.z,2.2*power]);
    hitDrones(a.pos,reach+1);
  }
  mpEmit({k:'v',c:from.toArray(),p:a.pos.toArray()});
  if(energy.v<=1e-6){energy.v=0;energy.lockout=true;stopRam(a);}
}

// Çatlağın her kesiti kendi
// zamanında zemini, taşıyıcıları ve o anda orada bulunan rakipleri tarar.
const fissures=[];
function fissure(origin,dir,by,victims){
  if(fissures.length>=24)return;
  const f=dir.clone().setY(0).normalize();
  if(f.lengthSq()<.5)return;
  const wave={origin:origin.clone(),f,by,victims,hit:new Set(),power:attackPower(by),r:0,next:titan.fissureStep};
  fissures.push(wave);
  Sfx.rumble(origin,1.48);
}
function advanceFissures(dt){
  const saved=curActor;
  for(let i=fissures.length-1;i>=0;i--){
    const w=fissures[i];
    curActor=w.by===null?'me':'remote';
    w.r+=dt*titan.fissureSpeed;
    while(w.next<=Math.min(titan.fissureRange,w.r+1e-6)){
      const p=w.origin.clone().addScaledVector(w.f,w.next);
      w.next+=titan.fissureStep;
      if(p.x<zone.minX||p.x>zone.maxX||p.z<zone.minZ||p.z>zone.maxZ){w.next=Infinity;break;}
      p.y=terrainH(p.x,p.z)+.16;
      const r=titan.fissureRadius,k=w.power;
      for(const a of w.victims){
        if(w.hit.has(a)||a.hp<=0||bodyDistance(a,p)>r)continue;
        w.hit.add(a);
        const up=w.f.clone().multiplyScalar(.14).setY(1);
        if(hurt(a,w.by,titan.fissureDamage*k,up,29*k,.28,'E')){
          out.fx.push(['impact',...a.pos.toArray(),0xff853f,2]);
        }
      }
      hitDrones(p,r);
      remoteImpact(p,r,'shot',V3(0,1,0),370*k);
      out.fx.push(['rift',...p.toArray(),w.f.x,w.f.z,k],['dust',...p.toArray(),r*.65]);
      if(w.next%9===0)Sfx.crack(p);
    }
    if(w.next>titan.fissureRange)fissures.splice(i,1);
  }
  curActor=saved;
}
function slam() {
  if(!['titan','vortex'].includes(player.hero))return doExtra();
  if (slamCd > 0) return;
  if (!useEnergy(COST.slam)) return;
  if(player.hero==='titan'){
    slamCd=titan.fissureCd;player.seismic=.55;
    const f=V3(-Math.sin(player.yaw),0,-Math.cos(player.yaw));
    const aim=focusTarget();
    if(aim&&Math.hypot(aim.x-player.pos.x,aim.z-player.pos.z)>.01)
      f.set(aim.x-player.pos.x,0,aim.z-player.pos.z).normalize();
    fissure(player.pos,f,null,bots);
    mpEmit({k:'s',c:player.pos.toArray(),f:f.toArray()});
    shake=Math.max(shake,.73);
    return;
  }
  slamCd = 1.2;
  const R = 16, c = player.pos.clone();
  mpEmit({ k: 's', c: c.toArray() });
  shockHits(bots, null, c, R, 27, 105);
  hitDrones(c, R);
  const res = collect(c, R);
  for (const sh of res.ships) damageShip(sh, 450, c);
  for (const e of res.panels) hitPanel(e, c, 7.5, 'slam', null, 20);
  for (const e of res.elems) {
    const fall = Math.max(0, 1 - e.pos.distanceTo(c) / R);
    hitElem(e, 300 * fall * fall, 'slam', e.pos, e.pos.clone().sub(c).normalize(), 25 * fall, 0);
  }
  for (const p of res.pieces) {
    const t = p.body.translation();
    const dir = new THREE.Vector3(t.x - c.x, t.y - c.y, t.z - c.z);
    const fall = Math.max(0, 1 - dir.length() / R);
    dir.normalize().y += 0.5;
    hitPiece(p, 0, 'slam', dir.normalize(), 32 * fall);
  }
  for (const p of res.props) {
    const dir = propCenter(p).sub(c);
    const fall = Math.max(0, 1 - dir.length() / R);
    dir.normalize().y += 0.6;
    hitProp(p, 60 * fall, 'slam', dir.normalize(), 22 * fall);
  }
  for (const ch of res.chunks) { const t = ch.body ? ch.body.translation() : c; hitChunk(ch, new THREE.Vector3(t.x - c.x, 2, t.z - c.z).normalize(), 10); }
  spawnRing(new THREE.Vector3(c.x, Math.max(0.2, c.y - 1), c.z));
  spawnParticles(c, 100, DUST, 16, 1.8, 2);
  shake = 1.4;
  Sfx.slam();
  areaHarmCivs(c, 14);
  areaThreat(c, 14, `Şok dalgası ${RESCUE_NAME}'i öldürdü!`);
}
const laserRay = new RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: -1 });
let prevLaserDir = null;
// Isı görüşü = lazer bıçak: değdiği her şeyi anında keser. Kare arası tarama boşlukları
// ara ışınlarla doldurulur, böylece hızlı bir savuruş binada kesintisiz bir kesik açar.
// Işın - eksen hizalı kutu kesişimi (slab yöntemi); [giriş, çıkış] veya null
function rayBox(o, d, x0, y0, z0, x1, y1, z1, maxT) {
  let t0 = 0, t1 = maxT, ta, tb, t;
  if (Math.abs(d.x) < 1e-9) { if (o.x < x0 || o.x > x1) return null; }
  else { ta = (x0 - o.x) / d.x; tb = (x1 - o.x) / d.x; if (ta > tb) { t = ta; ta = tb; tb = t; } if (ta > t0) t0 = ta; if (tb < t1) t1 = tb; if (t0 > t1) return null; }
  if (Math.abs(d.y) < 1e-9) { if (o.y < y0 || o.y > y1) return null; }
  else { ta = (y0 - o.y) / d.y; tb = (y1 - o.y) / d.y; if (ta > tb) { t = ta; ta = tb; tb = t; } if (ta > t0) t0 = ta; if (tb < t1) t1 = tb; if (t0 > t1) return null; }
  if (Math.abs(d.z) < 1e-9) { if (o.z < z0 || o.z > z1) return null; }
  else { ta = (z0 - o.z) / d.z; tb = (z1 - o.z) / d.z; if (ta > tb) { t = ta; ta = tb; tb = t; } if (ta > t0) t0 = ta; if (tb < t1) t1 = tb; if (t0 > t1) return null; }
  return [t0, t1];
}
// Diyagonal tabliyeyi, askı halatlarını ve dairesel cepheleri kendi eksenlerinde sına.
// Sıradan apartman ve kulelerde dönüşüm gerekmez.
const localRayOrigin = new THREE.Vector3(), localRayDir = new THREE.Vector3();
function elemRay(e, o, d, maxT, pad = 0) {
  const h = e.half, p = e.pos;
  if (e.quat === IDQ || e.quat === Y90) {
    const hx = (e.quat === IDQ ? h.x : h.z) + pad, hz = (e.quat === IDQ ? h.z : h.x) + pad;
    return rayBox(o, d, p.x - hx, p.y - h.y - pad, p.z - hz, p.x + hx, p.y + h.y + pad, p.z + hz, maxT);
  }
  _inv.copy(e.quat).invert();
  localRayOrigin.copy(o).sub(p).applyQuaternion(_inv);
  localRayDir.copy(d).applyQuaternion(_inv);
  return rayBox(localRayOrigin, localRayDir, -h.x - pad, -h.y - pad, -h.z - pad, h.x + pad, h.y + pad, h.z + pad, maxT);
}
// Aynı kat taraması lazer, gecikmiş ağ darbesi ve bot görüşü için kullanılır.
// Görüş sorgusunda ilk engelde dur, lazerde kesişen tüm parçaları sırala.
function traceStructure(B, o, d, maxT, span, hits = null, skipColliders = false, openings = false) {
  const ya = o.y + d.y * span[0], yb = o.y + d.y * span[1];
  const low = Math.min(ya, yb), high = Math.max(ya, yb);
  const s0 = B.spec.bridge ? 0 : Math.max(0, Math.floor(low / H) - 1);
  const s1 = B.spec.bridge ? B.byStory.length - 1 : Math.min(B.byStory.length - 1, Math.floor(high / H) + 1);
  for (let st = s0; st <= s1; st++) {
    if (!B.nStatic[st] || B.stHi[st] + B.stRad[st] < low || B.stLo[st] - B.stRad[st] > high) continue;
    for (const e of B.byStory[st]) {
      if (e.state !== 'static' || (skipColliders && e.colliders.size)) continue;
      let hit = elemRay(e, o, d, maxT);
      if (!hit) continue;
      // Kırık camın ya da kesilmiş duvarın tek parça sınır kutusu
      // arkadaki oyuncunun önüne görünmez bir perde çekmesin.
      if(e.cut?.open){
        const h=labContact(e,o,d,maxT);
        if(!h.part||h.distance>maxT)continue;
        hit=[h.distance,maxT];
      }else if(openings&&e.st&&e.type==='panel'&&(e.refined||e.glass&&!e.glass.alive||e.items.some(it=>!it.alive))){
        hit=null;
        for(const it of e.items)if(it.alive){
          const h=throughCut(e,o,d,elemRay({pos:it.pos,half:it.hc,quat:e.quat},o,d,maxT));
          if(h&&(!hit||h[0]<hit[0]))hit=h;
        }
        if(e.glass?.alive){
          const h=elemRay({pos:e.glass.pos,half:glassHalf(e.glass),quat:e.quat},o,d,maxT);
          if(h&&(!hit||h[0]<hit[0]))hit=h;
        }
        if(!hit)continue;
      }
      if (!hits) return true;
      hits.push({ ref: { elem: e }, toi: hit[0] });
    }
  }
  return false;
}
// Fiziği kapalı (veya henüz tam açılmamış) binalarda lazer isabetlerini doğrudan yapı verisinden bulur:
// böylece lazer uzaktaki binaları kesmek için binlerce fizik kutusu oluşturmak zorunda kalmaz
function analyticHits(o, d, maxT, hits) {
  // ışının geçtiği binalar yakından uzağa: önce yakındakiler kurulur
  const cand = [];
  for (const B of nearbyRay(o, d, maxT)) {
    const span = rayBox(o, d, B.minX, -0.5, B.minZ, B.maxX, B.maxY, B.maxZ, maxT);
    if (span) cand.push([span, B]);
  }
  cand.sort((a, b) => a[0][0] - b[0][0]);
  const now = nowS();
  for (const [span, B] of cand) {
    // bu karede kurulamadıysa ışın binanın içinden geçmesin, yüzeyinde dursun (sonraki karede kurulur)
    if (!B.built && !ensureBuilt(B)) {
      pend(B, { k: 'l', o: o.clone(), d: d.clone(), maxT });
      hits.push({ ref: { stop: true }, toi: span[0] });
      break;
    }
    B.laserT = now;
    traceStructure(B, o, d, maxT, span, hits, true);
  }
}
// Tek bir binada ışının kestikleri (bekleyen ışınlar bina kurulunca bununla uygulanır)
function laserBuilding(B, o, d, maxT, seen, cut) {
  const span = rayBox(o, d, B.minX, -0.5, B.minZ, B.maxX, B.maxY, B.maxZ, maxT);
  if (!span) return;
  B.laserT = nowS();
  const hits = [];
  traceStructure(B, o, d, maxT, span, hits);
  hits.sort((a, b) => a.toi - b.toi);
  for (const h of hits) {
    const e = h.ref.elem, point = o.clone().addScaledVector(d, h.toi);
    if (e.type === 'panel') {
      const key = e.id + ':' + B.cx + ':' + Math.round(point.x * 2.5) + ',' + Math.round(point.y * 2.5) + ',' + Math.round(point.z * 2.5);
      if (seen.has(key)) continue;
      seen.add(key);
      hitPanel(e, point, 0.42, 'heat', d, 0);
    } else if (e.state === 'static') { hitElem(e, BLOCK?cut.dt*715:99999, 'heat', point, null, 0, 0); cut.n++; }
  }
}
// İlk temas noktasını, geniş faz kutusunun içinde gerçek cam/duvar
// hücresine indirge. Eşik aşılmadan ikinci yüzeye enerji geçmez.
const hotParts=new Set();
let weld=null;
// A finite-width beam touches both lips of the kerf. While the spot moves
// along the lip, catch the material in front before hitting the floor behind.
function kerf(o,d,maxT){
  if(!weld||!weld.cut?.open||game.elapsed-weld.cut.last.time>.124)return;
  const e=weld,w=e.cut,hit=elemRay(e,o,d,maxT);
  if(!hit)return;
  const p=o.clone().addScaledVector(d,hit[0]).sub(e.pos).applyQuaternion(w.inv);
  const jump=Math.hypot(p.x-w.last.x,p.y-w.last.y);
  if(jump>.72)return;
  if(!e.partition&&jump<.003){
    const bar=w.bars?.some(b=>Math.abs((b.vertical?p.x:p.y)-b.k)<b.r+.045&&b.gaps.some(g=>{
      const v=b.vertical?p.y:p.x;
      return !g.broken&&v>=g.lo&&v<=g.hi;
    }));
    if(!bar)return;
    return {ref:{elem:e},part:e,toi:hit[0]};
  }
  const reach=e.type==='col'?.14:.243;
  const edge=w.cells.find(c=>c.live&&Math.abs(c.p[0]-p.x)<reach&&Math.hypot(c.p[0]-p.x,c.p[1]-p.y)<reach);
  if(!edge)return;
  return {ref:{elem:e},part:edge.owner||e.items?.[0]||e,toi:hit[0]};
}
function labContact(e,o,d,limit){
  if(e.cut?.open){
    const w=e.cut;
    const h=throughCut(e,o,d,elemRay(e,o,d,LASER_RANGE));
    const glass=e.glass?.alive&&elemRay({pos:e.glass.pos,half:glassHalf(e.glass),quat:e.quat},o,d,LASER_RANGE);
    if(glass&&(!h||glass[0]<h[0]))return {part:e.glass,distance:glass[0]};
    if(!h)return {part:null,distance:Infinity};
    let part=e.items?.[0]||e;
    if(e.mount){
      const p=o.clone().addScaledVector(d,h[0]).sub(e.pos).applyQuaternion(w.inv);
      part=w.patches.find(t=>t.item.alive&&p.x>=t.x0-.001&&p.x<=t.x0+t.width+.001&&
        p.y>=t.y0-.001&&p.y<=t.y0+t.height+.001)?.item;
    }
    return {part,distance:part?h[0]:Infinity};
  }
  if(e.type!=='panel')return {part:e,distance:limit};
  // İnce korkuluk, karakteri durdurur. Işın iki dikme arasından geçebilir.
  if(e.guard){
    const hit=o.clone().addScaledVector(d,limit).sub(e.pos).applyQuaternion(_inv.copy(e.quat).invert());
    const y=hit.y+.5715;
    if(y<1.04&&Math.abs(y-.095)>.034&&Math.abs(hit.x-Math.round(hit.x/.145)*.145)>.014)
      return {part:null,distance:Infinity};
  }
  let part=null,distance=Infinity;
  function test(it,half){
    if(!it.alive)return;
    const h=throughCut(e,o,d,elemRay({pos:it.pos,half,quat:e.quat},o,d,distance));
    if(h&&h[0]<distance){part=it;distance=h[0];}
  }
  for(const it of e.items)test(it,it.hc);
  if(e.glass)test(e.glass,glassHalf(e.glass));
  return {part,distance};
}
function radiate(e,part,point,d,dt,flux){
  if(!part||e.state!=='static')return;
  if(e.glass===part){shatterGlass(e,point);return;}
  const member=e===part;
  const kind=member?e.type:e.deck?'deck':e.partition?'partition':e.guard||part.m==='labHvac'?'metal':e.fixture?'wood':'plaster';
  const t=warm(part,kind,dt,flux);
  let depth=0;
  if(member&&!e.stairs){
    const offset=point.clone().sub(e.pos);
    if(e.cut)offset.applyQuaternion(e.cut.inv);
    else if(e.type==='slab')offset.y=-offset.z;
    else if(e.type==='col'&&Math.abs(d.x)>Math.abs(d.z))offset.x=-offset.z;
    else {
      offset.applyQuaternion(_inv.copy(e.quat).invert());
      if(e.type==='beam'&&Math.abs(d.y)>.707)offset.y=-offset.z;
    }
    depth=dose(e,offset.x,offset.y,game.elapsed,dt,flux);
    e.depth=depth;
  }
  part.warming=true;hotParts.add(part);
  e.B.touched=true;
  if(!part.nextGlow||game.elapsed>=part.nextGlow){
    // Düzlemi yerel yüzeyden türet. Eğik merdivenlerde de iz yüzeye oturur.
    const half=member?e.half:part.hc;
    const at=point.clone().sub(part.pos).applyQuaternion(_inv.copy(e.quat).invert());
    const local=d.clone().applyQuaternion(_inv);
    let axis='z',best=Infinity;
    for(const k of ['x','y','z']){
      const gap=Math.abs(Math.abs(at[k])-half[k]);
      if(gap<best){best=gap;axis=k;}
    }
    const n=V3();n[axis]=-Math.sign(local[axis])||1;
    n.applyQuaternion(e.quat);
    part.mark=member?e.id*32:e.id*32+1+part.r*4+part.c;
    out.fx.push(['labHeat',...point.toArray(),...n.toArray(),part.mark,member&&!e.stairs?Math.min(depth,1)*.99:t,flux,kind]);
    part.nextGlow=game.elapsed+(e.partition?.028:.044);
  }
  if(member){
    soften(e,t);
    if(!e.stairs){
      const slim=e.type!=='slab';
      if(depth>=1)cutPanel(e,point,d,flux>1?(slim?.094+.062*flux:.17+.085*flux):(slim?.09:.163),true,dt,flux);
    }else hitElem(e,dt*flux*(256+746*t),'heat',point,d,1.7,0);
  }else if(e.partition||e.mount){
    if(t>.56||e.mount&&e.cut?.last&&game.elapsed-e.cut.last.time<.12)
      cutPanel(e,point,d,flux>1?.335:.149,true);
  }else if(t>=.999){
    refinePanel(e);
    knockItem(e,part,'cut',d,2.7,point);
    Sfx.sizzle(point);
    settlePanel(e);
  }
}
function discharge(e){
  if(e.cut){e.cut.free=true;steel.delete(e);exposedCages.delete(e);if(weld===e)weld=null;out.fx.push(['section',e.id]);e.cut=null;}
  if(e.mark!==undefined)out.fx.push(['labCool',e.mark]);
  if(e.items)for(const it of e.items)if(it.mark!==undefined)out.fx.push(['labCool',it.mark]);
}
function starBurn(eye,dir,z){
  const b=buildings[0],hits=[];
  traceStructure(b,eye,dir,300,[0,300],hits,false,true);
  hits.sort((a,b)=>a.toi-b.toi);
  const spent=z.spent??=new Map();
  for(const h of hits){
    const e=h.ref.elem;
    const {part,distance}=labContact(e,eye,dir,h.toi);
    if(!part)continue;
    // Only the layers this ray actually passed through attenuate it.
    let flux=3.6;
    for(const [old,loss] of spent)if(old!==e&&elemRay(old,eye,dir,distance))flux*=loss;
    const spot=eye.clone().addScaledVector(dir,distance);
    if(flux<.46)return spot;
    const glass=part===e.glass;
    if(!glass||!spent.has(e))spent.set(e,glass?.94:e.type==='panel'?.78:e.type==='slab'?.62:.52);
    radiate(e,part,spot,dir,.125,flux);
    if(e.cut?.open&&e.cut.bars){
      // The wider stellar core also heats steel outside the centre line.
      const a=spot.clone().sub(e.pos).applyQuaternion(e.cut.inv);
      heatBars(e.cut,a.x,a.y,.074,flux);
    }
    out.fx.push(['labDust',...spot.toArray(),flux*.62,.52,dir.x*3,dir.z*3]);
    spawnParticles(spot,Math.ceil(flux*3),SPARK,9,.45,5);
    return spot;
  }
}

// A new trigger pull has no molten lip. Test exposed metal independently
// of the concrete collider, which now has a hole at this exact location.
function catchRebar(o,d,limit,hits){
  for(const e of exposedCages){
    const w=e.cut;
    if(!w||!elemRay(e,o,d,limit))continue;
    const origin=localRayOrigin.copy(o).sub(e.pos).applyQuaternion(w.inv);
    const dir=localRayDir.copy(d).applyQuaternion(w.inv);
    if(Math.abs(dir.z)<.0001)continue;
    let hit;
    for(const b of w.bars){
      if(!b.gaps.length)continue;
      const t=(b.z-origin.z)/dir.z;
      if(t<=0||t>=limit)continue;
      const x=origin.x+t*dir.x,y=origin.y+t*dir.y;
      if(Math.abs((b.vertical?x:y)-b.k)>b.r+.024)continue;
      const v=b.vertical?y:x;
      if(!b.gaps.some(g=>!g.broken&&v>=g.lo&&v<=g.hi))continue;
      hit={ref:{elem:e},part:e,toi:t,bar:true,x,y};
      limit=t;
    }
    if(hit)hits.push(hit);
  }
}
function laserCast(o, d, seen, cut) {
  laserRay.origin = { x: o.x, y: o.y, z: o.z };
  laserRay.dir = { x: d.x, y: d.y, z: d.z };
  let end = LASER_RANGE;
  const hits = [];
  world.intersectionsWithRay(laserRay, LASER_RANGE, true, (h) => {
    const toi = h.timeOfImpact ?? h.toi;
    const ref = colRef.get(h.collider.handle);
    if (!ref) { if ((h.collider.handle === groundHandle||streetHandles.has(h.collider.handle)) && toi < end) end = toi; } else hits.push({ ref, toi });
    return true;
  }, undefined, undefined, undefined, playerBody);
  analyticHits(o, d, end, hits);
  if(BLOCK&&!ISTIKLAL){
    for(const h of hits)if(sectionTrial(h.ref.elem)&&(h.ref.elem?.type==='panel'||h.ref.elem?.cut?.open)){
      const contact=labContact(h.ref.elem,o,d,h.toi);
      h.toi=contact.distance;h.part=contact.part;
    }
  }
  if(weld){const h=kerf(o,d,end);if(h)hits.push(h);}
  if(exposedCages.size)catchRebar(o,d,end,hits);
  laserHitsLale(o, d, end);
  laserHitsCivs(o, d, end);
  hits.sort((a, b) => a.toi - b.toi);
  let first = null;
  for (const h of hits) {
    if (h.toi > end) break;
    const ref = h.ref;
    if (ref.chunk&&!LAB) continue;
    const point = o.clone().addScaledVector(d, h.toi);
    if(sectionTrial(ref.elem)&&(ref.elem||ref.chunk||ref.piece)){
      end=h.toi;first=point;
      const target=ref.elem?.mount?ref.elem:h.part||ref.elem||ref.piece;
      if(target&&!seen.has(target)){
        seen.add(target);
        if(h.bar){
          heatBars(target.cut,h.x,h.y,cut.dt,1);
          steel.add(target);
        }else if(ref.elem)radiate(ref.elem,h.part||target,point,d,cut.dt,1);
        else if(ref.piece)hitPiece(ref.piece,162*cut.dt,'heat',d,1);
      }
      break;
    }
    if (!first) first = point;
    if (ref.stop) { end = h.toi; break; }
    if (ref.ship) { if (!seen.has(ref.ship)) { seen.add(ref.ship); damageShip(ref.ship, 420 * cut.dt, point); } if (cut.sparks++ < 6) spawnParticles(point, 2, SPARK, 5, 0.5, 14); continue; }
    if (ref.piece) hitPiece(ref.piece, 9999, 'heat', d, 1);
    else if (ref.prop) { if (!seen.has(ref.prop)) { seen.add(ref.prop); hitProp(ref.prop, ref.prop.type === 'car' ? 140 * cut.dt : 9999, 'heat', d, 4); } }
    else if (ref.elem.type === 'panel') {
      const key = ref.elem.id + ':' + ref.elem.B.cx + ':' + Math.round(point.x * 2.5) + ',' + Math.round(point.y * 2.5) + ',' + Math.round(point.z * 2.5);
      if (seen.has(key)) continue;
      seen.add(key);
      hitPanel(ref.elem, point, 0.42, 'heat', d, 0);
    } else if (ref.elem.state === 'static'&&!seen.has(ref.elem)) {
      seen.add(ref.elem);
      hitElem(ref.elem, BLOCK?cut.dt*715:99999, 'heat', point, null, 0, 0); cut.n++;
    }
    if (cut.sparks++ < 6) spawnParticles(point, 2, SPARK, 5, 0.5, 14);
  }
  if (curActor === 'me') {
    hitDronesRay(o, d, end, 0.5);
    const target=beamHits(bots, null, player.spec, o, d, end, cut.dt*(1+player.beamAge*.18), seen);
    if(target<end&&(!first||target<first.distanceTo(o)))first=o.clone().addScaledVector(d,target);
  } else if (cut.spec) beamHits([player], cut.from, cut.spec, o, d, end, cut.dt, seen, cut.past);
  return { end, first };
}
// Merminin her adımında tüm yolu tara. Kamera çıkışlı lazerden farklı
// olarak merminin başlangıcı silah sahibinin gövdesidir.
const shots=[],fields=[];
let shotSerial=0;
function projectile(spec,by,o,f,bonus){
  const rock=spec.id==='titan',w=rock?stone(spec.weapon,bonus):spec.id==='hukum'?sphereStats(spec.weapon,bonus):spec.weapon;
  const power=rock?attackPower(by):1;
  if(shots.length>=80||!w.speed)return;
  shots.push({id:++shotSerial,spec,by,origin:o.clone(),p:o.clone(),v:f.clone().multiplyScalar(w.speed),left:w.range,bonus,w,power,pierced:new Set()});
  Sfx.weapon(o,spec.id);
  spawnParticles(o,6,C(spec.color),5,.23,0);
}
// Ücret yalnızca fırlatırken alınır. Menü, bayılma ve sıfırlama yarım
// kalan taşı iptal eder. İki adım arasındaki kısa tık da kaybolmaz.
function loadStone(dt,heldDown){
  const a=player;
  if(!inp.locked||!canAttack(a)||a.ram||pound.on||held||melee.held||parry.open){
    a.rock=0;return;
  }
  if(heldDown&&!a.shotCd){
    if(!a.rock){
      if(energy.v<a.spec.weapon.cost||energy.lockout){flashEnergy();return;}
      Sfx.rumble(a.pos,.46);
    }
    a.rock=Math.min(1,a.rock+dt/titan.rockTime);
  }
  if(!inp.heat&&a.rock){
    fireWeapon(a,lookDir(),a.rock);
    a.rock=0;
  }
}
function pullStone(a,f,k){
  const p=a.pos.clone(),radius=1.1+k*1.5;
  const front=p.clone().addScaledVector(f,2.25);
  const power=titanForce(a);
  // Çatı ve cephede en yakın malzemeyi kopar. Temiz zeminde oyuk kalır.
  if(!impactStructures(front,radius,'shot',f.clone().negate(),(260+k*320)*power)){
    p.y-=.97;
    impactStructures(p,radius,'shot',V3(0,1,0),(240+k*270)*power);
    if(supported(a))out.fx.push(['scar',...p.toArray(),radius]);
  }else p.copy(front);
  out.fx.push(['dust',...p.toArray(),radius]);
  spawnParticles(p,12+Math.floor(16*k),DUST,6,.54,5);
}
function fireWeapon(a,dir,charge=0){
  const spec=a.spec,w=spec.weapon;
  if(!w.speed||a.hook||a.zip||a.shotCd||!canAttack(a)||a.burst)return;
  if(a===player?!useEnergy(w.cost):!payBot(a,w.cost)){a.shotCd=.28;return;}
  reveal(a);
  a.shotCd=w.period;
  if(a.hero==='pulse'){
    a.heat=Math.min(1,a.heat+1/spec.burstLimit);
    if(a.heat>=1-1e-8){a.shotCd=2;a.heat=0;Sfx.empty();}
  }
  a.shotT=.3;
  const f=dir.clone(),o=a.pos.clone();
  if(a===player&&camMode==='pov')o.y+=.65;
  if(a.hero==='pulse'){
    a.barrel=!a.barrel;
    o.addScaledVector(V3(Math.cos(a.yaw),0,-Math.sin(a.yaw)),a.barrel?.43:-.43);
  }
  // Hedef kilidinde yalnız merminin yerçekimi telafi edilir. Hareketli
  // bir hedef atıştan sonra hâlâ kaçabilir.
  const target=a===player?crosshair(w.range):BLOCK?a.target?.pos:player.pos;
  if(target){
    const d=target.distanceTo(o);
    if(a===player && d>.01)f.copy(target).sub(o).normalize();
    f.y+=.5*w.gravity*d/(w.speed*w.speed);
    f.normalize();
  }
  const bonus=a.hero==='vortex'?Math.min(1,Math.hypot(a.vel.x,a.vel.z)/spec.boost):
    a.hero==='titan'||a.hero==='hukum'?charge:0;
  if(a.hero==='titan')pullStone(a,f,charge);
  projectile(spec,a===player?null:a,o,f,bonus);
  if(a===player){
    mpEmit({k:'f',c:o.toArray(),f:f.toArray(),bonus});
    shake=Math.max(shake,.035+w.damage*.004);
  }
}
function shotDamage(s,victims,direct){
  const {p,by,spec,bonus,w,power}=s;
  const dir=s.v.clone().normalize(),id=spec.id;
  let first=null;
  for(const a of victims){
    if(a.hp<=0)continue;
    const d=bodyDistance(a,p);
    if(a!==direct && d>w.blast)continue;
    if(a!==direct&&d>1&&!clearShot(p,a.pos.clone().sub(p).normalize(),d))continue;
    let amount=(id==='vortex'?projectileDamage(spec,bonus):w.damage*power)*(a===direct?1:Math.max(.25,1-d/w.blast));
    if(s.missile){
      const dealt=s.hits.get(a)||0;
      amount=Math.min(amount,63-dealt);
      if(amount<=0)continue;
      s.hits.set(a,dealt+amount);
    }
    if(id==='vega'&&direct===a&&by===null&&!a.dummy){
      mastery.event(player.hero,'hook',game.elapsed);
      player.zip=a;player.zipT=1.45;continue;
    }
    const force=id==='vortex'?34:id==='titan'?45*power*(1+bonus*.4):0;
    const push=id==='vega'?dir.clone().negate():id==='vortex'?p.clone().sub(a.pos):dir;
    if(!hurt(a,by,amount,push,force,0,s.missile?'E':'F'))continue;
    first??=a;
    if(id==='esik')a.slowed=.94;
  }
  if(id==='vega' && by===null && !direct && s.fixed && inp.heat && canAttack(player)){
    const length=p.distanceTo(player.pos);
    if(length>3){
      mastery.event(player.hero,'hook',game.elapsed);
      player.hook={point:p.clone(),length,left:2.6,anchor:s.anchor};
      player.vel.y=Math.max(player.vel.y,9);
      Sfx.grab();
    }
  }
  if(id==='volta')out.fx.push(['arc',...s.origin.toArray(),...p.toArray(),.115,by===null]);
  if(id==='pulse')out.fx.push(['tracer',...s.origin.toArray(),...p.toArray(),.085,by===null]);
  if(id==='volta'&&first){
    const seen=new Set();
    for(let i=0;first&&i<4;i++){
      electric(first,by);seen.add(first);
      if(i===3)break;
      const other=victims.find(a=>!seen.has(a)&&a.hp>0&&a.pos.distanceTo(first.pos)<(raining?28.8:24)&&
        clearShot(first.pos,a.pos.clone().sub(first.pos).normalize(),a.pos.distanceTo(first.pos)));
      if(other){
        hurt(other,by,3.5,null,0,0,'F');
        out.fx.push(['arc',...first.pos.toArray(),...other.pos.toArray(),.12]);
      }
      first=other;
    }
  }
  hitDrones(p,w.blast);
  if(id!=='vega'||direct)remoteImpact(p,w.blast,'shot',dir,w.stress*power);
  if(s.missile){out.fx.push(['impact',...p.toArray(),spec.color,4]);Sfx.boom(p,.5,'electric');}
  if(w.period<.15){spawnParticles(p,5,C(spec.color),7,.24,4);return;}
  spawnParticles(p,12+Math.round(w.blast*3),C(spec.color),9,.5,7);
  out.fx.push(['impact',...p.toArray(),spec.color,w.blast]);
  if(w.blast>=3&&pieces.size)sweepDebris(p,w.blast,Math.min(16,w.stress*.05));
  if(w.blast>=3)Sfx.boom(p,.38+w.blast*.08,id==='titan'?'kinetic':'electric');
  else if(id==='vega')Sfx.cut(p);
  else Sfx.crack(p);
}
function shotStep(s,dt){
  if(s.missile){
    if((s.delay-=dt)>0)return false;
    if(s.target?.hp>0&&!s.target.hidden)s.dest.copy(s.target.pos);
    const seek=s.dest.clone().sub(s.p);
    s.v.lerp(seek.normalize().multiplyScalar(125),1-Math.exp(-dt*16));
  }
  if(s.spec.id==='esik')s.w=ringStats(s.spec.weapon,s.spec.weapon.range-s.left);
  const {spec,p,v,by,w}=s;
  const victims=victimsFor(by);
  v.y-=w.gravity*dt*.5;
  const f=v.clone().normalize(),len=Math.min(s.left,v.length()*dt);
  v.y-=w.gravity*dt*.5;
  let t=Infinity,direct=null;
  const ray=new RAPIER.Ray(p,f);
  const surface=world.castRay(ray,len,true,undefined,undefined,undefined,playerBody,col=>{
    const ref=colRef.get(col.handle);
    return col.handle===groundHandle||streetHandles.has(col.handle)||!!(ref?.ship||ref?.prop||ref?.chunk);
  });
  if(surface)t=surface.timeOfImpact??surface.toi;
  // Yükseklik alanı üçgenlerinin ortak kenarında ışın aradan geçebilir.
  const endHeight=p.y+f.y*len-terrainH(p.x+f.x*len,p.z+f.z*len);
  if(endHeight<=0){
    const height=Math.max(0,p.y-terrainH(p.x,p.z));
    t=Math.min(t,len*height/Math.max(1e-6,height-endHeight));
  }
  const hits=[];
  for(const B of nearbyRay(p,f,len)){
    const span=rayBox(p,f,B.minX,-.5,B.minZ,B.maxX,B.maxY,B.maxZ,len);
    if(!span)continue;
    t=Math.min(t,roofDistance(B,ray,len));
    if(!B.built&&!ensureBuilt(B))t=Math.min(t,pendingDistance(B,p,f,len));
    else traceStructure(B,p,f,len,span,hits,false,true);
  }
  if(spec.id==='esik'){
    // Çember zemine paralel uçarken alt kenarı zemine takılmamalı.
    // Katları genişleyen yarıçapla, zemini merminin merkeziyle tara.
    const edge=world.castShape(p,IDQ,f,new RAPIER.Ball(w.radius),0,len,true,
      RAPIER.QueryFilterFlags.EXCLUDE_DYNAMIC,undefined,undefined,playerBody,
      col=>!!colRef.get(col.handle)?.elem);
    if(edge)t=Math.min(t,edge.time_of_impact??edge.timeOfImpact??edge.toi);
  }
  for(const hit of hits)if(hit.toi<t){t=hit.toi;s.anchor=hit.ref.elem;}
  if(TRAINING&&practice.stats.anchor&&spec.id==='vega'){
    const point=V3(0,13,5),u=point.clone().sub(p).dot(f);
    if(u>=0&&u<=len&&u<t&&p.clone().addScaledVector(f,u).distanceTo(point)<=1.95)t=u;
  }
  if(spec.id==='hukum'&&s.bonus>=.999&&s.anchor&&t<=len&&(s.pierced.size<4||s.pierced.has(s.anchor.B))){
    const B=s.anchor.B;
    if(B&&!s.pierced.has(B)){
      const q=p.clone().addScaledVector(f,t);
      remoteImpact(q,6,'shot',f,740);
      out.fx.push(['impact',...q.toArray(),spec.color,6]);s.pierced.add(B);
    }
    if(B&&s.pierced.has(B))t=surface?(surface.timeOfImpact??surface.toi):Infinity;
    s.anchor=null;
  }
  const fixedAt=t;
  for(const a of victims)if(a.hp>0){
    const h=rayCapsule(p,f,setHeroCapsule(hurtVolume,a),w.radius,len);
    if(h<t){t=h;direct=a;}
  }
  if(MP)for(const a of peers)if(a.id!==by&&a.hp>0){
    const h=rayCapsule(p,f,setHeroCapsule(hurtVolume,a),w.radius,len);
    if(h<t){t=h;direct=null;s.peer=a;}
  }
  function intercept(point,r,core){
    const u=THREE.MathUtils.clamp(point.clone().sub(p).dot(f),0,len);
    if(u>=t||p.clone().addScaledVector(f,u).distanceToSquared(point)>r*r)return;
    t=u;direct=null;
    if(core)campaign.charge=1;
  }
  if(by===null){
    for(const d of drones)if(d.alive)intercept(d.pos,w.radius+1.2,false);
    if(STORY&&chapterIndex===2&&campaign.stage==='signal'&&campaign.target)
      intercept(campaign.route[campaign.index],3.8,true);
  }
  if(direct?.hero==='vega'&&endsAt(direct===player?null:direct,'blades')&&!s.reflected){
    s.by=direct===player?null:direct;s.reflected=true;
    v.negate();s.missile=false;Sfx.cut(p);return false;
  }
  p.addScaledVector(f,Math.max(0,Math.min(t,len)));
  if(spec.id==='esik')s.w=ringStats(spec.weapon,spec.weapon.range-s.left+Math.min(t,len));
  if(t<=len){
    s.fixed=t===fixedAt && (!surface||t<(surface.timeOfImpact??surface.toi)||surface.collider.handle===groundHandle);
    if(spec.id==='vega'&&s.peer&&by===null){
      player.zip=s.peer;player.zipT=1.45;
    }
    shotDamage(s,victims,direct);
    return true;
  }
  s.left-=len;
  if(s.left<.001&&(spec.id==='esik'||s.missile))shotDamage(s,victims,null);
  if(s.left<.001 && (spec.id==='volta'||spec.id==='pulse'))
    out.fx.push([spec.id==='volta'?'arc':'tracer',...s.origin.toArray(),...p.toArray(),.115,by===null]);
  return s.left<.001;
}
// Her alanın son darbesi, görseldeki son halka kapanırken çözülür.
function openCyclone(spec,p,by,victims,o){
  if(fields.length>=24)return;
  const field={spec,p:p.clone(),by,victims,t:0,index:0};
  fields.push(field);
  bolt(o,p,spec.color);
  pulseCyclone(field);
}
function pulseCyclone(field){
  const {spec,p,by,victims}=field,i=field.index++;
  const {radii,hits}=skillRules.vortex;
  const radius=radii[i],launch=i===hits.length-1;
  for(const a of victims)if(bodyDistance(a,p)<=radius){
    hurt(a,by,hits[i],launch?V3(0,1,0):null,launch?58:0,0,'B');
  }
  hitDrones(p,radius*.68);
  remoteImpact(p,radius*.65,'shot',V3(0,-1,0),310+70*i);
  spawnParticles(p,25,C(spec.color),16,.72,5);
  out.fx.push(['impact',...p.toArray(),spec.color,radius*.58]);
  Sfx.boom(p,1.14,'kinetic');
}
function updateWeapons(dt){
  const saved=curActor;
  if(fissures.length)advanceFissures(dt);
  if(zonesActive.length)advanceAreas(dt);
  for(let j=shots.length-1;j>=0;j--){
    const s=shots[j];
    curActor=s.by===null?'me':typeof s.by==='string'?'remote':'env';
    // Ark, tetik adımında ilk yüzeye kadar gider. Görsel kıvılcım iki atış arasında sürer.
    if(shotStep(s,s.spec.id==='volta'?s.left/s.spec.weapon.speed:dt))shots.splice(j,1);
  }
  for(let j=fields.length-1;j>=0;j--){
    const field=fields[j],rule=skillRules.vortex;
    curActor=field.by===null?'me':typeof field.by==='string'?'remote':'env';
    field.t+=dt;
    for(const a of field.victims){
      if(a.dummy||!a.hp||a.invuln||a.ward||a.charge||a.knock||bodyDistance(a,field.p)>rule.radii[field.index-1])continue;
      const delta=field.p.clone().sub(a.pos);
      const x=delta.x;delta.x+=delta.z*.94;delta.z-=x*.94;delta.y+=1.5;
      slideFighter(a,delta.multiplyScalar(1-Math.exp(-dt*3.8)));
      constrainActor(zone,a);
      if(a===player)playerBody.setNextKinematicTranslation(a.pos);
    }
    if(field.t>=rule.period*field.index){
      pulseCyclone(field);
      if(field.index===rule.hits.length)fields.splice(j,1);
    }
  }
  curActor=saved;
}
function updateHeat(dt, active) {
  active=!!active && player.hero==='solar';
  player.beamAge=active?Math.min(2,(player.beamAge||0)+dt):0;
  laserState.on = active;
  if (active !== laserWas) { Sfx.laser(active); laserWas = active; }
  if (!active) { weld=null;prevLaserDir = null; return; }
  const d = new THREE.Vector3();
  camera.getWorldDirection(d);
  const target=focusTarget();
  if(target)d.copy(target).sub(camera.position).normalize();
  const o = camera.position.clone().addScaledVector(d, Math.max(0, player.pos.clone().sub(camera.position).dot(d)));
  const from = prevLaserDir || d;
  const steps = THREE.MathUtils.clamp(Math.ceil(from.angleTo(d) / 0.006), 1, 16);
  const seen = new Set(), cut = { n: 0, sparks: 0, dt };
  let res = null;
  for (let i = 1; i <= steps; i++) res = laserCast(o, from.clone().lerp(d, i / steps).normalize(), seen, cut);
  prevLaserDir = d.clone();
  mpEmit({ k: 'l', o: o.toArray(), d0: from.toArray(), d1: d.toArray(), dt, e: res.end });
  if (cut.n) shake = Math.max(shake, 0.2);
  const endPoint = o.clone().addScaledVector(d, res.end);
  if (res.end < LASER_RANGE) spawnParticles(endPoint, 3, SPARK, 6, 0.6, 14);
  const glowAt = res.first || endPoint;
  laserState.end = endPoint.toArray(); laserState.glow = glowAt.toArray();
  laserState.dist = res.end; laserState.gdist = res.first ? res.first.distanceTo(o) : res.end;
}
function smashThrough() {
  const speed = player.vel.length();
  if (speed < 2) return;
  const dir = player.vel.clone().normalize();
  if (player.knock || player.charge || !player.hp) return;
  if (dash.on) return;          // süper hızda yolu dashCarve zaten oyuyor
  if (ARENA && !player.spec.jump && speed > 48) speedHits(bots, null, player.prev, player.pos, 24, 85, 2.4);
  const res = collect(player.pos.clone().addScaledVector(dir, 0.3), 0.95);
  for (const p of res.props) if (p.state === 'static') hitProp(p, speed, 'smash', dir, Math.max(6, speed * 0.6));
  for (const sh of res.ships) damageShip(sh, speed * 4, player.pos);
  if (speed > 35) {
    for (const ch of res.chunks) hitChunk(ch, dir, speed * 0.3);
  }
  if (speed > 41 && player.contact) shake = Math.max(shake, 0.25);
}

// =====================================================================
// Oyuncu + kamera
// =====================================================================
// =====================================================================
// YERE ÇAKILMA (X): havadayken dümdüz aşağı dalar, önüne çıkan binayı delip yere vurur. Ne kadar yüksekten
// başlandıysa şok dalgası o kadar geniş: 1 m'den ~10 m, 100 m'den ~110 m; en yüksekten haritanın büyüklüğüne göre
// belirlenen tavana (POUND_MAX) kadar bir alanı yerle bir eder. Dalga merkezden dışa doğru yayılır.
// =====================================================================
const POUND_SPEED = 170;
const POUND_MAX = Math.round(Math.max(110, Math.min(260, Math.max(CB.maxX - CB.minX, CB.maxZ - CB.minZ) * 0.13)));
const pound = { on: false, y0: 0, prev: new THREE.Vector3() };
const waves = [];
const poundRadius = (h) => BLOCK?Math.min(20,6+.5*Math.max(0,h)):Math.min(POUND_MAX,9+Math.max(0,h));
function startPound() {
  if (player.ram || pound.on || (game.state !== 'play' && game.state !== 'free')) return;
  const diveCost=energyCost(player.spec,'dive');
  if (energy.lockout || energy.v < diveCost) { Sfx.empty(); flashT = 0.5; return; }
  if (dash.on) endDash();
  energy.v -= diveCost; energy.idle = 0;
  player.burst=null;
  reveal(player);player.hook=player.zip=null;
  pound.on = true; pound.y0 = player.pos.y; pound.prev.copy(player.pos);
  const a=player;
  pound.goal=a.pos.clone();pound.mark=null;pound.remaining=Infinity;
  if(a.hero==='volta'){
    updateCamera();
    const target=crosshair(220,true);
    // İniş için aşağıdaki ilk yüzeyi seç. Ufka bakarken dikey dalış korunur.
    if(target&&target.y<a.pos.y-1){
      pound.goal.copy(target);
      if(target.y>terrainH(target.x,target.z)+.2)pound.mark=target;
    }
  }
  if(['solar','vega','pulse'].includes(a.hero)){
    const b=inReach(74,.87),p=focusTarget()||b?.pos;
    const range=Math.max(0,a.pos.y-terrainH(a.pos.x,a.pos.z)-1);
    if(p&&a.pos.distanceTo(p)<95)pound.goal.copy(p);
    else if(range>1)pound.goal.addScaledVector(lookDir(),Math.min(range,52));
    if(a.hero==='vega'&&p)pound.goal.addScaledVector(lookDir(),2.5);
  }
  confine(zone,pound.goal);
  pound.goal.y=(pound.mark?.y??terrainH(pound.goal.x,pound.goal.z))+1;
  if(a.hero==='esik'){
    out.fx.push(['gate',...a.pos.toArray(),...pound.goal.toArray()]);
    a.pos.copy(pound.goal);pound.prev.copy(a.pos);
  }
  Sfx.sonic(player.pos.clone(),player.hero);
}
function updatePound() {
  if (!pound.on) return;
  if (player.pos.distanceToSquared(pound.prev) > 0.0025) {
    if (MP) mpEmit({ k: 'k', a: pound.prev.toArray(), b: player.pos.toArray() });
  }
  pound.prev.copy(player.pos);
  const gy = Math.max(terrainH(player.pos.x, player.pos.z), TERR.hasWater && TERR.waterAt(player.pos.x, player.pos.z) > 0.5 ? WATER_Y - 1.5 : -1e9) + 1.0;
  if(pound.mark){
    // Çatıya isabet eden yıldırım zemin katından başlayan bir dalga üretmez.
    const remaining=player.pos.distanceTo(pound.goal);
    const close=remaining<.15||player.contact&&remaining<1.2;
    const blocked=player.contact&&(player.vel.y>-.1||remaining>=pound.remaining-.005);
    pound.remaining=remaining;
    if(close||blocked){
      const q=close?pound.mark:player.pos.clone().addScaledVector(UP,-.9);
      const radius=Math.min(16,poundRadius(pound.y0-q.y));
      pound.on=false;player.vel.setScalar(0);
      out.fx.push(['storm',...q.toArray(),0]);
      burstAt(q,radius,null,48,145,'X',0xaf91ff,310);
      mpEmit({k:'g',c:q.toArray(),air:true,R:radius});
      return;
    }
  }
  if (player.pos.y > gy + 0.05) {
    // Delinemeyen bir taşıyıcının üstünde dalış sonsuza dek tekrarlanmasın.
    if(BLOCK&&player.contact&&player.vel.y>-.1){
      pound.on=false;
      const gain=LAB&&player.hero==='solar'?Math.min(1.95,1+Math.max(0,pound.y0-player.pos.y)*.036):1;
      impactStructures(player.pos,2.35*Math.sqrt(gain),'slam',null,310*titanForce(player)*gain);
      Sfx.slam();shake=Math.max(.45,shake);
    }
    return;
  }
  pound.on = false;
  player.pos.y = gy; player.vel.set(0, 0, 0);
  const c = player.pos.clone(); c.y -= 0.9;
  const Rw = poundRadius(pound.y0 - gy),power=titanForce(player);
  if(melee.held&&player.hero==='solar')releaseRival(true,true);
  if(LAB&&player.hero==='solar'){
    const depth=Math.min(1,Math.max(0,pound.y0-gy)/27);
    if(depth>.2)impactCrater(c,5+18*depth,.34+depth);
    out.fx.push(['labDust',...c.toArray(),2+5*depth,.62+depth,0,0]);
  }
  if(player.hero==='volta')out.fx.push(['storm',...c.toArray(),0]);
  if(player.hero==='hukum')out.fx.push(['spikes',...c.toArray(),Math.min(Rw,16)]);
  if(player.hero==='titan'){
    impactCrater(c,Rw,power);
    if(melee.held)releaseRival(true,true);
  }
  mpEmit({ k: 'g', c: c.toArray(), R: Rw });
  launchWave(c, Rw,power);
  if(player.hero==='hukum'){
    for(const b of bots)if(bodyDistance(b,c)<=Rw)hurt(b,null,48,V3(0,1,0),58,.3,'X');
  }else shockHits(bots,null,c,Rw,48*power,145*power,null,'X');
}
function impactCrater(c,r,power){
  const width=Math.min(15,2.2+r*.108)*Math.sqrt(power);
  out.fx.push(['scar',...c.toArray(),width],['fault',c.x,c.y+.9,c.z,width*1.65]);
  spawnParticles(c,65,DUST,Math.min(34,width*3),1.3,7);
  if(pieces.size)sweepDebris(c,width*1.6,27*power);
}
function launchWave(c, Rw,power=1) {
  const list = [];
  for (const B of buildings) {
    if (c.y - Rw > B.maxY) continue;
    const d = B.spec.bridge ? bridgeDist(B, c.x, c.z) : rectDist(B, c.x, c.z);
    if (d < Rw) list.push([d, B]);
  }
  list.sort((a, b) => a[0] - b[0]);
  const pl = [];
  for (const p of props) { if (p.state !== 'static') continue; const d = Math.hypot(p.pos.x - c.x, p.pos.z - c.z); if (d < Rw) pl.push([d, p]); }
  pl.sort((a, b) => a[0] - b[0]);
  waves.push({ c, R: Rw, power,r: 0, list, li: 0, pl, pi: 0, cars: 0, actor: curActor });
  out.fx.push(['pound', c.x, c.y, c.z, Rw]);
  if (curActor === 'me') shake = Math.max(shake, Math.min(3, 0.7 + Rw / 40));
  Sfx.boom(c.clone(),Math.min(3,1+Rw/70),'kinetic'); Sfx.slam();
  hitDrones(c, Rw);
  for (const sh of ships) if (shipOverlap(sh, c, Rw * 0.8)) damageShip(sh, (400 + Rw * 8)*power, c);
}
// Tek binada çakılma hasarı: merkeze yakınsa alt kat kolonları gider (bina kendi ağırlığıyla çöker), cephe dökülür;
// uzaklaştıkça yalnızca camlar ve tek tük kolonlar. Hasarın yüksekliği de merkezden uzaklaştıkça azalır.
function poundBuilding(B, c, Rw,power=1) {
  const bs = B.byStory;
  let dirty = false;
  for (let st = 0; st < bs.length; st++) {
    if (!B.nStatic[st]) continue;
    if (B.stLo[st] - c.y > Rw * 0.9 + 6) break;
    for (const e of bs[st]) {
      if (e.state !== 'static') continue;
      const dh = Math.hypot(e.pos.x - c.x, e.pos.z - c.z);
      if (dh > Rw) continue;
      const k = dh / Rw;
      if (e.pos.y - c.y > (1 - k) * Rw * 0.9 + 6) continue;
      if (e.type === 'panel') {
        if (k < 0.55 && Math.random() < 0.16) shatterElem(e, false);
        else if (e.glass && e.glass.alive && Math.random() < 0.85 - k * 0.5) shatterGlass(e, null, 0);
      } else {
        const low = e.story <= (k < 0.35 ? 3 : 1);
        const p = k < 0.7 ? (low ? 1 : 0.14) : k < 0.88 ? (low && e.type === 'col' ? ((0.88 - k) / 0.18) * 0.9 : 0.015) : 0;
        if (p > 0 && Math.random() < p) {
          if(BLOCK){
            // Darbe merkezinde yerel kırılma, çevresinde biriken taşıyıcı hasarı.
            hitElem(e,920*power*(1-k)**2,'slam',e.pos,e.pos.clone().sub(c).normalize(),9,0);
          }else shatterElem(e,false);
          dirty=true;
        }
      }
    }
  }
  if(!BLOCK||dirty)B.touched=true;
  if (dirty) { B.supportDirty = true; B.poundT = nowS(); }
}
function updateWaves(dt) {
  if (!waves.length) return;
  const until = performance.now() + 5, act0 = curActor;
  for (let i = waves.length - 1; i >= 0; i--) {
    const w = waves[i];
    curActor = w.actor;
    w.r = Math.min(w.R, w.r + 110 * dt);
    while (w.li < w.list.length && w.list[w.li][0] <= w.r && performance.now() < until) {
      const B = w.list[w.li++][1];
      if (B.ruined) continue;
      if (!B.built && !ensureBuilt(B)) { pend(B, { k: 'g', c: w.c, R: w.R,power:w.power }); continue; }
      poundBuilding(B, w.c, w.R,w.power);
      if (B.supportDirty) { B.supportDirty = false; updateSupport(B); }   // çöküş dalga cephesiyle birlikte başlasın
    }
    while (w.pi < w.pl.length && w.pl[w.pi][0] <= w.r) {
      const [d, p] = w.pl[w.pi++];
      if (p.state !== 'static') continue;
      const o = new THREE.Vector3(p.pos.x - w.c.x, 0, p.pos.z - w.c.z).normalize().setY(0.7).normalize();
      if (p.type === 'car' && d < w.R * 0.3 && w.cars++ < 8) { p.hp = 0; hitProp(p, 999, 'blast', o, 25); }
      else hitProp(p, 999, 'slam', o, (14 + 30 * (1 - d / w.R))*w.power);
    }
    areaHarmCivs(w.c, w.r);
    areaThreat(w.c, w.r * 0.9, `Yere çakılmanın şok dalgası ${RESCUE_NAME}'i öldürdü!`);
    if (w.r >= w.R && w.li >= w.list.length && w.pi >= w.pl.length) waves.splice(i, 1);
  }
  curActor = act0;
}
function turnBody(dt) {
  const targetTilt = player.knock ? .85 : flightPitch(player.vel,player.yaw);
  player.tilt += (targetTilt - player.tilt) * (1 - Math.exp(-8 * dt));
}
function focusTarget(){
  if(!ARENA || !inp.focus || melee.held)return null;
  if(inp.focus===-1)return STORY && campaign.target ? campaign.route[campaign.index] : null;
  return bots.find(b=>b.id===inp.focus && b.hp>0&&!b.hidden&&(player.hero!=='vega'||b.pos.distanceTo(player.pos)<=80))?.pos;
}
// Enkaz altında mahsur kalmış birini bir anda yüzeye ışınlama.
function walkHeight(a){
  const {x,y,z}=a.pos,ground=terrainH(x,z);
  if(!LAB)return ground;
  const top=ground+rubble.support(x,z);
  return y>=top+.57?top:ground;
}
function supported(a){
  if(a.pos.y<=walkHeight(a)+1.05)return true;
  const deck=landings.get(a);
  return !!deck && deck.part.state==='static' && deck.part.B.built && deck.pos.distanceToSquared(a.pos)<.18**2;
}
function quake(p,by,victims,lift=false){
  const power=attackPower(by);
  shockHits(victims,by,p,8,(lift?13:17)*power,46*power,null,lift?'jump':'land');
  remoteImpact(p,4.2,'slam',null,192*power);
  out.fx.push(['scar',p.x,p.y-.97,p.z,lift?3.6:2.4],['fault',...p.toArray(),8]);
  out.fx.push(['pound',p.x,p.y,p.z,8]);
  Sfx.rumble(p,1.2);
}
function walk(a,want,dt,up,down,tap=false){
  const charging=a===player&&a.hero==='titan';
  const grounded=supported(a);
  const strength=charging?jumpInput(a,dt,grounded,up,tap):0;
  // Bıraktıktan sonraki karede ortak kısa sıçrama kesicisini çalıştırma.
  const launch=legs(a,dt,grounded,charging?false:up,down,charging?!!strength:tap);
  if(charging){
    a.jumpHeld=up;
    if(launch){
      a.lift=false;
      a.vel.y=titan.jumpMin+(titan.jumpMax-titan.jumpMin)*strength;
      if(strength>=titan.heavyJump){
        quake(a.pos,null,bots,true);
        mpEmit({k:'q',c:a.pos.toArray(),lift:true});
      }
    }
    if(a.leap)want.multiplyScalar(.3);
  }
  if(launch){
    const p=a.pos;
    landings.delete(a);
    out.fx.push(['dust',p.x,p.y-.89,p.z,1.8]);
    if(a.hero==='titan')Sfx.rumble(p,.56);
    if(a.hero==='vega'&&!a.jumps)spawnRing(p);
  }
  const v=a.vel, k=1-Math.exp(-dt*(a.lift?6:12));
  v.x+=(want.x-v.x)*k;
  v.z+=(want.z-v.z)*k;
  a.tilt+=(-.16*Math.min(1,Math.hypot(v.x,v.z)/22)-a.tilt)*(1-Math.exp(-12*dt));
  brake(zone,a.pos,v,dt);
  const fall=-v.y;
  slideFighter(a,v.clone().multiplyScalar(dt));
  // Kapsül çatıya adımın başında temas edebilir. Yatay hareketten sonra
  // desteği ayağın yeni konumunda doğrula, kenar boşsa düşüşe izin ver.
  const support=landings.get(a);
  if(support && Math.abs(v.y)<1 && support.pos.distanceToSquared(a.pos)>=.18**2){
    const floorHit=sweepCity(a,new THREE.Vector3(0,-.075,0),false);
    if(floorHit.part?.state==='static' && floorHit.part.B && floorHit.normal.y>(floorHit.part.stairs?.65:.78)){
      support.part=floorHit.part;
      support.pos.copy(a.pos);
    }else landings.delete(a);
  }
  const floor=walkHeight(a)+1;
  if(a.pos.y<=floor){a.pos.y=floor;v.y=Math.max(0,v.y);}
  if(fall>19 && supported(a) && v.y>=-.01){
    a.land=.32;
    if(a.hero==='titan'&&fall>30 && a.landedOnce){
      quake(a.pos,a===player?null:a,victimsFor(a));
      if(a===player)mpEmit({k:'q',c:a.pos.toArray()});
    }else{
      out.fx.push(['dust',a.pos.x,a.pos.y-.94,a.pos.z,Math.min(4,fall*.054)]);
      if(a===player)Sfx.rumble(a.pos,.28);
    }
  }
  if(supported(a)&&Math.abs(v.y)<1){v.y=0;a.landedOnce=true;a.jumps=a.spec.jumps;}
}
function gate(a){
  const start=a.pos.clone();
  if(a.returnT){
    if(nearbyBounds(a.anchor.x-1,a.anchor.z-1,a.anchor.x+1,a.anchor.z+1).some(B=>structureOverlap(B,a.anchor,1)))return;
    a.pos.copy(a.anchor);a.vel.set(0,0,0);landings.delete(a);
    const z=endsAt(null,'portal');if(z)z.cancel=true;
    a.returnT=0;a.moveCd=a.spec.mobilityCd;
  }else{
    if(!useEnergy(price.move))return;
    a.anchor=start;a.exit=start.clone();a.returnT=15;
    spawnArea('portal',start,a,null);
  }
  out.fx.push(['gate',...start.toArray(),...a.pos.toArray()]);
  mpEmit({k:'v',c:start.toArray(),p:a.pos.toArray()});
  Sfx.grab();
}
function mobility(){
  const a=player,id=a.hero;
  if(id==='hukum'){
    if(!a.flight&&(a.suppressed||!a.domain&&(energy.lockout||energy.v<=0)))return;
    a.flight=!a.flight;a.vel.y=a.flight?5:0;
    out.fx.push(['nova',...a.pos.toArray(),3,a.spec.color]);Sfx.grab();return;
  }
  if(id==='vega'?!a.charges:a.moveCd&&!a.returnT)return;
  if(id==='esik')return gate(a);
  if(!useEnergy(price.move))return;
  reveal(a);a.hook=a.zip=null;
  const right=V3(Math.cos(a.yaw),0,-Math.sin(a.yaw));
  const dir=V3(right.z,0,-right.x);
  if(id==='volta'){
    const start=a.pos.clone();
    updateCamera();
    const mark=crosshair(40,true);
    const delta=mark?mark.sub(start):lookDir().multiplyScalar(40);
    const hit=sweepCity(a,delta,false);
    sweepFighters(a);
    for(const sh of ships)sweep.ship(sh);
    a.pos.addScaledVector(delta,hit.part?Math.max(0,hit.time-.003):1);
    constrainActor(zone,a);
    a.pos.y=Math.max(terrainH(a.pos.x,a.pos.z)+1,a.pos.y);
    for(const q of [start,a.pos])burstAt(q,7,null,19,34,'V',a.spec.color,157);
    out.fx.push(['arc',...start.toArray(),...a.pos.toArray(),.36]);
    a.moveCd=5;mpEmit({k:'v',c:start.toArray(),p:a.pos.toArray()});
    return;
  }
  if(id==='vega'){
    const {strafe,forward:along}=inp;
    dir.multiplyScalar(along||(!strafe?1:0)).addScaledVector(right,strafe).normalize();
    if(a.charges--===3)a.moveCd=3;
    a.invuln=Math.max(.22,a.invuln);
    a.burst={dir,left:.2,speed:75,hits:new Set()};
  }else{
    if(!supported(a))dir.copy(lookDir()).setY(Math.min(0,lookDir().y)).normalize();
    a.moveCd=a.spec.mobilityCd;
    a.burst={dir,left:.34,speed:94};
  }
  Sfx.sonic(a.pos.clone(),id);
  out.fx.push(['sonic',...a.pos.toArray(),...dir.toArray()]);
}
function advanceBurst(dt){
  const a=player,b=a.burst,from=a.pos.clone();
  const delta=b.dir.clone().multiplyScalar(b.speed*Math.min(b.left,dt));
  const ram=a.hero==='vortex';
  if(ram){
    breakThrough(a,delta.add(from),1.48);
    speedHits(bots,null,from,a.pos,34,92,4);
  }else{
    const hit=sweepCity(a,delta,false);
    a.pos.addScaledVector(delta,hit.part?Math.max(0,hit.time-.01):1);
    for(const t of bots)if(!b.hits.has(t)&&shotHit(t,from,b.dir,delta.length(),1.8)){
      hurt(t,null,19,b.dir,0,0,'V');b.hits.add(t);
    }
  }
  a.vel.copy(b.dir).multiplyScalar(b.speed);
  if(!ram)a.tilt=-.44;
  mpEmit({k:'v',c:from.toArray(),p:a.pos.toArray()});
  if((b.left-=dt)<1e-7){a.vel.multiplyScalar(ram?.24:0);a.burst=null;}
}
function steerPlayer(f, dt) {
  if(player.ram)return advanceRam(dt);
  if(player.burst && !pound.on)return advanceBurst(dt);
  const a=player;
  if(a.zip){
    const b=MP?peers.find(p=>p.id===a.zip.id):a.zip;
    if(!b){a.zip=null;return;}
    a.zip=b;
    const v=b.pos.clone().sub(a.pos),d=v.length();
    if(!b.hp||(a.zipT-=dt)<=0||d>123||!clearShot(a.pos,v.normalize(),d))a.zip=null;
    else if(d<=2.8){
      if(!MP)hurt(b,null,a.spec.weapon.damage,v,54,.16,'F');
      a.zip=null;melee.kick=.31;a.vel.set(0,0,0);
    }else{
      slideFighter(a,v.multiplyScalar(Math.min(d-2,dt*108)));return;
    }
  }
  if(a.flight&&(a.suppressed||!a.domain&&(!drainEnergy(12,dt)||!energy.v))){
    a.flight=false;a.vel.y=Math.min(0,a.vel.y);
  }
  if(dash.on&&(!inp.keys.has('KeyV')||a.suppressed||!inp.locked))endDash();
  const jet=a.hero==='pulse'&&energy.v>0&&!energy.lockout;
  if(a.hero==='pulse'&&!jet&&!energy.lockout)energy.lockout=true;
  const flying=!a.suppressed&&(a.flight||a.hero==='esik'||jet||!a.spec.jump);
  const walkMode=!flying&&!dash.on&&!pound.on;
  a.thrust=jet&&flying&&inp.keys.has('Space');
  if(jet&&!dash.on&&!pound.on&&!supported(a)&&!a.suppressed){
    if(a.thrust)drainEnergy(a.spec.energy.climb,dt);
    else if(inp.forward||inp.strafe||inp.keys.has('KeyC'))drainEnergy(a.spec.energy.cruise,dt);
  }
  if(walkMode)f=new THREE.Vector3(-Math.sin(player.yaw),0,-Math.cos(player.yaw));
  else if(inp.focus && inp.forward>0 && !pound.on && !dash.on){
    const aim=focusTarget();
    if(aim)f=aim.clone().sub(player.pos).normalize();
  }
  const right = new THREE.Vector3(Math.cos(player.yaw), 0, -Math.sin(player.yaw));
  const want = new THREE.Vector3().addScaledVector(f,inp.forward).addScaledVector(right,inp.strafe);
  const vertical=!walkMode && (inp.keys.has('Space')!==inp.keys.has('KeyC'));
  const throttle=vertical?1:Math.min(1,Math.hypot(inp.forward,inp.strafe));
  if (!walkMode && inp.keys.has('Space')) want.y += 1;
  if (!walkMode && inp.keys.has('KeyC')) want.y -= 1;
  const boost = inp.keys.has('ShiftLeft') || inp.keys.has('ShiftRight');
  if (player.stun || player.respawn || !inp.locked) want.set(0, 0, 0);
  if (want.lengthSq() > 0) want.setLength(throttle*(boost ? player.spec.boost : player.spec.speed));
  // Kilitliyken rakibin yanından sekmeden yakın dövüş mesafesinde dur.
  // Hız takviyesi, yan kaçış ve halkalardan geçiş serbest kalır.
  if(!boost && inp.focus && inp.forward>0 && want.dot(f)>0 && (inp.focus>0 || chapterIndex===1)){
    const aim=focusTarget();
    if(aim){
      const remaining=player.pos.distanceTo(aim)-(inp.focus===-1?7:3.05);
      const speed=want.dot(f);
      want.addScaledVector(f, Math.min(0,Math.max(0,remaining*2.7)-speed));
    }
  }
  if(flying&&['volta','esik','pulse','hukum'].includes(a.hero)&&want.lengthSq())want.setLength(throttle*(a.flight?50:a.spec.boost));
  if(a.hero==='volta'&&a.ult)want.multiplyScalar(1.4);
  if(player.slowed)want.multiplyScalar(.58);
  if(a.suppressed)want.multiplyScalar(.5);
  if(player.hook){
    const h=player.hook,axis=h.point.clone().sub(player.pos),d=axis.length();
    axis.normalize();
    if(!inp.heat||!inp.locked||inp.tap||(h.anchor&&h.anchor.state!=='static')||d<2.7||(h.left-=dt)<=0||!clearShot(player.pos,axis,d-.35)){
      player.hook=null;player.release=.7;
      if(inp.tap)player.vel.y+=13;
    }else{
      // Halat sadece gerilince çeker. Teğetsel hızı ve bırakma anındaki ivmeyi koru.
      h.length=Math.max(2.4,h.length-dt*(boost?49:26));
      const v=player.vel;
      v.y-=dt*28;
      v.addScaledVector(want,dt*1.9);
      h.tension=THREE.MathUtils.clamp(.38+(d-h.length)*.67,0,1);
      if(d>=h.length)v.addScaledVector(axis,Math.max(0,(d-h.length)*12-v.dot(axis)));
      v.clampLength(0,78);
      turnBody(dt);
      slideFighter(player,v.clone().multiplyScalar(dt));
      return;
    }
  }
  if(walkMode){
    const active=inp.locked&&!player.stun&&!player.respawn;
    const jump=active&&!['pulse','esik','solar','volta'].includes(a.hero);
    walk(player,want,dt,jump&&inp.keys.has('Space'),active&&inp.keys.has('KeyC'),jump&&inp.tap);
    if(a.hero==='pulse')a.vel.y=Math.max(a.vel.y,-9);
    if(a.hero==='vega'&&a.contact&&!supported(a)&&want.lengthSq()){
      a.vel.y=Math.max(a.vel.y,-1.7);a.jumps=1;
    }
    return;
  }
  if(pound.on){
    const speed=({volta:450,pulse:350,vega:230,hukum:260,esik:600}[a.hero]||POUND_SPEED);
    const goal=pound.goal,dy=Math.max(.01,a.pos.y-goal.y);
    const diveSpeed=LAB&&a.hero==='solar'?Math.min(268,105+Math.max(0,pound.y0-a.pos.y)*9):speed;
    a.vel.copy(goal).sub(a.pos).setY(-dy).normalize().multiplyScalar(diveSpeed);
    if(a.vel.length()*dt>=a.pos.distanceTo(goal))a.vel.copy(goal).sub(a.pos).divideScalar(Math.max(dt,.001));
  }
  else if (dash.on) player.vel.copy(f).multiplyScalar(dash.speed); // süper hız modu: baktığın yöne sabit hız
  else player.vel.lerp(want, 1 - Math.exp(-(boost ? 3 : 5) * dt));
  brake(zone,player.pos,player.vel,dt,LAB&&dash.on&&player.hero==='solar'?34:4.6);
  // Kapsülü bu adımda çizilecek açıyla tara. Sonradan dönen omuzlar duvara girmesin.
  turnBody(dt);
  const desired = player.vel.clone().multiplyScalar(dt);
  if (pound.on || dash.on) breakThrough(player, desired.add(player.pos),DASH_R*titanForce(player),titanForce(player));
  else if (player.hero==='solar' && (player.vel.lengthSq() > 41 ** 2 || (boost && want.lengthSq()))) breakThrough(player, desired.add(player.pos), BOOST_R);
  else slideFighter(player, desired);
}
player.prev = player.pos.clone();
function updatePlayer(dt) {
  if(player.crash)player.crash=Math.max(0,player.crash-dt*3);
  const f = lookDir();
  player.prev.copy(player.pos);
  player.contact = false;
  if (moveKinetic(player, dt)) turnBody(dt);
  else steerPlayer(f, dt);
  inp.tap=false;
  constrainActor(zone,player);
  const gy = walkHeight(player) + 1.0;
  if (player.pos.y < gy) { player.pos.y = gy; player.contact = true; if (player.vel.y < 0) player.vel.y = 0; }
  const scale=titanScale(player.rageT);
  if(bodyScale!==scale){
    bodyScale=scale;
    playerCollider.setHalfHeight(playerSize.halfLength*scale);
    playerCollider.setRadius(playerSize.radius*scale);
    playerCollider.setTranslationWrtParent({x:0,y:playerSize.offset*scale+.97*(scale-1),z:0});
  }
  playerBody.setNextKinematicTranslation(player.pos);
  _q.setFromEuler(new THREE.Euler(player.tilt, player.yaw, 0, 'YXZ'));
  playerBody.setNextKinematicRotation({ x: _q.x, y: _q.y, z: _q.z, w: _q.w });
  punchAnim = Math.max(0, punchAnim - dt * 5);
}
const cameraHull=new RAPIER.Ball(.215);
// Kamera: duvara çarpma payı (camK) burada hesaplanır; görüntü kamerası ana iş parçacığında
let camK = 1, camMode = 'third';
// Kamera açıları (ana iş parçacığındakiyle aynı formüller; lazer bu kameranın baktığı yöne gider)
const CAM = { third: TRAINING?rangeCamera:{ dist: 5.9, up: 1.14 }, far: { dist: 22, up: 5 } };
function updateCamera() {
  const f = lookDir(), focus=focusTarget(),size=titanScale(player.rageT);
  const aim=point=>camera.lookAt(focus?focusPoint(point,focus,player.pos,f):point);
  if (camMode === 'pov') {
    camK = 1;
    camera.position.copy(player.pos).add(new THREE.Vector3(0, 1.72*size-.97, 0)).addScaledVector(f, 0.25*size);
    aim(camera.position.clone().add(f));
    camera.updateMatrixWorld();
    return;
  }
  const cm = CAM[camMode] || CAM.third;
  const dist = cm.dist*size + Math.min(player.vel.length() * 0.05, 4);
  const origin = player.pos.clone().add(new THREE.Vector3(0, 1.47*size-.97, 0));
  const off = f.clone().multiplyScalar(-dist).add(new THREE.Vector3(0, cm.up*size, 0));
  let target = origin.clone().add(off);
  const len = off.length();
  camK = 1;
  if (len > 0.01) {
    const dir = off.clone().divideScalar(len);
    // Dar sokakta kamera merkezi köşeyi sıyırsa bile yakın düzlemi
    // duvara girebilir. Görüş yönü boyunca lens hacmini tara.
    const mask=RAPIER.QueryFilterFlags.EXCLUDE_DYNAMIC|RAPIER.QueryFilterFlags.EXCLUDE_KINEMATIC;
    const hit=world.castShape(origin,IDQ,dir,cameraHull,0,len,true,mask);
    if (hit) { const t = Math.max(0.3, (hit.time_of_impact ?? hit.timeOfImpact ?? hit.toi) - 0.3); target = origin.clone().addScaledVector(dir, t); camK = t / len; }
  }
  camera.position.copy(target);
  aim(TRAINING?rangeAim(player.pos.clone(),f):player.pos.clone().addScaledVector(f,12).add(new THREE.Vector3(0,1.2,0)));
  camera.updateMatrixWorld();
}
// Çarpışmanın bir adımda giderdiği düşey enerjiye göre en çok iki
// gövdeyi ayır. Yeni iki parça aynı kütle ve toplam momentumu taşır.
function secondaryBreak(p,energy){
  if(!p.alive||spawnBudget<2||pieces.size>=maxFreePieces-4)return;
  const b=p.body,t=b.translation(),q=b.rotation(),v=b.linvel();
  const center=V3(t.x,t.y,t.z),rotation=new THREE.Quaternion(q.x,q.y,q.z,q.w);
  const axis=p.hy>p.hx?'y':'x';
  const half=p.sc.clone();
  half[axis]*=.5;
  const normal=V3(0,0,0);normal[axis]=1;normal.applyQuaternion(rotation);
  const arm=p['h'+axis]*.5,spin=b.angvel();
  const push=normal.clone().multiplyScalar(arm).cross(V3(spin.x,spin.y,spin.z))
    .negate().addScaledVector(normal,Math.min(1.8,Math.sqrt(energy/p.mass)*.13));
  removePiece(p);
  for(const side of [-1,1]){
    const piece=spawnPiece(p.kind,center.clone().addScaledVector(normal,arm*side),rotation,
      V3(v.x,v.y,v.z).addScaledVector(push,side),null,true,half);
    if(piece){piece.split=true;piece.body.setAngvel(spin,true);}
  }
  const force=Math.min(1.5,.42+energy*.013);
  out.fx.push(['impactDust',t.x,t.y,t.z,force,v.x,v.z]);
  spawnParticles(center,7,DUST,force*3,.72,2);
}
function syncPieces() {
  const dead = [], now = nowS(), impacts=[];
  for (const p of pieces.values()) {
    if(p.pin&&game.elapsed>=p.pin.until){
      out.fx.push(['tear',...p.pin.pivot.toArray(),1.26]);
      unpin(p);
    }
    if(p.tether&&(p.tether.free||!p.tether.bars.some(b=>b.gaps.some(g=>g.loose&&!g.broken)))){
      p.body.setGravityScale(1,true);p.tether=null;
    }
    if(p.launch)thrownContact(p);
    if (now - p.born > p.K.life&&!(LAB&&p.K.big&&p.body.isSleeping())) { dead.push(p); continue; }
    const b = p.body;
    if (!p.dirty && b.isSleeping()) continue;
    const t = b.translation();
    if (t.y < -30) { dead.push(p); continue; }
    const r = b.rotation();
    _p.set(t.x, t.y, t.z); _q.set(r.x, r.y, r.z, r.w);
    if(LAB&&(p.K.big||p.cutId)&&!p.split&&!p.launch&&p!==held?.piece){
      const vy=b.linvel().y,prev=p.prevY??0;
      const energy=.5*p.mass*Math.max(0,prev*prev-vy*vy);
      if(prev< -5.2&&vy-prev>4&&energy>9&&impacts.length<(inp.touch?2:4))impacts.push([p,energy,prev]);
      p.prevY=vy;
    }
    if(p.cutId){
      out.fx.push(['sectionMove',p.cutId,t.x,t.y,t.z,r.x,r.y,r.z,r.w]);
      _m.copy(ZERO_M);
    }else _m.compose(_p, _q, p.sc);
    p.K.pool.mesh.setMatrixAt(p.slot, _m);
    p.K.pool.dirty = true;
    p.dirty = false;
  }
  for(const [p,energy,prev] of impacts)if(p.alive){
    transmitImpact(p,energy);
    if(!p.cutId&&prev< -8.4&&energy>12)secondaryBreak(p,energy);
  }
  for (const p of dead) {
    if (Math.random() < 0.3) { const t = p.body.translation(); spawnParticles(_p.set(t.x, t.y, t.z), 1, DUST, 1, 0.8, 1); }
    removePiece(p);
  }
  for (const K of Object.values(KINDS)) {
    const pool = K.pool;
    if (pool.dirty) { const a = pool.mesh.instanceMatrix; a.addUpdateRange(0, (pool.high + 1) * 16); a.needsUpdate = true; pool.dirty = false; }
    if (pool.colorDirty) { pool.mesh.instanceColor.needsUpdate = true; pool.colorDirty = false; }
  }
}

const RESCUE_NAME = 'Lois';
const game = { state: 'intro', t0: 0, elapsed: 0, lale: null, callT: 2.5, endT: 0, reason: '', clarity: 0, destroyed: 0, destT: 0, blockers: 0 };
// Binaların ne kadarı ayakta? (saniyede bir)
function updateDestruction() {
  let n = 0;
  for (const B of buildings) {
    if (!B.touched) { B.intact = 1; continue; }
    if (B.ruined) { n++; continue; }
    let st = 0;
    if (B.nStatic) for (let i = 0; i < B.nStatic.length; i++) st += B.nStatic[i];
    B.intact = st / (B.elems.length || 1);
    if (B.intact < 0.6) n++;
  }
  game.destroyed = n;
}
// Lois'in sesinin kalitesi: yıkılan bina arttıkça ve aradaki sağlam bina azaldıkça netleşir
function voiceClarity() {
  const L = game.lale;
  const to = laleCenter(), from = camera.position.clone();
  const dvec = to.clone().sub(from), d = dvec.length();
  dvec.divideScalar(d);
  let blockers = 0;
  for (const B of d < 1000 ? nearbyRay(from, dvec, d) : buildings) {
    if (B === L.B || (B.intact ?? 1) < 0.6) continue;
    const span = rayBox(from, dvec, B.minX, -0.5, B.minZ, B.maxX, B.maxY * (B.intact ?? 1), B.maxZ, d);
    if (span && (!B.spec.bridge || traceStructure(B, from, dvec, d, span))) blockers++;
  }
  game.blockers = blockers;
  const destroyedTerm = Math.min(1, game.destroyed / 16);
  const distTerm = 1 - Math.min(1, d / 420);
  let q = (0.06 + 0.94 * destroyedTerm) * (0.45 + 0.55 * distTerm) * Math.pow(0.78, blockers * (1 - 0.6 * destroyedTerm));
  if (d < 18) q = Math.max(q, 0.92);
  else if (d < 40) q = Math.max(q, 0.5);
  return Math.min(1, q);
}
const clarityLabel = (q) => (q < 0.18 ? 'neredeyse duyulmuyor, sadece cızırtı' : q < 0.4 ? 'çok parazitli' : q < 0.62 ? 'boğuk ama seçilebiliyor' : 'net');
function placeRescue() {
  const cands = buildings.filter((B) => !B.ruined && B.spec.ny >= 3 && !B.spec.bridge && Math.hypot(B.cx - player.pos.x, B.cz - player.pos.z) > 150 && Math.hypot(B.cx - player.pos.x, B.cz - player.pos.z) < 700);
  for (let tries = 0; tries < 50; tries++) {
    const B = cands[Math.floor(Math.random() * cands.length)];
    B.pinned = true;
    if (!constructBuilding(B)) { B.pinned = false; continue; }
    const levels=player.spec.jump?Math.min(5,B.spec.ny-2):B.spec.ny-2;
    const j=1+Math.floor(Math.random()*levels);
    const slabs = B.elems.filter((e) => e.type === 'slab' && e.story === j - 1 && e.state === 'static');
    if (!slabs.length) continue;
    const s = slabs[Math.floor(Math.random() * slabs.length)];
    const m = { g: new THREE.Group() };
    m.g.position.set(s.pos.x + rnd(0.8), s.pos.y + SLABT / 2, s.pos.z + rnd(0.8));
    m.g.rotation.y = Math.random() * Math.PI * 2;
    game.lale = { ...m, B, slab: s, alive: true, rescued: false, vy: 0, fall: false };
    return;
  }
}
const laleCenter = () => game.lale.g.position.clone().add(new THREE.Vector3(0, 0.9, 0));
function laleDist(p) { return game.lale ? p.distanceTo(laleCenter()) : Infinity; }

function killLale(reason) {
  const L = game.lale;
  if (!L || !L.alive || game.state !== 'play') return;
  L.alive = false;
  L.fall = true;
  game.reason = reason;
  spawnParticles(laleCenter(), 30, SPARK, 3, 0.8, 4);
  if (MP) {   // tur biter; kimin yüzünden öldüğünü ev sahibine bildir
    const me = curActor === 'me' || (curActor === 'env' && L.B.lastActor === 'me');
    mpOut.push({ k: 'dead', me, reason, round: game.round });
    Sfx.lose();
    return;
  }
  endGame(false);
}
function rescueLale() {
  const L = game.lale;
  if (MP) {   // ilk ulaşan kazanır: ev sahibine "buldum" de, karar ondan gelir
    if (L && L.alive && !L.rescued && !L.claimed && game.state === 'play') { L.claimed = true; mpOut.push({ k: 'claim', round: game.round }); }
    return;
  }
  if (!L || !L.alive || L.rescued || game.state !== 'play') return;
  L.rescued = true;
  Sfx.thanks(laleCenter());
  endGame(true);
}
function endGame(won) {
  game.state = won ? 'won' : 'lost';
  game.endT = 0;
  if (won) Sfx.win(); else Sfx.lose();
  Sfx.laser(false);
  game.endInfo = { won, reason: game.reason, elapsed: game.elapsed, destroyed: buildings.filter((B) => B.touched).length, civDead: game.civDead || 0, civOn: true };
}
const fmtTime = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

// Lazer ışını Lois'e değerse
function laserHitsLale(o, d, end) {
  const L = game.lale;
  if (!L || !L.alive || L.rescued) return;
  const p = L.g.position;
  const hb = rayBox(o, d, p.x - 0.25, p.y, p.z - 0.25, p.x + 0.25, p.y + 1.7, p.z + 0.25, end);
  if (hb) killLale(`Lazerin ${RESCUE_NAME}'e isabet etti!`);
}
// Patlama / şok dalgası / yumruk gibi alan etkileri
function areaThreat(center, radius, reason) {
  if (game.lale && game.lale.alive && !game.lale.rescued && laleDist(center) < radius) killLale(reason);
}

const TIME_LIMIT = MODE === 'gorev' ? [0, 420, 240][DIFF] : 0;
function updateGame(dt) {
  const L = game.lale;
  if (!L) {
    if ((MODE === 'serbest' || MODE === 'yaris') && (game.destT -= dt) <= 0) {
      updateDestruction();
      game.destT = 1;
    }
    return;
  }
  if (game.state === 'play') game.elapsed += dt;
  if (game.state === 'play' && TIME_LIMIT && game.elapsed > TIME_LIMIT && L.alive && !L.rescued) { game.reason = `Süre doldu: ${RESCUE_NAME}'e zamanında ulaşamadın.`; endGame(false); return; }
  // Lois'in durumu
  if (L.alive && !L.rescued) {
    if (L.slab.state !== 'static') { killLale(`${RESCUE_NAME}'in bulunduğu kat çöktü!`); }
    const d = laleDist(player.pos);
    const speed = player.vel.length();
    if (game.state === 'play' && player.hp > 0) {
      if (d < 1.7 && speed > 30) killLale(`${RESCUE_NAME}'e süper hızla çarptın!`);
      else if (d < 2.4) rescueLale();
    }
    // ipucu: Lois'in parazitli çığlığı (stereo yön + kalite)
    game.destT -= dt;
    if (game.destT <= 0) { updateDestruction(); game.destT = 1; }
    if (game.state === 'play' && Sfx.ready) {
      game.callT -= dt;
      if (game.callT <= 0) {
        const q = voiceClarity();
        game.clarity = q;
        const head = laleCenter().add(new THREE.Vector3(0, 0.65, 0));
        const dur = Sfx.voice(q, head);
        game.callT = dur + 10 + Math.random() * 6; // 10-16 sn arayla seslenir
      }
    }
  } else if (L.fall && !L.rescued) {
    // ölüm: yere düşer
    L.vy -= 22 * dt;
    L.g.position.y = Math.max(0, L.g.position.y + L.vy * dt);
    L.g.rotation.x += (Math.PI / 2 - L.g.rotation.x) * Math.min(1, dt * 4);
  }
}
function signalBars() {
  if (!game.lale || game.state !== 'play') return '';
  const s = Math.max(0, 1 - laleDist(player.pos) / 350);
  const n = Math.round(s * 10);
  return '▮'.repeat(n) + '▯'.repeat(10 - n);
}

// =====================================================================
// ENERJİ: lazer, röntgen, yumruk, şok dalgası ve fırlatma enerji harcar; yavaşça dolar
// =====================================================================
const energy = { v: 100, max: 100, idle: 0, lockout: false };
const COST = { slam: price.slam, throw: 4, xray: 5 };
function useEnergy(n) {
  if (energy.lockout || energy.v < n) { Sfx.empty(); flashEnergy(); return false; }
  energy.v -= n; energy.idle = 0;
  return true;
}
function drainEnergy(rate, dt) {
  if (energy.lockout || energy.v <= 0) return false;
  energy.v = Math.max(0, energy.v - rate * dt);
  energy.idle = 0;
  if (energy.v <= 0) { energy.lockout = true; Sfx.empty(); }
  return true;
}
let flashT = 0;
function flashEnergy() { flashT = 0.5; }
function updateEnergy(dt) {
  energy.idle += dt;
  if(player.hero==='solar'&&energy.idle>.5){
    if((player.skyCheck=(player.skyCheck||0)-dt)<=0){
      player.skyCheck=.4;player.sunlit=clearShot(player.pos,V3(0,1,0),140);
    }
    if(player.sunlit)energy.v=Math.min(energy.max,energy.v+dt*sunlightRegen);
  }
  if(energy.idle>.5){
    const hover=player.hero==='pulse'&&!energy.lockout&&!supported(player);
    const rate=hover?player.spec.energy.hoverRegen:DIFF===2&&MODE==='gorev'?9:14+rank.regen;
    energy.v=Math.min(energy.max,energy.v+rate*dt);
  }
  if (energy.lockout && energy.v >= 15) energy.lockout = false;
  flashT = Math.max(0, flashT - dt);
}

// =====================================================================
// ARABA KALDIR / FIRLAT (G): çarptığı yerde patlar ve yıkar
// =====================================================================
let held = null;
function nearestCar() {
  let best = null, bd = Infinity;
  for (const p of props) {
    if (p.type !== 'car' || !(p.state==='static' || (p.state==='dyn' && p.body))) continue;
    const v = p.body?.linvel();
    const airborne = v && v.y*v.y + v.x*v.x + v.z*v.z > 4;
    const d = propCenter(p).distanceTo(player.pos);
    if (d < (airborne ? 9 : 6.5) && d < bd) { bd = d; best = p; }  // havada uçanı yakalamak için daha geniş menzil
  }
  return best;
}
// İnsan tutma / fırlatma (sokaktaki siviller ve bina sakinleri; Lois tutulamaz, ona yaklaşmak zaten kurtarır)
const flyingPeople = new Set();
const resMats = [];
function nearestPerson() {
  let best = null, bd = 3.2;
  for (const h of flyingPeople) {   // havada uçan insanı yakala
    const t = h.ref.override.body.translation();
    const d = _p.set(t.x, t.y, t.z).distanceTo(player.pos);
    if (d < 6 && d < bd + 3) { bd = d; best = { ...h }; }
  }
  civs.forEach((c, i) => { if (!c.alive || c.override) return; const d = civPos(c).add(_v.set(0, 0.9, 0)).distanceTo(player.pos); if (d < bd) { bd = d; best = { kind: 'civ', ref: c, idx: i }; } });
  residents.forEach((r, i) => { if (!r.alive || r.override) return; const d = _p.copy(r.pos).add(_v.set(0, 0.9, 0)).distanceTo(player.pos); if (d < bd) { bd = d; best = { kind: 'res', ref: r, idx: i }; } });
  return best ? { ...best, d: bd } : null;
}
function writePerson(h, m) {
  if (h.kind === 'civ') { civBody.setMatrixAt(h.idx, m); civHead.setMatrixAt(h.idx, m); }
  else resMats.push(h.idx, ...m.elements);
}
function heldPersonMatrix(out) {
  const right = new THREE.Vector3(Math.cos(player.yaw), 0, -Math.sin(player.yaw));
  const pos = player.pos.clone().add(new THREE.Vector3(0, 0.75, 0)).addScaledVector(right, 0.35);
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, player.yaw + Math.PI / 2, -Math.PI / 2, 'YXZ'));
  return out.compose(pos.addScaledVector(right, -0.85), q, ONE);
}
function throwPerson(h) {
  if (!useEnergy(COST.throw)) return;
  held = null;
  const f = lookDir();
  const pos = player.pos.clone().add(new THREE.Vector3(0, 1.0, 0)).addScaledVector(f, 1.6);
  const v = f.clone().multiplyScalar(55).add(player.vel).add(new THREE.Vector3(0, 4, 0));
  const body = world.createRigidBody(
    RAPIER.RigidBodyDesc.dynamic().setTranslation(pos.x, pos.y, pos.z).setLinvel(v.x, v.y, v.z)
      .setAngvel({ x: rnd(6), y: rnd(6), z: rnd(6) }).setCcdEnabled(true).setCanSleep(true)
  );
  world.createCollider(RAPIER.ColliderDesc.capsule(0.55, 0.25).setDensity(1).setCollisionGroups(GR_BIG), body);
  h.ref.override = { mode: 'fly', body, t: 0, prevV: v.clone() };
  flyingPeople.add(h);
  Sfx.punch(pos, false);
}
function updateFlyingPeople(dt) {
  for (const h of flyingPeople) {
    const o = h.ref.override;
    o.t += dt;
    const t = o.body.translation(), r = o.body.rotation(), lv = o.body.linvel();
    const v = new THREE.Vector3(lv.x, lv.y, lv.z);
    const dv = v.distanceTo(o.prevV);
    o.prevV.copy(v);
    _p.set(t.x, t.y, t.z); _q.set(r.x, r.y, r.z, r.w);
    _m.compose(_p, _q, ONE).multiply(_m2.makeTranslation(0, -0.9, 0));
    writePerson(h, _m);
    let hit = o.t > 0.12 && (dv > 8 || v.length() < 1.5);
    if (!hit && o.t > 0.05) for (const B of nearbyBounds(t.x, t.z, t.x, t.z)) {
      if ((B.intact ?? 1) > 0.3 && structureOverlap(B, t, 0.8)) { hit = true; break; }
    }
    if (o.t > 6 || t.y < -5) hit = true;
    if (!hit) continue;
    flyingPeople.delete(h);
    world.removeRigidBody(o.body);
    const land = new THREE.Vector3(t.x, terrainH(t.x, t.z) + 0.05, t.z);
    spawnParticles(new THREE.Vector3(t.x, t.y, t.z), 16, DUST, 4, 1, 3);
    Sfx.crack(new THREE.Vector3(t.x, t.y, t.z));
    shake = Math.max(shake, 0.3);
    h.ref.override = null;
    areaThreat(new THREE.Vector3(t.x, t.y, t.z), 2.2, `Fırlattığın kişi ${RESCUE_NAME}'e çarptı!`);
    if (h.kind === 'civ') { const c = h.ref; c.pos.set(land.x, 0, land.z); c.y = land.y; killCiv(c); }
    else { h.ref.pos.copy(land); killResident(h.ref); }
  }
}
// Aynı Rapier gövdesini yerden al ve fırlat. Elde çarpışma devre dışı,
// bırakıldığında kütle ve hız tekrar gerçek gövdeye aittir.
function looseTarget(){
  if(!LAB||player.hero!=='solar')return null;
  const facing=lookDir(),eye=player.pos.clone().addScaledVector(UP,.47);
  let best=null,score=Infinity;
  for(const p of pieces.values()){
    if(!p.alive||p.pin||p.tether||p.launch||!(p.K.big||p.cutId||p.K.shape||p.kind==='rubble'||furnishings[p.kind]))continue;
    const line=V3().copy(p.body.translation()).sub(eye),d=line.length();
    if(d>7||!d||p.body.mass()>2.5)continue;
    line.divideScalar(d);
    const aim=facing.dot(line),rank=d*.29+3.4*(1-aim);
    if((d>2&&aim<.66)||rank>=score||!clearShot(eye,line,d-.12))continue;
    score=rank;best=p;
  }
  return best;
}
function carryPiece(p){
  const pov=camMode==='pov',dir=lookDir();
  const pos=player.pos.clone().addScaledVector(UP,pov?.72:1.72);
  const reach=Math.min(pov?1.6:.86,surfaceDistance(pos,dir,2)-p.thin);
  const swing=held.lever,load=Math.min(1,held.weight*.72);
  pos.addScaledVector(dir,Math.max(.15,reach-.16*load));
  if(pov)pos.addScaledVector(UP,-.55-.16*load);
  const rotation=new THREE.Quaternion().setFromEuler(new THREE.Euler(.14*load,player.yaw,-swing*.46,'YXZ'));
  pos.sub(held.anchor.clone().applyQuaternion(rotation));
  p.body.setTranslation(pos,true);
  p.body.setRotation(rotation,true);
  p.born=nowS();p.dirty=true;
}
function throwPiece(p){
  const at=V3().copy(p.body.translation());
  const aim=crosshair(105).sub(at).normalize();
  const lever=held.lever;
  const speed=57/Math.sqrt(1+.72*held.weight+.26*Math.abs(lever));
  held=null;
  p.col.setEnabled(true);
  p.body.setBodyType(RAPIER.RigidBodyType.Dynamic,true);
  p.body.enableCcd(true);
  const v=aim.multiplyScalar(speed).addScaledVector(UP,2.3).addScaledVector(player.vel,.36);
  p.body.setLinvel(v,true);p.body.setAngvel(V3(2.4,-1+lever*4,.7-lever*6),true);
  p.launch={v,time:game.elapsed};p.dirty=true;
  player.castRubble=.38;
  Sfx.punch(at,false,'solar');
}
function thrownContact(p){
  const {v,time}=p.launch;
  const now=V3().copy(p.body.linvel());
  if(game.elapsed-time>2.5){p.launch=null;return;}
  const delta=v.distanceTo(now);
  v.copy(now);
  if(delta<6)return;
  const spot=V3().copy(p.body.translation()),impulse=Math.min(1.8,delta*Math.sqrt(p.body.mass())/24);
  const saved=curActor;
  curActor='me';p.launch=null;
  impactStructures(spot,Math.max(1,p.thin+1.3*impulse),'shot',null,680*impulse);
  curActor=saved;
  out.fx.push(['impact',...spot.toArray(),0xffd18b,.85+impulse],
    ['labDust',...spot.toArray(),1.2+impulse,Math.max(.3,impulse),0,0]);
  Sfx.brick(spot);
}

function grabOrThrow() {
  if (held) return held.person ? throwPerson(held) : throwHeld();
  if(ARENA && !dash.on && !pound.on && tryGrab())return;
  const loose=looseTarget();
  if(loose){
    const eye=player.pos.clone().addScaledVector(UP,.75),aim=lookDir();
    const hit=loose.col.castRay(new RAPIER.Ray(eye,aim),8,false);
    const centre=V3().copy(loose.body.translation());
    const contact=hit>=0?eye.clone().addScaledVector(aim,hit):V3().copy(loose.col.projectPoint(eye,false).point);
    const radial=contact.sub(centre);
    const lever=THREE.MathUtils.clamp(radial.dot(V3().crossVectors(aim,UP).normalize())*1.65,-1,1);
    const anchor=radial.applyQuaternion(new THREE.Quaternion().copy(loose.body.rotation()).invert()).clampLength(0,.68);
    held={piece:loose,weight:loose.body.mass(),lever,anchor};
    loose.col.setEnabled(false);
    loose.body.setBodyType(RAPIER.RigidBodyType.KinematicPositionBased,true);
    carryPiece(loose);Sfx.grab();return;
  }
  const per = nearestPerson();
  const car = nearestCar();
  const carD = car ? propCenter(car).distanceTo(player.pos) : Infinity;
  if (per && per.d * 1.6 < carD) {
    const o = per.ref.override;
    if (o && o.mode === 'fly') {           // havadakini yakaladık
      for (const h of flyingPeople) if (h.ref === per.ref) flyingPeople.delete(h);
      world.removeRigidBody(o.body);
    }
    per.ref.override = { mode: 'held' }; held = { person: true, kind: per.kind, ref: per.ref, idx: per.idx }; Sfx.grab(); return;
  }
  const p = car;
  if (!p) { Sfx.empty(); return; }
  if (p.state === 'static') { if (p.col) { colRef.delete(p.col.handle); world.removeCollider(p.col, false); } }
  else { colRef.delete(p.col.handle); world.removeRigidBody(p.body); dynProps.delete(p); p.body = null; p.thrown = false; p.fire = 0; }
  p.col = null; p.state = 'held'; held = p;
  mpEmit({ k: 'g', i: props.indexOf(p) });
  Sfx.grab();
}
function heldMatrix(p, out) {
  if(camMode==='pov')return carPose(out,camera);
  const q = new THREE.Quaternion().setFromAxisAngle(UP, player.yaw);
  const pos = player.pos.clone().add(V3(0,1.96,0));
  return out.compose(pos, q, p.sc).multiply(_m2.makeTranslation(0, -p.half.y / p.sc.y, 0));
}
function throwHeld() {
  if (held && held.person) return throwPerson(held);
  const p = held;
  if (!p || !useEnergy(COST.throw)) return;
  if(p.piece)return throwPiece(p.piece);
  held = null;
  const f = lookDir();
  const pose=heldMatrix(p,_m);
  const pos=V3(0,p.half.y,0).applyMatrix4(pose);
  const q=new THREE.Quaternion().setFromRotationMatrix(pose);
  const v = f.clone().multiplyScalar(72*titanForce(player)).add(player.vel).add(new THREE.Vector3(0, 3, 0));
  p.body = world.createRigidBody(
    RAPIER.RigidBodyDesc.dynamic().setTranslation(pos.x, pos.y, pos.z).setRotation({ x: q.x, y: q.y, z: q.z, w: q.w })
      .setLinvel(v.x, v.y, v.z).setAngvel({ x: rnd(2), y: rnd(2), z: rnd(2) }).setCcdEnabled(true).setCanSleep(true)
  );
  p.col = world.createCollider(RAPIER.ColliderDesc.cuboid(p.half.x, p.half.y, p.half.z).setDensity(0.6).setCollisionGroups(GR_BIG), p.body);
  colRef.set(p.col.handle, { prop: p });
  p.state = 'dyn'; p.thrown = true; p.thrownT = 0; p.prevV = v.clone(); p.prevPos = pos.clone(); p.thrownBy = 'me'; p.thrower=null;p.throwPower=titanForce(player);
  dynProps.add(p);
  mpEmit({ k: 't', i: props.indexOf(p), p: pos.toArray(), v: v.toArray() });
  Sfx.punch(pos, false);
}
// Fırlatılan araba: yere/binaya çarpınca (fiziği kapalı binalar dahil) büyük patlama
function updateThrown(dt) {
  for (const p of dynProps) {
    if (!p.thrown) continue;
    p.thrownT += dt;
    const t = p.body.translation(), lv = p.body.linvel();
    const v = new THREE.Vector3(lv.x, lv.y, lv.z);
    const dv = v.distanceTo(p.prevV);
    p.prevV.copy(v);
    let hit = p.thrownT > 0.1 && (dv > 9 || v.length() < 2);
    if (!hit && p.thrownT > 0.05) {
      for (const B of nearbyBounds(t.x, t.z, t.x, t.z)) {
        if ((B.intact ?? 1) > 0.3 && structureOverlap(B, t, 1)) { hit = true; break; }
      }
    }
    const target = p.thrownBy === 'remote' ? [player] : bots;
    if (!hit && p.thrownT > 0.04) hit = target.some(a => a.hp > 0 && segmentCapsule(p.prevPos, t, setHeroCapsule(hurtVolume, a), 1.7) !== Infinity);
    p.prevPos.copy(t);
    if (p.thrownT > 6) hit = true;
    if (hit) shockHits(target, p.thrower, new THREE.Vector3(t.x, t.y, t.z),10,49*p.throwPower,155*p.throwPower,null,'G');
    if (hit) { const pa = curActor; curActor = p.thrownBy || 'env'; p.thrown = false; bigBlast(new THREE.Vector3(t.x, t.y, t.z)); explodeCar(p); curActor = pa; }
  }
}
// Araç patlaması, henüz fizik ve ayrıntıları yüklenmeyen gökdelenlerde de iz bırakır.
function blastBuilding(B, c, R) {
  const bs = B.byStory, lo = B.stLo, hi = B.stHi;
  for (let st = 0; st < bs.length; st++) {
    const extra = B.spec.bridge ? B.stRad[st] : 0;
    if (hi[st] + extra < c.y - R || lo[st] - extra > c.y + R) continue;
    for (const e of bs[st]) {
      if (e.state !== 'static') continue;
      const d = B.spec.bridge ? elemDist(e, c) : e.pos.distanceTo(c);
      if (d > R) continue;
      const fall = 1 - d / R;
      if (e.type === 'panel') hitPanel(e, c, 3 + 3.5 * fall, 'blast', null, 16);
      else { damageMember(e,620*fall); B.touched = true; if (e.hp <= 0) breakElem(e, e.pos.clone().sub(c).normalize(), 14 * fall); }
    }
  }
}
function bigBlast(c) {
  const R = 8.5;
  sweepDebris(c,R,18);
  hitDrones(c, R);
  for (const B of nearbyBounds(c.x - R, c.z - R, c.x + R, c.z + R)) {
    if (c.x < B.minX - R || c.x > B.maxX + R || c.z < B.minZ - R || c.z > B.maxZ + R || c.y > B.maxY + R) continue;
    if (!B.built && !ensureBuilt(B)) { pend(B, { k: 'blast', c: c.clone(), R }); continue; }
    blastBuilding(B, c, R);
  }
  for (const sh of ships) if (shipOverlap(sh, c, R)) damageShip(sh, 600, c);
  areaHarmCivs(c, 9);
  spawnRing(new THREE.Vector3(c.x, Math.max(0.2, c.y - 0.5), c.z));
  spawnParticles(c, 80, DUST, 14, 2, 1.5);
  Sfx.boom(c, 1.4);
}

// =====================================================================
// SİVİL HALK (ayarlardan açılır): kaldırımlarda yürür, tehlikeden kaçar
// =====================================================================
const civs = [];
let civBody = null, civHead = null;
const CIV_N = 320;
function makeCivMeshes() {
  if (civBody) return;
  civBody = new DataMesh(CIV_N, { role: 'civBody' }); civHead = new DataMesh(CIV_N, { role: 'civHead' });
  civBody.count = civHead.count = 0;
}
const SHIRTS = ['#d64545', '#3a6ea5', '#f0c419', '#2e8b57', '#f5f5f5', '#8e44ad', '#e67e22', '#34495e', '#1abc9c', '#ecf0f1'];
const SKINS = ['#f1c27d', '#e0ac69', '#c68642', '#8d5524', '#ffdbac'];
const WALK_ROADS = CITY.roads.filter((r) => (r.c === 'major' || r.c === 'minor') && r.pts.length >= 2);
function spawnCivilians() {
  makeCivMeshes();
  civs.length = 0;
  for (let i = 0; i < CIV_N; i++) {
    // çoğu oyuncunun yakınındaki yollarda başlasın
    let r = null;
    for (let t = 0; t < 30 && !r; t++) { const c = WALK_ROADS[Math.floor(Math.random() * WALK_ROADS.length)]; const [x, z] = c.pts[0]; if (t > 20 || Math.hypot(x - player.pos.x, z - player.pos.z) < 450) r = c; }
    const c = { road: r, seg: Math.floor(Math.random() * (r.pts.length - 1)), t: Math.random(), dir: Math.random() < 0.5 ? -1 : 1, side: Math.random() < 0.5 ? -1 : 1,
                speed: 1.2 + Math.random() * 0.6, phase: Math.random() * 6, alive: true, deadT: 0, fall: 0, y: 0, pos: new THREE.Vector3() };
    civWalkPos(c);
    civs.push(c);
    civBody.setColorAt(i, new THREE.Color(SHIRTS[i % SHIRTS.length]));
    civHead.setColorAt(i, new THREE.Color(SKINS[i % SKINS.length]));
  }
  civBody.count = civHead.count = CIV_N;
}
function civWalkPos(c) {
  const P = c.road.pts, [ax, az] = P[c.seg], [bx, bz] = P[c.seg + 1];
  const L = Math.hypot(bx - ax, bz - az) || 1, dx = (bx - ax) / L, dz = (bz - az) / L;
  const off = c.road.w / 2 + 1.6;
  c.pos.set(ax + (bx - ax) * c.t - dz * c.side * off, 0, az + (bz - az) * c.t + dx * c.side * off);
  c.dx = dx * c.dir; c.dz = dz * c.dir; c.segL = L;
}
function clearCivilians() { civs.length = 0; if (civBody) civBody.count = civHead.count = 0; }
const civPos = (c) => new THREE.Vector3(c.pos.x, c.y, c.pos.z);
function creditKill(B) {
  if (!MP) return;
  const a = curActor !== 'env' ? curActor : (B && B.lastActor) || 'env';
  if (a === 'me') game.myKills = (game.myKills || 0) + 1;
}
function killCiv(c) {
  if (!c.alive) return;
  creditKill(null);
  c.alive = false; c.deadT = 0;
  if (game.state === 'play') game.civDead = (game.civDead || 0) + 1;
}
function areaHarmCivs(center, radius) {
  for (const c of civs) if (c.alive && !c.override && civPos(c).add(_v.set(0, 0.9, 0)).distanceTo(center) < radius) killCiv(c);
  for (const r of residents) if (r.alive && !r.override && _p.copy(r.pos).add(_v.set(0, 0.9, 0)).distanceTo(center) < radius) killResident(r);
}
function laserHitsCivs(o, d, end) {
  for (const r of residents) {
    if (!r.alive || r.override) continue;
    const p = r.pos;
    if (rayBox(o, d, p.x - 0.25, p.y, p.z - 0.25, p.x + 0.25, p.y + 1.7, p.z + 0.25, end)) killResident(r);
  }
  for (const c of civs) {
    if (!c.alive || c.override) continue;
    const p = civPos(c);
    if (rayBox(o, d, p.x - 0.25, p.y, p.z - 0.25, p.x + 0.25, p.y + 1.7, p.z + 0.25, end)) killCiv(c);
  }
}
function updateCivilians(dt) {
  if (!civs.length) return;
  const threat = player.vel.length() > 30 || xrayOn;
  for (let i = 0; i < civs.length; i++) {
    const c = civs[i];
    if (c.override) continue; // tutuluyor ya da havada: konumu başka yerde yazılır
    if (c.alive) {
      const p = civPos(c);
      const dp = Math.hypot(p.x - player.pos.x, p.z - player.pos.z);
      if (player.vel.length() > 30 && p.distanceTo(player.pos) < 1.8) { killCiv(c); continue; }
      for (const ch of chunks) {
        if (!ch.body) continue;
        const t = ch.body.translation();
        if (p.x > t.x + ch.lx0 && p.x < t.x + ch.lx1 && p.z > t.z + ch.lz0 && p.z < t.z + ch.lz1 && t.y + ch.lmin < 1.8) { killCiv(c); break; }
      }
      if (!c.alive) continue;
      let sp = c.speed;
      if (dp < 18 && (threat || shake > 0.3)) { sp = 4.2; if ((p.x - player.pos.x) * c.dx + (p.z - player.pos.z) * c.dz < 0) c.dir = -c.dir; }
      c.t += (c.dir * sp * dt) / (c.segL || 1);
      const n = c.road.pts.length - 1;
      if (c.t > 1) { if (c.seg < n - 1) { c.seg++; c.t -= 1; } else { c.t = 1; c.dir = -1; } }
      else if (c.t < 0) { if (c.seg > 0) { c.seg--; c.t += 1; } else { c.t = 0; c.dir = 1; } }
      civWalkPos(c);
      c.phase += dt * sp * 4;
      c.y = terrainH(c.pos.x, c.pos.z) + Math.abs(Math.sin(c.phase)) * 0.04;
      _q.setFromEuler(new THREE.Euler(0, Math.atan2(-c.dx, -c.dz), 0));
      _m.compose(civPos(c), _q, ONE);
    } else {
      c.deadT += dt;
      c.fall = Math.min(1, c.fall + dt * 3);
      _q.setFromEuler(new THREE.Euler(-Math.PI / 2 * c.fall, 0, 0));
      _m.compose(civPos(c).add(_v.set(0, 0.12 * c.fall, 0)), _q, c.deadT > 25 ? _s.setScalar(0) : ONE);
    }
    civBody.setMatrixAt(i, _m); civHead.setMatrixAt(i, _m);
  }
}

// =====================================================================
// BİNA SAKİNLERİ: katlarda insanlar (röntgende Lois'ten ayırt edilemez; zarar görebilirler)
// =====================================================================
const residents = [];
let residentsDirty = false;
function placeResidents(n) {
  const cands = buildings.filter((B) => B.spec.ny >= 2 && !B.spec.bridge);
  let own = 0;
  while (residents.length < n) {
    const B = own < 6 && game.lale ? (own++, game.lale.B) : cands[Math.floor(Math.random() * cands.length)];
    const j = 1 + Math.floor(Math.random() * (B.spec.ny - 1));
    const [i0, i1, k0, k1] = B.spec.foot[j];
    const x = B.spec.x0 + (i0 + 0.3 + Math.random() * (i1 - i0 - 0.6)) * S, z = B.spec.z0 + (k0 + 0.3 + Math.random() * (k1 - k0 - 0.6)) * S;
    const pos = new THREE.Vector3(x, j * H, z);
    if (game.lale && pos.distanceTo(game.lale.g.position) < 2.5) continue;
    residents.push({ pos, rotY: Math.random() * 6.28, B, story: j, slab: null, alive: true });
  }
}
function residentSlab(r) {
  if (r.slab) return r.slab;
  let best = null, bd = Infinity;
  for (const e of r.B.byStory[r.story - 1] || []) if (e.type === 'slab') { const d = Math.hypot(e.pos.x - r.pos.x, e.pos.z - r.pos.z); if (d < bd) { bd = d; best = e; } }
  return (r.slab = best);
}
function killResident(r, fallToGround = false) {
  if (!r.alive) return;
  creditKill(r.B);
  r.alive = false;
  if (fallToGround) r.pos.y = terrainH(r.pos.x, r.pos.z) + 0.1;
  if (game.state === 'play') game.civDead = (game.civDead || 0) + 1;
  residentsDirty = true;
}
function updateResidents() {
  const fast = player.vel.length() > 30;
  for (const r of residents) {
    if (!r.alive || r.override) continue;
    if (r.B.built) { const sl = residentSlab(r); if (sl && sl.state !== 'static') { killResident(r, true); continue; } }
    if (fast && player.pos.distanceTo(_v.copy(r.pos).add(_p.set(0, 0.9, 0))) < 1.7) killResident(r);
  }
}

// =====================================================================
// SÜPER HIZ MODU (V): ses duvarını aşar, enerji bitene kadar yolundaki her şeyi yıkarak ilerler
// =====================================================================
const DASH_SPEED = 150, DASH_DRAIN = 17, DASH_R = 2.6;
const dash = {
  level: 0, t: 0, prev: new THREE.Vector3(),
  get on() { return this.level > 0; },
  get speed(){return Math.min(player.hero==='pulse'?250:450,60+this.t*(LAB&&player.hero==='solar'?labAcceleration:225));},
};
function toggleDash() {
  if(player.hero==='titan')return toggleRam();
  if (pound.on||player.burst||player.respawn) return;
  if(player.hero!=='solar'&&player.hero!=='pulse')return mobility();
  if(dash.on||player.suppressed)return;
  if (energy.lockout || energy.v < energyCost(player.spec,'boost')) { Sfx.empty(); flashT = 0.5; return; }
  const f = lookDir();
  player.moveCd=player.spec.mobilityCd;
  dash.level = 1; dash.t = 0; dash.prev.copy(player.pos);
  energy.v -= (player.spec.energy?.boostStart??4); energy.idle = 0;
  if(LAB&&player.hero==='solar'){dash.supersonic=false;return;}
  sonicBreak(f);
}
function sonicBreak(f){
  out.fx.push(['sonic', player.pos.x, player.pos.y, player.pos.z, f.x, f.y, f.z]);
  Sfx.sonic(player.pos.clone(),player.hero);
  shake = Math.max(shake, 1.3);
  // ses duvarı patlaması yakındakileri savurur (ve yaralar)
  const res = collect(player.pos, 9);
  for (const e of res.panels) if (e.glass && e.glass.alive) shatterGlass(e);
  for (const p of res.pieces) { const t = p.body.translation(); pushBody(p.body, new THREE.Vector3(t.x - player.pos.x, 1, t.z - player.pos.z).normalize(), 14); }
  for (const p of res.props) if (p.type !== 'car') hitProp(p, 30, 'slam', propCenter(p).sub(player.pos).normalize(), 10);
  areaHarmCivs(player.pos, 5);
  areaThreat(player.pos, 5, `Ses duvarı patlaması ${RESCUE_NAME}'i öldürdü!`);
}
function endDash() {
  if (!dash.on) return;
  player.vel.set(0,0,0);
  dash.level = 0;
  out.fx.push(['dashEnd', player.pos.x, player.pos.y, player.pos.z]);
}
// Süper hızın tek bir binadaki oyması: yalnızca yolun geçtiği katlar taranır
function carveMember(e,pushV){
  const B=e.B;
  if(BLOCK&&e.type!=='panel'){
    // Tek hücum, kare hızı ne olursa olsun aynı kolonu her karede delemez.
    if(e.ramUntil>game.elapsed)return;
    e.ramUntil=game.elapsed+.16;
    B.touched=true;
    damageMember(e,360*pushV.length()/45);
    if(e.hp>0)return;
  }
  B.touched=B.supportDirty=true;
  shatterElem(e,true,pushV);
}
function carveBuilding(B, a, dir, len, pushV, radius = DASH_R) {
  // Merkeze uzaklık ince kolonları ve eğik köşeleri kaçırır. Kendi eksenlerinde
  // genişletilen gerçek parçaları, hareketin başından sonuna kadar tara.
  const by = a.y + dir.y * len;
  const low = Math.min(a.y, by) - radius, high = Math.max(a.y, by) + radius;
  const bridge = B.spec.bridge;
  if (bridge && bridgeDist(B, a.x, a.z) > len + radius + 6) return 0;
  const first = bridge ? 0 : Math.max(0, Math.floor(low / H) - 1);
  const last = bridge ? B.byStory.length - 1 : Math.min(B.byStory.length - 1, Math.floor(high / H) + 1);
  let hits = 0;
  if (B.hip && B.hipRoot?.state === 'static' && high >= B.hip.pos.y && hitsRoof(B.hip, a, dir, len, radius)) {
    carveMember(B.hipRoot,pushV);
    hits++;
  }
  for (let st = first; st <= last; st++) {
    if (!B.nStatic[st] || B.stHi[st] + B.stRad[st] < low || B.stLo[st] - B.stRad[st] > high) continue;
    for (const e of B.byStory[st]) {
      if (e.state !== 'static' || !elemRay(e, a, dir, len, radius)) continue;
      carveMember(e,pushV);
      hits++;
    }
  }
  return hits;
}
// Yol boyunca (önceki konum -> şimdiki konum) kapsül içindeki her şeyi yık
function dashCarve(a, b, R = DASH_R,power=1) {
  if(BLOCK)R=Math.min(R,1.38);
  const seg = b.clone().sub(a), len = seg.length();
  if (len < 1e-3) return 0;
  const dir = seg.clone().divideScalar(len);
  const mnx = Math.min(a.x, b.x) - R, mxx = Math.max(a.x, b.x) + R, mnz = Math.min(a.z, b.z) - R, mxz = Math.max(a.z, b.z) + R, mny = Math.min(a.y, b.y) - R;
  // Solar'ın kinetik etkisi, geçilen yolun adım sayısından bağımsızdır.
  if(LAB&&player.hero==='solar'&&dash.on){
    const factor=Math.min(1,player.vel.length()/450);
    power*=.58+1.93*factor*factor;
  }
  const pushV = dir.clone().multiplyScalar(45*power);
  let hits = 0;
  for (const B of nearbyBounds(mnx, mnz, mxx, mxz)) {
    if (mxx < B.minX || mnx > B.maxX || mxz < B.minZ || mnz > B.maxZ || mny > B.maxY) continue;
    if (!B.built && !ensureBuilt(B)) { pend(B, { k: 'c', a: a.clone(), dir, len, pushV, radius: R }); continue; }
    hits += carveBuilding(B, a, dir, len, pushV, R);
  }
  if (R === BOOST_R) return hits;
  // sokak eşyaları, parçalar, çöken bloklar ve insanlar
  const steps = Math.max(1, Math.ceil(len / 2));
  { // eşya / parça / blok: yolun ortasından tek fizik sorgusu (adım başına ayrı sorgu pahalıydı)
    const mid = a.clone().addScaledVector(dir, len / 2);
    const res = collect(mid, R + len / 2);
    for (const sh of res.ships) damageShip(sh, 300, mid);
    for (const pr of res.props) {
      if (pr.type === 'car') { if (pr.state === 'static' || !pr.exploded) { pr.hp = 0; hitProp(pr, 999, 'blast', dir, 40); } }
      else hitProp(pr, 999, 'smash', dir, 40);
    }
    for (const pc of res.pieces) pushBody(pc.body, dir, 30*power);
    for (const ch of res.chunks) hitChunk(ch, dir, 20);
  }
  for (let i = 1; i <= steps; i++) {
    const p = a.clone().addScaledVector(dir, (len * i) / steps);
    areaHarmCivs(p, R);
    areaThreat(p, R + 0.4, `Süper hız modunda ${RESCUE_NAME}'e çarptın!`);
  }
  if (hits) {
    shake = Math.max(shake, Math.min(0.9, 0.25 + hits * 0.03));
    spawnParticles(b, Math.min(8, 2 + hits), DUST, 9, 1.6, 1.5);
  }
  return hits;
}
// Süper hız sürerken etraftaki geniş şok dalgası: çaptaki her binaya hasar (uzaklığa göre azalan)
const DASH_WIDE = BLOCK?8:17;
function waveBuilding(B, a, dir, len, k) {
  const W = DASH_WIDE, ax = a.x, ay = a.y, az = a.z, dx = dir.x, dy = dir.y, dz = dir.z;
  const by = ay + dy * len, mny = Math.min(ay, by) - W, mxy = Math.max(ay, by) + W;
  const s0 = Math.max(0, Math.floor(mny / H)), s1 = Math.min(B.byStory.length - 1, Math.floor(mxy / H));
  let broke = 0;
  for (let st = s0; st <= s1; st++) for (const e of B.byStory[st]) {
    if (e.state !== 'static') continue;
    const p = e.pos;
    let t = (p.x - ax) * dx + (p.y - ay) * dy + (p.z - az) * dz;
    t = t < 0 ? 0 : t > len ? len : t;
    const cx = ax + dx * t, cy = ay + dy * t, cz = az + dz * t;
    const ex = cx - p.x, ey = cy - p.y, ez = cz - p.z, d2 = ex * ex + ey * ey + ez * ez;
    if (d2 > W * W) continue;
    const d = Math.sqrt(d2), f = 1 - d / W;
    B.touched = true;
    if (e.type === 'panel') {
      if (e.glass && e.glass.alive) shatterGlass(e, null, Math.random() < 0.3 ? 3 : 0); // çaptaki bütün camlar patlar
      if (d < (BLOCK?4.6:11) && Math.random() < (0.3 + 0.6 * f) * k) {
        const c = new THREE.Vector3(cx, cy, cz), out = p.clone().sub(c).setY(0.3).normalize();
        hitPanel(e, p.clone().lerp(c, 0.25), 0.9 + 1.6 * f, 'smash', out, 14 + 26 * f); // tuğla/sıva savrulur
      }
    } else {
      damageMember(e,(BLOCK?68:300)*f*f*k);                                            // taşıyıcılar yakınsa kırılır
      if (e.hp <= 0) { B.supportDirty = true; shatterElem(e, true, new THREE.Vector3(-ex, -ey, -ez).normalize().multiplyScalar(30 * f).addScaledVector(dir, 25)); broke++; }
    }
  }
  return broke;
}
function dashWave(a, b, dt) {
  const seg = b.clone().sub(a), len = seg.length();
  const dir = len > 1e-3 ? seg.clone().divideScalar(len) : lookDir();
  const W = DASH_WIDE, k = dt * 60;
  const mnx = Math.min(a.x, b.x) - W, mxx = Math.max(a.x, b.x) + W, mnz = Math.min(a.z, b.z) - W, mxz = Math.max(a.z, b.z) + W, mny = Math.min(a.y, b.y) - W;
  let broke = 0;
  for (const B of nearbyBounds(mnx, mnz, mxx, mxz)) {
    if (mxx < B.minX || mnx > B.maxX || mxz < B.minZ || mnz > B.maxZ || mny > B.maxY) continue;
    if (!B.built && !ensureBuilt(B)) { pend(B, { k: 'w', a: a.clone(), dir, len, kk: k }); continue; }
    broke += waveBuilding(B, a, dir, len, k);
  }
  // eşyalar savrulur, yakın arabalar patlar; insanlar şok dalgasında ölür
  const mid = a.clone().lerp(b, 0.5);
  const res = collect(mid, W * 0.85);
  for (const pr of res.props) {
    const pc = propCenter(pr), d = pc.distanceTo(mid), out = pc.clone().sub(mid).setY(0).normalize().add(new THREE.Vector3(0, 0.5, 0)).normalize();
    if (pr.type === 'car' && d < 5 && !pr.exploded) { pr.hp = 0; hitProp(pr, 999, 'blast', out, 20); }
    else if (pr.state === 'static' || (pr.body && !pr.exploded)) hitProp(pr, 60, 'slam', out, 18 * (1 - d / W) + 6);
  }
  for (const pc of res.pieces) { const t = pc.body.translation(); pushBody(pc.body, new THREE.Vector3(t.x - mid.x, 1, t.z - mid.z).normalize(), 8); }
  for (const sh of res.ships) damageShip(sh, 1500 * k, mid);
  areaHarmCivs(mid, 6.5);
  areaThreat(mid, 6.5, `Süper hızın şok dalgası ${RESCUE_NAME}'i öldürdü!`);
  if (broke) Sfx.rumble(b.clone(), Math.min(3, broke / 4));
  shake = Math.max(shake, 0.5);
}
function updateDash(dt) {
  if (!dash.on) return;
  dash.t += dt;
  const f = lookDir();
  dash.level=Math.ceil(dash.speed/DASH_SPEED);
  const stop = atLimit(zone,player.pos,f) || !drainEnergy(player.spec.energy?.boostDrain??DASH_DRAIN, dt) || energy.v <= 0;
  mpEmit({ k: 'd', a: dash.prev.toArray(), b: player.pos.toArray(), dt });
  { // yarım saniye sonra varılacak binaların kurulumunu şimdiden başlat (varınca hazır olsun)
    const p = player.pos, R = DASH_R + 1;
    for (const B of nearbyRay(p, f, dash.speed * 0.5, R)) {
      if (B.built || forceQ.has(B)) continue;
      if (rayBox(p, f, B.minX - R, -0.5, B.minZ - R, B.maxX + R, B.maxY + R, B.maxZ + R, dash.speed * 0.5)) forceQ.add(B);
    }
  }
  { const sg = player.pos.clone().sub(dash.prev), ln = sg.length(); if (ln > 1e-3) hitDronesRay(dash.prev, sg.divideScalar(ln), ln, 4); }
  speedHits(bots,null,dash.prev,player.pos,22+dash.speed*.08,80+dash.speed*.28,4);
  if(LAB&&player.hero==='solar'){
    if(!dash.supersonic&&player.vel.lengthSq()>=sonicSpeed**2){
      dash.supersonic=true;sonicBreak(f);
      out.fx.push(['mach',...player.pos.toArray(),1.23,f.x,f.z]);
    }
    if(player.vel.lengthSq()<305**2)dash.supersonic=false;
    if(dash.supersonic)dashWave(dash.prev,player.pos,dt*.53);
  }else dashWave(dash.prev, player.pos, dt);
  dash.prev.copy(player.pos);
  if (stop) endDash();
}

// =====================================================================
// GEMİLER (İstanbul): Boğaz'da iki yönlü trafik. Lazer, yumruk, süper hız ya da fırlatılan araba
// gemiyi yeterince hasarlarsa patlar, yanarak batar ve bir süre sonra rotanın başından yenisi gelir.
// =====================================================================
const SHIP_TYPES = {
  tanker: { L: 182, W: 30, H: 17, draft: 8, speed: 5.5, hp: 1000 },
  cargo: { L: 150, W: 24, H: 15, draft: 7, speed: 6.5, hp: 800 },
  ferry: { L: 62, W: 13, H: 9, draft: 3, speed: 8.5, hp: 300 },
};
const ships = [];
const laneData = (CITY.lanes || []).map((P) => {
  const cum = [0];
  for (let i = 1; i < P.length; i++) cum.push(cum[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
  return { P, cum, len: cum[cum.length - 1] };
});
function laneAt(ld, s) {
  let i = 1;
  while (i < ld.P.length - 1 && ld.cum[i] < s) i++;
  const a = ld.P[i - 1], b = ld.P[i], seg = ld.cum[i] - ld.cum[i - 1] || 1, t = Math.max(0, Math.min(1, (s - ld.cum[i - 1]) / seg));
  return { x: a[0] + (b[0] - a[0]) * t, z: a[1] + (b[1] - a[1]) * t, dx: (b[0] - a[0]) / seg, dz: (b[1] - a[1]) / seg };
}
function addShip(li, type, s) {
  const T = SHIP_TYPES[type];
  const body = world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased());
  const col = world.createCollider(RAPIER.ColliderDesc.cuboid(T.L / 2, T.H / 2, T.W / 2).setTranslation(0, T.H / 2 - T.draft, 0).setCollisionGroups(GR_STATIC), body);
  const sh = { type, T, li, dir: li === 0 ? 1 : -1, s, hp: T.hp, state: 'sail', body, col, mesh: placeholder('ship', { type }),
               pos: new THREE.Vector3(), q: new THREE.Quaternion(), sinkT: 0, roll: 0, pitch: 0, rollT: 0, pitchT: 0, fire: 0, bob: Math.random() * 6 };
  colRef.set(col.handle, { ship: sh });
  ships.push(sh);
  moveShip(sh, 0, true);
}
function spawnShips() {
  if (!laneData.length) return;
  for (const [li, type, f] of [[0, 'tanker', .35], [0, 'ferry', .46], [0, 'cargo', .59], [1, 'cargo', .38], [1, 'ferry', .49], [1, 'tanker', .60]])
    addShip(li, type, f * laneData[li].len);
}
function moveShip(sh, dt, teleport = false) {
  const ld = laneData[sh.li];
  if (sh.state === 'sail') {
    sh.s += sh.dir * sh.T.speed * dt;
    if (sh.s > ld.len || sh.s < 0) { sh.s = sh.dir > 0 ? 0 : ld.len; teleport = true; }
  }
  const p = laneAt(ld, sh.s);
  sh.bob += dt;
  let y = WATER_Y + Math.sin(sh.bob * 0.6) * 0.12;
  if (sh.state === 'sink') {
    sh.sinkT += dt;
    y -= Math.min(sh.T.H + 6, sh.sinkT * sh.sinkT * 0.012 + sh.sinkT * 0.12);
    sh.roll += (sh.rollT - sh.roll) * Math.min(1, dt * 0.35); sh.pitch += (sh.pitchT - sh.pitch) * Math.min(1, dt * 0.25);
  }
  sh.pos.set(p.x, y, p.z);
  sh.q.copy(qAx(UP, Math.atan2(-p.dz * sh.dir, p.dx * sh.dir))).multiply(qAx(AX, sh.roll)).multiply(qAx(AZ, sh.pitch));
  if (teleport) { sh.body.setTranslation(sh.pos, true); sh.body.setRotation(sh.q, true); }
  else { sh.body.setNextKinematicTranslation(sh.pos); sh.body.setNextKinematicRotation(sh.q); }
  sh.mesh.matrix.compose(sh.pos, sh.q, ONE);
  sh.mesh.matrixWorldNeedsUpdate = true;
}
// Gövdeyi geminin kendi eksenlerinde sına. Uzun tankerin bordasından onlarca metre
// ötedeki yumruklar ve köprü üstündeki çarpışmalar artık gemiye isabet etmez.
function shipOverlap(sh, c, r) {
  if (sh.state !== 'sail') return false;
  const T = sh.T;
  _v.copy(c).sub(sh.pos).applyQuaternion(_inv.copy(sh.q).invert());
  const x = Math.max(0, Math.abs(_v.x) - T.L / 2), z = Math.max(0, Math.abs(_v.z) - T.W / 2);
  const y = Math.max(0, -T.draft - _v.y, _v.y + T.draft - T.H);
  return x * x + y * y + z * z <= r * r;
}
function damageShip(sh, amount, at) {
  if (sh.state !== 'sail') return;
  sh.hp = Math.max(0, sh.hp - amount);
  if (at && Math.random() < 0.4) spawnParticles(at, 4, SPARK, 6, 0.5, 14);
  if (sh.hp <= 0) explodeShip(sh);
}
function explodeShip(sh) {
  sh.state = 'sink'; sh.sinkT = 0; sh.fire = 28;
  sh.rollT = (Math.random() < 0.5 ? -1 : 1) * (0.25 + Math.random() * 0.2); sh.pitchT = (Math.random() < 0.5 ? -1 : 1) * (0.08 + Math.random() * 0.1);
  const f = new THREE.Vector3(1, 0, 0).applyQuaternion(sh.q);
  for (let k = -2; k <= 2; k++) {
    const c = sh.pos.clone().addScaledVector(f, (k * sh.T.L) / 5).setY(WATER_Y + sh.T.H * 0.6);
    spawnParticles(c, 50, FIRE, 16, 1.3, -2);
    spawnParticles(c, 40, SMOKE, 7, 3, -3);
  }
  const c = sh.pos.clone().setY(WATER_Y + sh.T.H * 0.6);
  spawnRing(c.clone().setY(WATER_Y + 0.3));
  Sfx.boom(c,2.5,'marine');
  shake = Math.max(shake, Math.max(0, 1.2 - camera.position.distanceTo(c) / 150));
  areaHarmCivs(c, sh.T.L / 2);
  areaThreat(c, sh.T.L / 2 + 10, `Patlayan gemi ${RESCUE_NAME}'i öldürdü!`);
  game.ships = (game.ships || 0) + 1;
}
function updateShips(dt) {
  for (const sh of ships) {
    moveShip(sh, dt);
    if (sh.fire > 0) {
      sh.fire -= dt;
      if (Math.random() < 0.6) {
        const f = new THREE.Vector3(1, 0, 0).applyQuaternion(sh.q);
        const c = sh.pos.clone().addScaledVector(f, rnd(sh.T.L * 0.45)).add(V3(0, sh.T.H - sh.T.draft, 0));
        spawnParticles(c, 8, FIRE, 5, 1.1, -4);
        spawnParticles(c, 6, SMOKE, 4, 5, -3);
      }
    }
    if (sh.state === 'sink' && sh.sinkT > 40) {   // yenisi rotanın başından gelir
      sh.state = 'sail'; sh.hp = sh.T.hp; sh.roll = sh.pitch = 0; sh.fire = 0;
      sh.s = sh.dir > 0 ? 0 : laneData[sh.li].len;
      moveShip(sh, 0, true);
    }
  }
}

// =====================================================================
// ÇOK OYUNCULU: başka oyuncuların hareketleri bu bilgisayarda aynı fizikle yeniden oynatılır.
// Çarpışma kutuları yalnızca bu oyuncuya yakın binalarda açık olduğundan uzaktaki etkiler eleman
// mesafesiyle (bina iskeletinden) hesaplanır; böylece haritanın neresinde olursa olsun yıkım yansır.
// =====================================================================
const _inv = new THREE.Quaternion();
function elemDist(e, c) {   // noktanın elemanın kutusuna uzaklığı
  _v.copy(c).sub(e.pos).applyQuaternion(_inv.copy(e.quat).invert());
  return Math.hypot(Math.max(0, Math.abs(_v.x) - e.half.x), Math.max(0, Math.abs(_v.y) - e.half.y), Math.max(0, Math.abs(_v.z) - e.half.z));
}
function impactBuilding(B, c, r, kind, dir, power) {
  let hit = false;
  const bs = B.byStory, lo = B.stLo, hi = B.stHi, rad = B.stRad;
  // Mahya, merminin patlama yarıçapından daha yüksekte olabilir.
  // Çatı kaplamasına gelen doğrudan isabeti onu tutan elemana aktar.
  const roof=B.hip,root=B.hipRoot;
  if(kind==='shot'&&roof&&root?.state==='static'&&c.y>roof.pos.y&&elemDist(root,c)>r&&
      roof.shape.containsPoint(roof.pos,roof.quat,V3(c.x,c.y-.02,c.z))){
    hitElem(root,power,'smash',c,dir,0,r);
    hit=true;
  }
  for (let st = 0; st < bs.length; st++) {
    if (hi[st] + rad[st] < c.y - r || lo[st] - rad[st] > c.y + r) continue;
    for (const e of bs[st]) {
      if (e.state !== 'static') continue;
      const d = elemDist(e, c);
      if (d > r) continue;
      hit = true;
      const fall = Math.max(0, 1 - d / r);
      if(kind==='shot'){
        // Şarapnel ve darbede ilk hız atış doğrultusundan, sonra
        // basınç merkezinden gelir. Küçük iğne bir cepheyi komple sökmez.
        const outward=e.pos.clone().sub(c).normalize();
        if(dir)outward.lerp(dir,.45+.4*fall).normalize();
        const amount=power*fall*(.25+.75*fall);
        if(e.type==='panel')hitPanel(e,c,r*.94,'smash',outward,5+power*.054);
        else if(amount>1)hitElem(e,amount,'smash',c,outward,4+amount*.06,0);
      }else if (e.type === 'panel' && kind === 'punch') {
        // Yumruk merkezi duvarın arkasında kalabilir. Darbeyi panelin
        // kendi düzlemine taşı, kenar boyunca olan uzaklığı koru.
        const point = c.clone().sub(e.pos).applyQuaternion(_inv.copy(e.quat).invert());
        point.z = 0;
        hitPanel(e, point.applyQuaternion(e.quat).add(e.pos), 1.7, kind, dir, 25);
      } else if (e.type === 'panel') hitPanel(e, c, kind === 'slam' ? 7.5 : 1.2, kind, dir, 25);
      else if (power > 0) hitElem(e, kind === 'slam' ? power * fall * fall : BLOCK?power*(.48+.52*fall):power, kind, kind === 'slam' ? e.pos : c, dir || e.pos.clone().sub(c).normalize(), 20 * fall + 5, 0);
    }
  }
  return hit;
}
// Yerel ve uzaktan gelen yumruklar aynı malzemeye, etkinleştirme ve
// Rapier'in son dünya güncellemesinden bağımsız olarak isabet eder.
function impactStructures(c, r, kind, dir, power) {
  let hit = false;
  for (const B of nearbyBounds(c.x - r, c.z - r, c.x + r, c.z + r)) {
    if (c.x < B.minX - r || c.x > B.maxX + r || c.z < B.minZ - r || c.z > B.maxZ + r || c.y > B.maxY + r) continue;
    if (!B.built && !ensureBuilt(B)) { pend(B, { k: 'i', c: c.clone(), r, kind, dir: dir ? dir.clone() : null, power }); continue; }
    if (impactBuilding(B, c, r, kind, dir, power)) hit = true;
  }
  return hit;
}
function remoteImpact(c, r, kind, dir, power) {
  impactStructures(c, r, kind, dir, power);
  for (const p of props) {
    if (p.state !== 'static' || Math.abs(p.pos.x - c.x) > r + 2 || Math.abs(p.pos.z - c.z) > r + 2) continue;
    const pc = propCenter(p), d = pc.distanceTo(c);
    if (d < r + 1.5) hitProp(p, kind === 'slam' ? 60 : 40, kind, dir || pc.sub(c).normalize(), 20);
  }
  for (const sh of ships) if (shipOverlap(sh, c, r)) damageShip(sh, kind === 'slam' ? 450 : kind === 'punch' ? 160 : power * 2, c);
  areaHarmCivs(c, Math.min(r, 6));
  areaThreat(c, Math.min(r, 6), `Bir oyuncunun darbesi ${RESCUE_NAME}'e isabet etti!`);
}
function remoteLaser(o, d0, d1, dt, from, spec, past) {
  const steps = THREE.MathUtils.clamp(Math.ceil(d0.angleTo(d1) / 0.006), 1, 16);
  const seen = new Set(), cut = { n: 0, sparks: 0, dt, from, spec, past };
  for (let i = 1; i <= steps; i++) laserCast(o, d0.clone().lerp(d1, i / steps).normalize(), seen, cut);
}
function detachProp(p) {   // eşyayı yerinden/fizikten çıkar (başka oyuncu tuttu)
  if (p.state === 'static') { if (p.col) { colRef.delete(p.col.handle); world.removeCollider(p.col, false); } }
  else if (p.body) { colRef.delete(p.col.handle); world.removeRigidBody(p.body); dynProps.delete(p); p.body = null; p.thrown = false; p.fire = 0; }
  p.col = null;
}
function remoteGrab(i) {
  const p = props[i];
  if (p?.type !== 'car' || p.state === 'gone' || p === held) return;
  detachProp(p);
  p.state = 'remoteHeld';
  p.T.mesh.setMatrixAt(p.slot, ZERO_M);
}
function remoteThrow(i, pos, v, from) {
  const p = props[i];
  if (p?.type !== 'car' || p.state === 'gone' || p === held) return;
  detachProp(p);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(1, 0, 0), new THREE.Vector3(v.x, 0, v.z).normalize());
  p.body = world.createRigidBody(
    RAPIER.RigidBodyDesc.dynamic().setTranslation(pos.x, pos.y, pos.z).setRotation({ x: q.x, y: q.y, z: q.z, w: q.w })
      .setLinvel(v.x, v.y, v.z).setAngvel({ x: rnd(2), y: rnd(2), z: rnd(2) }).setCcdEnabled(true).setCanSleep(true)
  );
  p.col = world.createCollider(RAPIER.ColliderDesc.cuboid(p.half.x, p.half.y, p.half.z).setDensity(0.6).setCollisionGroups(GR_BIG), p.body);
  colRef.set(p.col.handle, { prop: p });
  p.state = 'dyn'; p.thrown = true; p.thrownT = 0; p.prevV = v.clone(); p.prevPos = pos.clone(); p.thrownBy = 'remote'; p.thrower = from;p.throwPower=attackPower(from);
  dynProps.add(p);
}
// Başka bir oyuncunun eylemleri. Önceki protokolü kullananlar için varsayılan Solar.
let pvpHit = 0;
function applyRemote(list, from, hero, rtt) {
  const sh0 = shake;
  curActor = 'remote';
  const V = (a) => new THREE.Vector3().fromArray(a);
  const spec = heroById(hero), past = recentPose(rtt);
  for (const a of list) {
    try {
      if (a.k === 'p') {
        const c = V(a.c), f = V(a.f);
        remoteImpact(c, 2.4, 'punch', f, spec.id === 'titan' ? 235*attackPower(from) : 95);
        meleeHits([player], from, spec, c, f, past);
      }else if(a.k==='s'&&a.op==='link'){
        const owner=caster(from);
        if(!owner||owner.hp<=0||a.target!==peerId||!a.f)continue;
        const d=owner.pos.distanceTo(player.pos),dir=V(a.f).normalize(),chain=spec.id==='vega';
        if(d>(spec.id==='hukum'?30:chain?25:60)||!clearShot(owner.pos,player.pos.clone().sub(owner.pos).normalize(),d))continue;
        if(spec.id==='hukum'&&!a.release){
          const before=player.hp;
          if(hurt(player,from,2.2,null,0,0,'G')){
            energy.v=Math.max(0,energy.v-1.2);
            mpOut.push({k:'s',op:'leech',c:player.pos.toArray(),target:from,gain:(before-player.hp)*.5});
          }
        }else if(chain||spec.id==='esik'){
          if(a.release){
            if(chain)dir.negate();
            dir.y+=.32;
            hurt(player,from,chain?32:39,dir,93,.22,'G');
          }else if(!player.invuln){
            const goal=owner.pos.clone().addScaledVector(dir,chain?1.8:6);
            if(!chain)goal.y+=2;
            player.stun=.13;player.vel.set(0,0,0);
            slideFighter(player,goal.sub(player.pos).multiplyScalar(.65));
            constrainActor(zone,player);
          }
        }
      }else if(a.k==='s'&&a.op==='leech'){
        if(player.hero==='hukum'&&player.hp>0&&a.target===peerId&&player.link?.id===from&&a.gain>0&&a.gain<=2)
          player.hp=Math.min(player.maxHp,player.hp+a.gain);
      } else if (a.k==='s'&&spec.id==='titan'&&a.f) {
        fissure(V(a.c),V(a.f),from,[player]);
      } else if(a.k==='s'&&spec.id!=='vortex'&&spec.id!=='titan'){
        const p=V(a.c),f=a.f?V(a.f).normalize():V3(0,0,-1),q=a.p?V(a.p):p;
        if(spec.ranges?.slam&&(!a.p||q.distanceTo(p)>spec.ranges.slam+1))continue;
        if(spec.id==='pulse')salvoAt(from,p,q,player.pos.distanceTo(q)<8?[player]:[]);
        else areaSkill(spec.id,from,p,f,q);
      } else if (a.k === 's') {
        const c = V(a.c);
        remoteImpact(c, 16, 'slam', null, 300);
        shockHits([player], from, c, 16, 27, 105, past);
      } else if(a.k==='f' && spec.id!=='solar'){
        projectile(spec,from,V(a.c),V(a.f).normalize(),THREE.MathUtils.clamp(a.bonus||0,0,1));
      } else if(a.k==='q' && spec.id==='titan'){
        quake(V(a.c),from,[player],a.lift===true);
      } else if(a.k==='v'){
        const start=V(a.c),end=V(a.p);
        if(spec.id==='esik'){
          const z=endsAt(from,'portal');
          if(z)z.cancel=true;
          else if(start.distanceTo(end)<.1)spawnArea('portal',start,null,from);
          out.fx.push(['gate',...a.c,...a.p]);
        }else if(spec.id==='volta'&&start.distanceTo(end)<=41){
          for(const q of [start,end])burstAt(q,7,from,19,34,'V',spec.color,157);
        }else if(spec.id==='vega')speedHits([player],from,start,end,19,0,1.8,past);
        else if(start.distanceTo(end)<=10){
          if(spec.id==='vortex'||spec.id==='titan'){
            dashCarve(start,end,1.48);
            const spin=spec.id==='vortex';
            speedHits([player],from,start,end,spin?34:25,92,spin?4:2.1,past);
          }else if(spec.id==='volta')speedHits([player],from,start,end,14,35,3,past);
        }
      } else if (a.k === 'l' && spec.id==='solar') {
        remoteLaser(V(a.o), V(a.d0), V(a.d1), a.dt, from, spec, past);
      } else if (a.k === 'd' && (spec.id==='solar'||spec.id==='pulse')) {
        const start = V(a.a), end = V(a.b);
        dashCarve(start, end); dashWave(start, end, a.dt);
        const speed=Math.min(spec.id==='pulse'?250:450,start.distanceTo(end)/Math.max(.001,a.dt));
        speedHits([player],from,start,end,22+speed*.08,80+speed*.28,4,past);
      } else if (a.k === 'k') dashCarve(V(a.a), V(a.b));
      else if (a.k === 'b' && spec.id===a.h) {
        const c = V(a.c);
        const points = a.ends.map(V).filter(p => p.distanceTo(c) <= 301);
        if(spec.ranges?.power&&(!points.length||points[0].distanceTo(c)>spec.ranges.power+1))continue;
        applyPower(null, from, heroById(a.h), c, V(a.f), points, [player], past);
      } else if (a.k === 'm') {
        const v = V(a.v), sp = v.length(), pos = V(a.p);
        const start = a.a ? V(a.a) : pos.clone().addScaledVector(v, -0.08);
        if (a.a) dashCarve(start, pos, BOOST_R);
        else remoteImpact(pos, sp > 35 ? 1.8 : 1.2, 'smash', v.normalize(), sp > 35 ? sp * 1.6 : 0);
        if (sp > 48 && sp < 145) speedHits([player], from, start, pos, 24, 85, 2.4, past);
      } else if (a.k === 'g' && a.R) {
        const c = V(a.c), r = Math.min(POUND_MAX, +a.R || 10);
        const power=attackPower(from);
        if(spec.id==='volta'&&a.air){
          out.fx.push(['storm',...c.toArray(),0]);
          burstAt(c,Math.min(r,16),from,48,145,'X',0xaf91ff,310);
          continue;
        }
        if(spec.id==='titan')impactCrater(c,r,power);
        launchWave(c,r,power);
        if(spec.id==='hukum'){
          out.fx.push(['spikes',...a.c,Math.min(r,16)]);
          if(bodyDistance(player,c,past)<=r)hurt(player,from,48,V3(0,1,0),58,.3,'X');
        }else shockHits([player],from,c,r,48*power,145*power,past,'X');
      } else if (a.k === 'g') remoteGrab(a.i);
      else if (a.k === 't') remoteThrow(a.i, V(a.p), V(a.v), from);
    } catch (err) { /* uyumsuz eylemi atla */ }
  }
  curActor = 'env';
  shake = Math.max(sh0, pvpHit); pvpHit = 0;
}
// Lois turları: yeri ev sahibi seçer, herkes aynı binaya ve aynı noktaya yerleştirir
function pickRound(n) {
  const cands = buildings.filter((B) => !B.ruined && B.spec.ny >= 3 && B.spec.ny <= 24 && !B.spec.bridge && !B.spec.lm);
  for (let tries = 0; tries < 40; tries++) {
    const B = cands[Math.floor(Math.random() * cands.length)];
    if (!B.built && !constructBuilding(B)) continue;
    const j=1+Math.floor(Math.random()*Math.min(5,B.spec.ny-2));
    const slabs = B.elems.filter((e) => e.type === 'slab' && e.story === j - 1 && e.state === 'static');
    if (!slabs.length) continue;
    const s = slabs[Math.floor(Math.random() * slabs.length)];
    return { n, bid: B.id, j, pos: [s.pos.x + rnd(0.8), s.pos.y + SLABT / 2, s.pos.z + rnd(0.8)], ry: Math.random() * Math.PI * 2 };
  }
  return null;
}
function placeRescueAt(spec) {
  if (game.lale && game.lale.B) game.lale.B.pinned = false;
  game.lale = null;
  if (!spec) return;
  game.round = spec.n;
  const B = buildings[spec.bid];
  if (!B) return;
  B.pinned = true;
  if (!B.built && !constructBuilding(B)) return;
  const p = new THREE.Vector3().fromArray(spec.pos);
  let best = null, bd = Infinity;
  for (const e of B.elems) if (e.type === 'slab' && e.state === 'static' && e.story === spec.j - 1) { const d = e.pos.distanceTo(p); if (d < bd) { bd = d; best = e; } }
  if (!best) return;
  const g = new THREE.Group();
  g.position.copy(p); g.rotation.y = spec.ry;
  game.lale = { g, B, slab: best, alive: true, rescued: false, vy: 0, fall: false, claimed: false };
  game.callT = 3;
}
// Sonradan katılan oyuncuya şehrin yıkık hâli: hasarlı binalarda kırılmış elemanlar, düşmüş tuğlalar, kırık camlar
function snapshot() {
  const out2 = [];
  for (const B of buildings) {
    if (!B.touched || !B.built) continue;
    if (B.ruined) { out2.push({ b: B.id, all: 1 }); continue; }
    const g = [], it = [], gl = [];
    for (const e of B.elems) {
      if (e.state !== 'static') { g.push(e.id); continue; }
      if (e.type === 'panel') {
        e.items.forEach((x, k) => { if (!x.alive) it.push(e.id, k); });
        if (e.glass && !e.glass.alive) gl.push(e.id);
      }
    }
    out2.push({ b: B.id, g, it, gl });
  }
  return out2;
}
function applySnapshot(list) {
  curActor = 'remote';
  for (const s of list) {
    const B = buildings[s.b];
    if (!B || (!B.built && !constructBuilding(B))) continue;
    B.touched = true;
    if (s.all) { for (const e of B.elems) if (e.state === 'static') shatterElem(e, false); continue; }
    for (const id of s.g) { const e = B.elems[id]; if (e && e.state === 'static') shatterElem(e, false); }
    for (let k = 0; k < s.it.length; k += 2) { const e = B.elems[s.it[k]]; const x = e && e.items && e.items[s.it[k + 1]]; if (x && x.alive) knockItem(e, x, 'heat'); }
    for (const id of s.gl) { const e = B.elems[id]; if (e && e.glass && e.glass.alive) shatterGlass(e, null, 0); }
    B.supportDirty = true;
  }
  curActor = 'env';
}
// Gemiler ev sahibinin konumuna eşitlenir (her istemci kendi saatine göre ilerletir)
function syncShips(list) {
  list.forEach(([s, sink, hp], i) => {
    const sh = ships[i];
    if (!sh) return;
    // Sonradan katılanlarda da patlama ev sahibinin bildirdiği noktada olur.
    if (!sink && sh.state === 'sink' && sh.sinkT > 2) {
      sh.state = 'sail'; sh.roll = sh.pitch = sh.fire = sh.sinkT = 0;
      sh.s = s;
      moveShip(sh, 0, true);
    }
    if (sh.state !== 'sail') return;
    if (sink || Math.abs(sh.s - s) > 25) { sh.s = s; moveShip(sh, 0, true); }
    if (Number.isFinite(hp)) sh.hp = THREE.MathUtils.clamp(hp, 0, sh.T.hp);
    if (sink) { sh.hp = 0; curActor = 'remote'; explodeShip(sh); curActor = 'env'; }
  });
}

// =====================================================================
// Röntgen (yalnızca enerji tarafı; görüntü ana iş parçacığında)
// =====================================================================
let xrayOn = false;

// =====================================================================
// Kurulum
// =====================================================================
const tBuild = performance.now();
loadCity();
// Köprüde kapalı bir kat hacmi yok. İlk harekette gerçek tabliye ve halatlar hazır olsun.
if (CITY.bridge) constructBuilding(buildings.find(B => B.spec.bridge));
// Önce hareketli araçlara yer ayır. Hollywood otoparkları tüm kapasiteyi doldurabiliyor.
const drivers=BLOCK||TRAINING?[]:streetDrivers();
if(BLOCK||TRAINING){
  for(const {type,x,z,yaw,scale} of CITY.props)
    addProp(type,V3(x,.05,z),yaw,scale,type==='car'?C(pick(CAR_COLORS)):null);
}else{
  placeStreetProps();
  placeBillboards();
  if (MAP === 'hollywood') placeSign();
}
for(const {type,x,z,yaw,scale} of parkFurniture(CITY.sites))addProp(type,V3(x,.05,z),yaw,scale);
spawnShips();
if (MODE === 'gorev') placeRescue();
// ---------------------------------------------------------------------
// DÜŞMAN DRONLARI: kahramanın çevresinde döner, enerji emen ışın atar. Yumruk, lazer, şok dalgası,
// süper hız ya da patlama ile düşürülür. Hızlı uçan kahramanı ıskalarlar.
// ---------------------------------------------------------------------
// Keşifçi yakından tarar, saldırı dronu kısa seri atış yapar, keskin nişancı
// yüksekten hedef kilitler. İlk çizgi hedefi gösterir, asıl atıştan kaçılabilir.
const droneTypes = [
  { radius: 18, height: 5, turn: 0.92, speed: 61, color: 0xff4825, damage: 5, drain: 6, delay: 0.24, cycle: 3.6 },
  { radius: 29, height: 9, turn: -0.36, speed: 46, color: 0xffad2f, damage: 4, drain: 4, delay: 0.38, cycle: 5.5 },
  { radius: 48, height: 19, turn: 0.18, speed: 39, color: 0xd475ff, damage: 13, drain: 14, delay: 1, cycle: 6.4 },
];
const drones = [];
const countDrones = !DRONES_ON ? 0 : MODE === 'gorev' ? [0, 2, 4][DIFF] : ARENA ? [1, 3, 4][DIFF] : 3;
for (let i = 0; i < countDrones; i++) {
  drones.push({
    kind: i % 3, pos: new THREE.Vector3(0, -999, 0), vel: new THREE.Vector3(),
    alive: false, respawn: 4 + i * 3, fireT: 0, aim: null, burst: 0, ang: Math.random() * 6.28,
  });
}
function killDrone(d) {
  if (!d.alive || curActor === 'remote') return;
  d.alive = false; d.respawn = 10 + Math.random() * 6;
  spawnParticles(d.pos, 36, FIRE, 12, 1.1, 5); spawnParticles(d.pos, 20, SMOKE, 6, 2.2, -1.5); spawnParticles(d.pos, 16, SPARK, 16, 0.8, 14);
  Sfx.boom(d.pos.clone(),1,'electric');
  out.fx.push(['ring', d.pos.x, d.pos.y, d.pos.z]);
  addScore(300); game.dronesDown = (game.dronesDown || 0) + 1;
}
function hitDrones(c, r) { for (const d of drones) if (d.alive && d.pos.distanceTo(c) < r + 1.3) killDrone(d); }
function hitDronesRay(o, dir, len, r) {
  for (const d of drones) {
    if (!d.alive) continue;
    const t = Math.max(0, Math.min(len, (d.pos.x - o.x) * dir.x + (d.pos.y - o.y) * dir.y + (d.pos.z - o.z) * dir.z));
    if (Math.hypot(o.x + dir.x * t - d.pos.x, o.y + dir.y * t - d.pos.y, o.z + dir.z * t - d.pos.z) < r + 1.3) killDrone(d);
  }
}
function updateDrones(dt) {
  if (!drones.length || (game.state !== 'play' && game.state !== 'free')) return;
  const pp = player.pos;
  for (const d of drones) {
    const type = droneTypes[d.kind];
    if (!d.alive) {
      if ((d.respawn -= dt) > 0) continue;
      const angle = Math.random() * Math.PI * 2;
      d.pos.copy(clearSpawn(new THREE.Vector3(pp.x + Math.cos(angle) * 85, Math.max(25, pp.y + 21), pp.z + Math.sin(angle) * 85)));
      d.alive = true; d.aim = null; d.burst = 0; d.fireT = 2 + Math.random() * 1.6;
      d.vel.set(0, 0, 0);
      continue;
    }
    d.ang += dt * type.turn;
    const target = new THREE.Vector3(pp.x + Math.cos(d.ang) * type.radius, pp.y + type.height + 3 * Math.sin(d.ang * 1.7), pp.z + Math.sin(d.ang) * type.radius);
    confine(zone,target,5);
    const delta = target.sub(d.pos), dist = delta.length();
    if (dist > 500) { d.alive = false; d.respawn = 2; continue; }
    d.vel.lerp(delta.multiplyScalar(Math.min(type.speed / Math.max(0.1, dist), 2.4)), 1 - Math.exp(-dt * 5));
    const next = d.pos.clone().addScaledVector(d.vel, dt);
    // Kuleler boyunca yana kayarak yüksel. Boğaz'da açık sudan geçebilen
    // dronun yolunu yalnızca gerçek köprü parçaları keser.
    for (const B of nearbyBounds(next.x - 1, next.z - 1, next.x + 1, next.z + 1)) {
      if (B.intact < 0.5 || !structureOverlap(B, next, 1)) continue;
      const x = next.x;
      next.x = d.pos.x;
      if (structureOverlap(B, next, 1)) { next.x = x; next.z = d.pos.z; }
      if (structureOverlap(B, next, 1)) next.x = d.pos.x;
      next.y = d.pos.y + dt * 23;
      if (B.spec.bridge && structureOverlap(B, next, 1)) next.y = d.pos.y;
      d.vel.y = 18;
    }
    d.pos.copy(confine(zone,next,2));
    d.pos.y = Math.max(d.pos.y, terrainH(d.pos.x, d.pos.z) + 3);
    if ((STORY && campaign.stage==='signal') || (d.fireT -= dt) > 0 || d.pos.distanceToSquared(pp) > 85 ** 2 || (ARENA && arena.waveT > 0)) continue;
    if (!d.aim) {
      d.aim = pp.clone().addScaledVector(player.vel, Math.min(type.delay, 0.11));
      const line = d.aim.clone().sub(d.pos), len = line.length();
      if (!clearShot(d.pos, line.normalize(), len)) {
        d.aim = null; d.fireT = 0.4;
        continue;
      }
      if (d.kind === 2) bolt(d.pos, d.aim, type.color);
      d.fireT = d.burst ? 0.12 : type.delay;
      if (!d.burst) d.burst = d.kind === 1 ? 3 : 1;
      continue;
    }
    const aim = d.aim;
    d.aim = null;
    d.fireT = --d.burst ? 0.11 : type.cycle + Math.random();
    const line = aim.clone().sub(d.pos), len = line.length();
    if (!clearShot(d.pos, line.normalize(), len)) continue;
    bolt(d.pos, aim, type.color);
    if (!shotHit(player, d.pos, line, len, 0.55)) continue;
    energy.v = Math.max(0, energy.v - type.drain); energy.idle = 0; flashT = 0.45;
    shake = Math.max(shake, 0.3);
    if (ARENA) hurt(player, null, type.damage);
  }
}
// Yıkım yarışı: süre bitince puan kesinleşir
function updateRace(dt) {
  if (score.t > 0 && (score.t -= dt) <= 0) { score.heat = 0; score.combo = 1; }
  if (MODE !== 'yaris' || game.state !== 'play') return;
  game.elapsed += dt;
  if (game.elapsed >= RACE_T) {
    game.state = 'done';
    Sfx.win();
    game.endInfo = { race: true, score: Math.round(score.pts), destroyed: buildings.filter((B) => B.touched).length, civDead: game.civDead || 0, drones: game.dronesDown || 0 };
  }
}
// Bellek: tümüyle yıkılmış ve uzakta kalmış binanın eleman kayıtları bırakılır (moloz görüntüsü havuzda kalır).
// Uzun oturumda yıkılan her gökdelen on binlerce kaydı sonsuza dek tutuyordu.
let ruinIdx = 0;
function ruinTick() {
  for (let k = 0; k < Math.min(25,buildings.length); k++) {
    const B = buildings[(ruinIdx = (ruinIdx + 1) % buildings.length)];
    if (!B.built || !B.touched || B.ruined || B.active || B.pinned || B.supportDirty || !B.nStatic || (B._d || 0) < 120) continue;
    let st = 0;
    for (let i = 0; i < B.nStatic.length; i++) st += B.nStatic[i];
    if (st > 0) continue;
    let busy = false;
    for (const c of chunks) if (c.B === B) { busy = true; break; }
    if (busy) continue;
    builtElems -= B.elems.length;
    for(const e of B.elems)if(e.cracked)crackTrace(e,0);
    B.shock=B.fractureOrigin=null;failing.delete(B);
    B.elems = []; B.byStory = []; B.hipRoot = null; B.ruined = true; B.intact = 0;
    for (const r of residents) if (r.B === B) r.slab = null;
  }
}
if (MODE === 'serbest') game.state = 'free';
if (MODE === 'yaris') game.lale = null;
if(!BLOCK&&!TRAINING)placeResidents(600);
makeCivMeshes();
const buildMs = performance.now() - tBuild;

// =====================================================================
// Ana iş parçacığına veri: değişen satırları aralıklara sıkıştırarak gönder
// =====================================================================
function packRanges(set, stride, arr, id, k, upd, transfer, kArr) {
  if (!set.size) return;
  const idx = [...set].sort((a, b) => a - b);
  set.clear();
  let s = idx[0], e = idx[0];
  const push = () => {
    const d = arr.slice(s * stride, (e + 1) * stride), u = { id, k, s, d };
    if (kArr) { u.kd = kArr.slice(s, e + 1); transfer.push(u.kd.buffer); }   // matrisi yazılan yuvaların blok numaraları da gider
    upd.push(u); transfer.push(d.buffer);
  };
  for (let i = 1; i < idx.length; i++) { const v = idx[i]; if (v - e <= 8) e = v; else { push(); s = e = v; } }
  push();
}
const sentTouched = new Set();
const laserState = { on: false, end: [0, 0, 0], glow: [0, 0, 0], dist: 0, gdist: 0 };
let laserWas = false;
const SECT = {}, SSUM = { n: 0 };
function sect(k, t0) { const d = performance.now() - t0; if (d > (SECT[k] || 0)) SECT[k] = d; SSUM[k] = (SSUM[k] || 0) + d; }
let tickMax = 0, statT = 0, stats = { phys: 0, pieces: 0, awake: 0, chunks: 0, active: 0 }, physAcc = 0, physN = 0;
function obscured(b){
  if(TRAINING||b.hp<=0)return false;
  if(b.sightUntil>game.elapsed)return b.covered;
  const ray=b.pos.clone().sub(player.pos),d=ray.length();
  b.sightUntil=game.elapsed+(inp.focus===b.id?.05:.14);
  return b.covered=!clearShot(player.pos,ray.normalize(),d);
}
const audibleLab=new Set(['tear','mach','labHeat','labGlass','strain','shear','collapse','impactDust','wood','spall']);
let roomCheck=-1,enclosed=false;
function soundPaths(){
  // Ağır bir göçmede yüzlerce olay gelebilir. Her ses türünün aynı
  // fizik adımında yalnız ilk duyulabilir örneğini yokla.
  let rays=3,seen;
  for(const f of out.fx){
    if(!audibleLab.has(f[0])||seen?.has(f[0]))continue;
    if(roomCheck<game.elapsed||roomCheck>game.elapsed+.26){
      enclosed=!clearShot(player.pos,V3(0,1,0),4.1);
      roomCheck=game.elapsed+.22;
    }
    (seen??=new Set()).add(f[0]);
    const dir=V3(f[1],f[2],f[3]).sub(player.pos),d=dir.length();
    const blocked=d>1.25&&rays>0&&!clearShot(player.pos,dir.divideScalar(d),d-.49);
    if(d>1.25)rays--;
    f[12]=(blocked?1:0)+(enclosed?2:0);
  }
}
function postState() {
  if(LAB&&out.fx.length)soundPaths();
  for (const k in soundCount) soundCount[k] = 0;
  const upd = [], transfer = [];
  const zr = [];
  // yeni havuzlar bütün olarak gider (ayrıca aralık / yuva güncellemesi gönderilmez)
  const nm = newMeshes.splice(0).filter((mm) => allMeshes[mm.id] === mm).map((mm) => {
    const m = mm.m.slice(), c = mm.c.slice(); transfer.push(m.buffer, c.buffer); mm.dm.clear(); mm.dc.clear();
    const k = mm.k ? mm.k.slice() : null;
    if (k) transfer.push(k.buffer);
    mm.kr.length = 0;
    if (mm.rr) mm.rr.length = 0;
    if (mm.zr) mm.zr.length = 0;
    return { id: mm.id, info: mm.info, count: mm.count, m, c, k };
  });
  const ku = [];
  for (const mm of allMeshes) {
    if (!mm) continue;
    if (mm.zr && mm.zr.length) { zr.push(mm.id, mm.zr.splice(0)); }
    if (mm.rr && mm.rr.length) {
      const r = mm.rr.splice(0);
      for (let k = 0; k < r.length; k += 2) {
        const dm2 = mm.m.slice(r[k] * 16, (r[k] + r[k + 1]) * 16), dc2 = mm.c.slice(r[k] * 3, (r[k] + r[k + 1]) * 3);
        const um = { id: mm.id, k: 'm', s: r[k], d: dm2 };
        if (mm.k) { um.kd = mm.k.slice(r[k], r[k] + r[k + 1]); transfer.push(um.kd.buffer); }
        upd.push(um, { id: mm.id, k: 'c', s: r[k], d: dc2 });
        transfer.push(dm2.buffer, dc2.buffer);
      }
    }
    packRanges(mm.dm, 16, mm.m, mm.id, 'm', upd, transfer, mm.k);
    packRanges(mm.dc, 3, mm.c, mm.id, 'c', upd, transfer);
    if (mm.kr.length) {
      const r = mm.kr;
      for (let k = 0; k < r.length; k += 2) { const d = mm.k.slice(r[k], r[k + 1] + 1); ku.push({ id: mm.id, s: r[k], d }); transfer.push(d.buffer); }
      r.length = 0;
    }
  }
  // çöken blokların dönüşüm tablosu (yalnızca değiştiyse)
  let ck = null;
  if (chunkTabDirty) { chunkTabDirty = false; ck = chunkM.slice(0, chunkHigh * 16); transfer.push(ck.buffer); }
  const mp = [];
  for (const o of meshProps) if (o.matrixWorldNeedsUpdate) { o.matrixWorldNeedsUpdate = false; mp.push(o.id, ...o.matrix.elements); }
  const touched = [];
  buildings.forEach((B, i) => { if (B.touched && !sentTouched.has(i)) { sentTouched.add(i); touched.push(i); } });
  const parts = new Float32Array(out.particles); out.particles.length = 0;
  transfer.push(parts.buffer);
  const L = game.lale;
  statT++;
  if (statT % 15 === 0) {
    let awake = 0;
    for (const p of pieces.values()) if (!p.body.isSleeping()) awake++;
    stats = { tickMax, phys: physN ? physAcc / physN : 0, pieces: pieces.size, awake, chunks: chunks.size, active: buildings.reduce((a, B) => a + (B.active ? 1 : 0), 0) };
    physAcc = 0; physN = 0; tickMax = 0;
  }
  const resOut = residentsDirty; residentsDirty = false;
  // havuz dolulukları
  const hw = [];
  // Boş moloz havuzlarında binlerce görünmez örneği çizme.
  for (const { pool } of Object.values(KINDS)) hw.push(pool.mesh.id, pool.high + 1);
  for (const c of cells.values()) for (const t in c.sm) hw.push(c.sm[t].mesh.id, c.sm[t].alloc.high);
  postMessage({
    t: 'state', staged:!!inp.waitForDraw && !preparing, tw: performance.timeOrigin + performance.now(), nm, dm: deadMeshes.splice(0), zr, hw, bc: builtChanged.splice(0), layouts: takeLayouts(), upd, ku, ck, mp, touched, parts, fx: out.fx.splice(0), sounds: out.sounds.splice(0), shake,
    sonic:soundWaves.map(w=>[...w.p.toArray(),...w.dir.toArray(),w.reach,w.limit,w.age]),
    zones:zonesActive.map(z=>[z.type,...z.p.toArray(),z.t,z.radius,...(z.dir?.toArray()||[]),...(z.type==='star'?[z.owner===player,...(z.contact?.toArray()||[])]:[])]),
    shots:shots.filter(s=>!(s.delay>0)).map(s=>[s.id,s.spec.id,...s.p.toArray(),...s.v.toArray(),...s.origin.toArray(),s.by===null,s.w.radius,!!s.missile]),
    fields:fields.map(g=>[g.spec.id,...g.p.toArray(),g.t,g.index]),
    mastery:STORY?0:mastery.best,training:practice?.stats,
    bots: bots.map(b => ({ ...fighterState(b),covered:obscured(b),
      ...(b.dummy?{damage:b.damage,hitAt:b.hitAt}:{}), id: b.id, boss:!!b.boss, caught:!!b.caught, pos: b.pos.toArray(), vel: b.vel.toArray(),
      ...(b.beamTime>0?{laser:true,beamTime:b.beamTime,beamTarget:b.beamTarget}:{}),
      mine:b.attacker===player && game.elapsed-b.attackedAt<.55,yaw: b.yaw, tilt: b.tilt, punchAnim: b.punchAnim, windup: b.windup, incoming: b.boss && campaign.warning?.counter ? campaign.warning.time : b.attack && (!BLOCK||b.attack.target===player) ? (1-b.windup)*b.attack.duration : null,
      attackType: b.boss && campaign.warning ? 'Alan saldırısı' : !b.attack ? '' : b.attack.power ? 'Özel güç' : b.attack.strike ? 'Yumruk' : 'Atış' })),
    story: STORY ? {...campaign,route:undefined} : null,
    player: { ...fighterState(player),gravity:player.hero==='esik'&&!!endsAt(null,'gravity'),yaw:player.yaw,canGrab:canGrab(), grip:melee.grip,strikePoint:punchAnim&&strikePoint?strikePoint.toArray():null, strike:melee.kind, strikeFlash:melee.flash, damage:melee.damage, kick:melee.kick, parry: parry.open, parryCd: parry.cooldown, counter: parry.success, pos: player.pos.toArray(), vel: player.vel.toArray(), tilt: player.tilt, punchAnim, held: !!held, gripSide:held?.lever||0,rubbleKg:held?.piece?Math.round(held.weight*1000):0,castRubble:player.castRubble||0,crash:player.crash||0, heldCar:held?.type==='car'?held.slot:-1, slamCd, dash: dash.on, dashLevel: dash.level, pound: pound.on },
    camK, laser: laserState,
    lois: L ? { pos: L.g.position.toArray(), rotX: L.g.rotation.x, alive: L.alive, rescued: L.rescued, fall: L.fall } : null,
    game: { ...arena, leftBots: bots.filter(b => b.hp > 0).length, state: game.state, elapsed: game.elapsed, clarity: game.clarity, destroyed: game.destroyed, blockers: game.blockers, civDead: game.civDead || 0, end: game.endInfo || null, limit: TIME_LIMIT, score: Math.round(score.pts), combo: score.combo, comboT: score.t, left: MODE === 'yaris' ? Math.max(0, RACE_T - game.elapsed) : 0, drones: game.dronesDown || 0 },
    dr: drones.length ? drones.flatMap((d) => [d.pos.x, d.pos.y, d.pos.z, d.alive ? 1 : 0]) : null,
    energy: { v: energy.v, lock: energy.lockout, flash: flashT > 0 }, xray: xrayOn,
    mpe: mpOut.splice(0), myKills: game.myKills || 0, round: game.round || 0, ships: MP ? ships.map((sh) => [Math.round(sh.s * 10) / 10, sh.state === 'sink' ? 1 : 0, Math.round(sh.hp)]) : null,
    res: resOut ? residents.map((r) => [r.alive ? 1 : 0, r.pos.x, r.pos.y, r.pos.z]) : null, rm: resMats.splice(0), civCount: civBody ? civBody.count : 0, stats,
  }, transfer);
  shake = 0;
}

// =====================================================================
// Simülasyon döngüsü (sabit ~60 Hz, ekrandan bağımsız)
// =====================================================================
const STEP = 1 / 60;
let acc = 0, last = performance.now(), supportIdx = 0;
let hidden = false, sleeping = false, timer = null, previewTicks = 0;
let frameRequested = true, lastSent = 0, inGame = false;
let preparing=false,prepTicks=0,scannedProps=0;
let followFrames=false,inputAt=0;
// Bina, eşya ve çarpışma kutularını dilimler halinde kur. Oyuncuyu,
// rakipleri, görev saatini ve dinamik cisimleri bu sırada ilerletme.
function prepareSpawn(){
  const building=streamBuildings();
  scannedProps+=streamProps();
  const activating=processActivation();
  flushRetire();flushRemovals();flushStatic();
  // Büyük şehirde uzak yapılar oyun sırasında da yüklenebilir.
  preparing=++prepTicks<64 && (building||activating||scannedProps<props.length);
  if(preparing)timer=setTimeout(tick,16);
}
function wakeSimulation() {
  if (!sleeping) return;
  clearTimeout(timer);
  sleeping = false;
  last = performance.now() - STEP * 1000;
  timer = setTimeout(tick, 0);
}
function tick() {
  const now = performance.now();
  const dt = Math.min(hidden ? 0.1 : 0.05, (now - last) / 1000);
  last = now;
  if (!MP && (hidden || !inp.locked || game.endInfo || inp.waitForDraw)) {
    // Menüde yalnızca yakın çevreyi küçük dilimler halinde önceden kur.
    // Duraklatmada zaman, düşmanlar ve fizik ilerlemez. Yeni girdi anında uyandırır.
    sleeping = true;
    if (laserWas) updateHeat(0, false);
    if(!hidden && inp.locked && preparing){
      prepareSpawn();
      if(preparing && prepTicks>1 && prepTicks%4!==0)return;
    }else if (!hidden && !inGame && previewTicks++ < 36) {
      streamBuildings(); streamProps(); processActivation(); flushRetire(); flushRemovals();
      world.step();
      updateCamera(); flushStatic();
      timer = setTimeout(tick, 110);
    }
    postState();
    return;
  }
  // Uzun çizim takılmalarında görünmeyen bir maç ilerlemesin.
  // Çevrimiçi odaların saati ve normal kare hızları bundan etkilenmez.
  if(followFrames && now-inputAt>250){
    sleeping=true;
    postState();
    return;
  }
  sleeping = false;
  spawnBudget = LAB&&inp.touch?20:SPAWN_PER_FRAME;
  spallBudget = 12;
  punchCd = Math.max(0, punchCd - dt);
  slamCd = Math.max(0, slamCd - dt);
  forceMs = 0; forceBudget = forceQ.size > 3 ? 7 : 5;
  curActor = 'me';
  updateCombat(dt);
  { const _t = performance.now(); updatePlayer(dt); advanceStrike(dt); sect('updatePlayer', _t); }
  { const _t = performance.now(); updateDash(dt); updatePound(); updateWaves(dt); sect('updateDash', _t); }
  { const _t = performance.now(); streamBuildings(); sect('streamBuildings', _t); }
  moveTraffic(dt);
  { const _t = performance.now(); streamProps(); sect('streamProps', _t); }
  { const _t = performance.now(); processActivation(); sect('processActivation', _t); }
  { const _t = performance.now(); smashThrough(); sect('smashThrough', _t); }
  { const _t = performance.now(); updateCamera(); sect('updateCamera', _t); }
  const firing = inp.locked && !held?.piece && (inp.heat||inp.trigger) && !melee.held && !parry.open && canAttack(player);
  inp.trigger=false;
  if(player.hero==='titan'||player.hero==='hukum')loadStone(dt,firing);
  else if(firing && player.hero!=='solar' && (!dash.on||player.hero==='pulse') && !pound.on)fireWeapon(player,lookDir());
  channels(dt);
  if(soundWaves.length)stepSonic(dt);
  updateWeapons(dt);
  const wantLaser=firing && player.hero==='solar'&&!player.ult;
  { const _t = performance.now(); updateHeat(dt, wantLaser && drainEnergy(player.spec.weapon.cost, dt)); sect('updateHeat', _t); }
  { const _t = performance.now(); processForceQ(); sect('forceQ', _t); }
  curActor = 'env';
  xrayOn = inp.locked && inp.xray && drainEnergy(COST.xray, dt);
  { const _t = performance.now(); updateEnergy(dt); sect('updateEnergy', _t); }
  { const _t = performance.now(); updateThrown(dt); sect('updateThrown', _t); }
  updateShips(dt);
  updateArena(dt);
  if(!LAB&&hotParts.size)dissipate(hotParts,dt);
  if(steel.size)advanceCages(dt);
  updateDrones(dt);
  updateRace(dt);
  { const _t = performance.now(); updateCivilians(dt); sect('updateCivilians', _t); }
  if (held) { if(held.piece)carryPiece(held.piece);else if (held.person) writePerson(held, heldPersonMatrix(_m)); else held.T.mesh.setMatrixAt(held.slot, heldMatrix(held, _m)); }
  { const _t = performance.now(); updateFlyingPeople(dt); sect('updateFlyingPeople', _t); }
  { const _t = performance.now();
    for (let n = 0, tries = 0; n < 2 && tries < buildings.length; tries++) {
      const B = buildings[(supportIdx = (supportIdx + 1) % buildings.length)];
      if (B.supportDirty) { B.supportDirty = false; updateSupport(B); n++; }
    }
    sect('support', _t); }
  { const _t = performance.now(); updateChunks(dt); sect('updateChunks', _t); }
  flushRetire();
  compactTick();
  ruinTick();
  { const _t = performance.now(); flushRemovals(); sect('flushRemovals', _t); }
  const t0 = performance.now();
  acc += dt;
  let steps = 0;
  // 50 ms kabul edilmiş oyun süresi tam üç Rapier adımıdır.
  while (acc+1e-9 >= STEP && steps < (hidden?6:3)) {world.step();acc=Math.max(0,acc-STEP);steps++;}
  physAcc += performance.now() - t0; physN++; sect('world', t0); SSUM.n++; SSUM.steps = (SSUM.steps || 0) + steps;
  { const _t = performance.now(); syncPieces(); sect('syncPieces', _t); }
  { const _t = performance.now(); syncChunks(); sect('syncChunks', _t); }
  { const _t = performance.now(); syncProps(dt); sect('syncProps', _t); }
  { const _t = performance.now(); flushStatic(); sect('flushStatic', _t); }
  { const _t = performance.now(); updateGame(dt); sect('updateGame', _t); }
  { const _t = performance.now(); updateResidents(); sect('updateResidents', _t); }
  // Ana iş parçacığı yavaşladığında gereksiz ara matrisleri kopyalama.
  // Durum değişiklikleri, efektler ve kritik ağ olayları kaybolmadan birikir.
  if (frameRequested || mpOut.length || now - lastSent >= (hidden ? 400 : MP ? 1000 / 30 : 65)) {
    const _t = performance.now();
    postState();
    sect('postState', _t);
    lastSent = now;
    frameRequested = false;
  }
  tickMax = Math.max(tickMax, performance.now() - now);
  if (debugStall > 0) { const until = performance.now() + debugStall; while (performance.now() < until); debugStall = 0; }
  timer = setTimeout(tick, Math.max(0, (hidden ? 100 : MP && !inp.locked ? 50 : 1000 / 60) - (performance.now() - now)));
}
let debugStall = 0;

// Test / hata ayıklama için iç erişim
const SIM = {
  rubble,updateBurial,fallingCores,failing,zonesActive,shots,fields,fireWeapon,updateWeapons,stressed,tickStress,elemWorld,drivers, bots, arena, hurt, castPower, spawnWave, updateArena, moveKinetic, applyRemote, SECT, SSUM, forceQ, pound, waves, startPound, launchWave, POUND_MAX, score, drones, killDrone, shatterElem, ruinTick, replayPend, makeChunk, breakChunk, get chunkHigh() { return chunkHigh; }, get builtElems() { return builtElems; },
  THREE, RAPIER, world, colRef, player, pieces, chunks, buildings, props, game, energy, civs, cells, ships, MAP, terrainH, constructBuilding, deconstructBuilding, ensureBuilt,
  punch, slam, smashThrough, updateHeat, hitElem, breakElem, updateSupport, collect, activate, streamBuildings, hitProp,
  spawnCivilians, clearCivilians, grabOrThrow, throwHeld, updateThrown, bigBlast, voiceClarity, updateDestruction, killLale, rescueLale,
  flyingPeople, residents, updateResidents, toggleDash, dash, dashCarve, updateGame, laleDist, processActivation, flushRemovals, updatePlayer, camera, inp, get held() { return held; },
  stall(ms) { debugStall = ms; },
  step: (n = 1) => { for (let i = 0; i < n; i++) { spawnBudget = SPAWN_PER_FRAME; updateChunks(1 / 60); flushRemovals(); world.step(); } syncPieces(); syncChunks(); syncProps(1 / 60); flushStatic(); },
};

self.onmessage = async (e) => {
  const m = e.data;
  if (m.t === 'in') {
    frameRequested = true;
    inputAt=performance.now();
    if (m.locked !== inp.locked || m.act.length || (followFrames && sleeping && m.locked)) wakeSimulation();
    if(!MP && !inGame && m.syncStart && m.act.includes('start')){
      inp.waitForDraw=preparing=true;
    }
    if (m.locked) inGame = true;
    if(inp.waitForDraw){
      m.keys=[];m.heat=m.xray=false;m.focus=0;
    }
    if(m.locked && m.heat && !inp.heat)inp.trigger=true;
    if(!m.locked){inp.tap=inp.trigger=false;player.leap=player.rock=0;}
    if(m.locked && m.keys.includes('Space') && !inp.keys.has('Space'))inp.tap=true;
    inp.keys = new Set(m.keys); inp.locked = m.locked; inp.heat = m.heat; inp.xray = m.xray;
    // Klavye ve oyun kolu eksenleri öncelikli. Geri sayımda veya menüde çubuğu sıfırla.
    const analog=m.locked&&!inp.waitForDraw;
    inp.strafe=Number(inp.keys.has('KeyD'))-Number(inp.keys.has('KeyA'));
    inp.forward=Number(inp.keys.has('KeyW'))-Number(inp.keys.has('KeyS'));
    if(analog&&!inp.strafe&&!inp.forward){
      inp.strafe=Number.isFinite(m.moveX)?THREE.MathUtils.clamp(m.moveX,-1,1):0;
      inp.forward=Number.isFinite(m.moveY)?THREE.MathUtils.clamp(m.moveY,-1,1):0;
    }
    player.yaw = m.yaw; player.pitch = m.pitch;
    if(inp.introShield&&(m.heat||m.act.length||m.keys.length||inp.strafe||inp.forward||!player.invuln)){
      inp.introShield=false;player.invuln=0;
    }
    inp.focus=ARENA&&!practice?.stats.online ? m.focus || 0 : 0;
    if (m.cam) camMode = m.cam;
    inp.sight=m.locked&&m.sight?.length===6&&m.sight.every(Number.isFinite)?m.sight:null;
    curActor = 'me';
    for (const a of m.act) {
      if (a === 'start') {
        if (game.state === 'intro') {
          game.state = 'play';
          if (STORY) { arena.wave=1; startChapter(); }
          else if (TRAINING) spawnTargets();
          else if (ARENA) spawnWave();
        }
        continue;
      }
      if (!inp.locked || inp.waitForDraw || game.endInfo || hidden) continue;
      if(LAB&&a.startsWith('lab')){
        if(a==='labReset')rebuildLab();
        else if(Object.hasOwn(drills,a)&&player.hero==='solar')rebuildLab(a);
        else if(a==='labScan'){labScan=!labScan;lastScan=null;labClock=0;}
        else if(!trialQueue.length){trialQueue=trials(a);trialStart=game.elapsed;}
        continue;
      }
      if(TRAINING && (a==='reset'||a==='home') && game.state==='play'){
        resetPractice(a==='home');
        continue;
      }
      if(!canAttack(player)||practice?.stats.online&&['kick','parry'].includes(a))continue;
      if(player.ram&&a!=='dash'&&a!=='power')continue;
      if(melee.held) {
        if(a==='pound'&&['titan','solar'].includes(player.hero)){startPound();continue;}
        if(['grab','punch','kick','pound','slam'].includes(a))releaseRival(true,a==='pound'||a==='slam');
        continue;
      }
      if (a === 'parry') startParry();
      else if (parry.open) continue;
      else if (a === 'punch') punch();
      else if (a === 'kick') punch(true);
      else if (a === 'slam') slam();
      else if (a === 'grab') channelG();
      else if (a === 'dash') toggleDash();
      else if (a === 'pound') startPound();
      else if (a === 'power') castPower(player, lookDir());
    }
    curActor = 'env';
  } else if (m.t === 'set') {
    if(m.drawn&&inp.waitForDraw&&!preparing){
      inp.waitForDraw=false;
      followFrames=true;inputAt=performance.now();
      if(BLOCK){inp.introShield=true;player.invuln=3.4;}
    }
    if('touch' in m)inp.touch=m.touch;
    if(TRAINING&&m.practice){
      const stats=practice.stats;
      const profile=['plain','armor','block'].includes(m.practice.profile)?m.practice.profile:'plain';
      if((stats.profile!==profile||!!stats.online!==!!m.practice.online)&&bots.length){resetPractice(false);stats.previous=null;}
      stats.online=!!m.practice.online;stats.profile=profile;stats.anchor=!!m.practice.anchor;
      if(!stats.anchor)player.hook=null;
    }
    if ('hidden' in m) {
      hidden = !!m.hidden;
      if (hidden && MP) {
        inp.keys.clear(); inp.strafe=inp.forward=0; inp.heat = inp.xray = inp.locked = false;
        endDash();
      }
    }
    wakeSimulation();
    if ('rain' in m)raining=!!m.rain;
    if ('hero' in m && (game.state === 'intro' || (game.state === 'free' && !inp.locked))) initFighter(player, m.hero);
    if ('maxFreePieces' in m) maxFreePieces = Math.min(physicalLimit,m.maxFreePieces);
    if ('buildR' in m) { BUILD_R = m.buildR; UNBUILD_R = m.buildR + 55; }
    if ('civilians' in m) { if (!BLOCK && !TRAINING && m.civilians) spawnCivilians(); else clearCivilians(); }
  } else if (m.t === 'mp') {
    if (m.k === 'acts') applyRemote(m.list, m.from, m.hero, m.rtt);
    else if (m.k === 'peers') peers = m.list.map(p => ({
      id: p.id, hp: p.hp, hidden:p.hidden,hero: p.hero, yaw: p.yaw,pitch:p.pitch, tilt: p.tilt, pos: new THREE.Vector3().fromArray(p.pos),
    }));
    else if (m.k === 'ready') {
      peerId=m.self;spawnSlot = m.slot || 0;
      if (game.state === 'intro' || player.pos.distanceToSquared(new THREE.Vector3(...START.p)) < 2) deployPlayer();
    }
    else if (m.k === 'round') placeRescueAt(m.spec);
    else if (m.k === 'pick') postMessage({ t: 'pick', spec: pickRound(m.n) });
    else if (m.k === 'found') { const L = game.lale; if (L && L.alive) { L.rescued = true; if (m.me) Sfx.thanks(laleCenter()); else Sfx.lose(); } }
    else if (m.k === 'snapReq') postMessage({ t: 'snap', id: m.id, data: snapshot() });
    else if (m.k === 'snap') applySnapshot(m.data);
    else if (m.k === 'ships') syncShips(m.data);
  } else if (m.t === 'eval') {
    try { const r = await new Function('S', `return (async () => { ${m.src} })()`)(SIM); postMessage({ t: 'evalr', id: m.id, r }); }
    catch (err) { postMessage({ t: 'evalr', id: m.id, err: String(err && err.stack || err) }); }
  }
};

// İlk veri paketi: tüm modellerin başlangıç hâli
{
  const transfer = [];
  newMeshes.length = 0; deadMeshes.length = 0;
  const meshes = allMeshes.filter(Boolean).map((mm) => { const m = mm.m.slice(), c = mm.c.slice(); transfer.push(m.buffer, c.buffer); mm.dm.clear(); mm.dc.clear(); mm.kr.length = 0; if (mm.rr) mm.rr.length = 0; if (mm.zr) mm.zr.length = 0; return { id: mm.id, info: mm.info, count: mm.count, m, c, k: null }; });
  const bspecs = buildings.map((B) => ({
    tsq: !!B.spec.tsq, name: B.spec.name || '',
    opening:aperture(STYLE[B.spec.facade]||STYLE.parapet,PW,CLEAR),
    ground:B.spec.ground,style:B.spec.style,landmarkTrim:landmarkTrim(B),
    x0: B.spec.x0, z0: B.spec.z0, nx: B.spec.nx, nz: B.spec.nz, ny: B.spec.ny, foot: B.spec.foot, facade: B.spec.facade, lm: B.spec.lm || null, R: B.spec.round ? B.spec.round.R : 0, roof: B.spec.roof ? 1 : 0, roofC: B.spec.roof ? B.colors.roof.getHex() : 0,
    colors: { sign:B.colors.sign.getHex(),trim:B.colors.trim.getHex(),wall: B.colors.wall.getHex(), brick: B.colors.brick.getHex(), metal: B.colors.metal.getHex(), glass: B.colors.glass.getHex() }, cx: B.cx, cz: B.cz,
  }));
  const L = game.lale;
  for (const o of meshProps) o.matrixWorldNeedsUpdate = false;
  postMessage({
    t: 'init', meshes, bspecs, buildMs, bc: builtChanged.splice(0), layouts: takeLayouts(), propCounts: Object.fromEntries(Object.entries(PROP_TYPES).map(([k, T]) => [k, T.mesh.count])),
    meshProps: meshProps.map((o) => ({ id: o.id, kind: o.kind, data: o.data, m: o.matrix.toArray() })),
    lois: L ? { pos: L.g.position.toArray(), rotY: L.g.rotation.y } : null, mode: MODE,
    residents: residents.map((r) => [r.pos.x, r.pos.y, r.pos.z, r.rotY]), player: { pos: player.pos.toArray(), yaw: player.yaw, pitch: player.pitch },
  }, transfer);
}
tick();
