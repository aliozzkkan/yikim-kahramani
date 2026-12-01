// =====================================================================
// ANA İŞ PARÇACIĞI: çizim, kamera, animasyon, ses, arayüz, girdi
// Fizik ve oyun mantığı sim.js (Web Worker) içinde ayrı iş parçacığında çalışır.
// =====================================================================
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js';
import { Sky } from 'https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/objects/Sky.js';
import { mergeGeometries, mergeVertices } from 'https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/utils/BufferGeometryUtils.js';

const worker = new Worker(new URL('./sim.js?v=57', import.meta.url), { type: 'module' });

// =====================================================================
// Renderer / sahne / gökyüzü
// =====================================================================
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.62;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(70, innerWidth / innerHeight, 0.1, 2500);
addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});

// Gün batımına yakın sıcak ışık (sahil şehri havası)
const SUN_DIR = new THREE.Vector3().setFromSphericalCoords(1, THREE.MathUtils.degToRad(90 - 24), THREE.MathUtils.degToRad(215));
function makeSky() {
  const sky = new Sky();
  sky.scale.setScalar(5000);
  const u = sky.material.uniforms;
  u.turbidity.value = 7;
  u.rayleigh.value = 1.4;
  u.mieCoefficient.value = 0.006;
  u.mieDirectionalG.value = 0.86;
  u.sunPosition.value.copy(SUN_DIR);
  return sky;
}
scene.add(makeSky());
{
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  envScene.add(makeSky());
  scene.environment = pmrem.fromScene(envScene).texture;
  scene.environmentIntensity = 0.9;
}
scene.fog = new THREE.Fog(0xd8c7ab, 260, 1500);

scene.add(new THREE.HemisphereLight(0xcfe0ff, 0x8a7356, 0.9));
const sun = new THREE.DirectionalLight(0xffe2b8, 3.4);
sun.castShadow = true;
sun.shadow.mapSize.set(4096, 4096);
Object.assign(sun.shadow.camera, { left: -140, right: 140, top: 140, bottom: -140, near: 1, far: 700 });
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.04;
scene.add(sun, sun.target);

// =====================================================================
// Ölçüler
// =====================================================================
const S = 4, H = 3.2, COLW = 0.55, BEAMH = 0.45, BEAMW = 0.45, SLABT = 0.22, WALLT = 0.25;
const CLEAR = H - BEAMH, PW = S - COLW;
const PITCH = 56, ROAD = 14, LOT = PITCH - ROAD, NB = 8, HALF_CITY = 240;
const HP = { col: 220, beam: 160, slab: 110 };
const ACT_R = 90, DEACT_R = 130, LASER_RANGE = 300;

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

// =====================================================================
// Dokular (canvas ile üretilir)
// =====================================================================
function canvasTex(size, draw, repeat = 1) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  draw(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat, repeat);
  t.anisotropy = 8;
  return t;
}
function noise(x, n, amp) {
  const img = x.getImageData(0, 0, n, n), d = img.data;
  for (let i = 0; i < d.length; i += 4) { const v = (Math.random() - 0.5) * amp; d[i] += v; d[i + 1] += v; d[i + 2] += v; }
  x.putImageData(img, 0, 0);
}
const TEX = {
  concrete: canvasTex(256, (x, n) => {
    x.fillStyle = '#cdcdcd'; x.fillRect(0, 0, n, n);
    noise(x, n, 34);
    for (let i = 0; i < 18; i++) { x.fillStyle = `rgba(90,85,80,${Math.random() * 0.08})`; x.beginPath(); x.arc(Math.random() * n, Math.random() * n, 10 + Math.random() * 40, 0, 7); x.fill(); }
  }),
  stucco: canvasTex(256, (x, n) => {
    x.fillStyle = '#eeeeee'; x.fillRect(0, 0, n, n);
    noise(x, n, 22);
    for (let i = 0; i < 10; i++) { x.fillStyle = `rgba(120,110,100,${Math.random() * 0.05})`; x.fillRect(0, Math.random() * n, n, 2 + Math.random() * 6); }
  }),
  brick: canvasTex(256, (x, n) => {
    x.fillStyle = '#d6d2cc'; x.fillRect(0, 0, n, n);
    const rows = 8, bh = n / rows, bw = n / 4;
    for (let r = 0; r < rows; r++) for (let c = -1; c < 5; c++) {
      const ox = (r % 2) * bw / 2, v = 150 + Math.random() * 60;
      x.fillStyle = `rgb(${v},${v * 0.97},${v * 0.95})`;
      x.fillRect(c * bw + ox + 3, r * bh + 3, bw - 6, bh - 6);
    }
    noise(x, n, 26);
  }),
};

// =====================================================================
// Malzemeler ve geometriler
// =====================================================================
const MAT = {
  concrete: new THREE.MeshStandardMaterial({ color: 0xffffff, map: TEX.concrete, roughness: 0.92 }),
  brick: new THREE.MeshStandardMaterial({ color: 0xffffff, map: TEX.brick, roughness: 0.88 }),
  stucco: new THREE.MeshStandardMaterial({ color: 0xffffff, map: TEX.stucco, roughness: 0.9 }),
  metal: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.35, metalness: 0.7 }),
  glass: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.05, metalness: 0.85, transparent: true, opacity: 0.82, envMapIntensity: 1.3 }),
  deco: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.7 }),
  rubble: new THREE.MeshStandardMaterial({ color: 0xffffff, map: TEX.concrete, roughness: 1, flatShading: true }),
  steel: new THREE.MeshStandardMaterial({ color: 0x6b4a3a, roughness: 0.55, metalness: 0.7 }),
};
const UNIT = new THREE.BoxGeometry(1, 1, 1);
const GEO = {
  col: new THREE.BoxGeometry(COLW, CLEAR, COLW),
  beam: new THREE.BoxGeometry(PW, BEAMH, BEAMW),
  slab: new THREE.BoxGeometry(S - BEAMW, SLABT, S - BEAMW),
  brick: UNIT, stucco: UNIT, metal: UNIT, glass: UNIT, deco: UNIT,
};
const STATIC_TYPES = ['col', 'beam', 'slab', 'brick', 'stucco', 'metal', 'glass', 'deco'];
const STATIC_MAT = { col: MAT.concrete, beam: MAT.concrete, slab: MAT.concrete, brick: MAT.brick, stucco: MAT.stucco, metal: MAT.metal, glass: MAT.glass, deco: MAT.deco };
const concreteColor = () => C(0xb3aea5).offsetHSL(0, 0, rnd(0.04));
const slabColor = () => C(0xc4beb2).offsetHSL(0, 0, rnd(0.03));

// Gerçek Hollywood haritası (OpenStreetMap) + arazi (simülasyonla aynı formül)
const CITY = await (await fetch(new URL('./city.json', import.meta.url))).json();
const CB = CITY.bounds;
function terrainH(x, z) {
  const sm = THREE.MathUtils.smoothstep;
  const north = CB.minZ - z;
  let h = sm(north, 40, 280) * (75 + 30 * Math.sin(x * 0.004 + 0.4) + 18 * Math.sin(x * 0.011 + 1.3) + 8 * Math.sin(x * 0.03 + z * 0.02));
  const ox = Math.max(CB.minX - x, x - CB.maxX, 0), oz = Math.max(z - CB.maxZ, 0);
  h += sm(Math.max(ox, oz), 40, 400) * (6 + 5 * Math.sin(x * 0.01) * Math.cos(z * 0.012));
  return h;
}
const HN = 220, HSIZE = 3600;

// =====================================================================
// Sokak eşyaları: palmiye, araba, lamba, reklam panosu, tepe yazısı
// =====================================================================
function colorize(geo, fn) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  const pos = g.attributes.position, nor = g.attributes.normal;
  const cols = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const c = fn(pos.getX(i), pos.getY(i), pos.getZ(i), nor.getX(i), nor.getY(i), nor.getZ(i));
    cols[i * 3] = c.r; cols[i * 3 + 1] = c.g; cols[i * 3 + 2] = c.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  if (g.attributes.uv) g.deleteAttribute('uv');
  return g;
}
function makePalmGeo() {
  const H0 = 12;
  const trunk = new THREE.CylinderGeometry(0.2, 0.33, H0, 9, 24, true).translate(0, H0 / 2, 0);
  const tp = trunk.attributes.position;
  for (let i = 0; i < tp.count; i++) { const y = tp.getY(i); tp.setX(i, tp.getX(i) + 0.012 * y * y); }
  trunk.computeVertexNormals();
  const parts = [colorize(trunk, (x, y) => { const b = 0.85 + 0.15 * Math.sin(y * 9); return new THREE.Color(0.46 * b, 0.38 * b, 0.28 * b); })];
  const top = new THREE.Vector3(0.012 * H0 * H0, H0, 0);
  parts.push(colorize(new THREE.SphereGeometry(0.55, 8, 6).scale(1, 1.2, 1).translate(top.x, top.y - 0.3, top.z), () => new THREE.Color(0.42, 0.34, 0.22)));
  for (let f = 0; f < 13; f++) {
    const L = 3.6 + Math.random() * 1.2;
    const fr = new THREE.PlaneGeometry(1.1, L, 1, 8).translate(0, L / 2, 0);
    const p = fr.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i), x = p.getX(i), t = y / L;
      p.setX(i, x * (1 - t * 0.75) * (1 - Math.abs(t - 0.4) * 0.4));
      p.setZ(i, -0.6 * t * t * L + Math.abs(x) * 0.5);
    }
    fr.rotateX(-Math.PI / 2 + 0.55 + Math.random() * 0.25);
    fr.rotateY((f / 13) * Math.PI * 2 + Math.random() * 0.3);
    fr.translate(top.x, top.y, top.z);
    fr.computeVertexNormals();
    const g = 0.75 + Math.random() * 0.3;
    parts.push(colorize(fr, () => new THREE.Color(0.22 * g, 0.36 * g, 0.14 * g)));
  }
  return mergeGeometries(parts);
}
function makeCarGeo() {
  const paint = new THREE.Color(1, 1, 1), glass = new THREE.Color(0.12, 0.15, 0.18), dark = new THREE.Color(0.06, 0.06, 0.06);
  const body = new THREE.BoxGeometry(4.4, 0.72, 1.82, 4, 1, 1).translate(0, 0.62, 0);
  const bp = body.attributes.position;
  for (let i = 0; i < bp.count; i++) { const x = bp.getX(i), y = bp.getY(i); if (Math.abs(x) > 1.9 && y > 0.8) bp.setY(i, y - 0.12); }
  body.computeVertexNormals();
  const cabin = new THREE.BoxGeometry(2.3, 0.62, 1.62).translate(-0.15, 1.28, 0);
  const cp = cabin.attributes.position;
  for (let i = 0; i < cp.count; i++) if (cp.getY(i) > 1.4) { cp.setX(i, (cp.getX(i) + 0.15) * 0.72 - 0.25); cp.setZ(i, cp.getZ(i) * 0.9); }
  cabin.computeVertexNormals();
  const parts = [
    colorize(body, () => paint),
    colorize(cabin, (x, y, z, nx, ny) => (ny > 0.8 ? paint : glass)),
    colorize(new THREE.BoxGeometry(4.45, 0.16, 1.86).translate(0, 0.32, 0), () => dark),
  ];
  for (const [x, z] of [[1.4, 0.82], [1.4, -0.82], [-1.35, 0.82], [-1.35, -0.82]])
    parts.push(colorize(new THREE.CylinderGeometry(0.36, 0.36, 0.26, 14).rotateX(Math.PI / 2).translate(x, 0.36, z), (px, py, pz, nx, ny, nz) => (Math.abs(nz) > 0.9 ? new THREE.Color(0.55, 0.55, 0.55) : dark)));
  for (const z of [0.6, -0.6]) {
    parts.push(colorize(new THREE.BoxGeometry(0.08, 0.14, 0.34).translate(2.2, 0.78, z), () => new THREE.Color(3, 3, 2.6)));
    parts.push(colorize(new THREE.BoxGeometry(0.08, 0.14, 0.3).translate(-2.2, 0.82, z), () => new THREE.Color(1.6, 0.1, 0.08)));
  }
  return mergeGeometries(parts);
}
function makeLampGeo() {
  const c = new THREE.Color(0.18, 0.19, 0.2);
  return mergeGeometries([
    colorize(new THREE.CylinderGeometry(0.09, 0.14, 7.5, 8).translate(0, 3.75, 0), () => c),
    colorize(new THREE.BoxGeometry(1.8, 0.1, 0.1).translate(0.85, 7.4, 0), () => c),
    colorize(new THREE.BoxGeometry(0.7, 0.16, 0.34).translate(1.7, 7.32, 0), (x, y, z, nx, ny) => (ny < -0.5 ? new THREE.Color(2.2, 2.0, 1.6) : c)),
  ]);
}
// Dinamik parça ve sokak eşyası görünümleri (simülasyondaki türlerle aynı adlar)
const KIND_RENDER = {
  col: [GEO.col, MAT.concrete], beam: [GEO.beam, MAT.concrete], slab: [GEO.slab, MAT.concrete],
  colPart: [new THREE.BoxGeometry(COLW, CLEAR / 3, COLW), MAT.concrete],
  beamHalf: [new THREE.BoxGeometry(PW / 2, BEAMH, BEAMW), MAT.concrete],
  slabQ: [new THREE.BoxGeometry((S - BEAMW) / 2, SLABT, (S - BEAMW) / 2), MAT.concrete],
  rubble: [new THREE.IcosahedronGeometry(0.3, 0), MAT.rubble],
  rebar: [new THREE.CylinderGeometry(0.035, 0.035, 1.8, 5), MAT.steel],
  brick: [UNIT, MAT.brick], stucco: [UNIT, MAT.stucco], metal: [UNIT, MAT.metal],
};
const PROP_RENDER = {
  palm: [makePalmGeo(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide })],
  car: [makeCarGeo(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3, metalness: 0.5 })],
  lamp: [makeLampGeo(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.6 })],
};

