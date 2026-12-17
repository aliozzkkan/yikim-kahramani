// =====================================================================
// ANA İŞ PARÇACIĞI: çizim, kamera, animasyon, ses, arayüz, girdi
// Fizik ve oyun mantığı sim.js (Web Worker) içinde ayrı iş parçacığında çalışır.
// =====================================================================
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js';
import { Sky } from 'https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/objects/Sky.js';
import { mergeGeometries, mergeVertices } from 'https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/utils/BufferGeometryUtils.js';
import { makeTerrain, mapFromUrl, mapFile, WATER_Y } from './terrain.js?v=5';

// =====================================================================
// GÖRSEL STİL: 'toon' (stilize: üç bantlı ışık, ressamsı zemin, sıcak palet) ya da 'real' (gerçekçi PBR).
// Yalnızca çizimi etkiler; fizik ve oyun kuralları aynıdır. Ayar değişince sayfa yeniden yüklenir.
// =====================================================================
const MAP = mapFromUrl(location.href);
const defaultStyle = MAP === 'manhattan' ? 'real' : 'toon';
const VSTYLE = (() => { try { return JSON.parse(localStorage.getItem('yikim.settings') || '{}').vstyle || defaultStyle; } catch (err) { return defaultStyle; } })();
const TOON = VSTYLE === 'toon';
const outlook = MAP === 'manhattan' ? await import('./midtown.js?v=6') : null;
const midtown = TOON ? null : outlook;
const TOON_GRAD = (() => {
  const d = new Uint8Array([88, 88, 88, 255, 158, 158, 158, 255, 222, 222, 222, 255, 255, 255, 255, 255]);
  const t = new THREE.DataTexture(d, 4, 1);
  t.minFilter = t.magFilter = THREE.NearestFilter; t.generateMipmaps = false; t.needsUpdate = true;
  return t;
})();
const TOON_DROP = ['roughness', 'metalness', 'envMapIntensity', 'flatShading', 'sheen', 'sheenColor', 'sheenRoughness', 'clearcoat', 'clearcoatRoughness', 'envMap'];
function stdMat(p = {}) {
  if (!TOON) return new THREE.MeshStandardMaterial(p);
  const q = { ...p };
  for (const k of TOON_DROP) delete q[k];
  q.gradientMap = TOON_GRAD;
  return new THREE.MeshToonMaterial(q);
}
function physMat(p = {}) { return TOON ? stdMat(p) : new THREE.MeshPhysicalMaterial(p); }
// Ressamsı yüzey: dünya koordinatından değer gürültüsü (doku gerekmez) ile fırça lekeleri
const PAINT_GLSL = `
  float pHash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float pNoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(pHash(i), pHash(i + vec2(1.0, 0.0)), f.x), mix(pHash(i + vec2(0.0, 1.0)), pHash(i + vec2(1.0, 1.0)), f.x), f.y); }
  float pFbm(vec2 p){ return 0.55 * pNoise(p) + 0.3 * pNoise(p * 2.13 + 7.1) + 0.15 * pNoise(p * 4.7 + 3.3); }
  vec2 pRot(vec2 p){ return vec2(p.x * 0.8 - p.y * 0.6, p.x * 0.6 + p.y * 0.8); }`;
// kind: 'grass' çimen / 'ground' kent zemini / 'terrain' arazi (köşe renklerini boyar)
function paintSurface(mat, kind) {
  const prev = mat.onBeforeCompile;
  mat.customProgramCacheKey = () => 'paint:' + kind;
  mat.onBeforeCompile = (sh, r) => {
    if (prev) prev(sh, r);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vPW;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\n vPW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    const body = kind === 'grass' ? `
        vec2 q = pRot(vPW.xz);
        float big = pFbm(q * 0.03), mid = pFbm(q * 0.11 + 4.0), dab = pFbm(q * 0.55 + 9.0);
        vec3 c = mix(vec3(0.30, 0.47, 0.20), vec3(0.47, 0.60, 0.25), smoothstep(0.32, 0.7, big));
        c = mix(c, vec3(0.24, 0.39, 0.18), smoothstep(0.55, 0.75, mid) * 0.7);
        c = mix(c, vec3(0.62, 0.66, 0.33), smoothstep(0.68, 0.8, dab) * 0.55);       // açık renk fırça darbeleri
        c = mix(c, vec3(0.58, 0.50, 0.33), smoothstep(0.72, 0.78, pFbm(q * 0.05 + 20.0)) * 0.6);   // kuru toprak lekeleri
        diffuseColor.rgb = c * ${midtown ? 'vec3(.33,.51,.22)' : TOON ? '1.0' : '0.85'};` : kind === 'ground' ? `
        vec2 q = pRot(vPW.xz);
        float big = pFbm(q * 0.02), dab = pFbm(q * 0.4 + 5.0);
        diffuseColor.rgb *= (0.9 + 0.16 * smoothstep(0.3, 0.8, big)) * (0.95 + 0.08 * smoothstep(0.6, 0.75, dab));` : `
        vec2 q = pRot(vPW.xz);
        float big = pFbm(q * 0.012), mid = pFbm(q * 0.06 + 3.0), dab = pFbm(q * 0.3 + 11.0);
        diffuseColor.rgb *= 0.85 + 0.25 * smoothstep(0.3, 0.75, big);
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.8, 0.95, 0.7), smoothstep(0.55, 0.7, mid) * 0.5);
        diffuseColor.rgb *= 0.94 + 0.1 * smoothstep(0.62, 0.76, dab);`;
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vPW;' + PAINT_GLSL)
      .replace('#include <color_fragment>', '#include <color_fragment>' + body);
  };
  return mat;
}

// Oyun modu: gorev (tek kişilik Lois görevi), serbest (yalnızca yıkım), cok (çok oyunculu)
const MODE = (() => { const m = new URLSearchParams(location.search).get('mod'); return ['gorev', 'serbest', 'cok', 'yaris'].includes(m) ? m : 'gorev'; })();
// zorluk ve dron ayarı simülasyona adresle gider (ayarlar daha aşağıda yüklenir)
const _ls0 = (() => { try { return JSON.parse(localStorage.getItem('yikim.settings') || '{}'); } catch (err) { return {}; } })();
const DIFF = Math.max(0, Math.min(2, +(_ls0.zorluk ?? 1) || 0));
const DRONES_ON = _ls0.drones !== false;
const worker = new Worker(new URL(`./sim.js?v=133&harita=${MAP}&mod=${MODE}&z=${DIFF}&dr=${DRONES_ON ? 1 : 0}`, import.meta.url), { type: 'module' });

// =====================================================================
// Renderer / sahne / gökyüzü
// =====================================================================
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = TOON ? THREE.NeutralToneMapping : THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = TOON ? 0.92 : midtown ? .85 : 0.62;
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
// Stilize gökyüzü: ufukta sıcak krem, tepede yumuşak mavi, güneş çevresinde hale
function makeToonSky() {
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { uSun: { value: SUN_DIR.clone() }, uTop: { value: new THREE.Color(0x6f9fd8) }, uHor: { value: new THREE.Color(0xf3e3c6) }, uLow: { value: new THREE.Color(0xd9cdb5) } },
    vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position.z = gl_Position.w; }',
    fragmentShader: `uniform vec3 uSun, uTop, uHor, uLow; varying vec3 vD;
      void main(){ float h = vD.y;
        vec3 c = h > 0.0 ? mix(uHor, uTop, pow(smoothstep(0.0, 0.75, h), 0.7)) : mix(uHor, uLow, smoothstep(0.0, -0.2, h));
        float s = max(dot(normalize(vD), normalize(uSun)), 0.0);
        c += vec3(1.0, 0.86, 0.6) * (pow(s, 24.0) * 0.35 + pow(s, 900.0) * 1.2);
        // birkaç bantlı yumuşak bulut şeritleri
        float band = sin(vD.x * 9.0 + vD.z * 4.0) * 0.5 + 0.5;
        c = mix(c, vec3(1.0, 0.97, 0.92), smoothstep(0.08, 0.16, h) * smoothstep(0.3, 0.16, h) * smoothstep(0.75, 0.95, band) * 0.35);
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
      }`,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(4000, 32, 16), m);
  sky.frustumCulled = false;
  sky.renderOrder = -1;
  return sky;
}
scene.add(outlook ? outlook.afternoon(SUN_DIR,TOON) : TOON ? makeToonSky() : makeSky());
{
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  envScene.add(makeSky());
  scene.environment = pmrem.fromScene(envScene).texture;
  scene.environmentIntensity = midtown ? .115 : 0.9;
}
scene.fog = new THREE.Fog(TOON ? (MAP === 'manhattan' ? 0xe4dccd : 0xe9dcc4) : MAP === 'istanbul' ? 0xc5cfd6 : MAP === 'manhattan' ? 0xc1d0e4 : 0xd8c7ab, 260, 1500);
const FOG_COLOR = scene.fog.color.clone();

// Stilize: gölgede serin mavi, ışıkta sıcak altın
scene.add(TOON ? new THREE.HemisphereLight(0xbfd6f2, 0xb59c78, 1.9) : midtown ? new THREE.HemisphereLight(0xc1d8ff, 0xb39789, 1.77) : new THREE.HemisphereLight(0xcfe0ff, 0x8a7356, 0.9));
const sun = TOON ? new THREE.DirectionalLight(0xffd6a0, 2.6) : new THREE.DirectionalLight(0xffe2b8, 3.4);
sun.castShadow = true;
sun.shadow.mapSize.set(4096, 4096);
Object.assign(sun.shadow.camera, { left: -140, right: 140, top: 140, bottom: -140, near: 1, far: 700 });
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.04;
if (midtown) {
  sun.color.set(0xffd5a2);
  sun.intensity = 4.15;
}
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
  concrete: stdMat({ color: 0xffffff, map: TEX.concrete, roughness: 0.92 }),
  brick: stdMat({ color: 0xffffff, map: TEX.brick, roughness: 0.88 }),
  stucco: stdMat({ color: 0xffffff, map: TEX.stucco, roughness: 0.9 }),
  metal: stdMat({ color: 0xffffff, roughness: 0.35, metalness: 0.7 }),
  glass: stdMat({ color: 0xffffff, roughness: 0.05, metalness: 0.85, transparent: true, opacity: 0.82, envMapIntensity: 1.3 }),
  deco: stdMat({ color: 0xffffff, roughness: 0.7 }),
  rubble: stdMat({ color: 0xffffff, map: TEX.concrete, roughness: 1, flatShading: true }),
  steel: stdMat({ color: 0x6b4a3a, roughness: 0.55, metalness: 0.7 }),
};
const UNIT = new THREE.BoxGeometry(1, 1, 1);
const GEO = {
  col: new THREE.BoxGeometry(COLW, CLEAR, COLW),
  beam: new THREE.BoxGeometry(PW, BEAMH, BEAMW),
  slab: new THREE.BoxGeometry(S - BEAMW, SLABT, S - BEAMW),
  brick: UNIT, stucco: UNIT, metal: UNIT, glass: UNIT, deco: UNIT,
};
// Kırma çatı (birim): taban -0.5..0.5, mahya y=1'de; ölçekle bina tabanına uyar
function makeHipRoofGeo() {
  const r = 0.22, v = [];
  const tri = (a, b, c) => v.push(...a, ...b, ...c);
  const A = [-0.5, 0, 0.5], Bq = [0.5, 0, 0.5], Cq = [0.5, 0, -0.5], D = [-0.5, 0, -0.5], R1 = [r, 1, 0], R0 = [-r, 1, 0];
  tri(A, Bq, R1); tri(A, R1, R0);           // ön
  tri(Cq, D, R0); tri(Cq, R0, R1);          // arka
  tri(Bq, Cq, R1); tri(D, A, R0);           // yanlar
  tri(D, Cq, Bq); tri(D, Bq, A);            // alt (saçak altından görünür)
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  g.computeVertexNormals();
  return g;
}
// Kiremit deseni: dünya koordinatından sıra sıra oluklar (UV gerekmez, ölçekten etkilenmez)
function tileRoofMaterial() {
  const m = stdMat({ color: 0xffffff, roughness: 0.78 });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRP;')
      .replace('#include <worldpos_vertex>', `#include <worldpos_vertex>
        #ifdef USE_INSTANCING
          vRP = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;
        #else
          vRP = (modelMatrix * vec4(transformed, 1.0)).xyz;
        #endif`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vRP;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        float row = vRP.y * 2.7;
        float fr = fract(row);
        float cx = fract((vRP.x + vRP.z * 0.7) * 1.35 + floor(row) * 0.5);
        float tile = smoothstep(0.0, 0.16, fr) * (0.8 + 0.2 * smoothstep(0.0, 0.1, cx) * smoothstep(1.0, 0.88, cx));
        float vary = fract(sin(dot(floor(vec2(row, (vRP.x + vRP.z) * 1.35)), vec2(12.9898, 78.233))) * 43758.5453);
        diffuseColor.rgb *= (0.66 + 0.34 * tile) * (0.9 + 0.2 * vary);`);
  };
  return m;
}
const ROOF_GEO = makeHipRoofGeo(), ROOF_MAT = tileRoofMaterial();
GEO.roof = ROOF_GEO;
const STATIC_TYPES = ['col', 'beam', 'slab', 'colI', 'beamI', 'slabI', 'brick', 'stucco', 'metal', 'glass', 'deco', 'roof'];
// ---------------------------------------------------------------------
// Statik bina parçaları (yüz binlerce kutu) için hafif çizim:
//  * 8 köşeli kutu: normal kutu yüz başına ayrı köşe taşır (24 köşe). Düz yüzeylerde yüzey normali parça
//    gölgelendiricide türevlerden birebir aynı hesaplanabildiği için köşeler paylaşılır; köşe işleme yükü üçte bire iner.
//  * Doku koordinatı kutunun yerel konumundan üretilir (her yüz dokunun tamamını gösterir: eski görünümle aynı).
// ---------------------------------------------------------------------
function box8(w, h, d) {
  const g = new THREE.BufferGeometry(), P = [], N = [];
  for (let i = 0; i < 8; i++) {
    const v = new THREE.Vector3(i & 1 ? 0.5 : -0.5, i & 2 ? 0.5 : -0.5, i & 4 ? 0.5 : -0.5);
    P.push(v.x * w, v.y * h, v.z * d);
    v.normalize(); N.push(v.x, v.y, v.z);
  }
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(16), 2));
  g.setIndex([1, 3, 7, 1, 7, 5, 0, 4, 6, 0, 6, 2, 2, 6, 7, 2, 7, 3, 0, 1, 5, 0, 5, 4, 4, 5, 7, 4, 7, 6, 0, 2, 3, 0, 3, 1]);
  g.computeBoundingSphere(); g.computeBoundingBox();
  return g;
}
function flatStatic(base, size) {
  // Büyük yıkımlarda binlerce parça için aynı basit ışık hesabı.
  const m = midtown ? new THREE.MeshLambertMaterial({ map: base.map }) : base.clone();
  m.flatShading = true;
  if (m.map) {
    const sz = size.map((v) => v.toFixed(4)).join(', ');
    m.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vBP;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>\n vBP = position / vec3(${sz});`);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vBP;')
        .replace('#include <map_fragment>', `
          vec3 bn = abs(cross(dFdx(vBP), dFdy(vBP)));
          vec2 buv = (bn.y > bn.x && bn.y > bn.z ? vBP.xz : (bn.x > bn.z ? vBP.zy : vBP.xy)) + 0.5;
          diffuseColor *= texture2D(map, buv);`);
    };
    m.customProgramCacheKey = () => 'flat8:' + sz;
  }
  return m;
}
// ---------------------------------------------------------------------
// Çöken bloklar ekran kartında hareket eder: bloktaki parçaların matrisleri hiç değişmez. Her parça bir blok
// numarası taşır (aChunk; 0 = bağlı değil), bloğun o anki dönüşümü küçük bir dokudan okunup köşe
// gölgelendiricide parçanın matrisinin önüne çarpılır. Simülasyondan her adımda yalnızca bu tablo gelir.
// ---------------------------------------------------------------------
function makeChunkTex(rows) {
  const t = new THREE.DataTexture(new Float32Array(rows * 16), 4, rows, THREE.RGBAFormat, THREE.FloatType);
  t.minFilter = t.magFilter = THREE.NearestFilter;
  t.generateMipmaps = false;
  t.needsUpdate = true;
  return t;
}
const chunkTexU = { value: makeChunkTex(256) };
function setChunkTable(ck) {
  let tex = chunkTexU.value;
  const rows = ck.length / 16;
  if (rows > tex.image.height) { let h = tex.image.height; while (h < rows) h *= 2; tex.dispose(); tex = chunkTexU.value = makeChunkTex(h); }
  tex.image.data.set(ck);
  tex.needsUpdate = true;
}
const CHUNK_VERT = `
#ifdef USE_INSTANCING
  attribute float aChunk;
  uniform highp sampler2D uChunkTex;
  mat4 cInstM;
  mat4 chunkRestM() { return instanceMatrix; }
  mat4 chunkInstM() {
    if (aChunk < 0.5) return instanceMatrix;
    int r = int(aChunk + 0.5);
    return mat4(texelFetch(uChunkTex, ivec2(0, r), 0), texelFetch(uChunkTex, ivec2(1, r), 0),
                texelFetch(uChunkTex, ivec2(2, r), 0), texelFetch(uChunkTex, ivec2(3, r), 0)) * instanceMatrix;
  }
  #define instanceMatrix cInstM
#endif
`;
// Malzemenin köşe gölgelendiricisine blok dönüşümünü ekler (three.js'in instanceMatrix kullanan her parçası,
// araya giren tanım sayesinde blok dönüşümü uygulanmış matrisi görür).
function chunkPatch(mat) {
  const prev = mat.onBeforeCompile, baseKey = mat.customProgramCacheKey();
  mat.onBeforeCompile = (sh, r) => {
    prev.call(mat, sh, r);
    sh.uniforms.uChunkTex = chunkTexU;
    const v0 = sh.vertexShader;
    sh.vertexShader = v0.replace('#include <common>', '#include <common>' + CHUNK_VERT)
      .replace('void main() {', 'void main() {\n#ifdef USE_INSTANCING\n  cInstM = chunkInstM();\n#endif')
      // dünya koordinatından desen üreten malzemelerde (kiremit) desen düşen blokla birlikte taşınsın
      .replace('vRP = (modelMatrix * instanceMatrix *', 'vRP = (modelMatrix * chunkRestM() *');
    if (sh.vertexShader.split('cInstM = chunkInstM()').length !== 2 || !sh.vertexShader.includes('uChunkTex;')) console.warn('Blok gölgelendirici yaması uygulanamadı');
  };
  mat.customProgramCacheKey = () => baseKey + '|chunk';
  return mat;
}
// Gölge geçişi de aynı dönüşümü kullanmalı (yoksa düşen bloğun gölgesi yerinde kalır)
const CHUNK_DEPTH = chunkPatch(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }));
// Havuz başına geometri: köşe verisi ortak (aynı tamponlar), yalnızca aChunk dizisi havuza özel
function chunkGeo(base, cap) {
  const g = new THREE.BufferGeometry();
  g.index = base.index;
  for (const n in base.attributes) g.attributes[n] = base.attributes[n];
  g.boundingSphere = base.boundingSphere; g.boundingBox = base.boundingBox;
  const a = new THREE.InstancedBufferAttribute(new Float32Array(cap), 1);
  a.setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('aChunk', a);
  return g;
}
function disposeChunkGeo(g) {   // ortak tamponlara dokunmadan yalnızca havuza özel olanı bırak
  g.index = null;
  for (const n in g.attributes) if (n !== 'aChunk') delete g.attributes[n];
  g.dispose();
}
const SBOX = { col: box8(COLW, CLEAR, COLW), beam: box8(PW, BEAMH, BEAMW), slab: box8(S - BEAMW, SLABT, S - BEAMW), unit: box8(1, 1, 1) };
const STATIC_GEO = { col: SBOX.col, beam: SBOX.beam, slab: SBOX.slab, colI: SBOX.col, beamI: SBOX.beam, slabI: SBOX.slab,
  brick: SBOX.unit, stucco: SBOX.unit, metal: SBOX.unit, glass: SBOX.unit, deco: SBOX.unit, roof: ROOF_GEO };