const ADS = [['SÜPER KOLA', '#c8102e', '#fff'], ['GALAKSİ FİLMLERİ', '#101c3c', '#ffd34d'], ['KAHVE 7/24', '#3b2a20', '#f3e3c3'], ['YENİ FİLM: ÇÖKÜŞ', '#111', '#ff7a2f'], ['SÖRF OKULU', '#0b7fa8', '#fff'], ['AVOKADO BAR', '#2f6b2f', '#f7f0c8'], ['GÜNEŞ GÖZLÜĞÜ', '#f4a300', '#222']];
function adTexture([text, bg, fg]) {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 200;
  const x = c.getContext('2d');
  const g = x.createLinearGradient(0, 0, 512, 200); g.addColorStop(0, bg); g.addColorStop(1, '#000');
  x.fillStyle = g; x.fillRect(0, 0, 512, 200);
  x.fillStyle = fg; x.font = 'bold 54px system-ui, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillText(text, 256, 100, 480);
  x.strokeStyle = fg; x.lineWidth = 6; x.strokeRect(10, 10, 492, 180);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
// Tepedeki dev harfler (özgün yazı)
const FONT = {
  Y: ['10001', '10001', '01010', '00100', '00100', '00100', '00100'],
  I: ['11111', '00100', '00100', '00100', '00100', '00100', '11111'],
  K: ['10001', '10010', '10100', '11000', '10100', '10010', '10001'],
  M: ['10001', '11011', '10101', '10101', '10001', '10001', '10001'],
  W: ['10001', '10001', '10001', '10101', '10101', '11011', '10001'],
  O: ['01110', '10001', '10001', '10001', '10001', '10001', '01110'],
  D: ['11110', '10001', '10001', '10001', '10001', '10001', '11110'],
};
// =====================================================================
// Zemin: OSM yolları (genişliğe göre şerit + işaretler), kaldırımlar, parklar, Walk of Fame yıldızları
// =====================================================================
function stripTex(w, h, draw, rep = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  noise(c.getContext('2d'), Math.max(w, h), 10);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.ClampToEdgeWrapping; t.wrapT = THREE.RepeatWrapping; t.anisotropy = 16;
  return t;
}
const ROAD_TEX = {
  major: stripTex(256, 256, (x, w, h) => {
    x.fillStyle = '#36383c'; x.fillRect(0, 0, w, h);
    x.fillStyle = '#e2b93b'; x.fillRect(w * 0.488, 0, w * 0.008, h); x.fillRect(w * 0.504, 0, w * 0.008, h);   // çift sarı orta çizgi
    x.fillStyle = '#e8e6dc';
    for (const u of [0.18, 0.34, 0.66, 0.82]) for (let v = 0; v < h; v += 64) x.fillRect(w * u, v, w * 0.007, 30);  // kesik şerit çizgileri
    x.fillRect(w * 0.03, 0, w * 0.008, h); x.fillRect(w * 0.962, 0, w * 0.008, h);                                   // kenar çizgileri
  }),
  minor: stripTex(256, 256, (x, w, h) => {
    x.fillStyle = '#3b3d41'; x.fillRect(0, 0, w, h);
    x.fillStyle = '#d8b13a'; for (let v = 0; v < h; v += 64) x.fillRect(w * 0.495, v, w * 0.012, 34);
  }),
  service: stripTex(128, 128, (x, w, h) => { x.fillStyle = '#45474b'; x.fillRect(0, 0, w, h); }),
  foot: stripTex(128, 128, (x, w, h) => { x.fillStyle = '#aaa59a'; x.fillRect(0, 0, w, h); x.fillStyle = 'rgba(70,65,60,.35)'; for (let v = 0; v < h; v += 32) x.fillRect(0, v, w, 2); }),
  walk: stripTex(128, 128, (x, w, h) => { x.fillStyle = '#a8a397'; x.fillRect(0, 0, w, h); x.fillStyle = 'rgba(60,55,50,.35)'; for (let v = 0; v < h; v += 26) x.fillRect(0, v, w, 2); x.fillRect(w * 0.5, 0, 2, h); x.fillStyle = '#c9c4b8'; x.fillRect(0, 0, 8, h); x.fillRect(w - 8, 0, 8, h); }),
  stars: stripTex(128, 128, (x, w, h) => {
    x.fillStyle = '#3a3436'; x.fillRect(0, 0, w, h);
    x.fillStyle = '#7d6f72'; x.fillRect(4, 4, w - 8, h - 8);
    x.beginPath();
    for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2 - Math.PI / 2, rr = i % 2 ? 22 : 50; x.lineTo(64 + Math.cos(a) * rr, 64 + Math.sin(a) * rr); }
    x.closePath(); x.fillStyle = '#e48fae'; x.fill(); x.lineWidth = 5; x.strokeStyle = '#d4b04a'; x.stroke();
    x.beginPath(); x.arc(64, 70, 13, 0, 7); x.fillStyle = '#c9a04a'; x.fill();
  }),
};
// Yol çizgisini (polyline) belirli genişlikte bir şerit geometrisine çevir; v ekseni uzunluk boyunca
function ribbon(list, y, vScale) {
  const pos = [], uv = [], idx = [];
  for (const L of list) {
    const P = L.pts, w = L.w, off = L.off || 0;
    if (P.length < 2) continue;
    let acc = 0, base = pos.length / 3;
    for (let i = 0; i < P.length; i++) {
      const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)];
      let dx = b[0] - a[0], dz = b[1] - a[1];
      const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
      const nx = -dz, nz = dx;
      if (i > 0) acc += Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]);
      const cx = P[i][0] + nx * off, cz = P[i][1] + nz * off;
      pos.push(cx + nx * w / 2, y, cz + nz * w / 2, cx - nx * w / 2, y, cz - nz * w / 2);
      uv.push(0, acc / vScale, 1, acc / vScale);
      if (i > 0) { const k = base + (i - 1) * 2; idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
function groundMat(map, order) {
  return new THREE.MeshStandardMaterial({ map, roughness: 0.92, polygonOffset: true, polygonOffsetFactor: -order, polygonOffsetUnits: -order * 2 });
}
function buildGround() {
  // şehir tabanı (parsel zemini)
  const baseTex = canvasTex(256, (x, n) => { x.fillStyle = '#8f8b81'; x.fillRect(0, 0, n, n); noise(x, n, 26); }, (CB.maxX - CB.minX) / 12);
  const base = new THREE.Mesh(new THREE.PlaneGeometry(CB.maxX - CB.minX + 80, CB.maxZ - CB.minZ + 80).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: baseTex, roughness: 0.95 }));
  base.position.set((CB.minX + CB.maxX) / 2, 0, (CB.minZ + CB.maxZ) / 2);
  base.receiveShadow = true;
  scene.add(base);
  // parklar ve otoparklar
  const grassMat = groundMat(canvasTex(128, (x, n) => { x.fillStyle = '#5f7a3c'; x.fillRect(0, 0, n, n); noise(x, n, 40); }, 1), 1);
  const lotMat = groundMat(canvasTex(128, (x, n) => { x.fillStyle = '#46484c'; x.fillRect(0, 0, n, n); x.fillStyle = '#e6e4dc'; for (let i = 8; i < n; i += 22) x.fillRect(i, 0, 2, n * 0.4); noise(x, n, 14); }, 1), 1);
  for (const kind of ['grass', 'parking']) {
    const geos = [];
    for (const a of CITY.areas) if (a.k === kind) {
      const sh = new THREE.Shape(a.pts.map(([x, z]) => new THREE.Vector2(x, -z)));
      const g = new THREE.ShapeGeometry(sh).rotateX(-Math.PI / 2);
      const uvA = g.attributes.uv, pA = g.attributes.position;
      for (let i = 0; i < uvA.count; i++) uvA.setXY(i, pA.getX(i) / 8, pA.getZ(i) / 8);
      geos.push(g);
    }
    if (!geos.length) continue;
    const mesh = new THREE.Mesh(mergeGeometries(geos), kind === 'grass' ? grassMat : lotMat);
    mesh.position.y = 0.015; mesh.receiveShadow = true;
    scene.add(mesh);
  }
  if (grassMat.map) grassMat.map.wrapS = grassMat.map.wrapT = THREE.RepeatWrapping;
  // kaldırımlar (cadde ve sokakların iki yanında)
  const walks = [];
  for (const r of CITY.roads) if (r.c === 'major' || r.c === 'minor') walks.push({ pts: r.pts, w: r.w + 6.4 });
  const wm = new THREE.Mesh(ribbon(walks, 0.03, 3), groundMat(ROAD_TEX.walk, 2)); wm.receiveShadow = true; scene.add(wm);
  // yollar (türe göre doku)
  for (const c of ['service', 'minor', 'major', 'foot']) {
    const list = CITY.roads.filter((r) => r.c === c);
    const m = new THREE.Mesh(ribbon(list, c === 'foot' ? 0.035 : 0.05, c === 'major' ? 9 : 6), groundMat(ROAD_TEX[c], c === 'foot' ? 3 : 4));
    m.receiveShadow = true; scene.add(m);
  }
  // Hollywood Blvd: Walk of Fame yıldızları (iki kaldırımda)
  const starL = [];
  for (const P of CITY.blvd) for (const side of [-1, 1]) starL.push({ pts: P, w: 1.9, off: side * 11.4 });
  const sm2 = new THREE.Mesh(ribbon(starL, 0.06, 1.9), groundMat(ROAD_TEX.stars, 5)); sm2.receiveShadow = true; scene.add(sm2);
  // arazi (şehrin dışı: kuzeyde Hollywood tepeleri)
  const geo = new THREE.PlaneGeometry(HSIZE, HSIZE, 260, 260).rotateX(-Math.PI / 2);
  const pos = geo.attributes.position, cols = new Float32Array(pos.count * 3);
  const dry = new THREE.Color(0.36, 0.3, 0.17), green = new THREE.Color(0.14, 0.19, 0.08), rock = new THREE.Color(0.3, 0.27, 0.22);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    const inCity = x > CB.minX - 30 && x < CB.maxX + 30 && z > CB.minZ - 30 && z < CB.maxZ + 30;
    const h = terrainH(x, z);
    pos.setY(i, inCity ? -0.08 : h);
    const n = 0.5 + 0.5 * Math.sin(x * 0.05 + z * 0.07) * Math.cos(x * 0.031 - z * 0.04);
    const c = dry.clone().lerp(green, n * 0.7).lerp(rock, Math.max(0, Math.min(1, h / 90) - 0.5));
    cols[i * 3] = c.r; cols[i * 3 + 1] = c.g; cols[i * 3 + 2] = c.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  geo.computeVertexNormals();
  const terr = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }));
  terr.receiveShadow = true;
  scene.add(terr);
  const bushes = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, flatShading: true }), 5000);
  let n = 0;
  for (let i = 0; i < 16000 && n < 5000; i++) {
    const x = rnd(HSIZE / 2 - 50), z = rnd(HSIZE / 2 - 50);
    if (x > CB.minX - 40 && x < CB.maxX + 40 && z > CB.minZ - 40 && z < CB.maxZ + 40) continue;
    const sc = 1 + Math.random() * 2.4;
    bushes.setMatrixAt(n, _m.compose(_p.set(x, terrainH(x, z) + sc * 0.3, z), _q.setFromEuler(new THREE.Euler(0, Math.random() * 6, 0)), _s.set(sc, sc * 0.7, sc)));
    bushes.setColorAt(n, new THREE.Color().setHSL(0.2 + Math.random() * 0.08, 0.35, 0.1 + Math.random() * 0.07));
    n++;
  }
  bushes.count = n; bushes.castShadow = true;
  scene.add(bushes);
}

const hero = makeHero();
scene.add(hero.group);
// Kas profiliyle şekillendirilmiş pürüzsüz uzuv/gövde: rx, rz = [[t, yarıçap], ...] (t=0 eklem, t=1 uç)
function profAt(keys, t) {
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 0; i < keys.length - 1; i++) {
    const [t0, v0] = keys[i], [t1, v1] = keys[i + 1];
    if (t <= t1) { const u = (t - t0) / (t1 - t0); return v0 + (v1 - v0) * u * u * (3 - 2 * u); }
  }
  return keys[keys.length - 1][1];
}
function sculpt(len, rx, rz, { up = false, seg = 24, rings = 24, shape = null } = {}) {
  let g = new THREE.CylinderGeometry(1, 1, len, seg, rings, false);
  g.deleteAttribute('uv');
  g = mergeVertices(g);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i);
    const t = up ? (y + len / 2) / len : (len / 2 - y) / len;
    let x = p.getX(i) * profAt(rx, t), z = p.getZ(i) * profAt(rz, t);
    if (shape) [x, z] = shape(x, z, t);
    p.setXYZ(i, x, up ? y + len / 2 : y - len / 2, z);
  }
  g.computeVertexNormals();
  return g;
}
function makeHero() {
  // Özgün kahraman: V-gövde, kas profilli pürüzsüz uzuvlar, eklemli iskelet, kumaş pelerin
  const group = new THREE.Group();
  const root = new THREE.Group(); root.position.y = -0.05; group.add(root);
  const suit = new THREE.MeshPhysicalMaterial({ color: 0x1a5062, roughness: 0.4, metalness: 0.05, sheen: 0.7, sheenColor: new THREE.Color(0x5fb3c8), sheenRoughness: 0.35, clearcoat: 0.2, clearcoatRoughness: 0.5 });
  const capeMat = new THREE.MeshPhysicalMaterial({ color: 0xb4361b, roughness: 0.6, sheen: 1, sheenColor: new THREE.Color(0xff9a6a), sheenRoughness: 0.45, side: THREE.DoubleSide });
  const boot = new THREE.MeshPhysicalMaterial({ color: 0xa8301a, roughness: 0.35, clearcoat: 0.5, sheen: 0.4, sheenColor: new THREE.Color(0xff8a5a) });
  const skin = new THREE.MeshPhysicalMaterial({ color: 0xd59c78, roughness: 0.5, sheen: 0.3, sheenColor: new THREE.Color(0xffc9a9) });
  const gold = new THREE.MeshPhysicalMaterial({ color: 0xe2b43c, roughness: 0.22, metalness: 0.9, clearcoat: 0.7 });
  const hairM = new THREE.MeshStandardMaterial({ color: 0x15100d, roughness: 0.4 });
  const add = (geo, mat, x, y, z, parent, sx = 1, sy = 1, sz = 1) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z); m.scale.set(sx, sy, sz);
    m.castShadow = true; m.receiveShadow = true;
    parent.add(m); return m;
  };
  const SPH = new THREE.SphereGeometry(1, 28, 20);

  // --- Gövde: kalçadan boyna tek parça (göğüs kası, dar bel, geniş sırt)
  const torso = new THREE.Group(); torso.position.y = -0.08; root.add(torso);
  const TL = 0.66;
  const torsoGeo = sculpt(TL,
    [[0, 0.16], [0.18, 0.15], [0.34, 0.135], [0.6, 0.185], [0.76, 0.215], [0.88, 0.2], [1, 0.1]],
    [[0, 0.11], [0.3, 0.098], [0.6, 0.12], [0.74, 0.13], [0.9, 0.105], [1, 0.07]],
    { up: true, shape: (x, z, t) => {
      // göğüs kasları (önde, iki tümsek) + karın hattı
      if (z < 0) {
        const pec = Math.exp(-((t - 0.7) ** 2) / 0.006) * Math.max(0, 1 - Math.abs(Math.abs(x) - 0.085) / 0.09);
        const abs = t > 0.25 && t < 0.58 ? 0.006 * Math.cos(t * 60) * Math.max(0, 1 - Math.abs(x) / 0.09) : 0;
        z -= 0.03 * pec + abs;
        if (Math.abs(x) < 0.012 && t > 0.62 && t < 0.8) z += 0.008; // göğüs ortası çizgisi
      } else {
        const lat = Math.exp(-((t - 0.66) ** 2) / 0.02);              // kanat kasları
        x *= 1 + 0.06 * lat;
      }
      return [x, z];
    } });
  add(torsoGeo, suit, 0, 0, 0, torso);
  // kemer
  add(sculpt(0.06, [[0, 0.168], [1, 0.163]], [[0, 0.118], [1, 0.114]], { up: true }), gold, 0, 0.1, 0, torso);
  add(new THREE.BoxGeometry(0.075, 0.055, 0.02), gold, 0, 0.13, -0.118, torso);
  // amblem: özgün kalkan + şimşek
  {
    const sh = new THREE.Shape();
    sh.moveTo(0, 0.07); sh.lineTo(0.075, 0.042); sh.lineTo(0.058, -0.03); sh.lineTo(0, -0.08); sh.lineTo(-0.058, -0.03); sh.lineTo(-0.075, 0.042); sh.closePath();
    const em = add(new THREE.ExtrudeGeometry(sh, { depth: 0.008, bevelEnabled: true, bevelSize: 0.005, bevelThickness: 0.003, bevelSegments: 2 }), gold, 0, 0.47, -0.152, torso);
    em.rotation.set(-0.12, Math.PI, 0);
    const bolt = new THREE.Shape();
    bolt.moveTo(0.012, 0.05); bolt.lineTo(-0.028, -0.004); bolt.lineTo(0.0, -0.004); bolt.lineTo(-0.013, -0.055); bolt.lineTo(0.03, 0.008); bolt.lineTo(0.004, 0.008); bolt.closePath();
    const bm = add(new THREE.ExtrudeGeometry(bolt, { depth: 0.005, bevelEnabled: false }), capeMat, 0, 0.47, -0.166, torso);
    bm.rotation.set(-0.12, Math.PI, 0);
  }
  // --- Boyun + kafa
  const neck = new THREE.Group(); neck.position.y = TL - 0.04; torso.add(neck);
  add(sculpt(0.13, [[0, 0.075], [0.5, 0.056], [1, 0.054]], [[0, 0.065], [1, 0.05]], { up: true }), skin, 0, 0, 0.005, neck);
  const head = new THREE.Group(); head.position.y = 0.2; neck.add(head);
  add(SPH, skin, 0, 0.005, 0.008, head, 0.085, 0.108, 0.098);          // kafatası
  add(SPH, skin, 0, -0.052, -0.02, head, 0.068, 0.052, 0.07);         // çene hattı
  add(SPH, skin, 0, -0.088, -0.045, head, 0.035, 0.022, 0.03);        // çene ucu
  for (const sx of [-1, 1]) add(SPH, skin, sx * 0.05, -0.02, -0.06, head, 0.03, 0.026, 0.03); // elmacık
  const nose = add(new THREE.ConeGeometry(0.014, 0.042, 10), skin, 0, -0.01, -0.1, head); nose.rotation.x = -Math.PI / 2 - 0.25;
  add(SPH, skin, 0, -0.058, -0.083, head, 0.022, 0.006, 0.01);        // dudak
  const white = new THREE.MeshStandardMaterial({ color: 0xf4f4f0, roughness: 0.15 });
  const iris = new THREE.MeshStandardMaterial({ color: 0x2a4a63, roughness: 0.1 });
  for (const sx of [-1, 1]) {
    add(SPH, skin, sx * 0.086, -0.008, 0.005, head, 0.012, 0.026, 0.018);       // kulak
    add(SPH, white, sx * 0.032, 0.012, -0.08, head, 0.014, 0.009, 0.008);
    add(SPH, iris, sx * 0.032, 0.012, -0.087, head, 0.007, 0.007, 0.003);
    const brow = add(new THREE.BoxGeometry(0.036, 0.008, 0.012), hairM, sx * 0.032, 0.032, -0.084, head); brow.rotation.z = sx * -0.15;
  }
  add(SPH, hairM, 0, 0.04, 0.018, head, 0.09, 0.085, 0.1);             // saç
  add(SPH, hairM, 0, 0.068, -0.03, head, 0.075, 0.035, 0.06);          // ön kabarıklık
  const curl = add(new THREE.TorusGeometry(0.022, 0.009, 8, 14, Math.PI * 1.4), hairM, -0.018, 0.05, -0.088, head);
  curl.rotation.set(0.2, 0, 0.9);
  // --- Kollar: omuz -> dirsek -> yumruk
  const arms = [], elbows = [];
  for (const sx of [-1, 1]) {
    const sh = new THREE.Group(); sh.position.set(sx * 0.235, TL - 0.13, 0.0); torso.add(sh);
    add(SPH, suit, sx * -0.012, -0.01, 0, sh, 0.074, 0.07, 0.072);                     // deltoid
    add(sculpt(0.29, [[0, 0.07], [0.42, 0.068], [0.85, 0.05], [1, 0.045]], [[0, 0.07], [0.4, 0.066], [1, 0.045]],
      { shape: (x, z, t) => [x, z - (z < 0 ? 0.012 * Math.exp(-((t - 0.5) ** 2) / 0.03) : 0)] }), suit, 0, 0, 0, sh); // pazı önde
    const el = new THREE.Group(); el.position.y = -0.285; sh.add(el);
    add(sculpt(0.25, [[0, 0.047], [0.22, 0.056], [0.75, 0.04], [1, 0.034]], [[0, 0.046], [0.25, 0.05], [1, 0.03]]), suit, 0, 0, 0, el);
    add(sculpt(0.07, [[0, 0.045], [1, 0.052]], [[0, 0.04], [1, 0.046]]), boot, 0, -0.17, 0, el);  // eldiven manşeti
    const fist = new THREE.Group(); fist.position.y = -0.265; el.add(fist);
    add(new THREE.CapsuleGeometry(0.036, 0.04, 6, 12), boot, 0, -0.01, -0.005, fist, 1.15, 1, 1);
    add(SPH, boot, sx * -0.02, 0.0, -0.03, fist, 0.018, 0.03, 0.016);                    // başparmak
    arms.push(sh); elbows.push(el);
  }
  // --- Bacaklar: kalça -> diz -> çizme
  const legs = [], knees = [];
  for (const sx of [-1, 1]) {
    const hp = new THREE.Group(); hp.position.set(sx * 0.088, 0.02, 0); root.add(hp);
    add(sculpt(0.44, [[0, 0.098], [0.3, 0.092], [0.85, 0.066], [1, 0.06]], [[0, 0.1], [0.35, 0.088], [1, 0.058]],
      { shape: (x, z, t) => [x, z - (z < 0 ? 0.012 * Math.exp(-((t - 0.45) ** 2) / 0.04) : 0)] }), suit, 0, 0, 0, hp);
    const kn = new THREE.Group(); kn.position.y = -0.43; hp.add(kn);
    add(sculpt(0.42, [[0, 0.058], [0.3, 0.062], [1, 0.04]], [[0, 0.056], [0.28, 0.068], [1, 0.042]],
      { shape: (x, z, t) => [x, z + (z > 0 ? 0.012 * Math.exp(-((t - 0.3) ** 2) / 0.02) : 0)] }), suit, 0, 0, 0, kn); // kalf arkada
    add(sculpt(0.27, [[0, 0.07], [0.15, 0.064], [1, 0.05]], [[0, 0.072], [0.2, 0.066], [1, 0.052]]), boot, 0, -0.17, 0, kn); // çizme konçu
    const foot = add(new THREE.CapsuleGeometry(0.046, 0.14, 6, 12), boot, 0, -0.45, -0.05, kn, 1.1, 0.75, 1);
    foot.rotation.x = Math.PI / 2;
    legs.push(hp); knees.push(kn);
  }
  // --- Pelerin
  const capeG = new THREE.Group(); capeG.position.set(0, TL - 0.08, 0.12); torso.add(capeG);
  const capeGeo = new THREE.PlaneGeometry(0.62, 1.32, 12, 26);
  capeGeo.translate(0, -0.66, 0);
  const base = capeGeo.attributes.position.array.slice();
  add(capeGeo, capeMat, 0, 0, 0, capeG);
  for (const sx of [-1, 1]) add(SPH, gold, sx * 0.17, 0.0, -0.03, capeG, 0.03, 0.03, 0.015); // pelerin tokası
  return { group, root, torso, head, arms, elbows, legs, knees, cape: capeG, capeGeo, capeBase: base };
}

// Kahraman pozu: süzülme / uçuş / yumruk + pelerin dalgası
function poseHero(dt, speed, blend, t) {
  const h = hero;
  const k = 1 - Math.exp(-10 * dt);
  const L = (o, prop, v) => { o.rotation[prop] += (v - o.rotation[prop]) * k; };
  const bob = Math.sin(t * 2.1) * 0.05 * (1 - blend);
  h.root.position.y = -0.05 + bob;
  const p = Math.sin(punchAnim * Math.PI);
  // sağ kol: uçarken ileride (yumruk önde), vururken ileri itiş
  L(h.arms[1], 'x', Math.max(Math.PI * 0.97 * blend, (Math.PI / 2) * p) + 0.12 * (1 - blend));
  L(h.arms[1], 'z', 0.18 * (1 - blend) - 0.05 * blend);
  L(h.elbows[1], 'x', (0.35 * (1 - blend) * (1 - p)) + 0.02);
  // sol kol: süzülürken hafif açık, uçarken gövde boyunca geride
  L(h.arms[0], 'x', -0.25 * blend + 0.1 * (1 - blend));
  L(h.arms[0], 'z', -0.2 * (1 - blend) - 0.12 * blend);
  L(h.elbows[0], 'x', 0.3 * (1 - blend) + 0.1 * blend);
  // bacaklar: süzülürken biri hafif bükük, uçarken bitişik ve gergin
  L(h.legs[0], 'x', -0.08 * (1 - blend) + 0.05 * blend);
  L(h.legs[1], 'x', 0.18 * (1 - blend) + 0.12 * blend);
  L(h.knees[0], 'x', 0.15 * (1 - blend) + 0.05 * blend);
  L(h.knees[1], 'x', 0.45 * (1 - blend) + 0.25 * blend);
  L(h.torso, 'x', 0.05 * (1 - blend) - 0.05 * blend);
  L(h.head, 'x', -0.35 * blend);   // uçarken başı ileri bakar
  // pelerin: hızla açılır, dalga boyu ve genliği hıza bağlı
  L(h.cape, 'x', -(0.08 + blend * 0.12 + Math.min(speed, 90) * 0.001)); // sırttan geriye doğru açılır
  const pos = h.capeGeo.attributes.position, b = h.capeBase;
  const amp = 0.025 + blend * 0.07 + Math.min(speed, 90) * 0.0006, freq = 5 + speed * 0.12;
  for (let i = 0; i < pos.count; i++) {
    const x = b[i * 3], y = b[i * 3 + 1];
    const d = -y;                                  // omuzdan uzaklık
    const w = Math.sin(d * 6 - t * freq + x * 2) * amp * d * 1.6 + Math.sin(d * 11 - t * freq * 1.7) * amp * 0.35 * d;
    pos.setXYZ(i, x * (1 + d * 0.35 * (0.6 + blend)), y, w + Math.abs(x) * 0.12 * (1 - d * 0.3));
  }
  pos.needsUpdate = true;
  h.capeGeo.computeVertexNormals();
}

// =====================================================================
// Parçacıklar
// =====================================================================
const DUST = new THREE.Color(0xbdb5a6), SPARK = new THREE.Color(0xffa040), GLASSC = new THREE.Color(0xdff0ff), FIRE = new THREE.Color(0xff6a1a), SMOKE = new THREE.Color(0x3a3634);
const PMAX = 8000;
const pPos = new Float32Array(PMAX * 3).fill(-9999), pCol = new Float32Array(PMAX * 3);
const pVel = new Float32Array(PMAX * 3), pLife = new Float32Array(PMAX), pGrav = new Float32Array(PMAX);
let pNext = 0, pColorDirty = false;
const pGeo = new THREE.BufferGeometry();
pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3).setUsage(THREE.DynamicDrawUsage));
pGeo.setAttribute('color', new THREE.BufferAttribute(pCol, 3));
// yumuşak, yuvarlak parçacık (kare leke yerine)
const softDot = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.45, 'rgba(255,255,255,0.55)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
const pts = new THREE.Points(pGeo, new THREE.PointsMaterial({ size: 0.42, map: softDot, vertexColors: true, transparent: true, opacity: 0.8, depthWrite: false }));
pts.frustumCulled = false;
scene.add(pts);
function spawnParticles(at, n, color, speed, life, grav) {
  for (let i = 0; i < n; i++) {
    const k = pNext; pNext = (pNext + 1) % PMAX;
    pPos[k * 3] = at.x; pPos[k * 3 + 1] = at.y; pPos[k * 3 + 2] = at.z;
    pVel[k * 3] = rnd(speed); pVel[k * 3 + 1] = Math.random() * speed; pVel[k * 3 + 2] = rnd(speed);
    pCol[k * 3] = color.r; pCol[k * 3 + 1] = color.g; pCol[k * 3 + 2] = color.b;
    pLife[k] = life * (0.5 + Math.random() * 0.5);
    pGrav[k] = grav;
  }
  pColorDirty = true;
}
function updateParticles(dt) {
  const drag = Math.exp(-1.5 * dt);
  for (let k = 0; k < PMAX; k++) {
    if (pLife[k] <= 0) continue;
    pLife[k] -= dt;
    const i = k * 3;
    if (pLife[k] <= 0 || pPos[i + 1] < -1) { pLife[k] = 0; pPos[i + 1] = -9999; continue; }
    pVel[i + 1] -= pGrav[k] * dt;
    pVel[i] *= drag; pVel[i + 2] *= drag;
    pPos[i] += pVel[i] * dt; pPos[i + 1] += pVel[i + 1] * dt; pPos[i + 2] += pVel[i + 2] * dt;
  }
  pGeo.attributes.position.needsUpdate = true;
  if (pColorDirty) { pGeo.attributes.color.needsUpdate = true; pColorDirty = false; }
}
const rings = [];
function spawnRing(at) {
  const m = new THREE.Mesh(new THREE.RingGeometry(0.8, 1.2, 48), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false }));
  m.rotation.x = -Math.PI / 2;
  m.position.copy(at);
  scene.add(m);
  rings.push({ m, t: 0 });
}
function updateRings(dt) {
  for (let i = rings.length - 1; i >= 0; i--) {
    const r = rings[i];
    r.t += dt;
    const s = 1 + r.t * 40;
    r.m.scale.set(s, s, s);
    r.m.material.opacity = Math.max(0, 0.8 - r.t * 1.6);
    if (r.t > 0.5) { scene.remove(r.m); r.m.geometry.dispose(); r.m.material.dispose(); rings.splice(i, 1); }
  }
}
const beamMat = new THREE.MeshBasicMaterial({ color: 0xff3020, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false });
const beams = [0, 1].map(() => {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1, 8).translate(0, 0.5, 0).rotateX(Math.PI / 2), beamMat);
  m.visible = false; m.frustumCulled = false;
  scene.add(m);
  return m;
});
const heatLight = new THREE.PointLight(0xff5a20, 0, 18, 1.5);
scene.add(heatLight);