const STATIC_MAT = { col: flatStatic(MAT.concrete, [COLW, CLEAR, COLW]), beam: flatStatic(MAT.concrete, [PW, BEAMH, BEAMW]), slab: flatStatic(MAT.concrete, [S - BEAMW, SLABT, S - BEAMW]),
  brick: flatStatic(MAT.brick, [1, 1, 1]), stucco: flatStatic(MAT.stucco, [1, 1, 1]), metal: flatStatic(MAT.metal, [1, 1, 1]), glass: flatStatic(MAT.glass, [1, 1, 1]), deco: flatStatic(MAT.deco, [1, 1, 1]), roof: tileRoofMaterial() };
if (midtown) midtown.finishPanels(STATIC_MAT);
for (const k in STATIC_MAT) chunkPatch(STATIC_MAT[k]);
STATIC_MAT.colI = STATIC_MAT.col; STATIC_MAT.beamI = STATIC_MAT.beam; STATIC_MAT.slabI = midtown ? chunkPatch(flatStatic(MAT.concrete, [S - BEAMW, SLABT, S - BEAMW])) : STATIC_MAT.slab;
const concreteColor = () => C(0xb3aea5).offsetHSL(0, 0, rnd(0.04));
const slabColor = () => C(0xc4beb2).offsetHSL(0, 0, rnd(0.03));

// Gerçek harita (OpenStreetMap) + arazi (simülasyonla aynı formül: terrain.js)
const CITY = await (await fetch(new URL('./' + mapFile(MAP), import.meta.url))).json();
const CB = CITY.bounds;
const TERR = makeTerrain(CITY);
const terrainH = TERR.terrainH;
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
// İstanbul'da palmiye yerine yapraklı ağaç (çınar / ıhlamur görünümü)
function makeTreeGeo() {
  const parts = [colorize(new THREE.CylinderGeometry(0.22, 0.36, 5.5, 8).translate(0, 2.75, 0), () => new THREE.Color(0.33, 0.27, 0.2))];
  const blobs = [[0, 7.2, 0, 2.9], [1.6, 6.3, 0.6, 2.1], [-1.4, 6.5, -0.7, 2.2], [0.3, 8.6, -0.4, 2], [-0.5, 6.1, 1.5, 1.9]];
  for (const [x, y, z, r] of blobs) {
    const g = 0.8 + Math.random() * 0.35;
    parts.push(colorize(new THREE.IcosahedronGeometry(r, 1).translate(x, y, z), (px, py) => new THREE.Color(0.2 * g, (0.33 + (py - y) * 0.03) * g, 0.13 * g)));
  }
  return mergeGeometries(parts);
}
const PROP_RENDER = {
  palm: midtown ? midtown.elm() : [MAP === 'hollywood' ? makePalmGeo() : makeTreeGeo(), stdMat({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide })],
  car: [makeCarGeo(), stdMat({ vertexColors: true, roughness: 0.3, metalness: 0.5 })],
  lamp: [makeLampGeo(), stdMat({ vertexColors: true, roughness: 0.5, metalness: 0.6 })],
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
    x.fillStyle = TOON ? '#5d5a58' : '#36383c'; x.fillRect(0, 0, w, h);
    x.fillStyle = '#e2b93b'; x.fillRect(w * 0.488, 0, w * 0.008, h); x.fillRect(w * 0.504, 0, w * 0.008, h);   // çift sarı orta çizgi
    x.fillStyle = '#e8e6dc';
    for (const u of [0.18, 0.34, 0.66, 0.82]) for (let v = 0; v < h; v += 64) x.fillRect(w * u, v, w * 0.007, 30);  // kesik şerit çizgileri
    x.fillRect(w * 0.03, 0, w * 0.008, h); x.fillRect(w * 0.962, 0, w * 0.008, h);                                   // kenar çizgileri
  }),
  minor: stripTex(256, 256, (x, w, h) => {
    x.fillStyle = TOON ? '#625f5c' : '#3b3d41'; x.fillRect(0, 0, w, h);
    x.fillStyle = '#d8b13a'; for (let v = 0; v < h; v += 64) x.fillRect(w * 0.495, v, w * 0.012, 34);
  }),
  service: stripTex(128, 128, (x, w, h) => { x.fillStyle = TOON ? '#6b6764' : '#45474b'; x.fillRect(0, 0, w, h); }),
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
  return stdMat({ map, roughness: 0.92, polygonOffset: true, polygonOffsetFactor: -order, polygonOffsetUnits: -order * 2 });
}
const sm01 = (t) => THREE.MathUtils.smoothstep(t, 0, 1);
// Harita dışındaki yamaçlar: binlerce ev (pencereli duvar + kiremit çatı) ve ağaç kümeleri.
// Fiziği yok, yalnızca görüntü; 3 çizim çağrısı.
let hillHouses = null, hillRoofs = null, hillTrees = null;
function buildHillCity() {
  const MAXH = 14000, MAXT = 9000, R = 3300;
  const walls = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), imposters.material, MAXH);
  const roofs = new THREE.InstancedMesh(ROOF_GEO, ROOF_MAT, MAXH);
  const trees = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), stdMat({ color: 0xffffff, roughness: 1, flatShading: true }), MAXT);
  const wallC = ['#e9dccb', '#d9c3a5', '#e4d2b5', '#c9ccd0', '#efe6d6', '#d6b49a', '#cfd8d0', '#e3c9b5', '#f2efe8', '#bfa58a'].map((c) => new THREE.Color(c));
  const roofC = ['#b3532f', '#a9472a', '#bd6038', '#9c4529', '#8e3f28', '#7c6f66'].map((c) => new THREE.Color(c));
  const rng2 = (() => { let a = 1234567; return () => { a = (a * 16807) % 2147483647; return a / 2147483647; }; })();
  const noiseG = (x, z) => Math.sin(x * 0.006 + 1.3) * Math.cos(z * 0.0055 + 0.4) + 0.5 * Math.sin(x * 0.017 - z * 0.013);
  let nh = 0, nt = 0;
  const q = new THREE.Quaternion(), p = new THREE.Vector3(), sc = new THREE.Vector3(), m = new THREE.Matrix4();
  for (let tries = 0; tries < 160000 && (nh < MAXH || nt < MAXT); tries++) {
    const a = rng2() * Math.PI * 2, rr = Math.sqrt(rng2()) * R;
    const x = Math.cos(a) * rr, z = Math.sin(a) * rr;
    if (x > CB.minX - 25 && x < CB.maxX + 25 && z > CB.minZ - 25 && z < CB.maxZ + 25) continue;
    const y = terrainH(x, z);
    if (y < 1.2 || TERR.waterAt(x, z) > 0.05) continue;
    const green = noiseG(x, z) > 0.55;                       // korular / parklar
    if (green || rng2() < 0.18) {
      if (nt >= MAXT) continue;
      const s2 = 2.5 + rng2() * 3.5;
      trees.setMatrixAt(nt, m.compose(p.set(x, y + s2 * 0.7, z), q.identity(), sc.set(s2, s2 * 0.85, s2)));
      trees.setColorAt(nt, new THREE.Color().setHSL(0.24 + rng2() * 0.07, 0.38, 0.17 + rng2() * 0.08));
      nt++;
      continue;
    }
    if (nh >= MAXH) continue;
    const w = 8 + rng2() * 8, d = 8 + rng2() * 6, h = 3.2 * (2 + Math.floor(rng2() * 4)), yaw = Math.round(rng2() * 4) * (Math.PI / 2) + (rng2() - 0.5) * 0.5;
    q.setFromAxisAngle(UP, yaw);
    walls.setMatrixAt(nh, m.compose(p.set(x, y - 2, z), q, sc.set(w, h + 2, d)));
    walls.setColorAt(nh, wallC[Math.floor(rng2() * wallC.length)]);
    const rh = Math.min(w, d) * 0.28;
    roofs.setMatrixAt(nh, m.compose(p.set(x, y + h, z), q, sc.set(w + 0.8, rh, d + 0.8)));
    roofs.setColorAt(nh, roofC[Math.floor(rng2() * roofC.length)].clone().offsetHSL(0, 0, (rng2() - 0.5) * 0.06));
    nh++;
  }
  walls.count = roofs.count = nh; trees.count = nt;
  for (const mm of [walls, roofs, trees]) { mm.frustumCulled = false; mm.receiveShadow = true; scene.add(mm); }
  hillHouses = walls; hillRoofs = roofs; hillTrees = trees;
}
// Kıyıya bağlı tekneler (görüntü): her ~45 m'de bir, kıyıya paralel
function buildMooredBoats() {
  const Wd = CITY.water, parts = [];
  const box = (w, h, d, x, y, z, c) => parts.push(colorize(new THREE.BoxGeometry(w, h, d).translate(x, y, z), () => new THREE.Color(c)));
  box(8, 1.4, 2.8, 0, 0, 0, 0xf4f4f0); box(8.1, 0.35, 2.85, 0, -0.45, 0, 0x2e5f8a);
  parts.push(colorize(new THREE.CylinderGeometry(1.4, 1.4, 1.4, 3).rotateY(Math.PI / 2).scale(1.3, 1, 1).translate(4.7, 0, 0), () => new THREE.Color(0xf4f4f0)));
  box(3, 1.3, 2.2, -0.8, 1.3, 0, 0xffffff); box(3.05, 0.45, 2.25, -0.8, 1.5, 0, 0x2a3640);
  const geo = mergeGeometries(parts);
  const wet = (i, j) => { if (i < 0 || j < 0 || i >= Wd.w || j >= Wd.h) return true; const r = Wd.rows[j]; for (let k = 0; k < r.length; k += 2) if (i >= r[k] && i < r[k] + r[k + 1]) return true; return false; };
  const spots = [];
  for (let j = 1; j < Wd.h - 1; j += 2) for (let i = 1; i < Wd.w - 1; i += 2) {
    if (!wet(i, j)) continue;
    let nx = 0, nz = 0;
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (!wet(i + di * 2, j + dj * 2)) { nx += di; nz += dj; }
    if (!nx && !nz) continue;
    const x = Wd.x0 + (i + 0.5) * Wd.cell - nx * 4, z = Wd.z0 + (j + 0.5) * Wd.cell - nz * 4;
    if (x < CB.minX || x > CB.maxX || z < CB.minZ || z > CB.maxZ) continue;
    if (spots.some((s) => Math.hypot(s[0] - x, s[1] - z) < 45)) continue;
    spots.push([x, z, Math.atan2(nz, nx)]);
  }
  const boats = new THREE.InstancedMesh(geo, stdMat({ vertexColors: true, roughness: 0.5 }), spots.length);
  spots.forEach(([x, z, a], k) => boats.setMatrixAt(k, _m.compose(_p.set(x, WATER_Y + 0.35, z), _q.setFromAxisAngle(UP, -a + Math.PI / 2 + (Math.random() - 0.5) * 0.3), _s.set(1, 1, 1))));
  boats.castShadow = boats.receiveShadow = true;
  scene.add(boats);
}
// Martılar: Boğaz üzerinde süzülen küçük sürüler (60 kuş, her karede yalnızca matris)
let gulls = null;
const gullData = [];
function buildGulls() {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -0.25, 0, 0, 0.35, -1.1, 0.15, 0.05, 0, 0, -0.25, 1.1, 0.15, 0.05, 0, 0, 0.35], 3));
  g.computeVertexNormals();
  gulls = new THREE.InstancedMesh(g, stdMat({ color: 0xf4f4f2, roughness: 0.7, side: THREE.DoubleSide }), 60);
  for (let i = 0; i < 60; i++) gullData.push({ c: new THREE.Vector3((Math.random() - 0.5) * 1200, 25 + Math.random() * 45, (Math.random() - 0.5) * 1200), r: 20 + Math.random() * 40, a: Math.random() * 6.28, w: (0.25 + Math.random() * 0.3) * (Math.random() < 0.5 ? -1 : 1), f: Math.random() * 6 });
  gulls.frustumCulled = false;
  scene.add(gulls);
}
function updateGulls(t) {
  if (!gulls) return;
  for (let i = 0; i < gullData.length; i++) {
    const G = gullData[i], a = G.a + t * G.w;
    const flap = Math.sin(t * 7 + G.f) * 0.5 + 0.6;
    _p.set(G.c.x + Math.cos(a) * G.r, G.c.y + Math.sin(t * 0.7 + G.f) * 2, G.c.z + Math.sin(a) * G.r);
    _q.setFromEuler(new THREE.Euler(0, -a + (G.w > 0 ? Math.PI : 0), G.w > 0 ? 0.3 : -0.3));
    gulls.setMatrixAt(i, _m.compose(_p, _q, _s.set(1.4, 1.4 * flap, 1.4)));
  }
  gulls.instanceMatrix.needsUpdate = true;
}
// Deniz: kaydırılan normal haritasıyla dalgalanan, gökyüzünü yansıtan yüzey
let seaNormal = null, seaU = null;
function buildSea() {
  const n = 256, cv = document.createElement('canvas'); cv.width = cv.height = n;
  const x = cv.getContext('2d'), img = x.createImageData(n, n);
  const hgt = (i, j) => Math.sin(i * 0.098 + Math.sin(j * 0.05) * 2) * 0.5 + Math.sin(j * 0.123 + i * 0.03) * 0.35 + Math.sin((i + j) * 0.21) * 0.15 + Math.sin(i * 0.4 - j * 0.33) * 0.08;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const dx = hgt(i + 1, j) - hgt(i - 1, j), dy = hgt(i, j + 1) - hgt(i, j - 1), k = (j * n + i) * 4;
    img.data[k] = 128 + dx * 60; img.data[k + 1] = 128 + dy * 60; img.data[k + 2] = 255; img.data[k + 3] = 255;
  }
  x.putImageData(img, 0, 0);
  seaNormal = new THREE.CanvasTexture(cv);
  seaNormal.wrapS = seaNormal.wrapT = THREE.RepeatWrapping;
  seaNormal.repeat.set(260, 260);
  const mat = stdMat({ color: TOON ? 0x2f8296 : 0x1c4654, roughness: 0.12, metalness: 0.1, normalMap: seaNormal, normalScale: new THREE.Vector2(0.55, 0.55), transparent: true, opacity: 0.92, envMapIntensity: 1.25 });
  // kıyıya uzaklık dokusu (deniz ızgarasından, 0 = kıyı, 1 = ~130 m açık)
  const Wd = CITY.water, dist = new Float32Array(Wd.w * Wd.h).fill(1e9), qd = [];
  const isW = new Uint8Array(Wd.w * Wd.h);
  Wd.rows.forEach((runs, j) => { for (let k = 0; k < runs.length; k += 2) isW.fill(1, j * Wd.w + runs[k], j * Wd.w + runs[k] + runs[k + 1]); });
  for (let k = 0; k < isW.length; k++) if (!isW[k]) { dist[k] = 0; qd.push(k); }
  for (let h = 0; h < qd.length; h++) {
    const k = qd[h], i = k % Wd.w, j = (k / Wd.w) | 0;
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const ii = i + a, jj = j + b; if (ii < 0 || jj < 0 || ii >= Wd.w || jj >= Wd.h) continue;
      const kk = jj * Wd.w + ii; if (dist[kk] > dist[k] + 1) { dist[kk] = dist[k] + 1; qd.push(kk); }
    }
  }
  const sc = document.createElement('canvas'); sc.width = Wd.w; sc.height = Wd.h;
  const sx = sc.getContext('2d'), sim = sx.createImageData(Wd.w, Wd.h);
  for (let k = 0; k < dist.length; k++) { const v = Math.min(255, (dist[k] / 16) * 255); sim.data[k * 4] = sim.data[k * 4 + 1] = sim.data[k * 4 + 2] = v; sim.data[k * 4 + 3] = 255; }
  sx.putImageData(sim, 0, 0);
  const shoreTex = new THREE.CanvasTexture(sc);
  shoreTex.flipY = false;
  shoreTex.colorSpace = THREE.NoColorSpace;
  seaU = { uT: { value: 0 }, uShore: { value: shoreTex }, uOrig: { value: new THREE.Vector2(Wd.x0, Wd.z0) }, uSize: { value: new THREE.Vector2(Wd.w * Wd.cell, Wd.h * Wd.cell) } };
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, seaU);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSP;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\n vSP = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vSP; uniform float uT; uniform sampler2D uShore; uniform vec2 uOrig; uniform vec2 uSize;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        float sd = texture2D(uShore, (vSP.xz - uOrig) / uSize).r;
        diffuseColor.rgb = mix(${TOON ? 'vec3(0.36, 0.70, 0.66)' : 'vec3(0.17, 0.42, 0.42)'}, diffuseColor.rgb, smoothstep(0.0, 0.55, sd));   // sığ su
        ${TOON ? `{ // stilize: uzakta gökyüzü rengine karışan su + dalga tepelerinde açık çizgiler
          float dd = length(vSP - cameraPosition);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.72, 0.80, 0.80), smoothstep(120.0, 1400.0, dd) * 0.6);
          float w1 = sin(vSP.x * 0.09 + vSP.z * 0.05 + uT * 0.9 + sin(vSP.z * 0.03) * 3.0);
          float w2 = sin(vSP.z * 0.11 - vSP.x * 0.04 - uT * 0.7 + sin(vSP.x * 0.025) * 2.5);
          float crest = smoothstep(0.965, 0.995, w1 * 0.6 + w2 * 0.4 + 0.22 * sin(vSP.x * 0.4 + vSP.z * 0.3));
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.85, 0.93, 0.92), crest * 0.45 * (1.0 - smoothstep(250.0, 800.0, dd)));
        }` : ''}
        float foam = (1.0 - smoothstep(0.0, 0.11, sd)) * (0.55 + 0.45 * sin(sd * 120.0 - uT * 1.7 + sin(vSP.x * 0.05) * 2.0));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.93, 0.95, 0.95), clamp(foam, 0.0, 1.0) * 0.8);`)
      .replace('vec3 mapN = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0;', `vec3 n1 = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0;
        vec3 n2 = texture2D( normalMap, vNormalMapUv * 0.31 + vec2(uT * -0.0017, uT * 0.0029) ).xyz * 2.0 - 1.0;
        vec3 n3 = texture2D( normalMap, vNormalMapUv * 2.7 + vec2(uT * 0.011, uT * 0.006) ).xyz * 2.0 - 1.0;
        vec3 mapN = normalize(vec3(n1.xy + n2.xy * 0.9 + n3.xy * 0.35, n1.z * n2.z));`);
  };
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(9000, 9000).rotateX(-Math.PI / 2), mat);
  sea.position.y = WATER_Y;
  sea.receiveShadow = true;
  sea.renderOrder = 1;
  scene.add(sea);
  // rıhtım duvarı: kıyı hücre kenarlarında 0 ile deniz arasında dikey taş duvar
  const walls = [];
  const wet = (i, j) => { if (i < 0 || j < 0 || i >= Wd.w || j >= Wd.h) return null; const r = Wd.rows[j]; for (let k = 0; k < r.length; k += 2) if (i >= r[k] && i < r[k] + r[k + 1]) return true; return false; };
  const wallH = 0 - WATER_Y + 0.6;
  for (let j = 0; j < Wd.h; j++) for (let i = 0; i < Wd.w; i++) {
    if (wet(i, j)) continue;
    const cx = Wd.x0 + (i + 0.5) * Wd.cell, cz = Wd.z0 + (j + 0.5) * Wd.cell;
    if (cx < CB.minX - 60 || cx > CB.maxX + 60 || cz < CB.minZ - 60 || cz > CB.maxZ + 60) continue;
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (wet(i + di, j + dj)) {
      const g = new THREE.BoxGeometry(di ? 0.6 : Wd.cell, wallH, dj ? 0.6 : Wd.cell);
      g.translate(cx + di * (Wd.cell / 2), -wallH / 2 + 0.02, cz + dj * (Wd.cell / 2));
      walls.push(g);
    }
  }
  if (walls.length) {
    const wm = new THREE.Mesh(mergeGeometries(walls), stdMat({ color: 0x8d877b, roughness: 0.9 }));
    wm.receiveShadow = true;
    scene.add(wm);
  }
}
let distantTraffic;
function buildGround() {
  // şehir tabanı (parsel zemini)
  const baseTex = canvasTex(256, (x, n) => { x.fillStyle = '#8f8b81'; x.fillRect(0, 0, n, n); noise(x, n, 26); }, (CB.maxX - CB.minX) / 12);
  let base;
  if (outlook) {
    // Kaynak veri kuzeye göre dikdörtgen, oyun eksenleri 29 derece döndürülmüş.
    baseTex.repeat.set(198,168);
    base = new THREE.Mesh(new THREE.PlaneGeometry(2380,2020).rotateX(-Math.PI/2).rotateY(THREE.MathUtils.degToRad(29)),
      new THREE.MeshLambertMaterial({map:baseTex}));
  } else if (CITY.water) {
    // İstanbul: kara zemini deniz maskesiyle kesilir (deniz hücreleri saydam), altında Boğaz
    const Wd = CITY.water, gw = Wd.w * Wd.cell, gh = Wd.h * Wd.cell;
    const cv = document.createElement('canvas'); cv.width = Wd.w; cv.height = Wd.h;
    const cx2 = cv.getContext('2d'); cx2.fillStyle = '#fff'; cx2.fillRect(0, 0, Wd.w, Wd.h); cx2.fillStyle = '#000';
    Wd.rows.forEach((runs, j) => { for (let k = 0; k < runs.length; k += 2) cx2.fillRect(runs[k], j, runs[k + 1], 1); });
    const mask = new THREE.CanvasTexture(cv);
    baseTex.repeat.set(gw / 12, gh / 12);
    base = new THREE.Mesh(new THREE.PlaneGeometry(gw, gh).rotateX(-Math.PI / 2), paintSurface(stdMat({ map: baseTex, alphaMap: mask, alphaTest: 0.5, roughness: 0.95 }), 'ground'));
    base.position.set(Wd.x0 + gw / 2, 0, Wd.z0 + gh / 2);
    buildSea();
  } else {
    base = new THREE.Mesh(new THREE.PlaneGeometry(CB.maxX - CB.minX + 80, CB.maxZ - CB.minZ + 80).rotateX(-Math.PI / 2), paintSurface(stdMat({ map: baseTex, roughness: 0.95 }), 'ground'));
    base.position.set((CB.minX + CB.maxX) / 2, 0, (CB.minZ + CB.maxZ) / 2);
  }
  if (outlook) outlook.shade(base.material,true);
  base.receiveShadow = true;
  scene.add(base);
  // parklar ve otoparklar
  const grassMat = paintSurface(groundMat(canvasTex(128, (x, n) => { x.fillStyle = '#5f7a3c'; x.fillRect(0, 0, n, n); noise(x, n, 40); }, 1), 1), 'grass');
  const lotMat = groundMat(canvasTex(128, (x, n) => { x.fillStyle = TOON ? '#6a6662' : '#46484c'; x.fillRect(0, 0, n, n); x.fillStyle = '#e6e4dc'; for (let i = 8; i < n; i += 22) x.fillRect(i, 0, 2, n * 0.4); noise(x, n, 14); }, 1), 1);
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
    if (midtown) midtown.shade(mesh.material);
    mesh.position.y = 0.015; mesh.receiveShadow = true;
    scene.add(mesh);
  }
  if (grassMat.map) grassMat.map.wrapS = grassMat.map.wrapT = THREE.RepeatWrapping;
  // kaldırımlar (cadde ve sokakların iki yanında)
  const walks = [];
  const streets = outlook ? CITY.roads.filter(r => !r.name?.includes('Tunnel')) : CITY.roads;
  for (const r of streets) if (r.c === 'major' || r.c === 'minor') walks.push({ pts: r.pts, w: r.w + 6.4 });
  const wm = new THREE.Mesh(ribbon(walks, 0.03, 3), groundMat(ROAD_TEX.walk, 2)); wm.receiveShadow = true; scene.add(wm);
  // yollar (türe göre doku)
  for (const c of ['service', 'minor', 'major', 'foot']) {
    const list = streets.filter((r) => r.c === c);
    const paths = midtown && c === 'foot' ? list.map(r =>
      r.w > 3 && r.pts.every(([x,z]) => x > -115 && x < 57 && z > -23 && z < 115)
        ? { ...r, w: 2.6 } : r) : list;
    const m = new THREE.Mesh(ribbon(paths, c === 'foot' ? 0.035 : 0.05, c === 'major' ? 9 : 6), groundMat(ROAD_TEX[c], c === 'foot' ? 3 : 4));
    if (midtown) midtown.shade(m.material);
    m.receiveShadow = true; scene.add(m);
  }
  if (midtown) {
    midtown.shade(wm.material);
    midtown.crossings(scene, streets);
    distantTraffic = midtown.distantCars(scene, streets);
  }
  if (outlook) {
    outlook.districts(scene);
    return;
  }
  // Hollywood Blvd: Walk of Fame yıldızları (iki kaldırımda)
  const starL = [];
  for (const P of CITY.blvd) for (const side of [-1, 1]) starL.push({ pts: P, w: 1.9, off: side * 11.4 });
  const sm2 = new THREE.Mesh(ribbon(starL, 0.06, 1.9), groundMat(ROAD_TEX.stars, 5)); sm2.receiveShadow = true; scene.add(sm2);
  // arazi (şehrin dışı: kuzeyde Hollywood tepeleri)
  const TS = CITY.water ? 7000 : HSIZE, TN = CITY.water ? 320 : 260;   // İstanbul: tepeler ufka kadar uzansın
  const geo = new THREE.PlaneGeometry(TS, TS, TN, TN).rotateX(-Math.PI / 2);
  const pos = geo.attributes.position, cols = new Float32Array(pos.count * 3);
  const dry = new THREE.Color(0.36, 0.3, 0.17), green = new THREE.Color(0.14, 0.19, 0.08), rock = new THREE.Color(0.3, 0.27, 0.22);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    const inCity = x > CB.minX - 30 && x < CB.maxX + 30 && z > CB.minZ - 30 && z < CB.maxZ + 30;
    const h = terrainH(x, z);
    pos.setY(i, inCity && h > -0.5 ? -0.08 : h);
    const n = 0.5 + 0.5 * Math.sin(x * 0.05 + z * 0.07) * Math.cos(x * 0.031 - z * 0.04);
    const c = h < -0.5 ? new THREE.Color(0.24, 0.25, 0.2) : MAP === 'manhattan' ? new THREE.Color(0.47, 0.46, 0.44).lerp(new THREE.Color(0.36, 0.42, 0.3), n * 0.3) : MAP === 'istanbul' ? green.clone().lerp(dry, n * 0.35).lerp(new THREE.Color(0.55, 0.5, 0.45), sm01(h / 60) * 0.5) : dry.clone().lerp(green, n * 0.7).lerp(rock, Math.max(0, Math.min(1, h / 90) - 0.5));
    cols[i * 3] = c.r; cols[i * 3 + 1] = c.g; cols[i * 3 + 2] = c.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  geo.computeVertexNormals();
  const terr = new THREE.Mesh(geo, paintSurface(stdMat({ vertexColors: true, roughness: 1 }), 'terrain'));
  terr.receiveShadow = true;
  scene.add(terr);
  const bushes = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), stdMat({ color: 0xffffff, roughness: 1, flatShading: true }), 5000);
  let n = 0;
  for (let i = 0; i < 16000 && n < 5000; i++) {
    const x = rnd(HSIZE / 2 - 50), z = rnd(HSIZE / 2 - 50);
    if (x > CB.minX - 40 && x < CB.maxX + 40 && z > CB.minZ - 40 && z < CB.maxZ + 40) continue;
    if (terrainH(x, z) < 0.5) continue;
    const sc = 1 + Math.random() * 2.4;
    bushes.setMatrixAt(n, _m.compose(_p.set(x, terrainH(x, z) + sc * 0.3, z), _q.setFromEuler(new THREE.Euler(0, Math.random() * 6, 0)), _s.set(sc, sc * 0.7, sc)));
    bushes.setColorAt(n, new THREE.Color().setHSL(0.2 + Math.random() * 0.08, 0.35, 0.1 + Math.random() * 0.07));
    n++;
  }
  bushes.count = n; bushes.castShadow = true;
  scene.add(bushes);
  if (CITY.water) { buildHillCity(); buildMooredBoats(); }

}

const mantle = midtown?.cloth();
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
function makeHero(colors = {}) {
  // Özgün kahraman: V-gövde, kas profilli pürüzsüz uzuvlar, eklemli iskelet, kumaş pelerin
  const group = new THREE.Group();
  const root = new THREE.Group(); root.position.y = -0.05; group.add(root);
  const suit = midtown ? stdMat({ color: colors.suit ?? 0x153645, roughness: .66, metalness: .14 }) : physMat({ color: colors.suit ?? 0x1a5062, roughness: 0.4, metalness: 0.05, sheen: 0.7, sheenColor: new THREE.Color(0x5fb3c8), sheenRoughness: 0.35, clearcoat: 0.2, clearcoatRoughness: 0.5 });
  const capeMat = midtown ? stdMat({ color: colors.cape ?? 0xad4327, map: mantle, roughness: .82, side: THREE.DoubleSide }) : physMat({ color: colors.cape ?? 0xb4361b, roughness: 0.6, sheen: 1, sheenColor: new THREE.Color(0xff9a6a), sheenRoughness: 0.45, side: THREE.DoubleSide });
  const boot = midtown ? stdMat({color:0x211f23,roughness:.52}) : physMat({ color: 0xa8301a, roughness: 0.35, clearcoat: 0.5, sheen: 0.4, sheenColor: new THREE.Color(0xff8a5a) });
  const skin = midtown ? stdMat({color:0xb97b56,roughness:.74}) : physMat({ color: 0xd59c78, roughness: 0.5, sheen: 0.3, sheenColor: new THREE.Color(0xffc9a9) });
  const gold = midtown ? stdMat({color:0xd6aa65,roughness:.34,metalness:.52}) : physMat({ color: 0xe2b43c, roughness: 0.22, metalness: 0.9, clearcoat: 0.7 });

  const add = (geo, mat, x, y, z, parent, sx = 1, sy = 1, sz = 1) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z); m.scale.set(sx, sy, sz);
    m.castShadow = true; m.receiveShadow = true;
    parent.add(m); return m;
  };
  if (midtown) {
    for (const m of [suit,boot,capeMat,skin,gold]) m.emissive.copy(m.color).multiplyScalar(.09);
    boot.color.setHex(0x29272a);
    suit.color.multiplyScalar(1.35);
  }
  const SPH = midtown ? new THREE.SphereGeometry(1, 16, 12) : new THREE.SphereGeometry(1, 28, 20);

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
  if (midtown) {
    // Dik yaka, bel ve ceket dikişleri
    add(new THREE.CylinderGeometry(.097,.113,.102,20), suit,0,.643,.006,torso,1,1,.89);
    add(new THREE.CylinderGeometry(.099,.099,.009,20), boot,0,.694,.006,torso,1,1,.89);
    add(new THREE.CylinderGeometry(.168,.18,.061,24), boot,0,.12,0,torso,1,1,.76);
    add(new THREE.BoxGeometry(.088,.058,.018),gold,0,.121,.127,torso);
    add(SPH, suit,0,.046,.005,torso,.181,.109,.119);
    for (const side of [-1,1]) {
      const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(.089*side,.14,.095), new THREE.Vector3(.087*side,.28,.084), new THREE.Vector3(.138*side,.47,.11),new THREE.Vector3(.16*side,.54,.083)]);
      add(new THREE.TubeGeometry(curve,10,.003,4),gold,0,0,0,torso);
    }
  }
  // kemer
  if (!midtown) add(sculpt(0.06, [[0, 0.168], [1, 0.163]], [[0, 0.118], [1, 0.114]], { up: true }), gold, 0, 0.1, 0, torso);
  add(new THREE.BoxGeometry(0.075, 0.055, 0.02), gold, 0, 0.13, -0.118, torso);
  let boltGeo;
  // amblem: özgün kalkan + şimşek
  {
    const sh = new THREE.Shape();
    sh.moveTo(0, 0.07); sh.lineTo(0.075, 0.042); sh.lineTo(0.058, -0.03); sh.lineTo(0, -0.08); sh.lineTo(-0.058, -0.03); sh.lineTo(-0.075, 0.042); sh.closePath();
    const em = add(new THREE.ExtrudeGeometry(sh, { depth: 0.008, bevelEnabled: true, bevelSize: 0.005, bevelThickness: 0.003, bevelSegments: 2 }), gold, 0, 0.47, -0.152, torso);
    em.rotation.set(-0.12, Math.PI, 0);
    const bolt = new THREE.Shape();
    bolt.moveTo(0.012, 0.05); bolt.lineTo(-0.028, -0.004); bolt.lineTo(0.0, -0.004); bolt.lineTo(-0.013, -0.055); bolt.lineTo(0.03, 0.008); bolt.lineTo(0.004, 0.008); bolt.closePath();
    boltGeo = new THREE.ExtrudeGeometry(bolt, { depth: 0.005, bevelEnabled: false });
    const bm = add(boltGeo, capeMat, 0, 0.47, -0.166, torso);
    bm.rotation.set(-0.12, Math.PI, 0);
  }
  // --- Boyun + kafa
  const neck = new THREE.Group(); neck.position.y = TL - 0.04; torso.add(neck);
  add(sculpt(0.13, [[0, 0.075], [0.5, 0.056], [1, 0.054]], [[0, 0.065], [1, 0.05]], { up: true }), skin, 0, 0, 0.005, neck);
  const head = new THREE.Group(); head.position.y = 0.2; neck.add(head);
  if (midtown) {
    add(midtown.portrait(),stdMat({vertexColors:true,roughness:.82}),0,0,0,head);
    for (const sx of [-1,1]) add(SPH,skin,sx*.075,-.008,.001,head,.011,.026,.014);
  } else {
    const hairM = stdMat({ color: 0x15100d, roughness: 0.4 });
    add(SPH, skin, 0, 0.005, 0.008, head, 0.085, 0.108, 0.098);          // kafatası
    add(SPH, skin, 0, -0.052, -0.02, head, 0.068, 0.052, 0.07);         // çene hattı
    add(SPH, skin, 0, -0.088, -0.045, head, 0.035, 0.022, 0.03);        // çene ucu
    for (const sx of [-1, 1]) add(SPH, skin, sx * 0.05, -0.02, -0.06, head, 0.03, 0.026, 0.03); // elmacık
    const nose = add(new THREE.ConeGeometry(0.014, 0.042, 10), skin, 0, -0.01, -0.1, head); nose.rotation.x = -Math.PI / 2 - 0.25;
    add(SPH, skin, 0, -0.058, -0.083, head, 0.022, 0.006, 0.01);        // dudak
    const white = stdMat({ color: 0xf4f4f0, roughness: 0.15 });
    const iris = stdMat({ color: 0x2a4a63, roughness: 0.1 });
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
  }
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
    if (midtown) {
      add(new THREE.CylinderGeometry(.058,.05,.152,16),gold,0,-.123,0,el);
      add(new THREE.CylinderGeometry(.06,.06,.015,16),boot,0,-.081,0,el);
      const badge = add(new THREE.CylinderGeometry(.051,.051,.01,6),gold,sx*.066,-.083,0,sh);
      badge.rotation.z = Math.PI/2;
      const mark = add(boltGeo,capeMat,sx*.072,-.083,0,sh,.67,.67,.67);
      mark.rotation.y = sx*Math.PI/2;
    }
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
    if (midtown) {
      add(new THREE.CylinderGeometry(.069,.07,.025,16),boot,0,-.186,0,kn);
      add(new THREE.CylinderGeometry(.056,.054,.036,16),boot,0,-.395,0,kn);
      const sole = add(new THREE.CapsuleGeometry(.046,.14,4,10),boot,0,-.481,-.05,kn,1.13,.94,.34);
      sole.rotation.x = Math.PI/2;
      add(SPH,suit,0,0,0,kn,.061,.063,.065);
      add(SPH,boot,0,0,-.042,kn,.055,.064,.03);
      add(new THREE.CylinderGeometry(.071,.069,.012,16),gold,0,-.20,0,kn);
    }
    legs.push(hp); knees.push(kn);
  }
  // --- Pelerin
  const capeG = new THREE.Group(); capeG.position.set(0, TL - 0.08, 0.12); torso.add(capeG);
  const capeGeo = midtown ? new THREE.PlaneGeometry(.42, 1.32, 24, 21) : new THREE.PlaneGeometry(0.62, 1.32, 12, 26);
  if (midtown) {
    capeG.position.set(0,TL-.041,.094);
    capeGeo.attributes.position.setUsage(THREE.DynamicDrawUsage);
    capeGeo.attributes.normal.setUsage(THREE.DynamicDrawUsage);
    capeGeo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0,-.7,0),2);
  }
  capeGeo.translate(0, -0.66, 0);
  const base = midtown ? null : capeGeo.attributes.position.array.slice();
  add(capeGeo, capeMat, 0, 0, 0, capeG);
  for (const sx of [-1, 1]) {
    if (midtown) {
      add(SPH,capeMat,sx*.149,-.019,-.061,capeG,.077,.032,.121);
      add(SPH,gold,sx*.153,-.025,-.174,capeG,.03,.032,.012);
    } else add(SPH, gold, sx * 0.17, 0.0, -0.03, capeG, 0.03, 0.03, 0.015);
  }
  return { group, root, torso, head, arms, elbows, legs, knees, cape: capeG, capeGeo, capeBase: base };
}

// Kahraman pozu: süzülme / uçuş / yumruk + pelerin dalgası
function poseHero(dt, speed, blend, t, h = hero, punch = punchAnim) {
  const k = 1 - Math.exp(-10 * dt);
  const L = (o, prop, v) => { o.rotation[prop] += (v - o.rotation[prop]) * k; };
  const bob = Math.sin(t * 2.1) * 0.05 * (1 - blend);
  h.root.position.y = -0.05 + bob;
  const p = Math.sin(punch * Math.PI);
  // sağ kol: uçarken ileride (yumruk önde), vururken ileri itiş
  L(h.arms[1], 'x', Math.max(Math.PI * 0.97 * blend, (Math.PI / 2) * p) + 0.12 * (1 - blend));
  L(h.arms[1], 'z', 0.18 * (1 - blend) - 0.05 * blend);
  L(h.elbows[1], 'x', (0.35 * (1 - blend) * (1 - p)) + 0.02);
  // sol kol: süzülürken hafif açık, uçarken gövde boyunca geride
  L(h.arms[0], 'x', -0.25 * blend + 0.1 * (1 - blend));
  L(h.arms[0], 'z', -0.2 * (1 - blend) - 0.12 * blend);
  L(h.elbows[0], 'x', 0.3 * (1 - blend) + 0.1 * blend);
  // bacaklar: süzülürken biri hafif bükük, uçarken bitişik ve gergin
  if (midtown) {
    const hover = 1 - blend, breath = Math.sin(t*1.65);
    L(h.legs[0], 'x', (.28 + breath*.055)*hover + .04*blend);
    L(h.legs[1], 'x', -.09*hover);
    L(h.knees[0], 'x', -(.46 + breath*.08)*hover - .12*blend);
    L(h.knees[1], 'x', -.14*hover - .04*blend);
    L(h.torso, 'x', -.075*hover);
    L(h.torso, 'y', -.12*hover - .18*blend);
    L(h.head, 'x', .085*hover + .94*blend);
    L(h.head, 'y', (-.24+.16*Math.sin(t*.74))*hover + .18*blend);
    midtown.animateCape(h,dt,speed,blend);
    return;
  }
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
// Büyük toz bulutları: çöken blokların dibinden yükselen, genişleyip dağılan yumuşak kümeler
const dustTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
  for (let i = 0; i < 26; i++) { const px = 64 + rnd(34), py = 64 + rnd(34), r = 16 + Math.random() * 26; const g = x.createRadialGradient(px, py, 0, px, py, r); g.addColorStop(0, 'rgba(255,255,255,.34)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); }
  return new THREE.CanvasTexture(c); })();
const dusts = [];
for (let i = 0; i < 160; i++) { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: dustTex, color: 0xcfc6b4, transparent: true, opacity: 0, depthWrite: false, fog: true })); sp.visible = false; sp.renderOrder = 5; scene.add(sp); dusts.push({ sp, life: 0, max: 1, s0: 1, s1: 1, vx: 0, vy: 0, vz: 0 }); }
let dustNext = 0;
function spawnDust(x, y, z, size) {
  for (let i = 0; i < 3; i++) {
    const d = dusts[dustNext]; dustNext = (dustNext + 1) % dusts.length;
    d.sp.position.set(x + rnd(size * 0.4), Math.max(y, TERR.terrainH(x, z)) + size * 0.25 + Math.random() * size * 0.3, z + rnd(size * 0.4));
    d.max = d.life = 3.2 + Math.random() * 2.2; d.s0 = size * (0.7 + Math.random() * 0.4); d.s1 = size * (2.2 + Math.random());
    d.vx = rnd(size * 0.12); d.vz = rnd(size * 0.12); d.vy = 1 + Math.random() * 2.5;
    d.sp.material.rotation = Math.random() * 6.28; d.sp.visible = true;
  }
}
function updateDust(dt) {
  for (const d of dusts) {
    if (d.life <= 0) continue;
    d.life -= dt;
    if (d.life <= 0) { d.sp.visible = false; continue; }
    const k = 1 - d.life / d.max, sc = d.s0 + (d.s1 - d.s0) * (1 - (1 - k) * (1 - k));
    d.sp.scale.set(sc, sc, 1);
    d.sp.position.x += d.vx * dt; d.sp.position.y += d.vy * dt * (1 - k); d.sp.position.z += d.vz * dt;
    d.sp.material.opacity = 0.62 * Math.min(1, k * 8) * (1 - k);
  }
}
// Düşman dronları (konumları simülasyondan gelir) ve enerji emen ışınları
const droneObjs = [];
function makeDrone() {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.85, 14, 10), stdMat({ color: 0x23272f, roughness: 0.45, metalness: 0.6 }));
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.35, 0.12, 6, 20), stdMat({ color: 0x4a5261, roughness: 0.4, metalness: 0.7 }));
  ring.rotation.x = Math.PI / 2;
  const eye = new THREE.Mesh(new THREE.SphereGeometry(0.34, 10, 8), new THREE.MeshBasicMaterial({ color: 0xff2a1a }));
  eye.position.z = 0.68;
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: softDot, color: 0xff3a22, transparent: true, opacity: 0.7, depthWrite: false, blending: THREE.AdditiveBlending }));
  glow.scale.setScalar(3.2);
  g.add(body, ring, eye, glow); body.castShadow = true;
  g.userData.ring = ring; g.visible = false; scene.add(g);
  return g;
}
function updateDrones(dr, dt) {
  if (!dr) return;
  const n = dr.length / 4;
  while (droneObjs.length < n) droneObjs.push(makeDrone());
  for (let i = 0; i < n; i++) {
    const g = droneObjs[i], alive = dr[i * 4 + 3] > 0;
    if (!alive) { g.visible = false; continue; }
    _v.set(dr[i * 4], dr[i * 4 + 1], dr[i * 4 + 2]);
    if (!g.visible || g.position.distanceToSquared(_v) > 900) g.position.copy(_v); else g.position.lerp(_v, 1 - Math.exp(-14 * dt));
    g.visible = true;
    g.lookAt(pRender);
    g.userData.ring.rotation.z += dt * 6;
  }
}
const bolts = [];
for (let i = 0; i < 8; i++) { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 1, 5, 1, true), new THREE.MeshBasicMaterial({ color: 0xff4a2a, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false })); m.visible = false; m.frustumCulled = false; scene.add(m); bolts.push({ m, t: 0 }); }
let boltNext = 0;
function spawnBolt(a, b) {
  const o = bolts[boltNext]; boltNext = (boltNext + 1) % bolts.length;
  const d = b.clone().sub(a), len = d.length();
  o.m.position.copy(a).addScaledVector(d, 0.5);
  o.m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.divideScalar(len || 1));
  o.m.scale.set(1, len, 1); o.m.visible = true; o.t = 0.16;
  Sfx.zap(a);
}
function updateBolts(dt) { for (const o of bolts) if (o.t > 0 && (o.t -= dt) <= 0) o.m.visible = false; else if (o.t > 0) o.m.material.opacity = o.t / 0.16; }
// Yere çakılma patlaması: yarıçapla birlikte büyüyen şok halkası, ateş kubbesi, toz duvarı ve (büyüklerde) mantar bulutu
const pounds = [];
function spawnPound(x, y, z, R) {
  const c = new THREE.Vector3(x, Math.max(y, TERR.terrainH(x, z)) + 0.4, z);
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.86, 1, 96), new THREE.MeshBasicMaterial({ color: 0xfff1d6, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
  ring.rotation.x = -Math.PI / 2; ring.position.copy(c); ring.frustumCulled = false;
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffb060, transparent: true, opacity: 0.75, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
  dome.position.copy(c); dome.frustumCulled = false;
  scene.add(ring, dome);
  pounds.push({ ring, dome, c, R, t: 0, T: Math.max(0.35, R / 110), nd: 0, cap: 0 });
  spawnParticles(c, Math.min(500, 40 + R * 4), new THREE.Color(0xd9cdb6), 6 + R * 0.35, 2.6, 3);
  spawnParticles(c, Math.min(200, 20 + R * 1.5), new THREE.Color(0xffa040), 8 + R * 0.25, 1.1, 10);
  const far = camera.position.distanceTo(c);
  shake = Math.max(shake, Math.min(3, 0.6 + R / 40) * Math.max(0, 1 - far / (R * 3 + 120)));
  if (R > 25 && far < R * 4 + 100) { flashEl.style.transition = 'none'; flashEl.style.opacity = Math.min(1, R / 90); requestAnimationFrame(() => { flashEl.style.transition = `opacity ${0.5 + R / 160}s ease-out`; flashEl.style.opacity = 0; }); }
}
function updatePounds(dt) {
  for (let i = pounds.length - 1; i >= 0; i--) {
    const p = pounds[i];
    p.t += dt;
    const k = Math.min(1, p.t / p.T), r = Math.max(0.5, p.R * k);
    p.ring.scale.setScalar(r); p.ring.material.opacity = 0.9 * (1 - k * k);
    const dk = Math.min(1, p.t / (p.T * 0.55)), ds = Math.max(0.5, p.R * 0.42 * (1 - (1 - dk) * (1 - dk)));
    p.dome.scale.setScalar(ds); p.dome.material.opacity = 0.75 * (1 - dk);
    // dalga cephesinde toz duvarı
    p.nd += dt * Math.min(26, 6 + p.R / 6);
    while (p.nd >= 1 && k < 1) { p.nd--; const a = Math.random() * 6.283; spawnDust(p.c.x + Math.cos(a) * r, p.c.y, p.c.z + Math.sin(a) * r, Math.max(5, p.R * 0.16)); }
    // büyük patlamada merkezde yükselen sütun ve tepesinde yayılan başlık
    if (p.R > 45 && p.t < 3 + p.R / 60) {
      p.cap += dt * 9;
      while (p.cap >= 1) { p.cap--; const h = Math.min(p.R * 1.5, p.t * p.R * 0.6); spawnDust(p.c.x + rnd(p.R * 0.05), p.c.y + h * Math.random(), p.c.z + rnd(p.R * 0.05), p.R * 0.2);
        if (p.t > 0.9) { const a = Math.random() * 6.283, rr = p.R * 0.28 * Math.random(); spawnDust(p.c.x + Math.cos(a) * rr, p.c.y + h, p.c.z + Math.sin(a) * rr, p.R * 0.42); } }
    }
    if (p.t > Math.max(p.T, 3.2 + p.R / 60)) { scene.remove(p.ring, p.dome); p.ring.geometry.dispose(); p.ring.material.dispose(); p.dome.geometry.dispose(); p.dome.material.dispose(); pounds.splice(i, 1); }
  }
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
    // Arka plan müziği: yavaş akor yürüyüşü yapan yumuşak sentez ped + derin bas (dosya gerekmez)
    music(on) {
      if (!ctx) return;
      if (!this._mus) {
        const g = ctx.createGain(); g.gain.value = 0;
        const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 620; lp.Q.value = 0.4;
        lp.connect(g); g.connect(master);
        const lfo = ctx.createOscillator(), lg = ctx.createGain(); lfo.frequency.value = 0.07; lg.gain.value = 240; lfo.connect(lg); lg.connect(lp.frequency); lfo.start();
        const os = [0, 1, 2, 3, 4].map((i) => { const o = ctx.createOscillator(); o.type = i === 4 ? 'sine' : i % 2 ? 'sawtooth' : 'triangle'; o.detune.value = (i - 2) * 6; const og = ctx.createGain(); og.gain.value = i === 4 ? 0.5 : 0.16; o.connect(og); og.connect(lp); o.start(); return o; });
        const CH = [[110, 164.8, 220, 261.6, 55], [87.3, 130.8, 174.6, 220, 43.65], [130.8, 196, 261.6, 329.6, 65.4], [98, 146.8, 196, 246.9, 49]];
        let k = 0;
        const step = () => { const c = CH[k++ % CH.length], t = ctx.currentTime; os.forEach((o, i) => o.frequency.setTargetAtTime(c[i], t, 1.4)); };
        step(); setInterval(step, 9000);
        this._mus = g;
      }
      this._mus.gain.setTargetAtTime(on ? 0.11 : 0, ctx.currentTime, 0.8);
    },
    zap(pos) { if (!ok('zap', 60)) return; tone({ f0: 1900, f1: 260, dur: 0.22, type: 'sawtooth', gain: 0.35, pos }); noise({ dur: 0.12, type: 'highpass', freq: 3000, gain: 0.25, pos }); },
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
  const skinM = physMat({ color: 0xe0ae8c, roughness: 0.5, sheen: 0.3, sheenColor: new THREE.Color(0xffd0b0) });
  const dressM = physMat({ color: 0x7a2a86, roughness: 0.55, sheen: 0.8, sheenColor: new THREE.Color(0xd08ae0) });
  const jacketM = physMat({ color: 0xf1ece2, roughness: 0.6, sheen: 0.4 });
  const hairM = stdMat({ color: 0x4a2a18, roughness: 0.45 });
  const shoeM = stdMat({ color: 0x1a1a1a, roughness: 0.3 });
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
  if (distantTraffic) distantTraffic.visible = level < 2;
  if (renderer.getPixelRatio() !== q.pr) { renderer.setPixelRatio(q.pr); renderer.setSize(innerWidth, innerHeight); }
  if (sun.shadow.mapSize.x !== q.shadow) {
    sun.shadow.mapSize.set(q.shadow, q.shadow);
    if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; }
  }
  Object.assign(sun.shadow.camera, { left: -q.shR, right: q.shR, top: q.shR, bottom: -q.shR });
  sun.shadow.camera.updateProjectionMatrix();
  qual.shEvery = q.shEvery;
  const fk = MAP === 'istanbul' ? 1.45 : 1;   // Boğaz manzarası: karşı yaka görünsün (uzaklar sade model, maliyeti düşük)
  scene.fog.near = q.fog[0] * k * fk; scene.fog.far = q.fog[1] * k * fk;
  camera.far = Math.max(600, q.fog[1] * k * fk + 100); camera.updateProjectionMatrix();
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
let showMidtownBlock, removeTank;
function buildImposters() {
  if (midtown) {
    showMidtownBlock = midtown.skyline(scene, allB, S, H);
    removeTank = midtown.waterTowers(scene, allB, H);
    return;
  }
  const mat = stdMat({ color: 0xffffff, roughness: 0.85 });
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
  const roofIdx = [];
  allB.forEach((B, i) => { if (B.spec.roof) roofIdx[i] = roofIdx.filter((v) => v !== undefined).length; });
  const nRoof = roofIdx.filter((v) => v !== undefined).length;
  if (nRoof) {
    impRoofs = new THREE.InstancedMesh(ROOF_GEO, ROOF_MAT, nRoof);
    impRoofs.castShadow = impRoofs.receiveShadow = true;
    impRoofs.frustumCulled = false;
    scene.add(impRoofs);
  }
  allB.forEach((B, i) => {
    const b = B.spec, w = b.nx * S, d = b.nz * S, h = b.ny * H + (b.roof ? 0 : 1.1);
    if (b.roof) {
      const rw = w + 1.1, rd = d + 1.1, rh = Math.min(5.5, Math.min(rw, rd) * 0.3);
      impRoof[i] = { k: roofIdx[i], m: new THREE.Matrix4().compose(new THREE.Vector3(b.x0 + w / 2, b.ny * H, b.z0 + d / 2), rw >= rd ? IDQ : new THREE.Quaternion().setFromAxisAngle(UP, Math.PI / 2), rw >= rd ? new THREE.Vector3(rw, rh, rd) : new THREE.Vector3(rd, rh, rw)) };
      impRoofs.setMatrixAt(roofIdx[i], impRoof[i].m);
      impRoofs.setColorAt(roofIdx[i], new THREE.Color(b.roofC));
    }
    const col = b.facade === 'curtain' ? B.colors.metal.clone().lerp(B.colors.glass, 0.6) : b.facade === 'brick' ? B.colors.brick : B.colors.wall;
    impScale[i] = b.lm === 'bridge' ? new THREE.Vector3(0, 0, 0) : new THREE.Vector3(w, h, d);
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
const shipObjs = [];
let wakeMat = null;
// Dümen suyu: pruvadan açılan V dalgaları + kıçtan uzanan köpük şeridi (tek doku)
function wakeMaterial() {
  if (wakeMat) return wakeMat;
  const w = 512, h = 128, c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d'), img = x.createImageData(w, h);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const u = i / w, v = (j / h - 0.5) * 2;                    // u: 0 kıç uzağı, 1 pruva
    const back = 1 - u, spread = 0.12 + back * 0.85;
    const arm = Math.exp(-Math.pow((Math.abs(v) - spread) * 9, 2)) * Math.pow(u, 0.3) * (u < 0.9 ? 1 : (1 - u) * 10);
    const center = Math.exp(-Math.pow(v / (0.1 + back * 0.25), 2)) * (u < 0.62 ? Math.pow(u / 0.62, 1.5) : 0) * (0.6 + 0.4 * Math.random());
    const a = Math.min(1, arm * 0.7 + center * 0.75) * (0.75 + 0.25 * Math.random());
    const k = (j * w + i) * 4; img.data[k] = img.data[k + 1] = img.data[k + 2] = 245; img.data[k + 3] = a * 255;
  }
  x.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  wakeMat = new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, opacity: 0.85, fog: true });
  return wakeMat;
}
// Gemiler: yerel x = baş (ileri), y = 0 su hattı. Tek birleşik model (köşe renkli), gemi başına tek çizim
function makeShip(type) {
  const parts = [];
  const box = (w, h, d, x, y, z, col, ry = 0) => parts.push(colorize(new THREE.BoxGeometry(w, h, d).rotateY(ry).translate(x, y, z), () => new THREE.Color(col)));
  const hull = (L, W, draft, free, top, bottom) => {
    parts.push(colorize(new THREE.BoxGeometry(L * 0.86, draft + free, W).translate(-L * 0.07, (free - draft) / 2, 0), (x, y) => new THREE.Color(y < 0.3 ? bottom : top)));
    const bow = new THREE.CylinderGeometry(W / 2, W / 2, draft + free, 3).rotateY(Math.PI / 2).scale((L * 0.14) / (W / 2), 1, 1).translate(L * 0.36, (free - draft) / 2, 0);
    parts.push(colorize(bow, (x, y) => new THREE.Color(y < 0.3 ? bottom : top)));
  };
  if (type === 'tanker') {
    const L = 182, W = 30;
    hull(L, W, 8, 5, 0x1f2326, 0x8e2a22);
    box(L * 0.8, 0.3, W - 2, 0, 5.1, 0, 0x5d2b28);                     // güverte
    for (let k = -5; k <= 4; k++) box(1.2, 1.2, W - 8, k * 13, 5.9, 0, 0x9aa1a6);   // boru hatları
    box(1.5, 1.5, L * 0.62, 6, 6.1, 0, 0x9aa1a6, Math.PI / 2);
    box(16, 13, 24, -L / 2 + 14, 11.5, 0, 0xf1f0ea);                    // köprüüstü
    box(16.3, 1.6, 24.3, -L / 2 + 14, 15.2, 0, 0x26323a);
    box(16.3, 1.6, 24.3, -L / 2 + 14, 11.6, 0, 0x26323a);
    box(6, 9, 6, -L / 2 + 6, 21, 0, 0x2b2b2b); box(6.1, 2, 6.1, -L / 2 + 6, 22, 0, 0xc23b2b);
  } else if (type === 'cargo') {
    const L = 150, W = 24;
    hull(L, W, 7, 5, 0x1d3a5c, 0x8e2a22);
    box(18, 15, W - 2, -L / 2 + 13, 12.5, 0, 0xf2f1ec);
    box(18.3, 1.5, W - 1.7, -L / 2 + 13, 17.5, 0, 0x26323a);
    box(5, 8, 5, -L / 2 + 6, 22, 0, 0x2c2c2c);
    const cc = [0xb8352a, 0x2f6aa3, 0x3e8a4a, 0xd6a32b, 0x7a7f86, 0xe06a2c, 0x5a3b7a, 0xf0f0ea];
    for (let bay = 0; bay < 8; bay++) for (let row = -3; row <= 3; row++) {
      const h = 1 + Math.floor(Math.random() * 4);
      for (let lv = 0; lv < h; lv++) box(12, 2.55, 2.4, -L / 2 + 34 + bay * 13, 6.3 + lv * 2.6, row * 2.6, cc[Math.floor(Math.random() * cc.length)]);
    }
  } else {   // şehir hatları vapuru
    const L = 62, W = 13;
    hull(L, W, 3, 3, 0xf3f2ee, 0x2a2a2a);
    box(L * 0.82, 0.25, W - 0.4, -1, 3.1, 0, 0x6d5a45);
    box(L * 0.62, 3, W - 1.6, -2, 4.7, 0, 0xf6f5f1); box(L * 0.62 + 0.1, 1.1, W - 1.5, -2, 4.9, 0, 0x2a3640);
    box(L * 0.4, 2.6, W - 3, -4, 7.5, 0, 0xf6f5f1); box(L * 0.4 + 0.1, 0.9, W - 2.9, -4, 7.6, 0, 0x2a3640);
    box(3.4, 4, 3.4, -4, 10.6, 0, 0xf2c230); box(3.5, 1, 3.5, -4, 12.4, 0, 0x1d1d1d);   // sarı-siyah baca
  }
  const mesh = new THREE.Mesh(mergeGeometries(parts), stdMat({ vertexColors: true, roughness: 0.6, metalness: 0.15 }));
  mesh.castShadow = true; mesh.receiveShadow = true;
  const L = type === 'tanker' ? 182 : type === 'cargo' ? 150 : 62, Wd = type === 'tanker' ? 30 : type === 'cargo' ? 24 : 13;
  const wake = new THREE.Mesh(new THREE.PlaneGeometry(L * 1.9, Wd * 3.2).rotateX(-Math.PI / 2), wakeMaterial());
  wake.position.set(-L * 0.42, 0.32, 0);   // dalga salınımında suyun altında kalmasın
  wake.renderOrder = 2;
  mesh.add(wake);
  mesh.userData.wake = wake;
  shipObjs.push(mesh);
  return mesh;
}
function buildLandmarkFar(i) {
  const b = allB[i].spec, g = new THREE.Group(), top = b.ny * H;
  const cx = b.x0 + (b.nx * S) / 2, cz = b.z0 + (b.nz * S) / 2;
  const mk = (geo, color, x, y, z, ry = 0) => { const m = new THREE.Mesh(geo, stdMat({ color, roughness: 0.8 })); m.position.set(x, y, z); m.rotation.y = ry; m.castShadow = true; g.add(m); return m; };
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
let impRoofs = null;
const impRoof = [];
function setImposter(i, visible) {
  if (midtown) return showMidtownBlock(i, visible || (aerial && !touchedCells.has(allB[i].cellKey)));
  if (impRoof[i]) { impRoofs.setMatrixAt(impRoof[i].k, visible ? impRoof[i].m : _m.makeScale(0, 0, 0)); impRoofs.instanceMatrix.needsUpdate = true; }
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
  const mat = stdMat({ vertexColors: true, roughness: 0.75 });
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
    civHead: [new THREE.SphereGeometry(0.11, 9, 7).translate(0, 1.56, 0), stdMat({ color: 0xffffff, roughness: 0.6 })],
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
// İç iskelet havuzları (colI/beamI/slabI): yalnızca kameraya yakın ya da hasarlı binaların hücrelerinde çizilir,
// gölge geçişine hiç girmez (cephe ve çatı zaten gölgeyi düşürür).
const INT_R = 42;
const touchedCells = new Set(), builtSet = new Set(), nearCells = new Set();
const cellKeyOf = (b) => (b.lm === 'bridge' ? 'kopru' : Math.floor(b.cx / 120) + ',' + Math.floor(b.cz / 120));
// Uçuşta, sağlam hücreler için cephe modeli yeterli. Hasarlı hücrelerin
// parçaları her yükseklikte simülasyonun gönderdiği konumlarda kalır.
let aerial = false, damageCount = 0;
function updateInteriorVis() {
  const far = !!midtown && camera.position.y > (aerial ? 445 : 515);
  if (far !== aerial || (far && damageCount !== touchedCells.size)) {
    aerial = far;
    damageCount = touchedCells.size;
    for (const i of builtSet) setImposter(i, false);
  }
  nearCells.clear();
  const cx = camera.position.x, cz = camera.position.z;
  if (!aerial) for (const i of builtSet) {
    const B = allB[i], b = B.spec;
    const dx = Math.max(b.x0 - cx, cx - (b.x0 + b.nx * S), 0), dz = Math.max(b.z0 - cz, cz - (b.z0 + b.nz * S), 0);
    if (dx * dx + dz * dz < INT_R * INT_R) nearCells.add(B.cellKey);
  }
  for (const id in staticMeshes) {
    const m = staticMeshes[id];
    const {cell, interior} = m.userData;
    m.visible = touchedCells.has(cell) || (!aerial && (!interior || nearCells.has(cell)));
  }
}
function addStaticMesh(d) {
  const info = d.info;
  const mesh = makeInstanced(chunkGeo(STATIC_GEO[info.type], Math.max(1, d.m.length / 16)), STATIC_MAT[info.type], d);
  if (d.k) mesh.geometry.attributes.aChunk.array.set(d.k);
  mesh.customDepthMaterial = CHUNK_DEPTH;
  const interior = info.type.endsWith('I');
  mesh.userData = { cell: info.cell, interior };
  mesh.castShadow = info.type !== 'glass' && !interior;
  if (interior) mesh.visible = nearCells.has(info.cell) || touchedCells.has(info.cell);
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
  disposeChunkGeo(mesh.geometry);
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
      if (midtown && info.ptype === 'palm') midtown.bryantPark(scene, CITY, PROP_RENDER.palm, meshById[d.id]);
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
    const B = { spec: b, cx: b.cx, cz: b.cz, cellKey: cellKeyOf(b), touched: false, colors: { wall: C(b.colors.wall), brick: C(b.colors.brick), metal: C(b.colors.metal), glass: C(b.colors.glass) } };
    allB.push(B);
  }
  // reklam panoları ve tepe harfleri
  const letterMat = stdMat({ color: 0xf6f4ee, roughness: 0.55 });
  for (const o of m.meshProps) {
    let obj;
    if (o.kind === 'ship') obj = makeShip(o.data.type);
    else if (o.kind === 'billboard') {
      obj = new THREE.Group();
      const board = new THREE.Mesh(new THREE.BoxGeometry(8, 3.2, 0.2), [MAT.metal, MAT.metal, MAT.metal, MAT.metal, stdMat({ map: adTexture(ADS[o.data.ad]), roughness: 0.6 }), MAT.metal]);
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
  if (m.lois) { lois.g.position.fromArray(m.lois.pos); lois.g.rotation.y = m.lois.rotY; }
  else { lois.g.position.set(0, -1000, 0); lois.g.visible = false; }   // serbest / çok oyunculu (tur başlayınca gelir)
  scene.add(lois.g);
  makeXrayGhost();
  makeGhostMesh();
  makeResidents(m.residents);
  buildImposters();
  if (CITY.water) buildGulls();
  for (let i = 0; i < m.bc.length; i += 2) { setImposter(m.bc[i], !m.bc[i + 1]); if (m.bc[i + 1]) builtSet.add(m.bc[i]); }
  buildGround();
  player.pos.fromArray(m.player.pos); pRender.copy(player.pos);
  player.yaw = m.player.yaw; player.pitch = m.player.pitch;
  camera.position.set(player.pos.x - 8, player.pos.y + 2, player.pos.z);
  if (settings.civilians) worker.postMessage({ t: 'set', civilians: true });
  applyQuality(settings.autoQuality ? 1 : settings.quality);
  wireSettings();
  outlook?.refreshLight(renderer, SUN_DIR, performance.now());
  warmUpShaders();
  document.getElementById('loading').remove();
  simReady = true;
}
const allB = [];
let builtCount = 0;
const V = (o) => (o && o.v3 ? new THREE.Vector3(o.x, o.y, o.z) : o);
function applyState(m) {
  if (MODE === 'cok') mpOnState(m);
  for (const id of m.dm) removeStaticMesh(id);
  for (const d of m.nm) addStaticMesh(d);
  prof.nm = (prof.nm || 0) + m.nm.length + m.dm.length;
  for (let i = 0; i < m.zr.length; i += 2) {
    const mesh = meshById[m.zr[i]];
    if (!mesh) continue;
    const r = m.zr[i + 1], attr = mesh.instanceMatrix;
    for (let k = 0; k < r.length; k += 2) { attr.array.fill(0, r[k] * 16, (r[k] + r[k + 1]) * 16); attr.addUpdateRange(r[k] * 16, r[k + 1] * 16); }
    attr.needsUpdate = true;
  }
  // çöken bloklar: dönüşüm tablosu ve blok numarası değişen yuvalar
  if (m.ck) setChunkTable(m.ck);
  for (const u of m.ku) {
    const mesh = meshById[u.id], a = mesh && mesh.geometry.attributes.aChunk;
    if (!a) continue;
    a.array.set(u.d, u.s); a.addUpdateRange(u.s, u.d.length); a.needsUpdate = true;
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
    if (u.kd) { const a = mesh.geometry.attributes.aChunk; if (a) { a.array.set(u.kd, u.s); a.addUpdateRange(u.s, u.kd.length); a.needsUpdate = true; } }
  }
  for (let i = 0; i < m.mp.length; i += 17) {
    const obj = meshPropObjs[m.mp[i]];
    obj.matrix.fromArray(m.mp, i + 1);
    obj.matrixWorldNeedsUpdate = true;
  }
  for (const i of m.touched) {
    if (midtown) { removeTank(i); showMidtownBlock(i,false,true); }
    allB[i].touched = true;
    touchedCells.add(allB[i].cellKey);
  }
  for (let i = 0; i < m.bc.length; i += 2) { setImposter(m.bc[i], !m.bc[i + 1]); builtCount += m.bc[i + 1] ? 1 : -1; if (m.bc[i + 1]) builtSet.add(m.bc[i]); else builtSet.delete(m.bc[i]); }
  for (let i = 0; i < m.hw.length; i += 2) { const sm = meshById[m.hw[i]]; if (sm) sm.count = m.hw[i + 1]; }
  const P = m.parts;
  for (let i = 0; i < P.length; i += 10) spawnParticles(_v.set(P[i], P[i + 1], P[i + 2]), P[i + 3], new THREE.Color(P[i + 4], P[i + 5], P[i + 6]), P[i + 7], P[i + 8], P[i + 9]);
  for (const f of m.fx) {
    if (f[0] === 'ring') spawnRing(new THREE.Vector3(f[1], f[2], f[3]));
    else if (f[0] === 'sonic') spawnSonic(new THREE.Vector3(f[1], f[2], f[3]), new THREE.Vector3(f[4], f[5], f[6]));
    else if (f[0] === 'dust') spawnDust(f[1], f[2], f[3], f[4]);
    else if (f[0] === 'pound') spawnPound(f[1], f[2], f[3], f[4]);
    else if (f[0] === 'bolt') spawnBolt(new THREE.Vector3(f[1], f[2], f[3]), new THREE.Vector3(f[4], f[5], f[6]));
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
  else if (m.t === 'pick' || m.t === 'snap') mpOnWorker(m);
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
const playBtn = document.getElementById('play');
// Menüde seçilen mod / harita (şimdikinden farklıysa OYNA sayfayı o seçimle yeniden yükler)
const sel = { mode: MODE, map: MAP, diff: DIFF };
const GOALS = {
  gorev: `<b>GÖREV:</b> ${RESCUE_NAME} şehirde bir binanın içinde saklanıyor. Yardım çığlığı binalar yüzünden boğuk ve parazitli gelir; bina yıktıkça netleşir. 🎧 Kulaklık tak: ses 3D, yönünü kulağınla bul.<br><b>Dikkat:</b> lazerin, süper hızın ya da bir patlama ona değerse veya bulunduğu kat çökerse kaybedersin.`,
  serbest: `<b>SERBEST YIKIM:</b> ${RESCUE_NAME} yok, görev yok, oyun sonu yok. Şehri istediğin gibi yak, yık, fırlat!`,
  yaris: `<b>YIKIM YARIŞI:</b> 2 dakikan var. Yıktığın her parça puan; ara vermeden yıkarsan <b>kombo</b> çarpanı ×10'a kadar çıkar. Araba patlat (+60), dron düşür (+300), rekorunu geç!`,
  cok: `<b>ÇOK OYUNCULU:</b> Her haritanın sürekli açık bir lobisi var (en fazla 10 kişi). Lobiye giren herkes aynı şehirde doğar. ${RESCUE_NAME}'i <b>ilk bulan +100 puan</b> alır, sonra yeni bir yere saklanır. Senin yüzünden ölen her sivil <b>−10</b>, ${RESCUE_NAME}'i öldürürsen <b>−50</b>. Yıkımlar herkesin ekranına yansır.`,
};
function refreshMenu() {
  for (const c of document.querySelectorAll('#modeCards .card')) c.classList.toggle('on', c.dataset.mode === sel.mode);
  for (const c of document.querySelectorAll('#mapCards .card')) c.classList.toggle('on', c.dataset.map === sel.map);
  const best = loadBest();
  let rec = '';
  if (sel.mode === 'gorev') { const t = best[`gorev:${sel.map}:${sel.diff}`], y = best[`yildiz:${sel.map}:${sel.diff}`]; if (t != null) rec = `<div class="rec">En iyi süren (${DIFF_NAMES[sel.diff]}): <b>${fmtTime(t)}</b>${y ? '  ' + '★'.repeat(y) + '☆'.repeat(3 - y) : ''}</div>`; }
  if (sel.mode === 'yaris') { const p = best[`yaris:${sel.map}`]; if (p != null) rec = `<div class="rec">Rekorun: <b>${p.toLocaleString('tr-TR')}</b> puan</div>`; }
  document.querySelector('#overlay .goal').innerHTML = GOALS[sel.mode] + rec;
  document.getElementById('nameRow').style.display = sel.mode === 'cok' ? '' : 'none';
  document.getElementById('lobbyRow').style.display = sel.mode === 'cok' ? '' : 'none';
  renderLobbies();
  document.getElementById('diffRow').style.display = sel.mode === 'gorev' ? '' : 'none';
  for (const b of document.querySelectorAll('#diffRow button')) b.classList.toggle('on', +b.dataset.d === sel.diff);
  const same = sel.mode === MODE && sel.map === MAP && (sel.mode !== 'gorev' || sel.diff === DIFF);
  playBtn.innerHTML = !same ? 'OYNA<small>seçilen şehir yüklenecek</small>' : started ? 'DEVAM ET' : 'OYNA';
}
// Menüde lobilerin doluluğu: çok oyunculu seçiliyken ve menü açıkken birkaç saniyede bir güncellenir
let lobbies = null, lobbyMod = null;
function renderLobbies() {
  const el = document.getElementById('lobbyRow');
  if (!el || !lobbyMod) return;
  if (!lobbies) { el.innerHTML = '<span class="lobby off">Lobi bilgisi alınıyor…</span>'; return; }
  el.innerHTML = Object.entries(lobbyMod.MAP_NAMES).map(([id, nm]) => {
    const n = lobbies[id] || 0, full = n >= lobbyMod.MAX_USERS;
    return `<span class="lobby${id === sel.map ? ' on' : ''}${full ? ' full' : ''}"><i></i>${nm} <b>${n}/${lobbyMod.MAX_USERS}</b>${full ? ' dolu' : ''}</span>`;
  }).join('');
}
async function pollLobbies() {
  if (sel.mode === 'cok' && overlay.style.display !== 'none') {
    lobbyMod = lobbyMod || await import('./net.js?v=6');
    lobbies = await lobbyMod.fetchLobbies();
    renderLobbies();
  }
  setTimeout(pollLobbies, 4000);
}
function startGame() {
  if (sel.mode !== MODE || sel.map !== MAP || (sel.mode === 'gorev' && sel.diff !== DIFF)) {
    settings.zorluk = sel.diff; saveSettings();
    const u = new URLSearchParams(location.search);
    if (sel.mode === 'gorev') u.delete('mod'); else u.set('mod', sel.mode);
    if (sel.map === 'hollywood') u.delete('harita'); else u.set('harita', sel.map);
    try { sessionStorage.setItem('yikim.go', '1'); } catch (e) { /* özel sekme */ }
    location.search = u.toString();
    return;
  }
  if (!simReady) return;
  Sfx.init();
  Sfx.music(settings.music !== false);
  if (!started) { started = true; actions.push('start'); }
  playBtn.classList.remove('pulse');
  if (IS_TOUCH) setPlaying(true); else renderer.domElement.requestPointerLock();
}
playBtn.addEventListener('click', startGame);
addEventListener('keydown', (e) => { if (e.code === 'Enter' && !locked && overlay.style.display !== 'none' && document.activeElement.tagName !== 'INPUT') startGame(); });
document.getElementById('again').addEventListener('click', () => location.reload());
function wireSettings() {
  for (const c of document.querySelectorAll('#modeCards .card')) c.addEventListener('click', () => { sel.mode = c.dataset.mode; refreshMenu(); });
  for (const c of document.querySelectorAll('#mapCards .card')) c.addEventListener('click', () => { sel.map = c.dataset.map; refreshMenu(); });
  for (const t of document.querySelectorAll('#side .tabs button')) t.addEventListener('click', () => {
    for (const o of document.querySelectorAll('#side .tabs button')) o.classList.toggle('on', o === t);
    for (const p of document.querySelectorAll('#side .pane')) p.classList.toggle('on', p.id === t.dataset.tab);
  });
  for (const b of document.querySelectorAll('#diffRow button')) b.addEventListener('click', () => { sel.diff = +b.dataset.d; refreshMenu(); });
  const dr = document.getElementById('setDrones'), mus = document.getElementById('setMusic');
  dr.checked = DRONES_ON; mus.checked = settings.music !== false;
  dr.addEventListener('change', () => { settings.drones = dr.checked; saveSettings(); location.reload(); });
  mus.addEventListener('change', () => { settings.music = mus.checked; saveSettings(); Sfx.music(mus.checked); });
  pollLobbies();
  const civ = document.getElementById('setCiv'), auto = document.getElementById('setAuto'), q = document.getElementById('setQ'), vol = document.getElementById('setVol');
  civ.checked = settings.civilians; auto.checked = settings.autoQuality; q.value = String(settings.quality); vol.value = String(settings.volume);
  q.disabled = settings.autoQuality;
  civ.addEventListener('change', () => { settings.civilians = civ.checked; saveSettings(); worker.postMessage({ t: 'set', civilians: civ.checked }); });
  auto.addEventListener('change', () => { settings.autoQuality = auto.checked; q.disabled = auto.checked; saveSettings(); if (!auto.checked) applyQuality(settings.quality); });
  q.addEventListener('change', () => { settings.quality = +q.value; saveSettings(); applyQuality(settings.quality); });
  const styleSel = document.getElementById('setStyle');
  styleSel.value = VSTYLE;
  styleSel.addEventListener('change', () => { settings.vstyle = styleSel.value; saveSettings(); location.reload(); });
  const nameIn = document.getElementById('setName');
  nameIn.value = settings.playerName || '';
  nameIn.addEventListener('change', () => { settings.playerName = nameIn.value.trim().slice(0, 14); saveSettings(); if (net) net.setProfile({ name: settings.playerName || net.me.name }); });
  const view = document.getElementById('setView');
  view.value = String(settings.viewDist ?? 1);
  view.addEventListener('change', () => { settings.viewDist = +view.value; saveSettings(); applyQuality(qual.level); });
  vol.addEventListener('input', () => { settings.volume = +vol.value; saveSettings(); Sfx.setVolume(settings.volume); });
  // menüden başka şehir / mod seçilip gelindiyse: tek tık kaldı
  try { if (sessionStorage.getItem('yikim.go')) { sessionStorage.removeItem('yikim.go'); playBtn.classList.add('pulse'); } } catch (e) { /* özel sekme */ }
  refreshMenu();
}
document.addEventListener('pointerlockchange', () => {
  locked = document.pointerLockElement === renderer.domElement;
  if (altPlay && !locked) return;
  overlay.style.display = locked ? 'none' : 'flex';
  document.body.classList.toggle('menu', !locked);
  if (!locked) refreshMenu();
  if (!locked) { keys.clear(); heatMouse = false; }
});
addEventListener('keydown', (e) => {
  if (!playing()) return;
  keys.add(e.code);
  if (e.code === 'KeyE') actions.push('slam');
  if (e.code === 'KeyG') actions.push('grab');
  if (e.code === 'KeyV' && !e.repeat) actions.push('dash');
  if (e.code === 'KeyX') actions.push('pound');
  if (e.code === 'KeyT') cycleCam();
  if (e.code === 'KeyR' && MODE !== 'cok') location.reload();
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
// Fare kilidi olmadan oynama (oyun kolu / dokunmatik): menü gizlenir, girdiler sanal tuşlardan gelir
let altPlay = false;
const vkeys = new Set();
let vHeat = false;
const playing = () => locked || altPlay;
function setPlaying(on, keepMenuHidden) {
  altPlay = on;
  if (!on) { vkeys.clear(); vHeat = false; }
  if (keepMenuHidden) return;
  overlay.style.display = on ? 'none' : 'flex';
  document.body.classList.toggle('menu', !on);
  if (!on) refreshMenu();
}
function sendInput() {
  const k = vkeys.size ? [...keys, ...vkeys] : [...keys];
  worker.postMessage({ t: 'in', cam: camMode, keys: k, yaw: player.yaw, pitch: player.pitch, locked: playing() || !!window.__forceLocked,
    heat: heatMouse || vHeat || keys.has('KeyF') || !!window.__forceHeat, xray: keys.has('KeyQ') || vkeys.has('KeyQ') || !!window.__forceXray, act: actions.splice(0) });
}
// --- oyun kolu: sol çubuk uçuş, sağ çubuk bakış ---
const padPrev = [];
function pollPad(dt) {
  const pads = navigator.getGamepads ? navigator.getGamepads() : [];
  let gp = null;
  for (const p of pads) if (p && p.connected && p.mapping === 'standard') { gp = p; break; }
  if (!gp) return;
  const B = (i) => !!(gp.buttons[i] && (gp.buttons[i].pressed || gp.buttons[i].value > 0.4));
  const edge = (i) => { const d = B(i), was = padPrev[i]; padPrev[i] = d; return d && !was; };
  const start = edge(9), a0 = edge(0);
  if (!playing()) {
    if ((start || a0) && simReady && document.getElementById('endscreen').style.display !== 'flex' && sel.mode === MODE && sel.map === MAP) {
      Sfx.init(); Sfx.music(settings.music !== false);
      if (!started) { started = true; actions.push('start'); }
      setPlaying(true);
    }
    for (let i = 1; i < 16; i++) padPrev[i] = B(i);
    return;
  }
  if (!altPlay) return;                     // fare ile oynanıyor: kol karışmasın
  if (start) { setPlaying(false); return; }
  const dz = (v) => (Math.abs(v) < 0.18 ? 0 : v);
  const lx = dz(gp.axes[0]), ly = dz(gp.axes[1]), rx = dz(gp.axes[2]), ry = dz(gp.axes[3]);
  player.yaw -= rx * 2.6 * dt;
  player.pitch = THREE.MathUtils.clamp(player.pitch - ry * 2.0 * dt, -1.45, 1.45);
  const set = (code, on) => { if (on) vkeys.add(code); else vkeys.delete(code); };
  set('KeyW', ly < -0.3); set('KeyS', ly > 0.3); set('KeyA', lx < -0.3); set('KeyD', lx > 0.3);
  set('Space', B(0)); set('KeyC', B(1)); set('ShiftLeft', B(6)); set('KeyQ', B(4));
  vHeat = B(7);
  if (edge(2)) actions.push('punch');
  if (edge(3)) actions.push('slam');
  if (edge(5)) actions.push('dash');
  if (edge(11) || edge(10)) actions.push('pound');
  if (edge(13)) actions.push('grab');
  if (edge(12)) cycleCam();
}
// --- dokunmatik: solda uçuş çubuğu, sağda sürükleyerek bakış, düğmeler ---
const IS_TOUCH = matchMedia('(pointer: coarse)').matches && 'ontouchstart' in window;
function buildTouch() {
  const root = document.createElement('div'); root.id = 'touch';
  root.innerHTML = '<div id="tStick"><i></i></div><div id="tBtns">' +
    [['punch', 'YUMRUK'], ['heat', 'LAZER'], ['slam', 'ŞOK'], ['dash', 'SÜPER HIZ'], ['pound', 'ÇAKIL'], ['up', '▲'], ['down', '▼'], ['fast', 'HIZLI'], ['pause', 'II']].map(([k, t]) => `<button data-k="${k}">${t}</button>`).join('') + '</div>';
  document.body.appendChild(root);
  const stick = root.querySelector('#tStick'), knob = stick.firstChild;
  let sid = null, lid = null, lx = 0, ly = 0;
  const setStick = (dx, dy) => {
    const m = Math.hypot(dx, dy) || 1, k = Math.min(1, m / 50); dx = (dx / m) * k; dy = (dy / m) * k;
    knob.style.transform = `translate(${dx * 40}px, ${dy * 40}px)`;
    const on = (c, v) => { if (v) vkeys.add(c); else vkeys.delete(c); };
    on('KeyW', dy < -0.3); on('KeyS', dy > 0.3); on('KeyA', dx < -0.3); on('KeyD', dx > 0.3);
  };
  stick.addEventListener('touchstart', (e) => { const t = e.changedTouches[0]; sid = t.identifier; e.preventDefault(); }, { passive: false });
  root.addEventListener('touchstart', (e) => {
    for (const t of e.changedTouches) if (t.target === root && lid === null) { lid = t.identifier; lx = t.clientX; ly = t.clientY; }
    e.preventDefault();
  }, { passive: false });
  root.addEventListener('touchmove', (e) => {
    for (const t of e.changedTouches) {
      if (t.identifier === sid) { const r = stick.getBoundingClientRect(); setStick(t.clientX - (r.left + r.width / 2), t.clientY - (r.top + r.height / 2)); }
      else if (t.identifier === lid) { player.yaw -= (t.clientX - lx) * 0.006; player.pitch = THREE.MathUtils.clamp(player.pitch - (t.clientY - ly) * 0.006, -1.45, 1.45); lx = t.clientX; ly = t.clientY; }
    }
    e.preventDefault();
  }, { passive: false });
  const end = (e) => { for (const t of e.changedTouches) { if (t.identifier === sid) { sid = null; setStick(0, 0); knob.style.transform = ''; ['KeyW', 'KeyS', 'KeyA', 'KeyD'].forEach((c) => vkeys.delete(c)); } if (t.identifier === lid) lid = null; } };
  root.addEventListener('touchend', end); root.addEventListener('touchcancel', end);
  const HOLD = { heat: null, up: 'Space', down: 'KeyC', fast: 'ShiftLeft' };
  for (const b of root.querySelectorAll('button')) {
    const k = b.dataset.k;
    b.addEventListener('touchstart', (e) => {
      e.preventDefault(); e.stopPropagation();
      if (k === 'pause') setPlaying(false);
      else if (k === 'heat') vHeat = true;
      else if (k in HOLD) vkeys.add(HOLD[k]);
      else actions.push(k);
      b.classList.add('on');
    }, { passive: false });
    const up = (e) => { e.preventDefault(); if (k === 'heat') vHeat = false; else if (k in HOLD) vkeys.delete(HOLD[k]); b.classList.remove('on'); };
    b.addEventListener('touchend', up); b.addEventListener('touchcancel', up);
  }
}
if (IS_TOUCH) { buildTouch(); document.body.classList.add('touch'); }
function lookDir() {
  const cp = Math.cos(player.pitch);
  return new THREE.Vector3(-Math.sin(player.yaw) * cp, Math.sin(player.pitch), -Math.cos(player.yaw) * cp);
}

const toastEl = (() => { const d = document.createElement('div'); d.style.cssText = 'position:fixed;left:50%;top:18%;transform:translateX(-50%);padding:8px 16px;border-radius:10px;background:rgba(10,14,24,.75);color:#fff;font:600 15px system-ui;opacity:0;transition:opacity .3s;pointer-events:none;z-index:6'; document.body.appendChild(d); return d; })();
let toastT = 0;
function showToast(t) { toastEl.textContent = t; toastEl.style.opacity = 1; clearTimeout(toastT); toastT = setTimeout(() => (toastEl.style.opacity = 0), 1300); }

// =====================================================================
// ÇOK OYUNCULU: başka kahramanların çizimi, hareket/olay alışverişi, Lois turları ve puanlar.
// Fizik her bilgisayarda yerel; ağdan yalnızca konumlar ve hareketler (yumruk, lazer, süper hız…) gelir.
// =====================================================================
let net = null;
const remotes = new Map();     // userId -> { hero, label, beams, buf: [{t, s}], name, color }
const mp = { score: 0, found: 0, loisKills: 0, lastKills: 0, outActs: [], sendT: 0, shipsT: 0, round: null, seenEvents: new Set(), pickPending: false, roundTimer: null };
const mpToastEl = document.createElement('div');
mpToastEl.style.cssText = 'position:fixed;left:50%;top:70px;transform:translateX(-50%);padding:10px 18px;border-radius:10px;background:rgba(15,20,35,.82);color:#fff;font:700 16px system-ui;pointer-events:none;opacity:0;transition:opacity .3s;z-index:6';
document.body.appendChild(mpToastEl);
let mpToastT = 0;
function toast(msg) { mpToastEl.textContent = msg; mpToastEl.style.opacity = 1; clearTimeout(mpToastT); mpToastT = setTimeout(() => (mpToastEl.style.opacity = 0), 3200); }
const boardEl = document.createElement('div');
boardEl.style.cssText = 'position:fixed;right:12px;top:10px;min-width:220px;padding:10px 12px;border-radius:10px;background:rgba(10,14,26,.62);color:#fff;font:13px/1.55 system-ui;pointer-events:none;white-space:pre;z-index:5;display:none';
document.body.appendChild(boardEl);
const PLAYER_COLORS = [[0x1a5062, 0xb4361b], [0x5a1f6e, 0xf2c230], [0x1f6b3a, 0xe7e7e7], [0x7a1f1f, 0x2a2a2a], [0x20305f, 0x46c6e8], [0x6b4a12, 0x1f5f9e], [0x2b2b2b, 0xd9372b], [0x0f5e5a, 0xf08a2c], [0x5f5f6b, 0x8a2be2], [0x8a6a1a, 0x1b3a5c]];
const hashId = (id) => { let h = 0; for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return h; };
function makeLabel(text, color) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 64;
  const x = c.getContext('2d');
  x.fillStyle = 'rgba(10,14,26,.7)'; x.beginPath(); x.roundRect(4, 8, 248, 48, 14); x.fill();
  x.fillStyle = '#' + new THREE.Color(color).getHexString(); x.fillRect(16, 26, 14, 14);
  x.fillStyle = '#fff'; x.font = 'bold 26px system-ui'; x.textBaseline = 'middle'; x.fillText(text.slice(0, 14), 40, 33);
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthTest: false, transparent: true }));
  sp.scale.set(4, 1, 1); sp.renderOrder = 998;
  return sp;
}
function getRemote(id) {
  let r = remotes.get(id);
  if (r) return r;
  const [suit, cape] = PLAYER_COLORS[hashId(id) % PLAYER_COLORS.length];
  const h = makeHero({ suit, cape });
  scene.add(h.group);
  const beams2 = [0, 1].map(() => { const m = new THREE.Mesh(beams[0].geometry, beamMat); m.visible = false; m.frustumCulled = false; scene.add(m); return m; });
  r = { hero: h, beams: beams2, buf: [], label: null, name: '', color: suit, roll: 0, lastYaw: 0 };
  remotes.set(id, r);
  return r;
}
function removeRemote(id) {
  const r = remotes.get(id);
  if (!r) return;
  scene.remove(r.hero.group); for (const b of r.beams) scene.remove(b);
  if (r.label) scene.remove(r.label);
  remotes.delete(id);
}
function setRemoteName(id, name) {
  const r = getRemote(id);
  if (r.name === name) return;
  r.name = name;
  if (r.label) scene.remove(r.label);
  r.label = makeLabel(name, r.color); scene.add(r.label);
}
async function startMultiplayer() {
  const { createNet } = await import('./net.js?v=6');
  const name = settings.playerName || `Kahraman-${Math.floor(100 + Math.random() * 900)}`;
  boardEl.style.display = 'block'; boardEl.textContent = 'ÇOK OYUNCULU · sunucuya bağlanıyor…';
  net = await createNet({ map: MAP, name, color: 0 });
  window.__net = net;
  boardEl.style.display = 'block';
  net.on('profile', (id, p) => setRemoteName(id, p.name || 'Kahraman'))
    .on('leave', (id) => { const r = remotes.get(id); if (r) toast(`${r.name} oyundan çıktı`); removeRemote(id); })
    .on('state', (id, d) => { const r = getRemote(id); r.buf.push({ t: performance.now(), s: d }); if (r.buf.length > 30) r.buf.shift(); })
    .on('acts', (id, list) => worker.postMessage({ t: 'mp', k: 'acts', list }))
    .on('round', (v) => mpOnRound(v))
    .on('ships', (v) => worker.postMessage({ t: 'mp', k: 'ships', data: v }))
    .on('snapshot', (data) => { worker.postMessage({ t: 'mp', k: 'snap', data }); toast('Şehrin şimdiki hâli yüklendi'); })
    .on('snapRequest', (res) => { const id = Math.random(); mp.snapWait = { id, res }; worker.postMessage({ t: 'mp', k: 'snapReq', id }); })
    .on('claim', (id, d) => mpHostClaim(id, d))
    .on('dead', (id, d) => mpHostDead(id, d))
    .on('ready', () => { toast(`Lobiye bağlandın: ${net.roomName}`); if (!mp.tickOn) { mp.tickOn = true; setTimeout(mpHostTick, 4000); } });
  net.start();
}
// Ev sahibi: tur yoksa ya da bittiyse yeni Lois yeri seçtirir
function mpHostTick() {
  if (!net || !net.round) return;
  if (net.isHost() && !mp.pickPending) {
    const v = net.round.get();
    if (!v.spec) { mp.pickPending = true; worker.postMessage({ t: 'mp', k: 'pick', n: v.n + 1 }); }
    else if ((v.found || v.dead) && !mp.roundTimer) mp.roundTimer = setTimeout(() => { mp.roundTimer = null; mp.pickPending = true; worker.postMessage({ t: 'mp', k: 'pick', n: net.round.get().n + 1 }); }, 5000);
  }
  setTimeout(mpHostTick, 1500);
}
function mpHostClaim(id, d) {
  if (!net.isHost()) return;
  const v = net.round.get();
  if (!v.spec || v.n !== d.round || v.found || v.dead) return;
  const name = id === net.selfId ? net.me.name : (net.peers.get(id) || {}).name || 'Biri';
  net.round.set({ ...v, found: { id, name } });
}
function mpHostDead(id, d) {
  if (!net.isHost()) return;
  const v = net.round.get();
  if (!v.spec || v.n !== d.round || v.found || v.dead) return;
  const name = id === net.selfId ? net.me.name : (net.peers.get(id) || {}).name || 'Biri';
  net.round.set({ ...v, dead: { id: d.me ? id : null, name: d.me ? name : null, reason: d.reason } });
}
function mpOnWorker(m) {
  if (m.t === 'pick') {
    mp.pickPending = false;
    if (m.spec && net && net.isHost()) net.round.set({ n: m.spec.n, spec: m.spec, found: null, dead: null });
  } else if (m.t === 'snap' && mp.snapWait && mp.snapWait.id === m.id) { mp.snapWait.res(m.data); mp.snapWait = null; }
}
function mpOnRound(v) {
  if (!v) return;
  const prev = mp.round;
  mp.round = v;
  if (v.spec && (!prev || !prev.spec || prev.spec.n !== v.spec.n)) {
    worker.postMessage({ t: 'mp', k: 'round', spec: v.spec });
    if (prev) toast(`Yeni tur! ${RESCUE_NAME} yeni bir yere saklandı`);
  }
  const key = (k) => `${v.n}:${k}`;
  if (v.found && !mp.seenEvents.has(key('f'))) {
    mp.seenEvents.add(key('f'));
    const me = v.found.id === net.selfId;
    worker.postMessage({ t: 'mp', k: 'found', me });
    if (me) { mp.found++; toast(`${RESCUE_NAME}'i SEN buldun! +100`); } else toast(`${v.found.name} ${RESCUE_NAME}'i buldu!`);
  }
  if (v.dead && !mp.seenEvents.has(key('d'))) {
    mp.seenEvents.add(key('d'));
    if (v.dead.id === net.selfId) { mp.loisKills++; toast(`${RESCUE_NAME} senin yüzünden öldü! −50`); }
    else toast(v.dead.name ? `${v.dead.name} yüzünden ${RESCUE_NAME} öldü!` : `${RESCUE_NAME} öldü!`);
  }
}
function mpOnState(m) {
  if (!net) return;
  for (const e of m.mpe || []) {
    if (e.k === 'claim') net.toHost('claim', { round: e.round });
    else if (e.k === 'dead') net.toHost('dead', { round: e.round, me: e.me, reason: e.reason });
    else if (e.k === 'l') {   // ardışık lazer örneklerini birleştir
      const last = mp.outActs[mp.outActs.length - 1];
      if (last && last.k === 'l') { last.d1 = e.d1; last.o = e.o; last.dt += e.dt; last.e = e.e; } else mp.outActs.push(e);
    } else mp.outActs.push(e);
  }
  if (m.myKills !== mp.lastKills) mp.lastKills = m.myKills;
  const score = mp.found * 100 - mp.loisKills * 50 - mp.lastKills * 10;
  if (score !== mp.score) { mp.score = score; net.setProfile({ score }); }
  if (m.ships && net.isHost() && performance.now() - mp.shipsT > 3000 && net.ships) { mp.shipsT = performance.now(); net.ships.set(m.ships); }
}
const _rv = new THREE.Vector3(), _rv2 = new THREE.Vector3();
function mpFrame(dt) {
  if (!net) return;
  // 20 Hz: kendi durumunu ve hareketlerini gönder
  mp.sendT -= dt;
  if (mp.sendT <= 0 && st) {
    mp.sendT = 0.05;
    const P = st.player, L = st.laser;
    const flags = (P.dash ? 1 : 0) | (L && L.on ? 2 : 0) | (P.held ? 4 : 0);
    const r3 = (v) => Math.round(v * 100) / 100;
    net.sendState([r3(pRender.x), r3(pRender.y), r3(pRender.z), r3(P.vel[0]), r3(P.vel[1]), r3(P.vel[2]), r3(player.yaw), r3(player.pitch), r3(P.tilt), flags, r3(P.punchAnim), L && L.on ? Math.round(L.dist) : 0]);
    if (mp.outActs.length) { net.sendActs(mp.outActs.splice(0)); }
  }
  // uzaktaki kahramanlar: ~120 ms geriden ara değerleme (akıcı hareket)
  const now = performance.now() - 120;
  for (const [id, r] of remotes) {
    const b = r.buf;
    if (!b.length) continue;
    let i = b.length - 1;
    while (i > 0 && b[i - 1].t > now) i--;
    const A = b[Math.max(0, i - 1)], Bs = b[i];
    const k = Bs.t === A.t ? 1 : THREE.MathUtils.clamp((now - A.t) / (Bs.t - A.t), 0, 1.5);
    const a = A.s, c = Bs.s;
    _rv.set(a[0] + (c[0] - a[0]) * k, a[1] + (c[1] - a[1]) * k, a[2] + (c[2] - a[2]) * k);
    let dy = c[6] - a[6]; if (dy > Math.PI) dy -= Math.PI * 2; if (dy < -Math.PI) dy += Math.PI * 2;
    const yaw = a[6] + dy * Math.min(1, k), pitch = c[7], speed = Math.hypot(c[3], c[4], c[5]);
    const blend = THREE.MathUtils.clamp((speed - 4) / 18, 0, 1);
    const g = r.hero.group;
    g.position.copy(_rv);
    const yawRate = (yaw - r.lastYaw) / Math.max(dt, 1e-3); r.lastYaw = yaw;
    r.roll += (THREE.MathUtils.clamp(-yawRate * 0.22, -0.7, 0.7) * blend - r.roll) * (1 - Math.exp(-6 * dt));
    g.rotation.set(c[8], yaw, r.roll, 'YXZ');
    poseHero(dt, speed, blend, nowS() + hashId(id) % 10, r.hero, c[10]);
    if (r.label) r.label.position.copy(_rv).add(_rv2.set(0, 2.6, 0));
    // lazer
    const on = (c[9] & 2) && c[11] > 0;
    r.beams.forEach((bm, bi) => {
      bm.visible = !!on;
      if (!on) return;
      const cp = Math.cos(pitch), d = _rv2.set(-Math.sin(yaw) * cp, Math.sin(pitch), -Math.cos(yaw) * cp);
      const eye = new THREE.Vector3(); r.hero.head.getWorldPosition(eye);
      const end = eye.clone().addScaledVector(d, c[11]);
      const right = new THREE.Vector3().crossVectors(d, UP).normalize();
      const e2 = eye.clone().addScaledVector(right, (bi ? 1 : -1) * 0.08).addScaledVector(d, 0.15);
      bm.position.copy(e2); bm.lookAt(end); bm.scale.set(1, 1, e2.distanceTo(end));
    });
  }
  // puan tablosu
  if ((mp.boardT = (mp.boardT || 0) - dt) <= 0) {
    mp.boardT = 0.5;
    const rows = [{ name: net.me.name + ' (sen)', score: mp.score, ping: net.me.rtt ? `${net.me.rtt} ms` : '' }];
    for (const [, p] of net.peers) rows.push({ name: p.name || 'Kahraman', score: p.score || 0, ping: p.ping ? `${p.ping} ms` : '' });
    rows.sort((x, y) => y.score - x.score);
    boardEl.textContent = `ÇOK OYUNCULU · ${net.roomName || '…'} · ${net.status}\n` + (net.room ? `Oyuncular: ${rows.length}/10${net.isHost() ? ' · ev sahibi sensin' : ''}\n\n` : 'Şimdilik tek başına oynuyorsun\n\n') +
      rows.map((r2, i) => `${i + 1}. ${r2.name.padEnd(16).slice(0, 18)} ${String(r2.score).padStart(5)}  ${r2.ping}`).join('\n');
  }
}
function mpHudText(G) {
  const v = mp.round;
  const state = !net || !net.room ? 'Oyuncular aranıyor…' : !v || !v.spec ? `${RESCUE_NAME} saklanıyor…` : v.found ? `${v.found.name} buldu, yeni tur geliyor…` : v.dead ? 'Tur bitti, yeni tur geliyor…' : `Tur ${v.n}: ${RESCUE_NAME}'i ilk bulan +100 puan alır`;
  return `ÇOK OYUNCULU · ${state}\nPuanın ${mp.score} · Bulduğun ${mp.found} · Senin yüzünden ölen sivil ${mp.lastKills} (−10) · Lois ${mp.loisKills} (−50)\n${v && v.spec && !v.found && !v.dead ? `${RESCUE_NAME}'in sesi: ${clarityLabel(G.clarity)}` : ''}`;
}
if (MODE === 'cok') startMultiplayer();
// test kancası: görünmeyen sekmede (kare döngüsü durur) bekleyen durumu işleyip ağ adımını elle çalıştırır
window.__mpStep = () => { for (const m of pending) applyState(m); pending.length = 0; mpFrame(0.06); return { out: mp.outActs.length, remotes: remotes.size }; };