// =====================================================================
// SES EFEKTLERİ (Web Audio ile sentezlenir; dosya yok)
// =====================================================================
const Sfx = (() => {
  let ctx = null, master = null, noiseBuf = null, laserG = null, laserHiss = null, windG = null, windF = null;
  let voices = [], thanksBuf = null, roomIR = null;
  const last = {};
  const ok = (name, gap) => { const t = performance.now(); if (last[name] && t - last[name] < gap) return false; last[name] = t; return true; };
  function init() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14; comp.ratio.value = 6;
    master = ctx.createGain(); master.gain.value = 0.7;
    master.connect(comp); comp.connect(ctx.destination);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    // sürekli sesler: rüzgâr + lazer
    const wn = loopNoise();
    windF = ctx.createBiquadFilter(); windF.type = 'bandpass'; windF.frequency.value = 500; windF.Q.value = 0.7;
    windG = ctx.createGain(); windG.gain.value = 0;
    wn.connect(windF); windF.connect(windG); windG.connect(master);
    const o1 = ctx.createOscillator(); o1.type = 'sawtooth'; o1.frequency.value = 92;
    const o2 = ctx.createOscillator(); o2.type = 'square'; o2.frequency.value = 184.7;
    const lfo = ctx.createOscillator(); lfo.frequency.value = 23; const lfoG = ctx.createGain(); lfoG.gain.value = 9;
    lfo.connect(lfoG); lfoG.connect(o1.frequency); lfoG.connect(o2.frequency);
    const lf = ctx.createBiquadFilter(); lf.type = 'lowpass'; lf.frequency.value = 1400;
    laserG = ctx.createGain(); laserG.gain.value = 0;
    o1.connect(lf); o2.connect(lf); lf.connect(laserG); laserG.connect(master);
    const hn = loopNoise(); const hf = ctx.createBiquadFilter(); hf.type = 'highpass'; hf.frequency.value = 3500;
    laserHiss = ctx.createGain(); laserHiss.gain.value = 0;
    hn.connect(hf); hf.connect(laserHiss); laserHiss.connect(master);
    o1.start(); o2.start(); lfo.start();
    roomIR = makeIR(1.7, 3.2);
    master.gain.value = 0.7 * settings.volume / 100;
    loadVoices();
  }
  // Lois'in gerçek kayıtları (macOS Türkçe sesiyle üretilmiş WAV dosyaları)
  async function loadVoices() {
    const load = async (u) => ctx.decodeAudioData(await (await fetch(u)).arrayBuffer());
    for (let i = 1; i <= 8; i++) { try { voices.push(await load(`sounds/lois${i}.wav`)); } catch (err) { /* dosya yoksa sentez kullanılır */ } }
    try { thanksBuf = await load('sounds/lois_thanks.wav'); } catch (err) { /* yok */ }
  }
  // Kapalı oda yankısı (içeride, beton/cam bir odada bağırıyor)
  function makeIR(sec, decay) {
    const len = Math.floor(ctx.sampleRate * sec), b = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = b.getChannelData(ch);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay) * (i < 40 ? i / 40 : 1);
    }
    return b;
  }
  // HRTF 3D ses kaynağı (kulaklıkla önde/arkada/yukarıda ayrımı)
  function spatial(pos) {
    const pn = ctx.createPanner();
    pn.panningModel = 'HRTF';
    pn.distanceModel = 'inverse';
    pn.refDistance = 22; pn.rolloffFactor = 0.85; pn.maxDistance = 2000;
    if (pn.positionX) { pn.positionX.value = pos.x; pn.positionY.value = pos.y; pn.positionZ.value = pos.z; }
    else pn.setPosition(pos.x, pos.y, pos.z);
    pn.connect(master);
    return pn;
  }
  function loopNoise() { const s = ctx.createBufferSource(); s.buffer = noiseBuf; s.loop = true; s.start(); return s; }
  const att = (pos) => (pos ? 1 / (1 + camera.position.distanceTo(pos) / 22) : 1);
  function noise({ dur = 0.3, type = 'lowpass', freq = 1000, q = 1, gain = 0.5, pos = null, attack = 0.004, sweep = null, delay = 0 }) {
    if (!ctx) return;
    const g0 = gain * att(pos);
    if (g0 < 0.01) return;
    const t = ctx.currentTime + delay;
    const s = ctx.createBufferSource(); s.buffer = noiseBuf;
    s.playbackRate.value = 0.8 + Math.random() * 0.4;
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.setValueAtTime(freq, t); f.Q.value = q;
    if (sweep) f.frequency.exponentialRampToValueAtTime(sweep, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(g0, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(master);
    s.start(t, Math.random()); s.stop(t + dur + 0.05);
  }
  function tone({ f0 = 200, f1 = null, dur = 0.3, type = 'sine', gain = 0.4, pos = null, delay = 0, attack = 0.005 }) {
    if (!ctx) return;
    const g0 = gain * att(pos);
    if (g0 < 0.01) return;
    const t = ctx.currentTime + delay;
    const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, t);
    if (f1) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(g0, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.05);
  }
  return {
    init,
    get ready() { return !!ctx; },
    punch(pos, hit) {
      if (hit) { tone({ f0: 150, f1: 45, dur: 0.25, gain: 0.9, pos }); noise({ dur: 0.18, freq: 900, gain: 0.6, pos }); }
      else noise({ dur: 0.22, type: 'bandpass', freq: 600, sweep: 2500, q: 0.8, gain: 0.25 });
    },
    glass(pos) { if (!ok('glass', 70)) return; for (let i = 0; i < 4; i++) tone({ f0: 2500 + Math.random() * 3500, dur: 0.12 + Math.random() * 0.25, type: 'triangle', gain: 0.12, pos, delay: i * 0.03 }); noise({ dur: 0.3, type: 'highpass', freq: 4000, gain: 0.35, pos }); },
    brick(pos) { if (!ok('brick', 45)) return; noise({ dur: 0.14, type: 'bandpass', freq: 380 + Math.random() * 300, q: 1.2, gain: 0.5, pos }); },
    sizzle(pos) { if (!ok('sizzle', 60)) return; noise({ dur: 0.25, type: 'highpass', freq: 2500, gain: 0.3, pos }); },
    cut(pos) { if (!ok('cut', 80)) return; noise({ dur: 0.4, type: 'bandpass', freq: 1800, sweep: 600, q: 2, gain: 0.5, pos }); tone({ f0: 900, f1: 300, dur: 0.3, type: 'sawtooth', gain: 0.12, pos }); },
    crack(pos) { if (!ok('crack', 60)) return; noise({ dur: 0.35, freq: 1400, sweep: 200, gain: 0.8, pos }); tone({ f0: 90, f1: 40, dur: 0.3, gain: 0.5, pos }); },
    rumble(pos, s = 1) { if (!ok('rumble', 140)) return; noise({ dur: 1.4 + s * 0.6, freq: 260, gain: Math.min(1, 0.5 + s * 0.25), pos, attack: 0.05 }); tone({ f0: 55, f1: 30, dur: 1.2, gain: Math.min(0.8, 0.3 + s * 0.2), pos }); },
    boom(pos, s = 1) { noise({ dur: 1.6 * s, freq: 1800, sweep: 120, gain: 1, pos }); tone({ f0: 110, f1: 28, dur: 1.2 * s, gain: 1, pos }); noise({ dur: 2.5, freq: 300, gain: 0.5, pos, attack: 0.1, delay: 0.1 }); },
    slam() { tone({ f0: 70, f1: 22, dur: 1.1, gain: 1 }); noise({ dur: 1.0, freq: 700, sweep: 90, gain: 0.9 }); },
    laser(on, intensity = 1) {
      if (!ctx) return;
      const t = ctx.currentTime;
      laserG.gain.setTargetAtTime(on ? 0.16 : 0, t, 0.03);
      laserHiss.gain.setTargetAtTime(on ? 0.05 * intensity : 0, t, 0.03);
    },
    wind(speed) {
      if (!ctx) return;
      const k = Math.min(1, speed / 90);
      windG.gain.setTargetAtTime(0.02 + k * k * 0.45, ctx.currentTime, 0.15);
      windF.frequency.setTargetAtTime(300 + k * 1400, ctx.currentTime, 0.15);
    },
    beep(strength) { tone({ f0: 660 + strength * 500, dur: 0.09, type: 'sine', gain: 0.08 + strength * 0.12 }); },
    // Lois'in çığlığı: formant sentezli ses + telsiz gibi bozulma (boğukluk, cızırtı, kesiklik)
    call(clarity, pan, vol) {
      if (!ctx) return 0;
      const c = Math.max(0, Math.min(1, clarity));
      const t0 = ctx.currentTime + 0.03;
      const pat = CALLS[Math.floor(Math.random() * CALLS.length)];
      const dur = pat.seq.reduce((a, s2) => a + s2[1], 0);
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 320 + c * c * 6500; lp.Q.value = 0.8;
      const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 90 + (1 - c) * 520;
      const ws = ctx.createWaveShaper(); ws.curve = distCurve(1 + (1 - c) * 40); ws.oversample = '2x';
      const gate = ctx.createGain();
      const out = ctx.createGain(); out.gain.value = vol * (0.3 + 0.7 * c) * 0.9;
      const pn = ctx.createStereoPanner(); pn.pan.value = Math.max(-1, Math.min(1, pan));
      lp.connect(hp); hp.connect(ws); ws.connect(gate); gate.connect(out); out.connect(pn); pn.connect(master);
      // kaynak: titreşimli testere dalga (kadın sesi perdesi)
      const src = ctx.createOscillator(); src.type = 'sawtooth';
      const vib = ctx.createOscillator(); vib.frequency.value = 6; const vibG = ctx.createGain(); vibG.gain.value = 9;
      vib.connect(vibG); vibG.connect(src.frequency);
      const amp = ctx.createGain(); amp.gain.value = 0;
      src.connect(amp);
      const forms = [0, 1, 2].map((k) => { const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = [9, 12, 14][k]; const g = ctx.createGain(); g.gain.value = [1, 0.55, 0.3][k]; amp.connect(f); f.connect(g); g.connect(lp); return f; });
      let t = t0;
      pat.seq.forEach(([ph, d], i) => {
        const fm = FORMANT[ph];
        const prog = (t - t0) / dur;
        const pitch = pat.f0 * (1 + 0.35 * Math.sin(Math.PI * Math.min(1, prog * 1.3))) * (prog > 0.75 ? 0.85 : 1);
        src.frequency.linearRampToValueAtTime(pitch, t + Math.min(0.05, d));
        if (fm) {
          forms.forEach((f, k) => f.frequency.linearRampToValueAtTime(fm.f[k], t + Math.min(0.04, d * 0.5)));
          amp.gain.linearRampToValueAtTime(fm.a, t + 0.03);
          amp.gain.setValueAtTime(fm.a, t + d - 0.02);
        } else { // ünsüz: kısa sessizlik + gürültü patlaması
          amp.gain.linearRampToValueAtTime(0.02, t + 0.01);
          noise({ dur: d + 0.03, type: 'bandpass', freq: 3500, q: 1.5, gain: 0.12 * vol, delay: t - ctx.currentTime });
        }
        t += d;
      });
      amp.gain.linearRampToValueAtTime(0, t + 0.08);
      src.start(t0); vib.start(t0); src.stop(t + 0.15); vib.stop(t + 0.15);
      // kesiklik (kasma): ses düştükçe daha sık kopmalar
      gate.gain.setValueAtTime(1, t0);
      const drops = Math.round((1 - c) * 12);
      for (let k = 0; k < drops; k++) {
        const tt = t0 + Math.random() * dur, len = 0.03 + Math.random() * 0.12 * (1 - c);
        gate.gain.setValueAtTime(0.03, tt); gate.gain.setValueAtTime(1, tt + len);
      }
      // telsiz cızırtısı + çıtırtılar
      const sg = (1 - c) * 0.32 * Math.max(0.35, vol);
      if (sg > 0.01) {
        noise({ dur: dur + 0.5, type: 'bandpass', freq: 1800, q: 0.5, gain: sg, attack: 0.03 });
        for (let k = 0; k < Math.round((1 - c) * 14); k++) noise({ dur: 0.02, type: 'highpass', freq: 2500, gain: sg * 2.2, delay: Math.random() * (dur + 0.4) });
      }
      return dur;
    },
    // Dinleyici = kamera (her kare)
    listener(cam) {
      if (!ctx) return;
      const L = ctx.listener, p = cam.position;
      const f = _v.set(0, 0, -1).applyQuaternion(cam.quaternion);
      const fx = f.x, fy = f.y, fz = f.z;
      const u = _v.set(0, 1, 0).applyQuaternion(cam.quaternion);
      if (L.positionX) {
        L.positionX.value = p.x; L.positionY.value = p.y; L.positionZ.value = p.z;
        L.forwardX.value = fx; L.forwardY.value = fy; L.forwardZ.value = fz;
        L.upX.value = u.x; L.upY.value = u.y; L.upZ.value = u.z;
      } else { L.setPosition(p.x, p.y, p.z); L.setOrientation(fx, fy, fz, u.x, u.y, u.z); }
    },
    // Lois'in yardım çağrısı: gerçek ses kaydı -> ses netleştirme -> oda yankısı -> parazit (kalitesine göre) -> 3D konum
    voice(clarity, pos) {
      if (!ctx) return 0;
      if (!voices.length) return this.call(clarity, 0, 0.8);
      const c = Math.max(0, Math.min(1, clarity));
      const buf = voices[Math.floor(Math.random() * voices.length)];
      const rate = 1.03 + Math.random() * 0.07;               // panik: biraz hızlı ve ince
      const dur = buf.duration / rate;
      const t0 = ctx.currentTime + 0.03;
      const src = ctx.createBufferSource(); src.buffer = buf; src.playbackRate.value = rate;
      // stüdyo zinciri: gövde temizliği + varlık (presence) + kompresör
      const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 150;
      const pres = ctx.createBiquadFilter(); pres.type = 'peaking'; pres.frequency.value = 3000; pres.Q.value = 0.9; pres.gain.value = 4;
      const air = ctx.createBiquadFilter(); air.type = 'highshelf'; air.frequency.value = 7000; air.gain.value = 3;
      const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -26; comp.ratio.value = 5; comp.attack.value = 0.003; comp.release.value = 0.12;
      src.connect(hp); hp.connect(pres); pres.connect(air); air.connect(comp);
      // oda yankısı: ses kötüleştikçe daha uzak/yankılı
      const dry = ctx.createGain(); dry.gain.value = 0.85;
      const conv = ctx.createConvolver(); conv.buffer = roomIR;
      const wet = ctx.createGain(); wet.gain.value = 0.18 + (1 - c) * 0.4;
      const mix = ctx.createGain();
      comp.connect(dry); dry.connect(mix); comp.connect(conv); conv.connect(wet); wet.connect(mix);
      // parazit zinciri: boğukluk + telsiz bandı + distorsiyon + kesiklik
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 380 + c * c * 9000; lp.Q.value = 0.7;
      const band = ctx.createBiquadFilter(); band.type = 'highpass'; band.frequency.value = 120 + (1 - c) * 450;
      const ws = ctx.createWaveShaper(); ws.curve = distCurve(1 + (1 - c) * 28); ws.oversample = '4x';
      const gate = ctx.createGain();
      const out = ctx.createGain(); out.gain.value = 2.4 * (0.3 + 0.7 * c);
      const pn = spatial(pos);
      mix.connect(lp); lp.connect(band); band.connect(ws); ws.connect(gate); gate.connect(out); out.connect(pn);
      gate.gain.setValueAtTime(1, t0);
      const drops = Math.round((1 - c) * 14);
      for (let k = 0; k < drops; k++) {
        const tt = t0 + Math.random() * dur, len = 0.025 + Math.random() * 0.13 * (1 - c);
        gate.gain.setValueAtTime(0.02, tt); gate.gain.setValueAtTime(1, tt + len);
      }
      src.start(t0); src.stop(t0 + dur + 0.05);
      // cızırtı ve çıtırtı da aynı yönden gelir
      const sg = (1 - c) * 0.55;
      if (sg > 0.02) {
        const ns = ctx.createBufferSource(); ns.buffer = noiseBuf;
        const nf = ctx.createBiquadFilter(); nf.type = 'bandpass'; nf.frequency.value = 1700; nf.Q.value = 0.45;
        const ng = ctx.createGain();
        ng.gain.setValueAtTime(0.0001, t0 - 0.02); ng.gain.exponentialRampToValueAtTime(sg, t0 + 0.06);
        for (let k = 0; k < Math.round((1 - c) * 16); k++) { const tt = t0 + Math.random() * (dur + 0.3); ng.gain.setValueAtTime(sg * 3, tt); ng.gain.setValueAtTime(sg, tt + 0.012); }
        ng.gain.setValueAtTime(sg, t0 + dur + 0.25); ng.gain.exponentialRampToValueAtTime(0.0001, t0 + dur + 0.5);
        ns.connect(nf); nf.connect(ng); ng.connect(pn);
        ns.start(t0 - 0.02, Math.random()); ns.stop(t0 + dur + 0.55);
      }
      return dur;
    },
    thanks(pos) {
      if (!ctx || !thanksBuf) return;
      const src = ctx.createBufferSource(); src.buffer = thanksBuf; src.playbackRate.value = 1.02;
      const g = ctx.createGain(); g.gain.value = 1.6;
      src.connect(g); g.connect(spatial(pos)); src.start();
    },
    empty() { if (!ok('empty', 250)) return; tone({ f0: 220, f1: 140, dur: 0.12, type: 'square', gain: 0.12 }); },
    grab() { tone({ f0: 120, f1: 60, dur: 0.25, gain: 0.6 }); noise({ dur: 0.2, freq: 600, gain: 0.4 }); },
    ping() { tone({ f0: 1320, dur: 0.18, type: 'sine', gain: 0.12 }); tone({ f0: 1980, dur: 0.12, type: 'sine', gain: 0.06, delay: 0.05 }); },
    xray(on) {
      if (!ctx) return;
      if (!this._xr) {
        const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = 58;
        const o2 = ctx.createOscillator(); o2.type = 'triangle'; o2.frequency.value = 117;
        this._xr = ctx.createGain(); this._xr.gain.value = 0;
        o.connect(this._xr); o2.connect(this._xr); this._xr.connect(master); o.start(); o2.start();
      }
      this._xr.gain.setTargetAtTime(on ? 0.12 : 0, ctx.currentTime, 0.05);
    },
    // ses duvarı: keskin çatlama + derin gümbürtü + uzayan uğultu
    sonic(pos) {
      noise({ dur: 0.08, type: 'highpass', freq: 1800, gain: 1 });
      tone({ f0: 95, f1: 24, dur: 1.6, gain: 1 });
      noise({ dur: 1.4, freq: 900, sweep: 80, gain: 0.95, attack: 0.002 });
      noise({ dur: 3.2, freq: 260, gain: 0.5, attack: 0.15, delay: 0.12 });
    },
    setVolume(v) { if (master) master.gain.value = 0.7 * v / 100; },
    win() { [523, 659, 784, 1047, 1319].forEach((f, i) => tone({ f0: f, dur: 0.5, type: 'triangle', gain: 0.35, delay: i * 0.13 })); tone({ f0: 1047, dur: 1.4, type: 'triangle', gain: 0.25, delay: 0.7 }); },
    lose() { [392, 370, 349, 311].forEach((f, i) => tone({ f0: f, f1: f * 0.97, dur: 0.6, type: 'sawtooth', gain: 0.18, delay: i * 0.45 })); tone({ f0: 80, f1: 40, dur: 2.5, gain: 0.5, delay: 1.6 }); },
  };
})();

// Çığlık kalıpları (fonem, süre) ve formant frekansları
const FORMANT = {
  i: { f: [300, 2300, 3000], a: 0.9 }, a: { f: [780, 1150, 2500], a: 1 }, 'ı': { f: [380, 1500, 2500], a: 0.9 },
  u: { f: [330, 900, 2250], a: 0.8 }, e: { f: [560, 1850, 2500], a: 0.95 }, m: { f: [260, 1100, 2400], a: 0.35 },
  y: { f: [300, 2200, 3000], a: 0.5 }, r: { f: [450, 1300, 2400], a: 0.4 },
};
const CALLS = [
  { word: 'İmdat!', f0: 360, seq: [['i', 0.2], ['m', 0.08], ['d', 0.03], ['a', 0.72], ['t', 0.05]] },
  { word: 'Yardım edin!', f0: 340, seq: [['y', 0.06], ['a', 0.3], ['r', 0.05], ['d', 0.03], ['ı', 0.25], ['m', 0.06], ['e', 0.2], ['d', 0.03], ['i', 0.45]] },
  { word: 'Buradayım!', f0: 330, seq: [['b', 0.03], ['u', 0.16], ['r', 0.04], ['a', 0.18], ['d', 0.03], ['a', 0.18], ['y', 0.05], ['ı', 0.5], ['m', 0.08]] },
  { word: 'Kurtarın beni!', f0: 350, seq: [['k', 0.04], ['u', 0.14], ['r', 0.04], ['t', 0.03], ['a', 0.16], ['r', 0.04], ['ı', 0.16], ['n', 0.03], ['b', 0.03], ['e', 0.16], ['n', 0.03], ['i', 0.5]] },
];
function distCurve(k) {
  const n = 1024, c = new Float32Array(n), norm = Math.tanh(k);
  for (let i = 0; i < n; i++) { const x = (i / (n - 1)) * 2 - 1; c[i] = Math.tanh(x * k) / norm; }
  return c;
}

// Net duyulduğunda gerçek kelimeler (tarayıcının konuşma sentezi)
let trVoice = null;
function pickVoice() { const v = speechSynthesis.getVoices(); trVoice = v.find((x) => x.lang && x.lang.startsWith('tr')) || null; }
if ('speechSynthesis' in window) { pickVoice(); speechSynthesis.onvoiceschanged = pickVoice; }
function shout(text, volume) {
  if (!('speechSynthesis' in window) || volume < 0.05) return;
  const u = new SpeechSynthesisUtterance(text);
  if (trVoice) u.voice = trVoice;
  u.lang = 'tr-TR'; u.pitch = 1.5; u.rate = 1.15; u.volume = Math.min(1, volume);
  speechSynthesis.speak(u);
}

const RESCUE_NAME = 'Lois';
function makeCivilian() {
  const g = new THREE.Group();
  const skinM = new THREE.MeshPhysicalMaterial({ color: 0xe0ae8c, roughness: 0.5, sheen: 0.3, sheenColor: new THREE.Color(0xffd0b0) });
  const dressM = new THREE.MeshPhysicalMaterial({ color: 0x7a2a86, roughness: 0.55, sheen: 0.8, sheenColor: new THREE.Color(0xd08ae0) });
  const jacketM = new THREE.MeshPhysicalMaterial({ color: 0xf1ece2, roughness: 0.6, sheen: 0.4 });
  const hairM = new THREE.MeshStandardMaterial({ color: 0x4a2a18, roughness: 0.45 });
  const shoeM = new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.3 });
  const add = (geo, mat, x, y, z, parent = g, sx = 1, sy = 1, sz = 1) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.scale.set(sx, sy, sz); m.castShadow = true; parent.add(m); return m; };
  const SPH = new THREE.SphereGeometry(1, 20, 16);
  for (const sx of [-1, 1]) {
    add(sculpt(0.78, [[0, 0.06], [0.35, 0.05], [0.8, 0.035], [1, 0.03]], [[0, 0.06], [0.4, 0.052], [1, 0.032]]), skinM, sx * 0.07, 0.82, 0);
    add(new THREE.CapsuleGeometry(0.035, 0.12, 4, 8), shoeM, sx * 0.07, 0.035, -0.04).rotation.x = Math.PI / 2;
  }
  add(sculpt(0.42, [[0, 0.24], [0.6, 0.18], [1, 0.12]], [[0, 0.2], [0.6, 0.15], [1, 0.1]], { up: true }), dressM, 0, 0.55, 0).rotation.x = Math.PI; // etek
  add(sculpt(0.45, [[0, 0.12], [0.3, 0.11], [0.7, 0.15], [1, 0.08]], [[0, 0.1], [0.65, 0.11], [1, 0.06]], { up: true }), jacketM, 0, 0.92, 0);
  add(sculpt(0.38, [[0, 0.125], [0.35, 0.105], [0.7, 0.14], [1, 0.07]], [[0, 0.105], [0.6, 0.12], [1, 0.06]], { up: true }), dressM, 0, 0.95, -0.012, g, 0.9, 1, 0.9);
  add(sculpt(0.1, [[0, 0.045], [1, 0.04]], [[0, 0.04], [1, 0.038]], { up: true }), skinM, 0, 1.36, 0);
  const head = new THREE.Group(); head.position.y = 1.54; g.add(head);
  add(SPH, skinM, 0, 0, 0, head, 0.078, 0.098, 0.088);
  add(SPH, skinM, 0, -0.045, -0.02, head, 0.058, 0.045, 0.062);
  add(SPH, hairM, 0, 0.025, 0.012, head, 0.085, 0.09, 0.094);
  add(new THREE.CapsuleGeometry(0.075, 0.18, 6, 12), hairM, 0, -0.08, 0.045, head, 1.15, 1, 0.6);   // omuza dökülen saç
  for (const sx of [-1, 1]) add(SPH, shoeM, sx * 0.028, 0.008, -0.08, head, 0.008, 0.008, 0.004);
  const arms = [];
  for (const sx of [-1, 1]) {
    const sh = new THREE.Group(); sh.position.set(sx * 0.17, 1.3, 0); g.add(sh);
    add(SPH, jacketM, 0, 0, 0, sh, 0.055, 0.055, 0.055);
    add(sculpt(0.27, [[0, 0.048], [1, 0.036]], [[0, 0.045], [1, 0.034]]), jacketM, 0, 0, 0, sh);
    const el = new THREE.Group(); el.position.y = -0.27; sh.add(el);
    add(sculpt(0.24, [[0, 0.036], [1, 0.026]], [[0, 0.034], [1, 0.024]]), skinM, 0, 0, 0, el);
    add(SPH, skinM, 0, -0.26, 0, el, 0.03, 0.045, 0.02);
    arms.push({ sh, el });
  }
  return { g, head, arms };
}

const clarityLabel = (q) => (q < 0.18 ? 'neredeyse duyulmuyor, sadece cızırtı' : q < 0.4 ? 'çok parazitli' : q < 0.62 ? 'boğuk ama seçilebiliyor' : 'net');
const fmtTime = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
// =====================================================================
// AYARLAR (tarayıcıda saklanır)
// =====================================================================
const settings = Object.assign({ civilians: false, autoQuality: true, quality: 1, volume: 70, viewDist: 1 },
  (() => { try { return JSON.parse(localStorage.getItem('yikim.settings') || '{}'); } catch (err) { return {}; } })());
const saveSettings = () => localStorage.setItem('yikim.settings', JSON.stringify(settings));

// =====================================================================
// OTOMATİK KALİTE: FPS düşerse çözünürlük/gölge/parça sınırı düşer, toparlanınca yükselir
// =====================================================================
// Her seviye: çözünürlük, gölge haritası (boyut/alan/güncelleme sıklığı), serbest parça sınırı,
// detaylı bina yarıçapı, sokak eşyası mesafesi ve sis/görüş mesafesi.
const QUALITY = [
  { name: 'Yüksek', pr: Math.min(devicePixelRatio, 1.6), shadow: 4096, shR: 140, shEvery: 1, pieces: 420, buildR: 170, prop: 330, fog: [320, 1600] },
  { name: 'Orta', pr: Math.min(devicePixelRatio, 1.25), shadow: 2048, shR: 120, shEvery: 1, pieces: 300, buildR: 145, prop: 250, fog: [260, 1300] },
  { name: 'Düşük', pr: 1.0, shadow: 2048, shR: 100, shEvery: 1, pieces: 200, buildR: 120, prop: 190, fog: [210, 1050] },
  { name: 'Çok düşük', pr: 0.8, shadow: 1024, shR: 85, shEvery: 2, pieces: 120, buildR: 100, prop: 140, fog: [170, 850] },
];
const VIEW_MUL = [0.75, 1, 1.3];       // Görüş mesafesi: Kısa / Orta / Uzak
const qual = { level: -1, view: -1, ema: 16, slowT: 0, fastT: 0, cool: 0, shEvery: 1 };
function applyQuality(level) {
  level = THREE.MathUtils.clamp(level, 0, QUALITY.length - 1);
  const view = THREE.MathUtils.clamp(settings.viewDist ?? 1, 0, 2);
  if (level === qual.level && view === qual.view) return;
  const q = QUALITY[level], k = VIEW_MUL[view];
  qual.level = level; qual.view = view;
  if (renderer.getPixelRatio() !== q.pr) { renderer.setPixelRatio(q.pr); renderer.setSize(innerWidth, innerHeight); }
  if (sun.shadow.mapSize.x !== q.shadow) {
    sun.shadow.mapSize.set(q.shadow, q.shadow);
    if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; }
  }
  Object.assign(sun.shadow.camera, { left: -q.shR, right: q.shR, top: q.shR, bottom: -q.shR });
  sun.shadow.camera.updateProjectionMatrix();
  qual.shEvery = q.shEvery;
  scene.fog.near = q.fog[0] * k; scene.fog.far = q.fog[1] * k;
  camera.far = Math.max(600, q.fog[1] * k + 100); camera.updateProjectionMatrix();
  propDist = q.prop * k;
  updatePropViews(true);
  worker.postMessage({ t: 'set', maxFreePieces: q.pieces, buildR: Math.max(95, Math.round(q.buildR * k)) });
}
function updateQuality(rawMs, dt) {
  if (document.hidden) return;
  qual.ema = qual.ema * 0.93 + Math.min(rawMs, 100) * 0.07;
  qual.cool = Math.max(0, qual.cool - dt);
  if (!settings.autoQuality) { applyQuality(settings.quality); return; }
  if (qual.ema > 21) { qual.slowT += dt; qual.fastT = 0; } else if (qual.ema < 13.5) { qual.fastT += dt; qual.slowT = 0; } else { qual.slowT = 0; qual.fastT = 0; }
  if (qual.cool > 0) return;
  if (qual.slowT > 1.5 && qual.level < QUALITY.length - 1) { applyQuality(qual.level + 1); qual.cool = 3; qual.slowT = 0; }
  else if (qual.fastT > 6 && qual.level > 0) { applyQuality(qual.level - 1); qual.cool = 4; qual.fastT = 0; }
}