// =====================================================================
// OYUN SONU EKRANI
// =====================================================================
let endShown = false;
// En iyi dereceler (tarayıcıda saklanır): görevde en kısa süre, yarışta en yüksek puan
const DIFF_NAMES = ['Kolay', 'Normal', 'Zor'];
const loadBest = () => { try { return JSON.parse(localStorage.getItem('yikim.best') || '{}'); } catch (err) { return {}; } };
function saveBest(key, val, lower) {
  const b = loadBest(), old = b[key];
  const better = old == null || (lower ? val < old : val > old);
  if (better) { b[key] = val; try { localStorage.setItem('yikim.best', JSON.stringify(b)); } catch (err) { /* dolu */ } }
  return { better, old };
}
const scoreEl = (() => { const d = document.createElement('div'); d.id = 'score'; d.innerHTML = '<div class="t"></div><div class="n">0</div><div class="c"></div>'; document.body.appendChild(d); return d; })();
function updateScoreView() {
  const G = st && st.game;
  const show = !!G && (MODE === 'serbest' || MODE === 'yaris' || (MODE === 'gorev' && G.limit > 0)) && document.body.classList.contains('menu') === false;
  scoreEl.style.display = show ? 'block' : 'none';
  if (!show) return;
  const tEl = scoreEl.children[0], nEl = scoreEl.children[1], cEl = scoreEl.children[2];
  if (MODE === 'gorev') {
    const left = Math.max(0, G.limit - G.elapsed);
    tEl.textContent = 'KALAN SÜRE'; nEl.textContent = fmtTime(left); cEl.textContent = '';
    scoreEl.classList.toggle('warn', left < 30);
    return;
  }
  tEl.textContent = MODE === 'yaris' ? (G.state === 'intro' ? 'YIKIM YARIŞI · 2:00' : `KALAN ${fmtTime(G.left)}`) : 'YIKIM PUANI';
  nEl.textContent = G.score.toLocaleString('tr-TR');
  cEl.textContent = G.combo > 1 ? `KOMBO ×${G.combo}` : '';
  cEl.style.opacity = G.combo > 1 ? Math.min(1, 0.35 + G.comboT / 3) : 0;
  scoreEl.classList.toggle('warn', MODE === 'yaris' && G.state === 'play' && G.left < 15);
}
function checkEnd() {
  if ((MODE !== 'gorev' && MODE !== 'yaris') || endShown || !st || !st.game.end) return;
  endShown = true;
  const E = st.game.end;
  setTimeout(() => {
    if (document.pointerLockElement) document.exitPointerLock();
    setPlaying(false, true);
    const el = document.getElementById('endscreen');
    const h1 = el.querySelector('h1'), why = el.querySelector('.why'), stats = el.querySelector('.stats');
    if (E.race) {
      const r = E.score > 0 ? saveBest(`yaris:${MAP}`, E.score, false) : { better: false, old: loadBest()[`yaris:${MAP}`] };
      h1.textContent = 'SÜRE DOLDU'; h1.style.color = '#ffc23d';
      why.textContent = `${E.score.toLocaleString('tr-TR')} puan${r.better ? '  ·  YENİ REKOR!' : ''}`;
      stats.textContent = `Hasar verilen bina: ${E.destroyed} · Düşürülen dron: ${E.drones}${r.old != null && !r.better ? ` · Rekorun: ${r.old.toLocaleString('tr-TR')}` : ''}`;
    } else {
      const r = E.won ? saveBest(`gorev:${MAP}:${DIFF}`, Math.round(E.elapsed), true) : null;
      h1.textContent = E.won ? 'KAZANDIN!' : 'KAYBETTİN';
      h1.style.color = E.won ? '#7be08a' : '#ff6b5a';
      why.textContent = E.won ? `${RESCUE_NAME}'i sağ salim kurtardın.${r.better ? '  YENİ REKOR!' : ''}` : E.reason;
      const civTxt = E.civOn ? ` · Zarar gören sivil: ${E.civDead}` : '';
      const stars = E.won ? 1 + (E.destroyed <= 20 ? 1 : 0) + (E.civDead === 0 ? 1 : 0) : 0;
      if (E.won) saveBest(`yildiz:${MAP}:${DIFF}`, stars, false);
      stats.textContent = `${E.won ? '★'.repeat(stars) + '☆'.repeat(3 - stars) + '  ' : ''}${DIFF_NAMES[DIFF]} · Süre: ${fmtTime(E.elapsed)} · Hasar verilen bina: ${E.destroyed}${civTxt}`;
    }
    el.style.display = 'flex';
  }, E.race ? 600 : E.won ? 1800 : 2200);
}

// =====================================================================
// HUD + ÇİZİM DÖNGÜSÜ
// =====================================================================
const hud = document.getElementById('hud');
let hudDebug = false;
addEventListener('keydown', (e) => { if (e.code === 'F3') { hudDebug = !hudDebug; e.preventDefault(); } });
let hudT = 0, frames = 0, worstFrame = 0, punchAnim = 0, shake = 0, loisAttached = false;
function updateHud(dt) {
  frames++; hudT += dt; worstFrame = Math.max(worstFrame, dt);
  if (!st || (hudT < 0.5 && updateHud.lastDash === st.player.dashLevel)) return;
  updateHud.lastDash = st.player.dashLevel;
  const fps = Math.round(frames / hudT);
  const S2 = st.stats, sp = new THREE.Vector3().fromArray(st.player.vel).length(), G = st.game;
  hud.textContent =
    (hudDebug ? `FPS ${fps}   (en yavaş kare ${Math.round(worstFrame * 1000)} ms)\n` +
    `Kamera: ${CAM_NAMES[camMode]} (T) · Fizik ${S2.phys.toFixed(1)} ms (ayrı iş parçacığında) · Çizim ${renderer.info.render.calls} çağrı · Kalite ${QUALITY[Math.max(0, qual.level)].name}${settings.autoQuality ? ' (otomatik)' : ''}\n` +
    `Bina ${allB.length} (detaylı ${builtCount}, fiziği açık ${S2.active}) · Serbest parça ${S2.pieces} (aktif ${S2.awake}) · Çöken blok ${S2.chunks}\n\n` : '') +
    `Hız ${Math.round(sp)} m/sn${st.player.dash ? `  💥 SÜPER HIZ ${st.player.dashLevel}× (V ile ${st.player.dashLevel === 3 ? 'dur' : 'hızlan'})` : sp > 35 ? '  ⚡ KOLON KIRAN HIZ' : ''}\n` +
    `Şok dalgası ${st.player.slamCd > 0 ? st.player.slamCd.toFixed(1) + ' sn' : 'hazır'}${st.player.held ? ' · ELİNDE: G veya sol tık ile fırlat' : ''}${G.civDead ? ` · Zarar gören sivil: ${G.civDead}` : ''}\n\n` +
    (MODE === 'serbest' ? 'SERBEST YIKIM: yıktıkça puan, ara vermeden yıkarsan kombo.' :
     MODE === 'yaris' ? (G.state === 'intro' ? '' : `YIKIM YARIŞI · Düşürülen dron: ${G.drones}`) :
     MODE === 'cok' ? mpHudText(G) :
     G.state === 'play' ? `GÖREV: ${RESCUE_NAME}'i bul ve kurtar · Süre ${fmtTime(G.elapsed)}\n${RESCUE_NAME}'in sesi: ${clarityLabel(G.clarity)} · Yıkılan bina: ${G.destroyed} · Aradaki sağlam bina: ${G.blockers}` : '');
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
  if (!lois || !st) return;
  if (!st.lois) { lois.g.visible = false; return; }
  const Ls = st.lois;
  if (MODE === 'cok') {   // çok oyunculu: bulununca kaybolur, yeni turda yeni yerde belirir
    lois.g.visible = !Ls.rescued;
    if (Ls.rescued) return;
    if (!Ls.fall) lois.g.rotation.x = 0;
  } else if (Ls.rescued) {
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
  camera.fov += ((midtown && camMode === 'third' ? 56 : 70) + Math.min(vel.length() * 0.18, 18) - camera.fov) * (1 - Math.exp(-4 * dt));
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
    if (MODE === 'cok') mpFrame(dt);
    updateCameraView(dt);
    if (seaNormal) { seaNormal.offset.x = (nowS() * 0.004) % 1; seaNormal.offset.y = (nowS() * 0.0025) % 1; }
    if (seaU) seaU.uT.value = nowS();
    updateGulls(nowS());
    for (const o of shipObjs) o.userData.wake.visible = o.matrix.elements[13] > WATER_Y - 1.5;
    if (CITY.water) {   // su altı: mavi, yakın sis
      const under = camera.position.y < WATER_Y;
      if (under !== !!frame.under) {
        frame.under = under;
        if (under) { scene.fog.color.set(0x1d4f5e); frame.fogNF = [scene.fog.near, scene.fog.far]; scene.fog.near = 1; scene.fog.far = 70; }
        else { scene.fog.color.copy(FOG_COLOR); if (frame.fogNF) [scene.fog.near, scene.fog.far] = frame.fogNF; }
      }
    }
    updatePropViews(false);
    updateInteriorVis();
    compactResidents();
    updateLaserView();
    updateLoisView(dt);
    updateXrayView(dt, !!(st && st.xray));
    updateEnergyView();
    updatePounds(dt); updateDust(dt); updateBolts(dt); updateDrones(st && st.dr, dt); updateScoreView();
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
    pollPad(dt);
    sendInput();
  }
  if (outlook && simReady) {
    outlook.atmosphere(camera, scene.fog, qual.level, VIEW_MUL[qual.view]);
    outlook.refreshLight(renderer, SUN_DIR, now);
    sun.shadow.intensity = 1 - THREE.MathUtils.smoothstep(camera.position.y,365,485);
  }
  qual.frameN = (qual.frameN || 0) + 1;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = sun.shadow.intensity > 0 && (qual.shEvery <= 1 || qual.frameN % qual.shEvery === 0);
  const tR = performance.now();
  renderer.render(scene, camera);
  const rMs = performance.now() - tR;
  prof.render = Math.max(prof.render, rMs);
  if (rMs > 12 && prof.log) prof.log.push({ ms: +rMs.toFixed(1), progs: renderer.info.programs.length, geos: renderer.info.memory.geometries, tex: renderer.info.memory.textures, nm: prof.nm, calls: renderer.info.render.calls });
  prof.nm = 0;
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

window.__game = {
  prof, THREE, camera, renderer, scene, worker, player, pRender, staticMeshes, allB, get builtCount() { return builtCount; }, settings, qual, applyQuality, Sfx, keys, actions,
  fxStep: (dt) => { updatePounds(dt); updateDust(dt); updateBolts(dt); updateParticles(dt); updateDrones(st && st.dr, dt); }, dusts, droneObjs,
  cycleCam, get camMode() { return camMode; }, get st() { return st; }, get lois() { return lois; }, render: () => renderer.render(scene, camera),
  // simülasyon iş parçacığında kod çalıştır (test için): __game.sim('return S.pieces.size')
  sim(src) { const id = ++evalId; return new Promise((res) => { evalWait.set(id, res); worker.postMessage({ t: 'eval', id, src }); }); },
};