// =====================================================================
// UZAK BİNALAR: her bina tek kutu (tek çizim çağrısı); pencereler gölgelendiricide dünya koordinatından çizilir.
// Bina yakında detaylı inşa edilince kutusu gizlenir.
// =====================================================================
let imposters = null;
const impScale = [];
function buildImposters() {
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85 });
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP; varying vec3 vWN;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\n vWP = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz; vWN = normalize(mat3(modelMatrix * instanceMatrix) * objectNormal);');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP; varying vec3 vWN;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        if (abs(vWN.y) < 0.5) {
          float u = (abs(vWN.x) > 0.5 ? vWP.z : vWP.x) / ${S.toFixed(1)};
          float v = vWP.y / ${H.toFixed(1)};
          vec2 f = fract(vec2(u, v));
          float win = step(0.22, f.x) * step(f.x, 0.78) * step(0.28, f.y) * step(f.y, 0.82) * step(0.6, vWP.y);
          float band = step(0.9, f.y);
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 0.82, band);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.16, 0.22, 0.28), win * 0.92);
        } else diffuseColor.rgb *= 0.78;`);
  };
  imposters = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), mat, allB.length);
  allB.forEach((B, i) => {
    const b = B.spec, w = b.nx * S, d = b.nz * S, h = b.ny * H + 1.1;
    const col = b.facade === 'curtain' ? B.colors.metal.clone().lerp(B.colors.glass, 0.6) : b.facade === 'brick' ? B.colors.brick : B.colors.wall;
    impScale[i] = new THREE.Vector3(w, h, d);
    imposters.setMatrixAt(i, _m.compose(_p.set(b.x0 + w / 2, 0, b.z0 + d / 2), IDQ, impScale[i]));
    imposters.setColorAt(i, col);
  });
  allB.forEach((B, i) => { if (B.spec.lm) { buildLandmarkFar(i); if (lmFar[i]) setImposter(i, true); } });
  imposters.castShadow = imposters.receiveShadow = true;
  imposters.frustumCulled = false;
  scene.add(imposters);
}
// Simgesel yapıların uzak siluetleri (detaylı model kurulmadığında görünür)
const lmFar = {};
function buildLandmarkFar(i) {
  const b = allB[i].spec, g = new THREE.Group(), top = b.ny * H;
  const cx = b.x0 + (b.nx * S) / 2, cz = b.z0 + (b.nz * S) / 2;
  const mk = (geo, color, x, y, z, ry = 0) => { const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color, roughness: 0.8 })); m.position.set(x, y, z); m.rotation.y = ry; m.castShadow = true; g.add(m); return m; };
  if (b.lm === 'capitol') {
    mk(new THREE.CylinderGeometry(b.R, b.R, top, 16), 0x9aa6ad, cx, top / 2, cz);
    for (let j = 1; j <= b.ny; j++) mk(new THREE.CylinderGeometry(b.R + 1.4, b.R + 1.4, 0.15, 16), 0xf1efe9, cx, j * H, cz);
    mk(new THREE.CylinderGeometry(5.3, 5.3, 3.8, 12), 0xe9e6de, cx, top + 1.9, cz);
    mk(new THREE.CylinderGeometry(0.2, 0.3, 26, 6), 0x9aa1a8, cx, top + 3.8 + 13, cz);
    mk(new THREE.BoxGeometry(0.8, 0.8, 0.8), 0xff2414, cx, top + 30.6, cz);
  } else if (b.lm === 'chinese') {
    const fz = b.z0 + b.nz * S - 8;
    [[18, 12, 1.2, 4], [13, 9, 5.9, 3.5], [8, 6, 9.5, 3]].forEach(([w, d, y, h]) => mk(new THREE.ConeGeometry(Math.hypot(w, d) / 2 + 2, h, 4, 1).rotateY(Math.PI / 4).scale(w / d, 1, 1), 0x4d7a5b, cx, top + y + h / 2 - 0.5, fz));
  } else return;
  g.visible = false;
  scene.add(g);
  lmFar[i] = g;
}
function setImposter(i, visible) {
  if (lmFar[i]) { lmFar[i].visible = visible; visible = false; }
  const b = allB[i].spec;
  imposters.setMatrixAt(i, _m.compose(_p.set(b.x0 + (b.nx * S) / 2, 0, b.z0 + (b.nz * S) / 2), IDQ, visible ? impScale[i] : _s.set(0, 0, 0)));
  imposters.instanceMatrix.needsUpdate = true;
}
function updateLOD() {}

// =====================================================================
// ENERJİ / RÖNTGEN / SİVİL GÖRÜNÜMLERİ
// =====================================================================
const energyEl = document.getElementById('energy');
const xrayEl = document.getElementById('xray');
const xrayMat = new THREE.MeshBasicMaterial({ color: 0x7fe8ff, transparent: true, opacity: 0.9, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending });
let lois = null, loisGhost = null, xrayGlow = null, xrayPing = 0;
const loisCenter = () => (lois ? lois.g.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0, 0.9, 0)) : new THREE.Vector3());
function makeXrayGhost() {
  loisGhost = lois.g.clone(true);
  loisGhost.traverse((o) => { if (o.isMesh) { o.material = xrayMat; o.renderOrder = 999; o.castShadow = false; } });
  loisGhost.visible = false;
  scene.add(loisGhost);
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d');
  const gr = x.createRadialGradient(64, 64, 4, 64, 64, 64);
  gr.addColorStop(0, 'rgba(160,240,255,0.95)'); gr.addColorStop(0.35, 'rgba(90,210,255,0.45)'); gr.addColorStop(1, 'rgba(60,180,255,0)');
  x.fillStyle = gr; x.fillRect(0, 0, 128, 128);
  xrayGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthTest: false, depthWrite: false, transparent: true, blending: THREE.AdditiveBlending }));
  xrayGlow.renderOrder = 998; xrayGlow.visible = false;
  scene.add(xrayGlow);
}
// Röntgen: ~70 m içindeki TÜM insanlar (Lois, bina sakinleri, sokaktaki siviller) aynı mavi siluetle görünür
const XRAY_RANGE = 70, XRAY_CONE = THREE.MathUtils.degToRad(32);
let ghostMesh = null;
function makeGhostMesh() {
  const g = mergeGeometries([
    new THREE.CapsuleGeometry(0.17, 0.95, 4, 10).translate(0, 0.85, 0),
    new THREE.SphereGeometry(0.13, 12, 10).translate(0, 1.6, 0),
    new THREE.CapsuleGeometry(0.05, 0.55, 3, 6).translate(-0.24, 1.05, 0),
    new THREE.CapsuleGeometry(0.05, 0.55, 3, 6).translate(0.24, 1.05, 0),
  ]);
  ghostMesh = new THREE.InstancedMesh(g, xrayMat, 400);
  ghostMesh.renderOrder = 999; ghostMesh.frustumCulled = false; ghostMesh.count = 0;
  ghostMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  scene.add(ghostMesh);
}
const _gm = new THREE.Matrix4(), _gp = new THREE.Vector3(), _gq = new THREE.Quaternion(), _gs = new THREE.Vector3(1, 1, 1);
function updateXrayView(dt, on) {
  xrayEl.style.opacity = on ? 1 : 0;
  Sfx.xray(on);
  if (!ghostMesh) return;
  if (loisGhost) loisGhost.visible = false;
  if (xrayGlow) xrayGlow.visible = false;
  let n = 0;
  if (on) {
    const f = new THREE.Vector3(); camera.getWorldDirection(f);
    const consider = (p, lying) => {
      if (n >= 400) return;
      _v.copy(p).add(_gp.set(0, 0.9, 0)).sub(camera.position);
      const d = _v.length();
      if (d > XRAY_RANGE || f.angleTo(_v) > XRAY_CONE) return;
      _gq.setFromEuler(new THREE.Euler(lying ? -Math.PI / 2 : 0, 0, 0));
      ghostMesh.setMatrixAt(n++, _gm.compose(p, _gq, _gs));
    };
    if (lois && st && st.lois && !st.lois.rescued) consider(lois.g.position, !st.lois.alive);
    for (let i = 0; i < residentData.length; i++) consider(residentData[i].pos, !residentData[i].alive);
    for (const cm of civMeshes.slice(0, 1)) {
      const a = cm.instanceMatrix.array;
      for (let i = 0; i < cm.count; i++) { if (a[i * 16] === 0 && a[i * 16 + 1] === 0 && a[i * 16 + 2] === 0) continue; /* gizli (silinmiş) */ consider(_p.set(a[i * 16 + 12], a[i * 16 + 13], a[i * 16 + 14]), Math.abs(a[i * 16 + 6]) > 0.7); }
    }
    xrayMat.opacity = 0.55 + 0.3 * Math.sin(nowS() * 8);
  }
  ghostMesh.count = n;
  ghostMesh.instanceMatrix.needsUpdate = true;
}
// Bina sakinleri (katlarda duran insanlar)
const residentData = [];
let resBody = null, resHead = null;
function makeResidents(list) {
  const R2 = makeCivMeshes();
  const rg = R2.civBody[0].clone();
  rg.setAttribute('aWalk', new THREE.InstancedBufferAttribute(new Float32Array(list.length * 2), 2));
  resBody = new THREE.InstancedMesh(rg, R2.civBody[1], list.length);
  resHead = new THREE.InstancedMesh(R2.civHead[0], R2.civHead[1], list.length);
  list.forEach(([x, y, z, ry], i) => {
    residentData.push({ pos: new THREE.Vector3(x, y, z), rotY: ry, alive: true, m: new THREE.Matrix4(),
      cb: new THREE.Color().setHSL(Math.random(), 0.45, 0.45), ch: new THREE.Color(['#f1c27d', '#e0ac69', '#c68642', '#8d5524', '#ffdbac'][i % 5]) });
  });
  for (const mm of [resBody, resHead]) { mm.castShadow = true; mm.frustumCulled = false; mm.count = 0; scene.add(mm); }
  writeResidents();
}
// Sakinler yalnızca kameraya yakınken çizilir (pencereden görünecek mesafe)
const RES_DIST = 130;
let resDirty = true;
const resCam = new THREE.Vector3(1e9, 0, 0);
function writeResidents() {
  for (const r of residentData) {
    _gq.setFromEuler(new THREE.Euler(r.alive ? 0 : -Math.PI / 2, r.rotY, 0, 'YXZ'));
    r.m.compose(_gp.copy(r.pos).add(_v.set(0, r.alive ? 0 : 0.12, 0)), _gq, _gs);
  }
  resDirty = true;
}
function compactResidents() {
  if (!resBody) return;
  camera.getWorldPosition(_pc);
  if (!resDirty && _pc.distanceToSquared(resCam) < 25) return;
  resDirty = false; resCam.copy(_pc);
  let n = 0;
  for (const r of residentData) {
    const e = r.m.elements;
    if (e[0] === 0 && e[1] === 0 && e[2] === 0) continue;
    const dx = e[12] - _pc.x, dy = e[13] - _pc.y, dz = e[14] - _pc.z;
    if (dx * dx + dy * dy + dz * dz > RES_DIST * RES_DIST) continue;
    resBody.setMatrixAt(n, r.m); resHead.setMatrixAt(n, r.m);
    resBody.setColorAt(n, r.cb); resHead.setColorAt(n, r.ch);
    n++;
  }
  resBody.count = resHead.count = n;
  for (const mm of [resBody, resHead]) { mm.instanceMatrix.needsUpdate = true; mm.instanceColor.needsUpdate = true; }
}
const walkUniforms = { uTime: { value: 0 } };
function withLimb(g, limb) { const n = g.attributes.position.count; g.setAttribute('limb', new THREE.Float32BufferAttribute(new Float32Array(n).fill(limb), 1)); return g; }
function walkMaterial() {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75 });
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = walkUniforms.uTime;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float limb; attribute vec2 aWalk; uniform float uTime;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        float sw = sin(uTime * 7.5 + aWalk.x) * 0.55 * aWalk.y;
        if (limb > 0.5) {
          float a = limb < 1.5 ? sw : limb < 2.5 ? -sw : limb < 3.5 ? -sw * 0.8 : sw * 0.8;
          vec3 piv = vec3(0.0, limb < 2.5 ? 0.8 : 1.36, 0.0);
          vec3 q = transformed - piv; float c = cos(a), s = sin(a);
          transformed = piv + vec3(q.x, q.y * c - q.z * s, q.y * s + q.z * c);
        }
        transformed.y += abs(sw) * 0.05;`);
  };
  return mat;
}
function makeCivMeshes(n) {
  const shirt = new THREE.Color(1, 1, 1), pants = new THREE.Color(0.16, 0.17, 0.2), shoes = new THREE.Color(0.06, 0.06, 0.06);
  const parts = [
    withLimb(colorize(new THREE.CapsuleGeometry(0.07, 0.62, 2, 6).translate(-0.08, 0.42, 0), () => pants), 1),
    withLimb(colorize(new THREE.CapsuleGeometry(0.07, 0.62, 2, 6).translate(0.08, 0.42, 0), () => pants), 2),
    withLimb(colorize(new THREE.BoxGeometry(0.12, 0.07, 0.24).translate(-0.08, 0.04, -0.04), () => shoes), 1),
    withLimb(colorize(new THREE.BoxGeometry(0.12, 0.07, 0.24).translate(0.08, 0.04, -0.04), () => shoes), 2),
    withLimb(colorize(new THREE.CapsuleGeometry(0.16, 0.4, 3, 8).scale(1, 1, 0.7).translate(0, 1.12, 0), () => shirt), 0),
    withLimb(colorize(new THREE.CapsuleGeometry(0.05, 0.5, 2, 5).translate(-0.22, 1.1, 0), () => shirt), 3),
    withLimb(colorize(new THREE.CapsuleGeometry(0.05, 0.5, 2, 5).translate(0.22, 1.1, 0), () => shirt), 4),
  ];
  return {
    civBody: [mergeGeometries(parts), walkMaterial()],
    civHead: [new THREE.SphereGeometry(0.11, 9, 7).translate(0, 1.56, 0), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6 })],
  };
}

// =====================================================================
// SÜPER HIZ GÖRSELLERİ: ses duvarı patlaması (buhar konisi + halka + parlama) ve hız konisi
// =====================================================================
const sonicFx = [];
const flashEl = (() => { const d = document.createElement('div'); d.style.cssText = 'position:fixed;inset:0;pointer-events:none;background:radial-gradient(circle,rgba(255,255,255,.85),rgba(200,230,255,.35) 45%,rgba(255,255,255,0) 75%);opacity:0;transition:opacity .45s ease-out;z-index:5'; document.body.appendChild(d); return d; })();
const vaporMat = () => new THREE.MeshBasicMaterial({ color: 0xf4f9ff, transparent: true, opacity: 0.75, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending });
function spawnSonic(pos, dir) {
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().negate());
  // buhar konisi (kahramanın arkasına açılır)
  const cone = new THREE.Mesh(new THREE.ConeGeometry(1, 2.4, 40, 1, true).translate(0, -1.2, 0), vaporMat());
  cone.position.copy(pos); cone.quaternion.copy(q);
  // ses duvarı halkası (yön'e dik)
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1, 0.12, 8, 48), vaporMat());
  ring.position.copy(pos); ring.quaternion.copy(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir));
  scene.add(cone, ring);
  sonicFx.push({ cone, ring, t: 0, pos: pos.clone(), dir: dir.clone() });
  flashEl.style.transition = 'none'; flashEl.style.opacity = 1;
  requestAnimationFrame(() => { flashEl.style.transition = 'opacity .45s ease-out'; flashEl.style.opacity = 0; });
  spawnParticles(pos, 120, new THREE.Color(0xf2f8ff), 14, 1.2, -0.4);
}
function updateSonic(dt) {
  for (let i = sonicFx.length - 1; i >= 0; i--) {
    const s = sonicFx[i];
    s.t += dt;
    const k = s.t / 0.7;
    s.cone.scale.set(1 + k * 9, 1 + k * 5, 1 + k * 9);
    s.cone.material.opacity = Math.max(0, 0.7 * (1 - k));
    s.ring.scale.setScalar(1 + k * 22);
    s.ring.material.opacity = Math.max(0, 0.8 * (1 - k));
    if (k >= 1) { scene.remove(s.cone, s.ring); s.cone.geometry.dispose(); s.ring.geometry.dispose(); sonicFx.splice(i, 1); }
  }
  // mod sürerken kahramanın etrafında hız (Mach) konisi
  const on = !!(st && st.player.dash);
  machCone.visible = on;
  if (on) {
    const v = new THREE.Vector3().fromArray(st.player.vel).normalize();
    machCone.position.copy(pRender).addScaledVector(v, 0.6);
    machCone.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), v.clone().negate());
    machCone.material.opacity = 0.12 + 0.06 * Math.sin(nowS() * 30);
  }
}
// Uçuş izi: hızlı uçarken arkada solarak kaybolan parlak şerit (süper hızda kalın ve parlak)
const TRAIL_N = 90;
const trail = [];
const trailGeo = new THREE.BufferGeometry();
trailGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(TRAIL_N * 2 * 3), 3).setUsage(THREE.DynamicDrawUsage));
trailGeo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(TRAIL_N * 2 * 3), 3).setUsage(THREE.DynamicDrawUsage));
{
  const idx = [];
  for (let i = 0; i < TRAIL_N - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  trailGeo.setIndex(idx);
}
const trailMesh = new THREE.Mesh(trailGeo, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
trailMesh.frustumCulled = false;
scene.add(trailMesh);
let trailAcc = 0;
function updateTrail(dt, speed, dashing) {
  const now = nowS();
  trailAcc += dt;
  if (speed > 12 && trailAcc > 0.016) {
    trailAcc = 0;
    // kahramanın sırtından/ayaklarından biraz geride
    const v = new THREE.Vector3().fromArray(st.player.vel).normalize();
    trail.unshift({ p: pRender.clone().addScaledVector(v, -0.6), t: now, w: dashing ? 0.55 : 0.16 + Math.min(speed, 90) / 450, c: dashing ? 0.55 : 0.32 });
  }
  const life = dashing ? 2.2 : 1.3;
  while (trail.length > TRAIL_N || (trail.length && now - trail[trail.length - 1].t > life)) trail.pop();
  const pos = trailGeo.attributes.position.array, col = trailGeo.attributes.color.array;
  pos.fill(0); col.fill(0);
  const camDir = new THREE.Vector3(); camera.getWorldDirection(camDir);
  for (let i = 0; i < trail.length; i++) {
    const a = trail[i], b = trail[Math.min(trail.length - 1, i + 1)], prev = trail[Math.max(0, i - 1)];
    const tan = prev.p.clone().sub(b.p);
    if (tan.lengthSq() < 1e-6) tan.set(0, 1, 0);
    const side = tan.cross(camDir).normalize();
    const age = (now - a.t) / life, fade = Math.max(0, 1 - age);
    const w = a.w * (0.3 + 0.7 * fade) * (i === 0 ? 0.3 : 1);
    pos.set([a.p.x + side.x * w, a.p.y + side.y * w, a.p.z + side.z * w, a.p.x - side.x * w, a.p.y - side.y * w, a.p.z - side.z * w], i * 6);
    // kameraya çok yakın kısım solar (ekranı kaplamasın)
    const near = THREE.MathUtils.smoothstep(a.p.distanceTo(camera.position), 3, 14);
    const k = Math.pow(fade, 1.6) * a.c * near;
    col.set([0.75 * k, 0.88 * k, 1.0 * k, 0.75 * k, 0.88 * k, 1.0 * k], i * 6);
  }
  // kullanılmayan noktaları sonuncuya yapıştır (görünmez)
  if (trail.length) for (let i = trail.length; i < TRAIL_N; i++) { pos.copyWithin(i * 6, (trail.length - 1) * 6, trail.length * 6); }
  trailGeo.attributes.position.needsUpdate = trailGeo.attributes.color.needsUpdate = true;
  trailMesh.visible = trail.length > 1;
}
const machCone = new THREE.Mesh(new THREE.ConeGeometry(1.6, 4.5, 32, 1, true).translate(0, -2.25, 0), vaporMat());
machCone.visible = false;
scene.add(machCone);

function updateWalkAmp() {
  const cm = civMeshes.find((m2) => m2.geometry.attributes.aWalk);
  if (!cm) return;
  const a = cm.instanceMatrix.array, w = cm.geometry.attributes.aWalk;
  let ch = false;
  for (let i = 0; i < cm.count; i++) {
    const upright = Math.abs(a[i * 16 + 5]) > 0.7 ? 1 : 0;   // yatay (ölü/tutulan) ise yürümez
    if (w.array[i * 2 + 1] !== upright) { w.array[i * 2 + 1] = upright; ch = true; }
  }
  if (ch) w.needsUpdate = true;
}

// =====================================================================
// SİMÜLASYONDAN GELEN VERİ
// =====================================================================
const meshById = [];
const staticMeshes = {};
const meshPropObjs = [];
let st = null;               // son durum
const pending = [];
let civMeshes = [];
let simReady = false, buildMs = 0;
function makeInstanced(geo, mat, d) {
  const mesh = new THREE.InstancedMesh(geo, mat, Math.max(1, d.m.length / 16));
  mesh.instanceMatrix = new THREE.InstancedBufferAttribute(d.m, 16);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.instanceColor = new THREE.InstancedBufferAttribute(d.c, 3);
  mesh.count = d.count;
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}
// Hücre havuzu: kendi sınır küresiyle görüş/gölge alanı dışındaysa hiç çizilmez
function addStaticMesh(d) {
  const info = d.info;
  const mesh = makeInstanced(GEO[info.type], STATIC_MAT[info.type], d);
  mesh.castShadow = info.type !== 'glass';
  mesh.count = 0;                       // havuzun doluluğu kadar çizilir
  mesh.frustumCulled = true;
  mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(info.bs[0], info.bs[1], info.bs[2]), info.bs[3]);
  meshById[d.id] = mesh;
  staticMeshes[d.id] = mesh;
  scene.add(mesh);
  return mesh;
}
function removeStaticMesh(id) {
  const mesh = meshById[id];
  if (!mesh) return;
  scene.remove(mesh);
  mesh.dispose();
  meshById[id] = null;
  delete staticMeshes[id];
}
// Sokak eşyaları: simülasyondan gelen tam liste çizilmez; yalnızca görüş mesafesindekiler
// ayrı bir çizim modeline kopyalanır.
const propViews = [];
let propDist = 260;
const _pc = new THREE.Vector3(), propCam = new THREE.Vector3(1e9, 0, 0);
function makePropView(d, geo, mat) {
  const src = makeInstanced(geo, mat, d);
  src.count = d.count;
  const cap = src.instanceMatrix.count;
  const view = new THREE.InstancedMesh(geo, mat, cap);
  view.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  view.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3);
  view.castShadow = view.receiveShadow = true;
  view.frustumCulled = false;
  view.count = 0;
  scene.add(view);
  const pv = { src, view, dirty: true };
  src.userData.pv = pv;
  propViews.push(pv);
  return src;
}
function updatePropViews(force) {
  camera.getWorldPosition(_pc);
  const moved = _pc.distanceToSquared(propCam) > 36;
  if (moved) propCam.copy(_pc);
  const r2 = propDist * propDist;
  for (const pv of propViews) {
    if (!pv.dirty && !moved && !force) continue;
    pv.dirty = false;
    const sm = pv.src.instanceMatrix.array, sc = pv.src.instanceColor.array;
    const vm = pv.view.instanceMatrix.array, vc = pv.view.instanceColor.array;
    let n = 0;
    for (let i = 0, N = pv.src.count; i < N; i++) {
      const o = i * 16;
      if (sm[o] === 0 && sm[o + 1] === 0 && sm[o + 2] === 0) continue;          // gizli
      const dx = sm[o + 12] - propCam.x, dz = sm[o + 14] - propCam.z;
      if (dx * dx + dz * dz > r2) continue;
      for (let k = 0; k < 16; k++) vm[n * 16 + k] = sm[o + k];
      vc[n * 3] = sc[i * 3]; vc[n * 3 + 1] = sc[i * 3 + 1]; vc[n * 3 + 2] = sc[i * 3 + 2];
      n++;
    }
    pv.view.count = n;
    pv.view.instanceMatrix.clearUpdateRanges(); pv.view.instanceColor.clearUpdateRanges();
    pv.view.instanceMatrix.addUpdateRange(0, n * 16); pv.view.instanceColor.addUpdateRange(0, n * 3);
    pv.view.instanceMatrix.needsUpdate = pv.view.instanceColor.needsUpdate = true;
  }
}
// Tüm çizim programlarını (gölge varyantları dahil) yükleme ekranındayken derle:
// yoksa ilk enkaz/patlama/lazer/ses duvarı anında tek seferlik donma olur.
function warmUpShaders() {
  const restore = [];
  const fx = [spawnRing, (p) => spawnSonic(p, new THREE.Vector3(0, 0, -1))];
  const p0 = camera.position.clone().add(new THREE.Vector3(0, -500, 0));
  try { fx.forEach((f) => f(p0)); } catch (err) { /* yok say */ }
  scene.traverse((o) => {
    if (!o.visible) { restore.push([o, 'visible', false]); o.visible = true; }
    if (o.isInstancedMesh && o.count === 0) { restore.push([o, 'count', 0]); o.count = 1; }
  });
  const fc = [];
  scene.traverse((o) => { if (o.isMesh && o.frustumCulled) { fc.push(o); o.frustumCulled = false; } });
  renderer.shadowMap.needsUpdate = true;
  renderer.render(scene, camera);
  for (const o of fc) o.frustumCulled = true;
  for (let i = restore.length - 1; i >= 0; i--) { const [o, k, v] = restore[i]; o[k] = v; }
}
function onInit(m) {
  buildMs = m.buildMs;
  const civR = makeCivMeshes();
  for (const d of m.meshes) {
    const info = d.info;
    let mesh;
    if (info.role === 'static') { addStaticMesh(d); continue; }
    if (info.role === 'pool') {
      mesh = makeInstanced(...KIND_RENDER[info.kind], d);
      mesh.frustumCulled = false;
    } else if (info.role === 'prop') {
      d.count = m.propCounts[info.ptype];
      meshById[d.id] = makePropView(d, ...PROP_RENDER[info.ptype]);
      continue;
    } else {
      mesh = makeInstanced(...civR[info.role], d);
      mesh.count = 0; mesh.frustumCulled = false;
      if (info.role === 'civBody') {
        const w = new Float32Array(mesh.instanceMatrix.count * 2);
        for (let i = 0; i < mesh.instanceMatrix.count; i++) { w[i * 2] = Math.random() * 6.28; w[i * 2 + 1] = 1; }
        mesh.geometry = mesh.geometry.clone();
        mesh.geometry.setAttribute('aWalk', new THREE.InstancedBufferAttribute(w, 2));
      }
      civMeshes.push(mesh);
    }
    meshById[d.id] = mesh;
    scene.add(mesh);
  }
  for (const b of m.bspecs) {
    const B = { spec: b, cx: b.cx, cz: b.cz, touched: false, colors: { wall: C(b.colors.wall), brick: C(b.colors.brick), metal: C(b.colors.metal), glass: C(b.colors.glass) } };
    allB.push(B);
  }
  // reklam panoları ve tepe harfleri
  const letterMat = new THREE.MeshStandardMaterial({ color: 0xf6f4ee, roughness: 0.55 });
  for (const o of m.meshProps) {
    let obj;
    if (o.kind === 'billboard') {
      obj = new THREE.Group();
      const board = new THREE.Mesh(new THREE.BoxGeometry(8, 3.2, 0.2), [MAT.metal, MAT.metal, MAT.metal, MAT.metal, new THREE.MeshStandardMaterial({ map: adTexture(ADS[o.data.ad]), roughness: 0.6 }), MAT.metal]);
      board.position.y = 4.4; board.castShadow = true; obj.add(board);
      for (const x of [-2.5, 2.5]) { const post = new THREE.Mesh(new THREE.BoxGeometry(0.2, 3, 0.2), MAT.metal); post.position.set(x, 1.5, 0); post.castShadow = true; obj.add(post); }
    } else {
      const px = 1.7, boxes = [];
      FONT[o.data.ch].forEach((row, r) => [...row].forEach((v, c) => { if (v === '1') boxes.push(new THREE.BoxGeometry(px, px, 0.5).translate((c - 2) * px, (6 - r) * px + px / 2, 0)); }));
      boxes.push(new THREE.BoxGeometry(0.25, 7, 0.25).translate(-2.5, 3.5, -1.2), new THREE.BoxGeometry(0.25, 7, 0.25).translate(2.5, 3.5, -1.2));
      obj = new THREE.Mesh(mergeGeometries(boxes), letterMat);
      obj.castShadow = true;
    }
    obj.matrixAutoUpdate = false;
    obj.matrix.fromArray(o.m);
    scene.add(obj);
    meshPropObjs[o.id] = obj;
  }
  // Lois
  lois = makeCivilian();
  lois.g.position.fromArray(m.lois.pos);
  lois.g.rotation.y = m.lois.rotY;
  scene.add(lois.g);
  makeXrayGhost();
  makeGhostMesh();
  makeResidents(m.residents);
  buildImposters();
  for (let i = 0; i < m.bc.length; i += 2) setImposter(m.bc[i], !m.bc[i + 1]);
  buildGround();
  player.pos.fromArray(m.player.pos); pRender.copy(player.pos);
  player.yaw = m.player.yaw; player.pitch = m.player.pitch;
  camera.position.set(player.pos.x - 8, player.pos.y + 2, player.pos.z);
  if (settings.civilians) worker.postMessage({ t: 'set', civilians: true });
  applyQuality(settings.autoQuality ? 1 : settings.quality);
  wireSettings();
  warmUpShaders();
  document.getElementById('loading').remove();
  simReady = true;
}
const allB = [];
let builtCount = 0;
const V = (o) => (o && o.v3 ? new THREE.Vector3(o.x, o.y, o.z) : o);
function applyState(m) {
  for (const id of m.dm) removeStaticMesh(id);
  for (const d of m.nm) addStaticMesh(d);
  for (let i = 0; i < m.zr.length; i += 2) {
    const mesh = meshById[m.zr[i]];
    if (!mesh) continue;
    const r = m.zr[i + 1], attr = mesh.instanceMatrix;
    for (let k = 0; k < r.length; k += 2) { attr.array.fill(0, r[k] * 16, (r[k] + r[k + 1]) * 16); attr.addUpdateRange(r[k] * 16, r[k + 1] * 16); }
    attr.needsUpdate = true;
  }
  for (const u of m.upd) {
    const mesh = meshById[u.id];
    if (!mesh) continue;
    if (mesh.userData.pv) mesh.userData.pv.dirty = true;
    const attr = u.k === 'm' ? mesh.instanceMatrix : mesh.instanceColor;
    const stride = u.k === 'm' ? 16 : 3;
    attr.array.set(u.d, u.s * stride);
    attr.addUpdateRange(u.s * stride, u.d.length);
    attr.needsUpdate = true;
  }
  for (let i = 0; i < m.mp.length; i += 17) {
    const obj = meshPropObjs[m.mp[i]];
    obj.matrix.fromArray(m.mp, i + 1);
    obj.matrixWorldNeedsUpdate = true;
  }
  for (const i of m.touched) allB[i].touched = true;
  for (let i = 0; i < m.bc.length; i += 2) { setImposter(m.bc[i], !m.bc[i + 1]); builtCount += m.bc[i + 1] ? 1 : -1; }
  for (let i = 0; i < m.hw.length; i += 2) { const sm = meshById[m.hw[i]]; if (sm) sm.count = m.hw[i + 1]; }
  const P = m.parts;
  for (let i = 0; i < P.length; i += 10) spawnParticles(_v.set(P[i], P[i + 1], P[i + 2]), P[i + 3], new THREE.Color(P[i + 4], P[i + 5], P[i + 6]), P[i + 7], P[i + 8], P[i + 9]);
  for (const f of m.fx) {
    if (f[0] === 'ring') spawnRing(new THREE.Vector3(f[1], f[2], f[3]));
    else if (f[0] === 'sonic') spawnSonic(new THREE.Vector3(f[1], f[2], f[3]), new THREE.Vector3(f[4], f[5], f[6]));
    else if (f[0] === 'dashEnd') spawnParticles(new THREE.Vector3(f[1], f[2], f[3]), 40, new THREE.Color(0xeef6ff), 6, 1, -0.5);
  }
  for (const s of m.sounds) { const fn = Sfx[s[0]]; if (fn) fn.apply(Sfx, s.slice(1).map(V)); }
  shake = Math.max(shake, m.shake);
  for (const cm of civMeshes) cm.count = m.civCount;
  if (m.res) { m.res.forEach(([al, x, y, z], i) => { residentData[i].alive = !!al; residentData[i].pos.set(x, y, z); }); writeResidents(); }
  if (m.rm && m.rm.length) {
    for (let i = 0; i < m.rm.length; i += 17) residentData[m.rm[i]].m.fromArray(m.rm, i + 1);
    resDirty = true;
  }
  st = m;
}
let evalId = 0;
const evalWait = new Map();
worker.onmessage = (e) => {
  const m = e.data;
  if (m.t === 'init') onInit(m);
  else if (m.t === 'state') pending.push(m);
  else if (m.t === 'evalr') { const w = evalWait.get(m.id); evalWait.delete(m.id); if (w) w(m.err ? { error: m.err } : m.r); }
};
worker.onerror = (e) => { console.error('Simülasyon hatası:', e.message); };

// =====================================================================
// GİRDİ (simülasyona gönderilir)
// =====================================================================
const keys = new Set();
const actions = [];
let locked = false, heatMouse = false, started = false;
const player = { pos: new THREE.Vector3(), yaw: 0, pitch: 0 };
const pRender = new THREE.Vector3();
const overlay = document.getElementById('overlay');
overlay.addEventListener('click', () => {
  if (!simReady) return;
  Sfx.init();
  if (!started) { started = true; actions.push('start'); }
  renderer.domElement.requestPointerLock();
});
document.getElementById('again').addEventListener('click', () => location.reload());
function wireSettings() {
  const box = document.getElementById('settings');
  box.addEventListener('click', (e) => e.stopPropagation());
  const civ = document.getElementById('setCiv'), auto = document.getElementById('setAuto'), q = document.getElementById('setQ'), vol = document.getElementById('setVol');
  civ.checked = settings.civilians; auto.checked = settings.autoQuality; q.value = String(settings.quality); vol.value = String(settings.volume);
  q.disabled = settings.autoQuality;
  civ.addEventListener('change', () => { settings.civilians = civ.checked; saveSettings(); worker.postMessage({ t: 'set', civilians: civ.checked }); });
  auto.addEventListener('change', () => { settings.autoQuality = auto.checked; q.disabled = auto.checked; saveSettings(); if (!auto.checked) applyQuality(settings.quality); });
  q.addEventListener('change', () => { settings.quality = +q.value; saveSettings(); applyQuality(settings.quality); });
  const view = document.getElementById('setView');
  view.value = String(settings.viewDist ?? 1);
  view.addEventListener('change', () => { settings.viewDist = +view.value; saveSettings(); applyQuality(qual.level); });
  vol.addEventListener('input', () => { settings.volume = +vol.value; saveSettings(); Sfx.setVolume(settings.volume); });
}
document.addEventListener('pointerlockchange', () => {
  locked = document.pointerLockElement === renderer.domElement;
  overlay.style.display = locked ? 'none' : 'flex';
  if (!locked) { keys.clear(); heatMouse = false; }
});
addEventListener('keydown', (e) => {
  if (!locked) return;
  keys.add(e.code);
  if (e.code === 'KeyE') actions.push('slam');
  if (e.code === 'KeyG') actions.push('grab');
  if (e.code === 'KeyV') actions.push('dash');
  if (e.code === 'KeyT') cycleCam();
  if (e.code === 'KeyR') location.reload();
  if (e.code === 'Space') e.preventDefault();
});
addEventListener('keyup', (e) => keys.delete(e.code));
addEventListener('mousemove', (e) => {
  if (!locked) return;
  player.yaw -= e.movementX * 0.0022;
  player.pitch = THREE.MathUtils.clamp(player.pitch - e.movementY * 0.0022, -1.45, 1.45);
});
addEventListener('mousedown', (e) => {
  if (!locked) return;
  if (e.button === 0) actions.push('punch');
  if (e.button === 2) heatMouse = true;
});
addEventListener('mouseup', (e) => { if (e.button === 2) heatMouse = false; });
addEventListener('contextmenu', (e) => e.preventDefault());
function sendInput() {
  worker.postMessage({ t: 'in', cam: camMode, keys: [...keys], yaw: player.yaw, pitch: player.pitch, locked: locked || !!window.__forceLocked,
    heat: heatMouse || keys.has('KeyF') || !!window.__forceHeat, xray: keys.has('KeyQ') || !!window.__forceXray, act: actions.splice(0) });
}
function lookDir() {
  const cp = Math.cos(player.pitch);
  return new THREE.Vector3(-Math.sin(player.yaw) * cp, Math.sin(player.pitch), -Math.cos(player.yaw) * cp);
}

const toastEl = (() => { const d = document.createElement('div'); d.style.cssText = 'position:fixed;left:50%;top:18%;transform:translateX(-50%);padding:8px 16px;border-radius:10px;background:rgba(10,14,24,.75);color:#fff;font:600 15px system-ui;opacity:0;transition:opacity .3s;pointer-events:none;z-index:6'; document.body.appendChild(d); return d; })();
let toastT = 0;
function showToast(t) { toastEl.textContent = t; toastEl.style.opacity = 1; clearTimeout(toastT); toastT = setTimeout(() => (toastEl.style.opacity = 0), 1300); }

// =====================================================================
// OYUN SONU EKRANI
// =====================================================================
let endShown = false;
function checkEnd() {
  if (endShown || !st || !st.game.end) return;
  endShown = true;
  const E = st.game.end;
  setTimeout(() => {
    if (document.pointerLockElement) document.exitPointerLock();
    const el = document.getElementById('endscreen');
    el.querySelector('h1').textContent = E.won ? 'KAZANDIN!' : 'KAYBETTİN';
    el.querySelector('h1').style.color = E.won ? '#7be08a' : '#ff6b5a';
    el.querySelector('.why').textContent = E.won ? `${RESCUE_NAME}'i sağ salim kurtardın.` : E.reason;
    const civTxt = E.civOn ? ` · Zarar gören sivil: ${E.civDead}` : '';
    const stars = E.won ? 1 + (E.destroyed <= 20 ? 1 : 0) + (E.civDead === 0 ? 1 : 0) : 0;
    el.querySelector('.stats').textContent = `${E.won ? '★'.repeat(stars) + '☆'.repeat(3 - stars) + '  ' : ''}Süre: ${fmtTime(E.elapsed)} · Hasar verilen bina: ${E.destroyed}${civTxt}`;
    el.style.display = 'flex';
  }, E.won ? 1800 : 2200);
}

// =====================================================================
// HUD + ÇİZİM DÖNGÜSÜ
// =====================================================================
const hud = document.getElementById('hud');
let hudT = 0, frames = 0, worstFrame = 0, punchAnim = 0, shake = 0, loisAttached = false;
function updateHud(dt) {
  frames++; hudT += dt; worstFrame = Math.max(worstFrame, dt);
  if (hudT < 0.5 || !st) return;
  const fps = Math.round(frames / hudT);
  const S2 = st.stats, sp = new THREE.Vector3().fromArray(st.player.vel).length(), G = st.game;
  hud.textContent =
    `FPS ${fps}   (en yavaş kare ${Math.round(worstFrame * 1000)} ms)\n` +
    `Kamera: ${CAM_NAMES[camMode]} (T) · Fizik ${S2.phys.toFixed(1)} ms (ayrı iş parçacığında) · Çizim ${renderer.info.render.calls} çağrı · Kalite ${QUALITY[Math.max(0, qual.level)].name}${settings.autoQuality ? ' (otomatik)' : ''}\n` +
    `Hız ${Math.round(sp)}${st.player.dash ? '  💥 SÜPER HIZ MODU (V ile dur)' : sp > 35 ? '  ⚡ KOLON KIRAN HIZ' : ''}\n` +
    `Bina ${allB.length} (detaylı ${builtCount}, fiziği açık ${S2.active}) · Serbest parça ${S2.pieces} (aktif ${S2.awake}) · Çöken blok ${S2.chunks}\n` +
    `Şok dalgası ${st.player.slamCd > 0 ? st.player.slamCd.toFixed(1) + 's' : 'hazır'}${st.player.held ? ' · ELİNDE: G veya sol tık ile fırlat' : ''}${` · Zarar gören sivil: ${G.civDead}`}\n\n` +
    (G.state === 'play' ? `GÖREV: ${RESCUE_NAME}'i bul ve kurtar · Süre ${fmtTime(G.elapsed)}\n${RESCUE_NAME}'in sesi: ${clarityLabel(G.clarity)} · Yıkılan bina: ${G.destroyed} · Aradaki sağlam bina: ${G.blockers}` : '');
  frames = 0; hudT = 0; worstFrame = 0;
}
const beamVec = new THREE.Vector3();
function updateLaserView() {
  const L = st && st.laser;
  const on = !!(L && L.on);
  beams.forEach((b) => (b.visible = on));
  heatLight.intensity = 0;
  if (!on) return;
  // Işın yönü her karede güncel kamera yönünden alınır (fare hareketini anında izler);
  // simülasyondan yalnızca ışının ne kadar uzağa gittiği gelir.
  const cd = new THREE.Vector3(); camera.getWorldDirection(cd);
  const co = camera.position.clone().addScaledVector(cd, Math.max(0, pRender.clone().sub(camera.position).dot(cd)));
  const endPoint = L.dist ? co.clone().addScaledVector(cd, L.dist) : new THREE.Vector3().fromArray(L.end);
  const eye = new THREE.Vector3(); hero.head.getWorldPosition(eye);
  const d = endPoint.clone().sub(eye).normalize();
  const right = new THREE.Vector3().crossVectors(d, UP).normalize();
  beams.forEach((b, i) => {
    const e = eye.clone().addScaledVector(right, (i ? 1 : -1) * 0.08).addScaledVector(d, 0.15);
    b.position.copy(e); b.lookAt(endPoint);
    b.scale.set(1 + Math.random() * 0.6, 1 + Math.random() * 0.6, e.distanceTo(endPoint));
  });
  (L.gdist ? heatLight.position.copy(co).addScaledVector(cd, L.gdist) : heatLight.position.fromArray(L.glow)).addScaledVector(d, -0.6);
  heatLight.intensity = 30 + Math.random() * 20;
}
function updateLoisView(dt) {
  if (!lois || !st || !st.lois) return;
  const Ls = st.lois;
  if (Ls.rescued) {
    if (!loisAttached) {
      loisAttached = true;
      hero.group.attach(lois.g);
      lois.g.position.set(0.05, -0.35, -0.3);
      lois.g.rotation.set(-Math.PI / 2 + 0.3, 0, 0.2);
    }
    return;
  }
  lois.g.position.fromArray(Ls.pos);
  if (Ls.fall) { lois.g.rotation.x = Ls.rotX; return; }
  const d = lois.g.position.distanceTo(pRender);
  const wave = d < 30;
  lois.arms[1].sh.rotation.z += ((wave ? 2.6 + Math.sin(nowS() * 9) * 0.35 : 0.1) - lois.arms[1].sh.rotation.z) * Math.min(1, dt * 8);
  lois.arms[1].el.rotation.z = wave ? 0.4 : 0;
  if (wave) lois.g.rotation.y += (Math.atan2(pRender.x - lois.g.position.x, pRender.z - lois.g.position.z) + Math.PI - lois.g.rotation.y) * Math.min(1, dt * 3);
}
function updateEnergyView() {
  if (!st) return;
  energyEl.querySelector('.fill').style.width = `${st.energy.v}%`;
  energyEl.classList.toggle('low', st.energy.lock || st.energy.flash);
}
// Kamera açıları: T ile değişir (normal -> uzak -> birinci şahıs)
const CAM_MODES = ['third', 'far', 'pov'];
const CAM_NAMES = { third: 'Normal', far: 'Uzak takip', pov: 'Birinci şahıs' };
const CAM = { third: { dist: 7, up: 1.3 }, far: { dist: 22, up: 5 } };
let camMode = 'third';
function cycleCam() { camMode = CAM_MODES[(CAM_MODES.indexOf(camMode) + 1) % CAM_MODES.length]; showToast(`Kamera: ${CAM_NAMES[camMode]}`); }
function updateCameraView(dt) {
  if (window.__camOverride) { if (typeof window.__camOverride === 'function') window.__camOverride(camera, player); return; }
  const f = lookDir();
  const vel = st ? new THREE.Vector3().fromArray(st.player.vel) : new THREE.Vector3();
  hero.group.visible = camMode !== 'pov';
  if (camMode === 'pov') {
    camera.position.copy(pRender).add(new THREE.Vector3(0, 0.75, 0)).addScaledVector(f, 0.25);
    shake = Math.max(0, shake - dt * 2.5);
    const s2 = shake * shake * 0.25;
    camera.position.add(new THREE.Vector3(rnd(s2 / 2), rnd(s2 / 2), rnd(s2 / 2)));
    camera.lookAt(camera.position.clone().add(f));
    camera.fov += (80 + Math.min(vel.length() * 0.2, 22) - camera.fov) * (1 - Math.exp(-4 * dt));
    camera.updateProjectionMatrix();
    sun.position.copy(pRender).addScaledVector(SUN_DIR, 350); sun.target.position.copy(pRender);
    return;
  }
  const cm = CAM[camMode];
  const dist = cm.dist + Math.min(vel.length() * 0.05, 4);
  const k = st ? st.camK : 1;
  const off = f.clone().multiplyScalar(-dist).add(new THREE.Vector3(0, cm.up, 0)).multiplyScalar(k);
  const target = pRender.clone().add(new THREE.Vector3(0, 0.5, 0)).add(off);
  const ty = terrainH(target.x, target.z) + 0.6;
  if (target.y < ty) target.y = ty;
  camera.position.lerp(target, 1 - Math.exp(-14 * dt));
  shake = Math.max(0, shake - dt * 2.5);
  const s = shake * shake * 0.6;
  camera.position.add(new THREE.Vector3(rnd(s / 2), rnd(s / 2), rnd(s / 2)));
  camera.lookAt(pRender.clone().addScaledVector(f, 12).add(new THREE.Vector3(0, 1.2, 0)));
  camera.fov += (70 + Math.min(vel.length() * 0.18, 18) - camera.fov) * (1 - Math.exp(-4 * dt));
  camera.updateProjectionMatrix();
  sun.position.copy(pRender).addScaledVector(SUN_DIR, 350);
  sun.target.position.copy(pRender);
}
const predErr = new THREE.Vector3();
function predictPlayer() {
  if (!st || !st.tw) return null;
  const age = THREE.MathUtils.clamp((performance.timeOrigin + performance.now() - st.tw) / 1000, 0, 0.12);
  const v = st.player.vel;
  return new THREE.Vector3(st.player.pos[0] + v[0] * age, st.player.pos[1] + v[1] * age, st.player.pos[2] + v[2] * age);
}
const prof = { apply: 0, render: 0, msgs: 0, reset() { this.apply = this.render = this.msgs = 0; } };
let last = performance.now();
function frame(now) {
  const rawMs = now - last;
  const dt = Math.min(0.05, rawMs / 1000);
  last = now;
  if (simReady) {
    const tA = performance.now();
    const pOld = predictPlayer();
    for (const m of pending) applyState(m);
    prof.apply = Math.max(prof.apply, performance.now() - tA); prof.msgs = Math.max(prof.msgs, pending.length);
    pending.length = 0;
    if (st) {
      player.pos.fromArray(st.player.pos);
      punchAnim = st.player.punchAnim;
    }
    // Simülasyon iş parçacığı bir an takılsa bile kahraman ve kamera akıcı ilerler:
    // son konum + hız × geçen süre ile tahmin, yeni veri gelince fark yumuşakça kapanır.
    const pNew = predictPlayer();
    if (pOld && pNew) predErr.add(pOld).sub(pNew);
    if (predErr.lengthSq() > 400) predErr.set(0, 0, 0);
    predErr.multiplyScalar(Math.exp(-10 * dt));
    if (pNew) pRender.copy(pNew).add(predErr); else pRender.lerp(player.pos, 1 - Math.exp(-30 * dt));
    const vel = st ? new THREE.Vector3().fromArray(st.player.vel) : new THREE.Vector3();
    const speed = vel.length();
    const blend = THREE.MathUtils.clamp((speed - 4) / 18, 0, 1);
    hero.group.position.copy(pRender);
    // dönüşlerde gövde içe yatar, havada süzülürken nefes alır
    const yawRate = (player.yaw - (frame.lastYaw ?? player.yaw)) / Math.max(dt, 1e-3);
    frame.lastYaw = player.yaw;
    frame.roll = (frame.roll || 0) + (THREE.MathUtils.clamp(-yawRate * 0.22, -0.7, 0.7) * blend - (frame.roll || 0)) * (1 - Math.exp(-6 * dt));
    hero.group.rotation.set(st ? st.player.tilt : 0, player.yaw, frame.roll, 'YXZ');
    hero.torso.scale.set(1 + 0.012 * Math.sin(nowS() * 2.1) * (1 - blend), 1, 1 + 0.02 * Math.sin(nowS() * 2.1) * (1 - blend));
    poseHero(dt, speed, blend, nowS());
    updateCameraView(dt);
    updatePropViews(false);
    compactResidents();
    updateLaserView();
    updateLoisView(dt);
    updateXrayView(dt, !!(st && st.xray));
    updateEnergyView();
    checkEnd();
    updateParticles(dt);
    updateRings(dt);
    updateSonic(dt);
    walkUniforms.uTime.value = nowS();
    updateWalkAmp();
    updateTrail(dt, speed, !!(st && st.player.dash));
    Sfx.wind(st && st.player.dash ? 120 : speed);
    Sfx.listener(camera);
    updateLOD(dt);
    updateQuality(rawMs, dt);
    updateHud(dt);
    sendInput();
  }
  qual.frameN = (qual.frameN || 0) + 1;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = qual.shEvery <= 1 || qual.frameN % qual.shEvery === 0;
  const tR = performance.now();
  renderer.render(scene, camera);
  prof.render = Math.max(prof.render, performance.now() - tR);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

window.__game = {
  prof, THREE, camera, renderer, scene, worker, player, pRender, staticMeshes, allB, get builtCount() { return builtCount; }, settings, qual, applyQuality, Sfx, keys, actions,
  cycleCam, get camMode() { return camMode; }, get st() { return st; }, get lois() { return lois; }, render: () => renderer.render(scene, camera),
  // simülasyon iş parçacığında kod çalıştır (test için): __game.sim('return S.pieces.size')
  sim(src) { const id = ++evalId; return new Promise((res) => { evalWait.set(id, res); worker.postMessage({ t: 'eval', id, src }); }); },
};
