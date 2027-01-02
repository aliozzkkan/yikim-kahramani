import {frontIndices,facingBox,districtCut} from './mobile-district.js?v=179';
import {roomMaterial,roomVisibility,skipPart} from './district-view.js?v=189';
import {createFacadeLod} from './facade-lod.js?v=172';
import {sections,detailStep,aerialNear} from './city-lod.js?v=172';
import {titanScale} from './titan-kit.js?v=171';
// =====================================================================
// ANA İŞ PARÇACIĞI: çizim, kamera, animasyon, ses, arayüz, girdi
// Fizik ve oyun mantığı sim.js (Web Worker) içinde ayrı iş parçacığında çalışır.
// =====================================================================
import * as THREE from './vendor/three.module.min.js';
import {carPose} from './carry.js?v=166';
import {addCityLayer,selectCityLayers,selectFloors,indexRoad,indexTerrain} from './city-visibility.js';
import {cinemaPass} from './cinema.js?v=188';
import {hybridRenderer} from './hybrid.js?v=188';
import {createMotionGuard} from './motion-view.js';
import { Sky } from './vendor/Sky.js';
import { mergeGeometries, mergeVertices } from './vendor/BufferGeometryUtils.js';
import { makeTerrain, mapFromUrl, mapFile, WATER_Y } from './terrain.js?v=183';
import { createGameWorker, resource } from './resources.js';

// =====================================================================
// GÖRSEL STİL: 'toon' (stilize: üç bantlı ışık, ressamsı zemin, sıcak palet) ya da 'real' (gerçekçi PBR).
// Yalnızca çizimi etkiler; fizik ve oyun kuralları aynıdır. Ayar değişince sayfa yeniden yüklenir.
// =====================================================================
import {istiklal} from './istiklal.js?v=182';
import {neighborhood} from './neighborhood.js?v=182';
import {trainingMap,rangeZone,rangeCamera,rangeAim} from './training.js?v=166';
const BLOCK=sel.mode==='mahalle', TRAINING=sel.mode==='antrenman';
import {steelView} from './steel-view.js?v=190';
import {sections as cutMeshes} from './lab-effects.js?v=190';
import {drills} from './lab-guides.js?v=190';
import {laboratory,labYaw,labPitch,furnishings} from './lab.js?v=188';
const LAB=BLOCK&&sel.district==='lab';
document.body.classList.toggle('lab',LAB);
const ISTIKLAL=BLOCK&&['istiklal','taksim'].includes(sel.district);
const avenue=LAB?laboratory():ISTIKLAL?istiklal(sel.district==='taksim'):null;
const districtName=avenue?.name??'Kül Meydanı';
const rangeVisuals=TRAINING?await import('./training-view.js?v=167'):null;
document.body.classList.toggle('training',TRAINING);
const MAP = TRAINING||BLOCK?'hollywood':mapFromUrl(location.href);
import { chapterFor,chapters } from './campaign.js?v=171';
import { encounters } from './encounter-view.js?v=171';
import {mappedKey,practiceHints} from './preferences.js?v=178';
import {matchStart,openingQuality} from './match-start.js?v=175';
import {povTarget,povShortcut} from './pov-camera.js?v=174';
import { useTouchPad, setPovFov, personalBest,restorePractice,career,finishChapter,settings, sel, refreshMenu, audioContext, loadError, play } from './menu.js?v=190';
const HERO_ID = sel.hero, MODE = sel.mode, DIFF = sel.diff;
const RIVAL=MODE==='arena'?sel.rival:'';
const STORY=MODE==='hikaye', DUEL=TRAINING||BLOCK||MODE==='arena'||STORY;
const VSTYLE = settings.vstyle;
let loaded, failed, simReady=false;
export const ready = new Promise((resolve,reject) => {loaded = resolve; failed = reject;});
// İşçi, harita isteği tamamlanmadan da hata verebilir. Menü modül
// yüklendiğinde aynı hatayı await ready ile görüntüler.
ready.catch(()=>{});
function startupError(stage,err) {
  return Object.assign(new Error(stage),{stage,name:err?.name||'Error',status:err?.status});
}
const TOON = VSTYLE === 'toon';
import {skyCycle} from './sky-cycle.js?v=166';
// Otomatik hava ve saat antrenmanda sabit kalsın. Elle seçilen ışığı koru.
const skySettings=TRAINING?Object.assign(Object.create(settings),{
  light:settings.light==='cycle'?'day':settings.light,
  weather:settings.weather==='auto'?'clear':settings.weather
}):settings;
const DUSK = !TOON && skySettings.light!=='day';
const cityVisuals = !TOON || MAP==='manhattan' ? await import('./midtown.js?v=173') : null;
const outlook = MAP === 'manhattan' ? cityVisuals : null;
const urban = TOON ? null : cityVisuals;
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
  // Yazılım çiziminde asfalt ve çim zaten gürültü dokusu içeriyor.
  if(software && !TOON && kind!=='terrain')return mat;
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

// =====================================================================
// Renderer / sahne / gökyüzü
// =====================================================================
const mobileScreen=matchMedia('(pointer: coarse)').matches || (navigator.maxTouchPoints>0&&matchMedia('(hover: none)').matches);
const compactScreen = mobileScreen || navigator.hardwareConcurrency <= 4;
const mobileDistrict=BLOCK&&mobileScreen;
let renderer;
try {
  const transfer=!!navigator.gpu&&window.isSecureContext&&
    (settings.graphics==='hybrid'||settings.graphics==='auto'&&!compactScreen);
  renderer = new THREE.WebGLRenderer({ alpha:transfer,premultipliedAlpha:!transfer,antialias: !compactScreen && (!settings.autoQuality && settings.quality < 2), powerPreference: 'high-performance' });
} catch (err) {
  throw startupError(/creating WebGL context/i.test(err.message)?'webgl':'renderer',err);
}
const gl = renderer.getContext();
let worker;
try {
  if (typeof WebAssembly==='undefined') throw new Error('WebAssembly');
  worker = createGameWorker({ v:190, harita: avenue?sel.district:MAP, mod: MODE, xp:STORY?career().xp:0, z: DIFF, dr: settings.drones ? 1 : 0, hero: HERO_ID,rakip:RIVAL,fair:settings.fairDuel?1:0 });
} catch (err) { throw startupError('worker',err); }
const initialMessages = [];
worker.onmessage = e => initialMessages.push(e);
worker.onerror = worker.onmessageerror = e => {
  e.preventDefault();
  worker.terminate();
  const err=startupError('worker',e.error);
  if(simReady) loadError(err); else failed(err);
};
let skipSample=true;
document.addEventListener('visibilitychange', () => {
  skipSample=true;
  worker.postMessage({t:'set', hidden:document.hidden});
});
const adapter = gl.getExtension('WEBGL_debug_renderer_info');
const software = !!adapter && /SwiftShader|llvmpipe|Software Rasterizer/i.test(gl.getParameter(adapter.UNMASKED_RENDERER_WEBGL));
const cinema=cinemaPass(renderer,!software && !TOON && !compactScreen,LAB);
const initialTier = settings.autoQuality ? (software ? 3 : compactScreen ? 2 : 1) : settings.quality;
const rivals=(!TRAINING && DUEL || MODE==='cok')?playableHeroes.filter(h=>h.id!==HERO_ID&&(!RIVAL||RIVAL===h.id)):[];
const rigsReady=Promise.all([prepareHero(HERO_ID,initialTier===3),...rivals.map(h=>prepareHero(h.id,true))]);
renderer.setPixelRatio(initialTier === 3 ? .7 : Math.min(devicePixelRatio, 1.2));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = !software;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = TOON ? THREE.NeutralToneMapping : THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = TOON ? 0.92 : midtown ? .85 : .83;
document.body.appendChild(renderer.domElement);
const graphics=hybridRenderer(renderer,cinema,settings,software,compactScreen);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(70, innerWidth / innerHeight, 0.1, 2500);
// Gün batımına yakın sıcak ışık (sahil şehri havası)
const azimuth=LAB?34:DUSK ? (MAP==='manhattan'?18:72) : 215;
const SUN_DIR=new THREE.Vector3().setFromSphericalCoords(1,THREE.MathUtils.degToRad(DUSK?81:66),THREE.MathUtils.degToRad(azimuth));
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
scene.add(cityVisuals ? cityVisuals.afternoon(SUN_DIR,TOON,!!outlook,DUSK) : makeToonSky());
if(!software && !TOON){
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  envScene.add(makeSky());
  scene.environment = pmrem.fromScene(envScene).texture;
  scene.environmentIntensity = DUSK ? .105 : midtown ? .115 : .185;
  pmrem.dispose();
}
scene.fog = new THREE.Fog(TOON ? (MAP === 'manhattan' ? 0xe4dccd : 0xe9dcc4) : MAP === 'istanbul' ? 0xc5cfd6 : MAP === 'manhattan' ? 0xc1d0e4 : 0xd8c7ab, 260, 1500);
const dayFog=scene.fog.color.clone();
if(DUSK)scene.fog.color.set(0xc5928c);
const FOG_COLOR = scene.fog.color.clone();

// Stilize: gölgede serin mavi, ışıkta sıcak altın
const hemi=DUSK ? new THREE.HemisphereLight(0x9bbaff,0xb47264,1.13) : TOON ? new THREE.HemisphereLight(0xbfd6f2, 0xb59c78, 1.9) : midtown ? new THREE.HemisphereLight(0xc1d8ff, 0xb39789, 1.77) : new THREE.HemisphereLight(0xb8d2ff, 0xc39266, 1.58);
scene.add(hemi);
const sun = TOON ? new THREE.DirectionalLight(0xffd6a0, 2.6) : new THREE.DirectionalLight(0xffe2b8, 3.4);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -140, right: 140, top: 140, bottom: -140, near: 1, far: 700 });
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = LAB?.016:.04;
if(LAB)sun.shadow.bias=-.000042;
if (urban) {
  sun.color.set(DUSK?0xffa264:0xffdbb6);
  sun.intensity = DUSK ? 3.15 : midtown ? 4.15 : 3.95;
}
scene.add(sun, sun.target);
const skyUpdate=urban && skyCycle(scene,camera,hemi,sun,SUN_DIR,azimuth,urban,skySettings,software,dayFog,STORY?chapterFor(MAP).startTime:0);
let wetSkills=false,climate={rain:0,wet:0,dusk:0,night:0};

// =====================================================================
// Ölçüler
// =====================================================================
const S = 4, H = 3.2, COLW = 0.55, BEAMH = 0.45, BEAMW = 0.45, SLABT = 0.22;
const CLEAR = H - BEAMH, PW = S - COLW;
const IDQ = new THREE.Quaternion();
const Y90=new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,1,0),Math.PI*.5);
const UP = new THREE.Vector3(0, 1, 0);
const _m = new THREE.Matrix4(), _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _v = new THREE.Vector3(), _s = new THREE.Vector3();
const nowS = () => performance.now() / 1000;
const rnd = (a = 1) => (Math.random() - 0.5) * 2 * a;
function mulberry32(a) {
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const rng = mulberry32(90028);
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
  t.anisotropy = mobileDistrict&&initialTier>=2?4:8;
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
        float width=max(fwidth(row),fwidth((vRP.x+vRP.z*.7)*1.35));
        float fr = fract(row);
        float cx = fract((vRP.x + vRP.z * 0.7) * 1.35 + floor(row) * 0.5);
        float tile = smoothstep(0.0, 0.16, fr) * (0.8 + 0.2 * smoothstep(0.0, 0.1, cx) * (1.-smoothstep(.88,1.,cx)));
        float vary = fract(sin(dot(floor(vec2(row, (vRP.x + vRP.z) * 1.35)), vec2(12.9898, 78.233))) * 43758.5453);
        diffuseColor.rgb *= mix((0.66 + 0.34 * tile) * (0.9 + 0.2 * vary),.955,smoothstep(.12,.68,width));`);
  };
  return m;
}
const ROOF_GEO = makeHipRoofGeo(), ROOF_MAT = tileRoofMaterial();
GEO.roof = ROOF_GEO;
// ---------------------------------------------------------------------
// Statik bina parçaları (yüz binlerce kutu) için hafif çizim:
//  * 8 köşeli kutu: normal kutu yüz başına ayrı köşe taşır (24 köşe). Düz yüzeylerde yüzey normali parça
//    gölgelendiricide türevlerden birebir aynı hesaplanabildiği için köşeler paylaşılır; köşe işleme yükü üçte bire iner.
//  * Doku koordinatı kutunun yerel konumundan üretilir (her yüz dokunun tamamını gösterir: eski görünümle aynı).
// ---------------------------------------------------------------------
function box8(w, h, d, full=false) {
  const g = new THREE.BufferGeometry(), P = [], N = [];
  for (let i = 0; i < 8; i++) {
    const v = new THREE.Vector3(i & 1 ? 0.5 : -0.5, i & 2 ? 0.5 : -0.5, i & 4 ? 0.5 : -0.5);
    P.push(v.x * w, v.y * h, v.z * d);
    v.normalize(); N.push(v.x, v.y, v.z);
  }
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(16), 2));
  g.setIndex(mobileDistrict&&!LAB&&!full?frontIndices:[1, 3, 7, 1, 7, 5, 0, 4, 6, 0, 6, 2, 2, 6, 7, 2, 7, 3, 0, 1, 5, 0, 5, 4, 4, 5, 7, 4, 7, 6, 0, 2, 3, 0, 3, 1]);
  g.computeBoundingSphere(); g.computeBoundingBox();
  return g;
}
function flatStatic(base, size) {
  // Büyük yıkımlarda binlerce parça için aynı basit ışık hesabı.
  const m = urban ? new THREE.MeshLambertMaterial({ map: base.map }) : base.clone();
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
  for (const n in g.attributes) if (n !== 'aChunk' && n !== 'aLot') delete g.attributes[n];
  g.dispose();
}
const SBOX = { col: box8(COLW, CLEAR, COLW), beam: box8(PW, BEAMH, BEAMW), slab: box8(S - BEAMW, SLABT, S - BEAMW), unit: box8(1, 1, 1) };
const STATIC_GEO = { col: SBOX.col, beam: SBOX.beam, slab: SBOX.slab, colI: SBOX.col, beamI: SBOX.beam, slabI: SBOX.slab,
  brick: SBOX.unit, stucco: SBOX.unit, metal: SBOX.unit, glass: mobileDistrict?box8(1,1,1,true):SBOX.unit, deco: SBOX.unit, roof: ROOF_GEO };
const boxTypes=new Set(['brick','stucco','col','beam','slab','metal','deco','colI','beamI','slabI']);
const boxDepth=mobileDistrict?facingBox(chunkPatch(new THREE.MeshDepthMaterial({depthPacking:THREE.RGBADepthPacking})),true):null;
const STATIC_MAT = { col: flatStatic(MAT.concrete, [COLW, CLEAR, COLW]), beam: flatStatic(MAT.concrete, [PW, BEAMH, BEAMW]), slab: flatStatic(MAT.concrete, [S - BEAMW, SLABT, S - BEAMW]),
  brick: flatStatic(MAT.brick, [1, 1, 1]), stucco: flatStatic(MAT.stucco, [1, 1, 1]), metal: flatStatic(MAT.metal, [1, 1, 1]), glass: flatStatic(MAT.glass, [1, 1, 1]), deco: flatStatic(MAT.deco, [1, 1, 1]), roof: tileRoofMaterial() };
import {districtView,signMaterial,plaza,tireShadows} from './neighborhood-view.js?v=182';
const drawDistrict=BLOCK?districtView(scene):null;
if(BLOCK){
  const signs=avenue?.buildings.map(b=>b.name),addresses=avenue?.buildings.map(b=>b.address);
  STATIC_GEO.marquee=UNIT;STATIC_MAT.marquee=signMaterial(signs,addresses,ISTIKLAL);
  STATIC_GEO.roomI=UNIT;STATIC_MAT.roomI=roomMaterial(signs,addresses,LAB);
}
const labTools=LAB?await import('./lab-view.js?v=190'):null;
let labSlice;
if(LAB){
  labSlice=await labTools.labBuilding(STATIC_GEO,STATIC_MAT,mobileDistrict,renderer);
  boxTypes.clear();
} else if (urban && !TRAINING) urban.finishPanels(STATIC_MAT,MAP,BLOCK?'mahalle':MAP);
const bridgeView=MAP==='istanbul'?await import('./bridge-view.js'):null;
bridgeView?.detailBridge(STATIC_MAT);
const cityLod=createFacadeLod();
const isAccent=type=>type==='deco'||type==='marquee';
for(const k in STATIC_MAT)cityLod.patch(chunkPatch(STATIC_MAT[k]),isAccent(k)?'accent':'panel');
STATIC_MAT.colI = STATIC_MAT.col; STATIC_MAT.beamI = STATIC_MAT.beam; STATIC_MAT.slabI = urban&&!LAB ? cityLod.patch(chunkPatch(flatStatic(MAT.concrete, [S - BEAMW, SLABT, S - BEAMW])),'panel') : STATIC_MAT.slab;
if(mobileDistrict)for(const mat of new Set([...boxTypes].map(key=>STATIC_MAT[key])))facingBox(mat);

// Gerçek harita (OpenStreetMap) + arazi (simülasyonla aynı formül: terrain.js)
async function loadCity() {
  if(LAB)return avenue;
  if(TRAINING)return trainingMap();
  if(ISTIKLAL){
    const [view,data,north]=await Promise.all([
      import('./istiklal-view.js?v=182'),
      fetch(resource('docs/istiklal/plan.json')).then(response=>response.json()),
      fetch(resource('docs/istiklal/taksim.json')).then(response=>response.json())
    ]);
    return {...avenue,createView:view.istiklalView,plan:data,north};
  }
  if(BLOCK)return neighborhood();
  let response;
  try { response=await fetch(resource(mapFile(MAP))); }
  catch (err) { throw startupError('city',err); }
  if(!response.ok)throw startupError('city',response);
  const city=await response.json().catch(err=>{throw startupError('data',err);});
  if(!city?.bounds || !Array.isArray(city.buildings) || !Array.isArray(city.roads))throw startupError('data');
  return expandCity(MAP,city);
}
const [CITY, landmarks, district] = await Promise.all([
  loadCity(),
  MAP!=='hollywood' ? import('./landmarks.js') : null,
  MAP==='manhattan' ? import('./midtown-streets.js') : MAP==='istanbul' ? import('./bosphorus.js') : null
]).catch(err=>{worker.terminate();throw err;});
import { setupCityMap } from './city-map.js?v=183';
import { expandCity } from './districts.js?v=166';
import { parkTypes } from './park-props.js?v=166';
import { buildVenues, makeParkModels, makeDistantTree } from './recreation.js?v=166';
import { zones, confine, fieldSize } from './flight-zone.js?v=188';
import { perimeterView } from './perimeter-view.js?v=182';
const zone=TRAINING?rangeZone:BLOCK?CITY.bounds:zones[MAP];
const showPerimeter=perimeterView(scene,zone,undefined,TRAINING?'Saha sınırı':undefined);
const mapDialog = document.getElementById('cityMap');
let decorations, streetDetails, navigatorMap, traffic;
const CB = CITY.bounds;
const TERR = makeTerrain(CITY);
const terrainH = TERR.terrainH;
const HSIZE = fieldSize;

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
  // Aynı atlasta solda halkalı gövde, sağda ana damar ve tek tek kıvrılan yaprakçıklar.
  // Alfa testi saydam yüzey sıralaması gerektirmez, gölgede de silueti korur.
  const rand = mulberry32(771);
  const map = canvasTex(512, ctx => {
    ctx.fillStyle = '#8c7866';
    ctx.fillRect(0, 0, 122, 512);
    for (let y = -8; y < 520; y += 7 + rand() * 6) {
      const bend = rand() * 5 - 2;
      for (const [shade, dy, line] of [['#49382e',0,2], ['#bea784',2,1.5]]) {
        ctx.beginPath(); ctx.moveTo(0,y+dy);
        ctx.bezierCurveTo(40,y+dy+bend,72,y+dy-bend,122,y+dy);
        ctx.strokeStyle=shade; ctx.lineWidth=line; ctx.stroke();
      }
    }
    for (let i = 0; i < 1200; i++) {
      ctx.fillStyle = rand() > .5 ? '#dec6a34a' : '#3e2c244d';
      ctx.fillRect(rand()*120,rand()*510,1+rand()*3,1+rand()*7);
    }
    ctx.translate(320,0);
    for (const sign of [-1,1]) {
      ctx.save(); ctx.scale(sign,1);
      for (let i=0; i<47; i++) {
        const t=i/47, y=44+t*411+rand()*4;
        const len=(36+137*Math.sin(Math.pow(t,.76)*Math.PI))*(.72+.28*rand());
        const tip=y+(1-t)*(51+43*rand())+28;
        ctx.fillStyle='hsl('+(75+rand()*22)+', '+(28+rand()*23)+'%, '+(29+rand()*23)+'%)';
        ctx.beginPath(); ctx.moveTo(-1,y);
        ctx.bezierCurveTo(len*.43,y+5,len*.73,tip-25,len,tip);
        ctx.bezierCurveTo(len*.75,tip-12,len*.47,y+19,-1,y+8);
        ctx.fill();
        ctx.beginPath(); ctx.moveTo(0,y+2);
        ctx.quadraticCurveTo(len*.6,y+13,len,tip);
        ctx.strokeStyle='#bad35c99'; ctx.lineWidth=1.55; ctx.stroke();
      }
      ctx.restore();
    }
    ctx.fillStyle='#a2a050';
    ctx.beginPath(); ctx.moveTo(-7,0); ctx.lineTo(0,504); ctx.lineTo(7,0); ctx.fill();
  });
  map.wrapS = map.wrapT = THREE.ClampToEdgeWrapping;
  map.anisotropy = 2;
  const pos=[], color=[], uv=[], index=[];
  const vertex = (x,y,z,u,v,c) => {
    pos.push(x,y,z); uv.push(u,v); color.push(c.r,c.g,c.b);
  };
  const strip = (i,n) => index.push(i,i+n,i+1,i+1,i+n,i+n+1);
  const trunk = [[0,.34],[.46,.29],[1.4,.23],[4,.196],[8,.165],[10.8,.19],[11.5,.43],[12,.32],[12.32,.08]];
  for (let j=0; j<trunk.length; j++) {
    const [y,r]=trunk[j];
    for (let i=0; i<=9; i++) {
      const a=i*2*Math.PI/9;
      if (j && i) strip(pos.length/3-11,10);
      vertex(.0022*y*y+r*Math.cos(a),y,r*Math.sin(a),.015+i*.022,1-y/12.32,
        C(0xffffff).multiplyScalar(j===0 ? .38 : j>4 ? .59 : 1));
    }
  }
  for (let n=0; n<23; n++) {
    const a=n*2.39996, s=Math.sin(a), c=Math.cos(a);
    const tier = n/22, dry = n>18;
    const spread = (dry ? 1.5 : 1.55+2.64*Math.sin(tier*3.6))*(.84+.16*rand());
    const lift = 2.65-6.2*tier, width=(dry ? .54 : .78)*(.85+.3*rand());
    const base = C(dry ? 0xffb29b : 0xeeffdf);
    for (let j=0; j<=4; j++) {
      const t=j/4, r=t*spread*(1+.48*(1-t)), y=12.15-.66*tier+lift*t+5.8*t*(1-t);
      for (let col=0; col<3; col++) {
        const h=col-1, across=h*width;
        if (j && col) strip(pos.length/3-4,3);
        const drop=Math.abs(h)*(.08+.18*t)+h*.11*Math.sin(a+t*3);
        vertex(.32+c*r-s*across, y-drop, s*r+c*across, .625+h*.36, 1-t,
          base.clone().multiplyScalar((.52+.66*t)*(1-.4*tier)*(h===0 ? 1 : .86)));
      }
    }
  }
  const geo=new THREE.BufferGeometry();
  geo.setIndex(index);
  for (const [key,data,k] of [['position',pos,3],['color',color,3],['uv',uv,2]]) geo.setAttribute(key,new THREE.Float32BufferAttribute(data,k));
  geo.computeVertexNormals();
  return [geo,stdMat({ map, vertexColors:true, roughness:.88, side:THREE.DoubleSide, alphaTest:.37 })];
}
function makeCarGeo() {
  // Jant, disk ve lastik aynı küçük dokuda. Düz parçalar beyaz köşeyi örnekler.
  const map = canvasTex(256, ctx => {
    ctx.fillStyle='#ffffff'; ctx.fillRect(0,0,256,256);
    ctx.fillStyle='#164c8e'; ctx.fillRect(1,1,5,12);
    ctx.fillStyle='#202738'; ctx.font='bold 9px sans-serif'; ctx.fillText('YK 07',9,10);
    ctx.translate(128,128);
    function disk(r,fill) {
      ctx.beginPath(); ctx.arc(0,0,r,0,Math.PI*2); ctx.fillStyle=fill; ctx.fill();
    }
    disk(134,'#17181a'); disk(119,'#26272a'); disk(111,'#191a1e');
    disk(93,'#aaaeb4'); disk(89,'#1a1e23'); disk(73,'#56565a'); disk(68,'#3e4247');
    ctx.fillStyle='#922c22'; ctx.fillRect(36,-26,28,48);
    for (let i=0;i<10;i++) {
      ctx.rotate(Math.PI/5);
      ctx.fillStyle=i%2 ? '#8e949a' : '#c7cbd0';
      ctx.beginPath(); ctx.moveTo(-7,12); ctx.lineTo(-4,91); ctx.lineTo(6,91); ctx.lineTo(9,12); ctx.fill();
      ctx.fillStyle='#e8ecef'; ctx.fillRect(-5,20,2,66);
    }
    disk(25,'#9da2a6'); disk(15,'#2d3238'); disk(10,'#c8ccd1');
    for (let i=0;i<5;i++) { ctx.rotate(.4*Math.PI); ctx.fillStyle='#2e3035'; ctx.fillRect(-3,16,6,6); }
  });
  map.anisotropy=2;
  const pos=[],uv=[],color=[],finish=[];
  // Boya maskesi, pürüzlülük ve ışık şiddeti aynı köşe özniteliğine paketlenir.
  // Böylece örnek rengi camı, lastikleri ve farları boyamaz.
  const paint=[0xffffff,1,.26], sill=[0x90969b,1,.48], rubber=[0x14161b,0,.87];
  const glass=[0x344451,0,.11], dark=[0x171e27,0,.28], chrome=[0xacb2bb,0,.22];
  const steel=[0x555b64,0,.43], white=[0xffffff,0,.51], lamp=[0xd9edff,0,.17,.64];
  const tail=[0xe40f06,0,.22,.32], marker=[0xff8f14,0,.21,.36];
  const normal=new THREE.Vector3(), a=new THREE.Vector3(), b=new THREE.Vector3(), c=new THREE.Vector3();
  const corner=(v,m)=>{
    pos.push(v[0],v[1],v[2]); uv.push(v[3]??.02,v[4]??.02);
    const tint=C(m[0]);
    color.push(tint.r,tint.g,tint.b);
    finish.push(m[1],m[2],m[3]||0);
  };
  // Sıralamayı dış normale göre seç. Arabanın altı, uçarken de kapalı görünür.
  const tri=(p,q,r,m,axis)=>{
    a.fromArray(p); b.fromArray(q).sub(a); c.fromArray(r).sub(a);
    if (normal.crossVectors(b,c).getComponent(Math.abs(axis)-1)*axis < 0) [q,r]=[r,q];
    corner(p,m); corner(q,m); corner(r,m);
  };
  const quad=(p,q,r,s,m,axis)=>{ tri(p,q,r,m,axis); tri(p,r,s,m,axis); };
  const roof=(x,y,z,X,Y,Z,m,axis=2)=>quad([x,y,-z],[x,y,z],[X,Y,Z],[X,Y,-Z],m,axis);
  const flank=(sign,x,y,z,X,Y,Z,m) => quad([x,y,z*sign],[X,y,z*sign],[X,Y,Z*sign],[x,Y,Z*sign],m,3*sign);
  // Boyuna kesitler tekerlek yuvalarını, kaput eğimini ve çamurluk omuzlarını oluşturur.
  const sections=[
    [-2.18,.24,.91,.76],[-2.04,.21,.97,.87],[-1.77,.2,.98,.905],
    [-1.73,.51,.99,.91],[-1.59,.68,.99,.915],[-1.37,.75,.99,.918],[-1.15,.68,.98,.915],[-1.01,.51,.97,.91],[-.97,.20,.97,.905],
    [.97,.2,.94,.905],[1.01,.51,.94,.91],[1.15,.68,.93,.915],[1.37,.75,.92,.918],[1.59,.68,.915,.915],[1.73,.51,.9,.91],
    [1.77,.2,.9,.905],[2.04,.21,.87,.87],[2.18,.24,.82,.76],
  ];
  function edge([x,floor,h,w],sign) {
    return [[x,floor,w*sign],[x,h-.13,w*sign],[x,h-.045,(w-.055)*sign],[x,h,(w-.17)*sign]];
  }
  for (let i=1;i<sections.length;i++) {
    const prev=sections[i-1],next=sections[i];
    for (const sign of [-1,1]) {
      const left=edge(prev,sign),right=edge(next,sign);
      for(let j=0;j<3;j++)quad(left[j],right[j],right[j+1],left[j+1],paint,sign*3);
    }
    roof(prev[0],prev[2],prev[3]-.17,next[0],next[2],next[3]-.17,paint);
  }
  const frameSteel=[0x636975,0,.58,.12],pan=[0x37404a,0,.62,.085];
  roof(-2.18,.24,.76,2.18,.24,.76,pan,-2);
  // Alt şasi, kutu kesitli traversler ve egzoz tüneli tek araç tamponunda.
  for(const x of [-1.37,-.78,-.26,.26,.78,1.37]){
    roof(x-.052,.164,.78,x+.052,.164,.78,frameSteel,-2);
    for(const s of [-1,1]){
      const X=x+s*.052;
      quad([X,.164,-.78],[X,.164,.78],[X,.24,.78],[X,.24,-.78],rubber,s);
    }
  }
  for(const z of [-.61,.16,.61]){
    const w=z===.16?.055:.089;
    quad([-2,.141,z-w],[2,.141,z-w],[2,.141,z+w],[-2,.141,z+w],z===.16?chrome:frameSteel,-2);
    for(const s of [-1,1])flank(s,-2,.14,(z+s*w)*s,2,.244,(z+s*w)*s,dark);
  }
  // A, B ve C sütunları, parçalı kapı camları ve ön/arka camlar.
  const windows=[
    [-1.58,-.98],[-1.27,-.88],[-.26,-.27],[-.16,-.16],[1.03,.41],[1.14,.49],
  ];
  for(const sign of [-1,1]) {
    const frame=([x,X])=>[[x,.924,.852*sign],[x,.993,.819*sign],[X,1.427,.666*sign],[X,1.478,.61*sign]];
    for(let i=1;i<windows.length;i++) {
      const p=frame(windows[i-1]), q=frame(windows[i]);
      quad(p[0],q[0],q[1],p[1],paint,sign*3);
      quad(p[1],q[1],q[2],p[2],i%2===0 ? glass : i===3 ? dark : paint,sign*3);
      quad(p[2],q[2],q[3],p[3],paint,sign*3);
    }
    flank(sign,-.975,.206,.906,.975,.29,.906,sill);
    flank(sign,-.207,.29,.909,-.191,.831,.909,dark);
    for(const x of [-.89,-.105]) flank(sign,x,.736,.912,x+.169,.769,.912,chrome);
    // Dikiz aynası
    flank(sign,.77,.955,.841,.89,1.024,.983,dark);
    flank(sign,.74,1.008,.99,.91,1.086,.969,paint);
    quad([.74,1.008,sign*.99],[.74,1.086,sign*.969],[.78,1.086,sign*.827],[.78,1.008,sign*.827],chrome,-1);
    quad([.91,1.008,sign*.99],[.91,1.086,sign*.969],[.86,1.086,sign*.827],[.86,1.008,sign*.827],paint,1);
    for (const x of [-1.37,1.37]) {
      // Dairesel dış yüz ve kabartmalı kauçuk sırtı. Görünmeyen iç yüzü atla.
      const tire=(i,z)=>{
        const t=i*Math.PI/7, dx=Math.cos(t), dy=Math.sin(t);
        return [x+dx*.351,.351+dy*.351,z*sign,.5+dx*.496,.5+dy*.496];
      };
      for (let i=0;i<14;i++) {
        const p=tire(i,.919), q=tire(i+1,.919);
        tri([x,.351,.919*sign,.5,.5],p,q,white,sign*3);
        const u=tire(i,.667), v=tire(i+1,.667);
        const axis=Math.abs(p[0]-x)>.24 ? Math.sign(p[0]-x) : 2*Math.sign(p[1]-.351);
        quad(p.slice(0,3),q.slice(0,3),v.slice(0,3),u.slice(0,3),rubber,axis);
      }
      flank(sign,x-.409,.205,.754,x+.409,.76,.754,rubber);
    }
  }
  roof(-1.58,.924,.852,-1.58,.993,.819,paint,-1);
  roof(-1.58,.993,.819,-.98,1.427,.666,glass);
  roof(-.98,1.427,.666,-.98,1.478,.61,paint,-1);
  roof(-.98,1.478,.61,.49,1.478,.61,paint);
  roof(.49,1.478,.61,.49,1.427,.666,paint,1);
  roof(.49,1.427,.666,1.14,.993,.819,glass);
  roof(1.14,.993,.819,1.14,.924,.852,paint,1);
  for (const sign of [-1,1]) {
    const face=(x,y,z,Y,Z,m)=>quad([x*sign,y,z],[x*sign,y,Z],[x*sign,Y,Z],[x*sign,Y,z],m,sign);
    const h=sign>0 ? .82 : .91;
    face(2.18,.24,-.76,h-.13,.76,paint);
    roof(sign*2.18,h-.13,.76,sign*2.18,h-.045,.705,paint,sign);
    roof(sign*2.18,h-.045,.705,sign*2.18,h,.59,paint,sign);
    face(2.184,.248,-.733,.335,.733,rubber);
    if (sign>0) {
      face(2.187,.31,-.521,.49,.521,dark);
      face(2.187,.546,-.382,.721,.382,rubber);
      for(const y of [.566,.615,.664,.711]) face(2.19,y,-.379,y+.012,.379,steel);
    } else face(2.184,.694,-.74,.756,.74,dark);
    for (const side of [-1,1]) {
      const y=sign>0 ? .61 : .694;
      face(2.19,y-.014,.39*side,y+.112,.718*side,dark);
      face(2.192,y,.41*side,y+.092,.699*side,sign>0?lamp:tail);
      face(2.194,y,.682*side,y+.091,.7*side,marker);
      face(2.192,.352,.573*side,.39,.711*side,sign>0?chrome:tail);
    }
    const badge=sign>0 ? .38 : .49;
    const plate=(i,j)=>[2.193*sign,badge+.11*j,(.211-.422*i)*sign,(1+i*40)/256,1-(13-12*j)/256];
    quad(plate(0,0),plate(0,1),plate(1,1),plate(1,0),white,sign);
  }
  const geo=new THREE.BufferGeometry();
  for(const [key,data,k] of [['position',pos,3],['color',color,3],['uv',uv,2],['finish',finish,3]]) geo.setAttribute(key,new THREE.Float32BufferAttribute(data,k));
  geo.computeVertexNormals();
  const mat=stdMat({map,vertexColors:true,metalness:.22,roughness:.3,envMapIntensity:1.7});
  mat.customProgramCacheKey=()=> 'sedan-v2';
  mat.onBeforeCompile=shader=>{
    shader.vertexShader='attribute vec3 finish; varying vec4 vSurface;\n'+shader.vertexShader.replace('#include <color_vertex>',`
      vColor = color;
      #ifdef USE_INSTANCING_COLOR
        vColor *= mix(vec3(1.0), instanceColor, finish.x);
      #endif
      vColor *= mix(1.,smoothstep(.1,.78,position.y)*.57+.43,finish.x);
      vSurface=vec4(finish.yz,finish.x,position.y);`);
    shader.fragmentShader='varying vec4 vSurface;\n'+shader.fragmentShader
      .replace('#include <roughnessmap_fragment>',`
        // Yakına savrulan araç kamera içine girince merkezi aç. Karoser
        // dış çizgisini koru, ilave saydam geçiş veya yeni malzeme kurma.
        if(vViewPosition.z<2.55){
          float edge=length(vViewPosition.xy)/max(.04,vViewPosition.z);
          float coverage=smoothstep(.38,2.55,vViewPosition.z)*.99;
          coverage=mix(coverage,1.,smoothstep(.14,.76,edge));
          float noise=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005837))));
          if(noise>coverage)discard;
        }
        float roughnessFactor=vSurface.x;`)
      .replace('#include <emissivemap_fragment>',`
        totalEmissiveRadiance+=vSurface.y*diffuseColor.rgb*${DUSK?'3.2':'1.'};
        if (vSurface.x < .12 || vSurface.z > .5) {
          vec3 eyeDir=normalize(vViewPosition);
          vec3 r=inverseTransformDirection(reflect(-eyeDir,normal),viewMatrix);
          float fresnel=pow(1.-clamp(dot(eyeDir,normal),0.,1.),3.);
          float hills=.08+.13*fract(dot(floor(r.xz*11.),vec2(.271,.593)));
          float sky=smoothstep(hills-.035,hills+.035,r.y);
          vec3 sheen=mix(vec3(.028,.021,.016),vec3(.26,.4,.55),sky);
          float glassMask=1.-vSurface.z;
          totalEmissiveRadiance+=sheen*(.04+.45*fresnel+.41*glassMask)*smoothstep(.24,1.6,vSurface.w);
        }`);
  };
  // Kaportada ve lastiklerde aynı konum, normal, boya ve UV'yi kullanan
  // köşeleri birleştir. Sert kenarlar ve jant dokusu ayrı kalır.
  // Aynı boya, cam ve far shader'ı uzaktaki otomobillerde de çalışır.
  // Hareket ve yıkım için her iki ayrıntı düzeyi aynı fizik matrisini izler.
  const near=mergeVertices(geo);
  pos.length=uv.length=color.length=finish.length=0;
  roof(-2.18,.23,.86,2.18,.23,.86,rubber,-2);
  roof(-2.18,.88,.86,-1.5,.94,.86,paint);
  roof(-1.5,.94,.86,-.94,1.47,.65,glass);
  roof(-.94,1.47,.65,.45,1.47,.65,paint);
  roof(.45,1.47,.65,1.12,.94,.86,glass);
  roof(1.12,.94,.86,2.18,.88,.86,paint);
  for(const s of [-1,1]){
    flank(s,-2.18,.23,.86,2.18,.94,.86,paint);
    quad([-1.5,.94,.86*s],[1.12,.94,.86*s],[.45,1.47,.65*s],[-.94,1.47,.65*s],glass,s*3);
    const x=2.18*s;
    quad([x,.23,-.86],[x,.23,.86],[x,.88,.86],[x,.88,-.86],paint,s);
    for(const side of [-1,1]){
      const z=.56*side, a=x+s*.01;
      quad([a,.58,z-.15],[a,.58,z+.15],[a,.75,z+.15],[a,.75,z-.15],s>0?lamp:tail,s);
      const wx=1.37*side;
      flank(s,wx-.31,0,.88,wx+.31,.58,.88,rubber);
    }
  }
  const far=new THREE.BufferGeometry();
  for(const [key,data,size] of [['position',pos,3],['color',color,3],['uv',uv,2],['finish',finish,3]])
    far.setAttribute(key,new THREE.Float32BufferAttribute(data,size));
  far.computeVertexNormals();
  return [near,mat,mergeVertices(far)];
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
const lightDebris=initialTier>=2;
const cutSurface=MAT.concrete.clone();
cutSurface.vertexColors=true;
cutSurface.flatShading=true;
const KIND_RENDER = {
  col: [GEO.col, MAT.concrete], beam: [GEO.beam, MAT.concrete], slab: [GEO.slab, MAT.concrete],
  colPart: [splitConcrete('colPart',COLW,CLEAR/3,COLW,lightDebris), cutSurface],
  beamHalf: [splitConcrete('beamHalf',PW/2,BEAMH,BEAMW,lightDebris), cutSurface],
  slabQ: [splitConcrete('slabQ',(S-BEAMW)/2,SLABT,(S-BEAMW)/2,lightDebris), cutSurface],
  rubble: [new THREE.IcosahedronGeometry(0.3, 0), MAT.rubble],
  rebar: [new THREE.CylinderGeometry(0.035, 0.035, 1.8, 5), MAT.steel],
  brick: [UNIT, MAT.brick], stucco: [UNIT, MAT.stucco], metal: [UNIT, MAT.metal],
};
labTools?.labPieces(KIND_RENDER,STATIC_GEO);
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
  ...makeParkModels(),
  palm: MAP === 'hollywood' ? makePalmGeo() : urban ? urban.elm() : [makeTreeGeo(), stdMat({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide })],
  car: makeCarGeo(),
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
  return c;
}
// Panoları tek atlasla çiz. Arka yüz ve taşıyıcılar alttaki metal renk şeridini örnekler.
function addBillboards(ads) {
  const atlas = document.createElement('canvas');
  atlas.width=1024; atlas.height=1024;
  const ctx=atlas.getContext('2d');
  ctx.fillStyle='#464955'; ctx.fillRect(0,0,1024,1024);
  ADS.forEach((ad,i)=>ctx.drawImage(adTexture(ad), i%2*512, Math.floor(i/2)*224));
  const map=new THREE.CanvasTexture(atlas);
  map.colorSpace=THREE.SRGBColorSpace;
  const board=new THREE.BoxGeometry(8,3.2,.2).translate(0,4.4,0);
  const geo=mergeGeometries([board,...[-2.5,2.5].map(x=>new THREE.BoxGeometry(.2,3,.2).translate(x,1.5,0))]);
  const uv=geo.attributes.uv;
  // İki ön yüz üçgeni (+Z) dışında UV sabit.
  for(let i=0;i<uv.count;i++) {
    if(i>=16 && i<20) uv.setXY(i,(2+uv.getX(i)*508)/1024,1-(198-uv.getY(i)*196)/1024);
    else uv.setXY(i,.5,.05);
  }
  const offsets=new Float32Array(ads.length*2);
  const material=stdMat({map,roughness:.64});
  material.onBeforeCompile=sh=>{
    sh.vertexShader='attribute vec2 adOffset;\n'+sh.vertexShader.replace('#include <uv_vertex>',
      '#include <uv_vertex>\n if(uv.y>.5) vMapUv+=adOffset;');
  };
  geo.setAttribute('adOffset',new THREE.InstancedBufferAttribute(offsets,2));
  const batch=new THREE.InstancedMesh(geo,material,ads.length);
  batch.frustumCulled=false; batch.castShadow=true; batch.name='Reklam panoları';
  ads.forEach((o,slot)=>{
    const i=o.data.ad;
    offsets[slot*2]=i%2*.5; offsets[slot*2+1]=-Math.floor(i/2)*224/1024;
    const matrix=new THREE.Matrix4().fromArray(o.m);
    batch.setMatrixAt(slot,matrix);
    meshPropObjs[o.id]={batch,slot,matrix};
  });
  scene.add(batch);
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
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.ClampToEdgeWrapping; t.wrapT = THREE.RepeatWrapping; t.anisotropy = mobileDistrict&&initialTier>=2?4:16;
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
  return indexRoad(g);
}
function groundMat(map, order) {
  if(software && !TOON)return new THREE.MeshLambertMaterial({
    map,polygonOffset:true,polygonOffsetFactor:-order,polygonOffsetUnits:-order*2
  });
  return stdMat({ map, roughness: 0.92, polygonOffset: true, polygonOffsetFactor: -order, polygonOffsetUnits: -order * 2 });
}
const sm01 = (t) => THREE.MathUtils.smoothstep(t, 0, 1);
// Harita dışındaki yamaçlar: binlerce ev (pencereli duvar + kiremit çatı) ve ağaç kümeleri.
// Fiziği yok, yalnızca görüntü; 3 çizim çağrısı.

function buildHillCity() {
  const la=MAP==='hollywood';
  const MAXH=BLOCK?300:software?3600:11500, MAXT=BLOCK?130:software?1700:5800, R=BLOCK?365:3300;
  const parcels=new Set();
  const walls = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), imposters.material, MAXH);
  if(urban) walls.geometry.setAttribute('style',new THREE.InstancedBufferAttribute(Float32Array.from({length:MAXH},(_,i)=>4+i%4),1));
  const roofs = new THREE.InstancedMesh(ROOF_GEO, ROOF_MAT, MAXH);
  const trees = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), stdMat({ color: 0xffffff, roughness: 1, flatShading: true }), MAXT);
  const wallC = ['#e9dccb', '#d9c3a5', '#e4d2b5', '#c9ccd0', '#efe6d6', '#d6b49a', '#cfd8d0', '#e3c9b5', '#f2efe8', '#bfa58a'].map((c) => new THREE.Color(c));
  const roofC = ['#b3532f', '#a9472a', '#bd6038', '#9c4529', '#8e3f28', '#7c6f66'].map((c) => new THREE.Color(c));
  const rng2 = (() => { let a = 1234567; return () => { a = (a * 16807) % 2147483647; return a / 2147483647; }; })();
  const noiseG = (x, z) => Math.sin(x * 0.006 + 1.3) * Math.cos(z * 0.0055 + 0.4) + 0.5 * Math.sin(x * 0.017 - z * 0.013);
  let nh = 0, nt = 0;
  const q = new THREE.Quaternion(), p = new THREE.Vector3(), sc = new THREE.Vector3(), m = new THREE.Matrix4();
  for (let tries = 0; tries < (BLOCK?1800:160000) && (nh < MAXH || nt < MAXT); tries++) {
    const a = rng2() * Math.PI * 2, rr = Math.sqrt(rng2()) * R;
    let x=Math.cos(a)*rr,z=Math.sin(a)*rr;
    // Hollywood'da ufuktaki bloklar da bulvarın ızgarasını takip etsin.
    if(la){
      if(!BLOCK&&z<CB.minZ)continue;
      const i=Math.round(x/33),j=Math.round(z/29);
      x=i*33;z=j*29;
      if(!BLOCK && (i%5===0 || j%4===0 || (software && (Math.abs(x)>2550||z>2070))))continue;
      const id=i*512+j;
      if(parcels.has(id))continue;
      parcels.add(id);
    }
    if (x > zone.minX - 25 && x < zone.maxX + 25 && z > zone.minZ - 25 && z < zone.maxZ + 25) continue;
    const y = terrainH(x, z);
    if ((!la && y < 1.2) || TERR.waterAt(x, z) > 0.05) continue;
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
    const w=(la?15:8)+rng2()*8,d=(la?14:8)+rng2()*6;
    const core=la && noiseG(x*.4,z*.4)<-.45;
    const h=3.2*(2+Math.floor(rng2()*(core?18:la?7:4)));
    const yaw=la?0:Math.round(rng2()*4)*(Math.PI/2)+(rng2()-.5)*.5;
    q.setFromAxisAngle(UP, yaw);
    walls.setMatrixAt(nh, m.compose(p.set(x, y - 2, z), q, sc.set(w, h + 2, d)));
    walls.setColorAt(nh, wallC[Math.floor(rng2() * wallC.length)]);
    const rh = la && h>16 ? .45 : Math.min(w,d)*.28;
    roofs.setMatrixAt(nh, m.compose(p.set(x, y + h, z), q, sc.set(w + 0.8, rh, d + 0.8)));
    roofs.setColorAt(nh, la && h>16 ? new THREE.Color(0x737177) : roofC[Math.floor(rng2() * roofC.length)].clone().offsetHSL(0, 0, (rng2() - 0.5) * 0.06));
    nh++;
  }
  walls.count = roofs.count = nh; trees.count = nt;
  for (const mm of [walls, roofs, trees]) {
    mm.receiveShadow=true;
    addCityLayer(scene,mm,485);
  }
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
  boats.userData.moored = true;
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
      .replace('#include <normal_fragment_maps>', THREE.ShaderChunk.normal_fragment_maps)
      .replace('vec3 mapN = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0;', `vec3 n1 = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0;
        vec3 n2 = texture2D( normalMap, vNormalMapUv * 0.31 + vec2(uT * -0.0017, uT * 0.0029) ).xyz * 2.0 - 1.0;
        vec3 n3 = texture2D( normalMap, vNormalMapUv * 2.7 + vec2(uT * 0.011, uT * 0.006) ).xyz * 2.0 - 1.0;
        vec3 mapN = normalize(vec3(n1.xy + n2.xy * 0.9 + n3.xy * 0.35, n1.z * n2.z));`);
    if (urban) {
      sh.uniforms.seaSky={value:urban.skyTexture};
      sh.uniforms.seaSun={value:SUN_DIR};
      sh.uniforms.moonLight=urban.night;
      sh.fragmentShader=sh.fragmentShader.replace('#include <common>',
        '#include <common>\n uniform sampler2D seaSky; uniform vec3 seaSun; uniform float moonLight;')
        .replace('#include <opaque_fragment>',`
          vec3 eyeDir=normalize(vSP-cameraPosition);
          vec3 waveNormal=inverseTransformDirection(normal,viewMatrix);
          vec3 refl=reflect(eyeDir,waveNormal);
          vec2 skyUv=vec2(atan(refl.x,refl.z)/3.14159265+.4,clamp(refl.y*.95,.012,.96));
          vec3 reflectedSky=texture2D(seaSky,skyUv).rgb;
          float grazing=pow(1.-clamp(dot(waveNormal,-eyeDir),0.,1.),3.);
          outgoingLight=mix(outgoingLight,reflectedSky,.08+.56*grazing);
          outgoingLight*=mix(vec3(1.),vec3(.04,.10,.23),moonLight);
          outgoingLight+=mix(vec3(1.,.73,.38),vec3(.21,.49,.97),moonLight)*pow(max(dot(refl,seaSun),0.),240.)*2.3;
          #include <opaque_fragment>`);
    }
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
import {streetProfile} from './street-profile.js?v=169';
let distantTraffic,curbs;
import { detailStreets } from "./streets.js";
let drawTraining;
const exposedSteel=BLOCK&&!ISTIKLAL?steelView(scene,mobileDistrict):null;
const squareCuts=exposedSteel&&!LAB?cutMeshes(scene,mobileDistrict):null;
const labCloud=labTools?.labClouds(scene,mobileDistrict,!software&&!mobileScreen&&initialTier<2,labSlice);
const yard=LAB?await import('./lab-yard.js?v=183'):null;
let avenueView;
function buildGround() {
  if(LAB){avenueView=yard.labYard(scene,mobileDistrict);return;}
  if(ISTIKLAL){
    avenueView=CITY.createView(scene,CITY,mobileDistrict,urban?.elm());
    return;
  }
  if(TRAINING){
    drawTraining=rangeVisuals.trainingView(scene,camera);
    worker.postMessage({t:'set',practice:{profile:settings.practice,anchor:settings.anchor,online:settings.onlineRules}});
    return;
  }
  // şehir tabanı (parsel zemini)
  const baseTex = canvasTex(256, (x, n) => { x.fillStyle = '#8f8b81'; x.fillRect(0, 0, n, n); noise(x, n, 26); }, (CB.maxX - CB.minX) / 12);
  let base;
  if (outlook) {
    // Yeni çevre sokakları da oynanabilir zemin üzerinde kalır.
    const w=CB.maxX-CB.minX+26,d=CB.maxZ-CB.minZ+26;
    baseTex.repeat.set(w/12,d/12);
    base = new THREE.Mesh(new THREE.PlaneGeometry(w,d).rotateX(-Math.PI/2),
      new THREE.MeshLambertMaterial({map:baseTex}));
    base.position.set((CB.minX+CB.maxX)/2,0,(CB.minZ+CB.maxZ)/2);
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
  // Manhattan'ın eski kıyı maskesi, yeni rıhtımın altında delik açmasın.
  cityVisuals?.shade(base.material);
  // Özellikle eğik bakışta derinlik eşitliğini yakın katman kazanır.
  // Meydanda opak cephe ve yollar derinlik tamponunu önce doldursun.
  // Arkalarında kalan kaldırım, zemin ve arazi piksellerini boyamaya gerek yok.
  base.renderOrder=mobileDistrict?6:-6;
  base.receiveShadow = true;
  scene.add(base);
  buildVenues(scene,CITY.sites,software);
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
    if (urban) urban.shade(mesh.material);
    mesh.renderOrder=mobileDistrict?5:-5;
    mesh.position.y = 0.015; mesh.receiveShadow = true;
    scene.add(mesh);
  }
  if (grassMat.map) grassMat.map.wrapS = grassMat.map.wrapT = THREE.RepeatWrapping;
  // kaldırımlar (cadde ve sokakların iki yanında)
  const walks = [];
  const streets = outlook ? CITY.roads.filter(r => !r.name?.includes('Tunnel')) : CITY.roads;
  for (const r of streets) if (r.c === 'major' || r.c === 'minor') walks.push({ pts: r.pts, w: r.w + 6.4 });
  const wm = new THREE.Mesh(ribbon(walks, 0.03, 3), groundMat(ROAD_TEX.walk, 2)); wm.userData.roadClass='walk'; wm.renderOrder=mobileDistrict?3:-4; wm.receiveShadow = true; scene.add(wm);
  // yollar (türe göre doku)
  for (const c of ['service', 'minor', 'major', 'foot']) {
    const list = streets.filter((r) => r.c === c);
    const paths = midtown && c === 'foot' ? list.map(r =>
      r.w > 3 && r.pts.every(([x,z]) => x > -115 && x < 57 && z > -23 && z < 115)
        ? { ...r, w: 2.6 } : r) : list;
    const m = new THREE.Mesh(ribbon(paths, c === 'foot' ? 0.035 : 0.05, c === 'major' ? 9 : 6), groundMat(ROAD_TEX[c], c === 'foot' ? 3 : 4));
    if (urban) {
      if(c!=='foot')urban.asphalt(m.material,SUN_DIR);
      urban.shade(m.material);
    }
    m.userData.roadClass = c; m.renderOrder=c==='foot'?-3:1; m.receiveShadow = true; scene.add(m);
  }
  if (urban) {
    detailStreets(scene,streets,MAP,initialTier);
    curbs=streetProfile(scene,streets,BLOCK?'mahalle':MAP,TERR);
    urban.shade(wm.material);
    urban.crossings(scene, streets);
    if(!BLOCK)distantTraffic = urban.distantCars(scene, streets);
  }
  if (outlook) {
    outlook.districts(scene,zone);
    return;
  }
  // Hollywood Blvd: Walk of Fame yıldızları (iki kaldırımda)
  const starL = [];
  for (const P of CITY.blvd) for (const side of [-1, 1]) starL.push({ pts: P, w: 1.9, off: side * 11.4 });
  const sm2 = new THREE.Mesh(ribbon(starL, 0.06, 1.9), groundMat(ROAD_TEX.stars, 5)); sm2.receiveShadow = true; scene.add(sm2);
  // arazi (şehrin dışı: kuzeyde Hollywood tepeleri)
  const TS = BLOCK?1200:CITY.water ? 7000 : 7200, TN = BLOCK?42:CITY.water ? (software?160:280) : (software?114:208);   // İstanbul: tepeler ufka kadar uzansın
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
  const terr = new THREE.Mesh(indexTerrain(geo), paintSurface(stdMat({ vertexColors: true, roughness: 1 }), 'terrain'));
  terr.renderOrder=mobileDistrict?7:-7;
  terr.receiveShadow = true;
  scene.add(terr);
  if(BLOCK){plaza(scene);buildHillCity();return;}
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
  bushes.count = Math.min(n,software?400:2500);
  scene.add(bushes);
  buildHillCity();
  if (CITY.water) buildMooredBoats();

}

import {footShadows,snapSun} from './foot-shadows.js?v=166';
import {contactTime} from './combat.js?v=185';
import { makeHero, lightFighters, prepareHero, poseHero as poseFighter, beamOrigin, prepareFighters } from './fighters.js';
import {heroLight} from './heroes/light.js?v=166';
import {skillView} from './skill-view.js?v=186';
import {pressure} from './compression-wave.js?v=183';
const pressureFX=pressure(scene);
const skills=skillView(scene,software);
const contacts=footShadows(scene,camera,TERR,renderer.shadowMap.enabled);
const signature=heroLight(scene,software?360:720);
await rigsReady;
const hero = makeHero(HERO_ID, {lite:initialTier===3});
if (DUEL || MODE === 'cok') prepareFighters(rivals);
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
function poseHero(dt, speed, blend, t, h = hero, punch = punchAnim, state) {
  poseFighter(dt, speed, blend, t, h, punch, state);
}

// =====================================================================
// Parçacıklar
// =====================================================================
const SPARK = new THREE.Color(0xffa040);
import {ballisticPoints} from './ballistic.js?v=168';
const fragments=ballisticPoints(scene,software?1700:5800);
function spawnParticles(at,n,color,speed,life,grav){
  if(graphics.active&&life>0&&life<3.5&&graphics.emit(4,at.x,at.y,at.z,n,speed,life,
    TERR.terrainH(at.x,at.z),color.r,color.g,color.b,0,0,grav))return;
  fragments.add(at,n,color,speed,life,grav);
}
import {impactFX,sparkTrails} from './impact-fx.js?v=186';
const sparks=sparkTrails(scene,camera,software,TERR);
import { roadLights } from './street-light.js?v=166';
import { fractures } from './fracture-fx.js?v=183';
const illuminate=urban && !TRAINING ? roadLights(scene,camera):null;
const debris=fractures(scene,camera,TERR,software);
const impacts=impactFX(scene,camera,TERR,software,settings);
import {masonry,splitConcrete} from './rubble.js?v=184';
const dusts=impacts.slots,spawnDust=impacts.dust;
import {stressView} from './stress-view.js?v=183';
const stressFX=TRAINING?null:stressView(scene,software);
const masonryFX=!TRAINING?masonry(scene,camera,TERR,software,spawnDust,LAB?9.81:22):null;
function updateDust(dt) {
  impacts.step(dt,qual.level);
  debris.step(dt,qual.level);
  exposedSteel?.step(dt);labCloud?.step(dt);
  masonryFX?.step(dt,qual.level);stressFX?.update();
  sparks.step(dt,qual.level);
}
// Konumları işçi belirler. Çizimdeki yatış ve dönen pervaneler fiziği değiştirmez.
import { makeDroneModel } from './fighters.js';
import { makeTracers } from './ordnance.js?v=171';
const droneObjs = [], droneLocal = new THREE.Vector3(), droneInv = new THREE.Quaternion();
function updateDrones(dr, dt) {
  const n = dr ? dr.length / 4 : 0;
  while (droneObjs.length < n) {
    const drone = makeDroneModel(droneObjs.length % 3);
    droneObjs.push(drone);
    scene.add(drone);
  }
  for (let i = 0; i < droneObjs.length; i++) {
    const g = droneObjs[i];
    if (i >= n || dr[i * 4 + 3] <= 0) { g.visible = false; continue; }
    _v.fromArray(dr, i * 4);
    if (!g.visible || g.position.distanceToSquared(_v) > 900) g.position.copy(_v);
    else g.position.lerp(_v, 1 - Math.exp(-18 * dt));
    g.visible = true;
    g.lookAt(pRender);
    droneLocal.subVectors(_v,g.position).applyQuaternion(droneInv.copy(g.quaternion).invert());
    g.userData.animate(dt, THREE.MathUtils.clamp(-droneLocal.x * .33, -.42, .42));
  }
}
const tracers=makeTracers(scene,(pos,slot)=>{
  const strength=slot===0?1.12:.72;
  impacts.blast(pos,strength,'rocket');
  sparks.burst(pos,1.16,0x6affcf);
  debris.impact(pos.x,pos.y,pos.z,4,strength);
  Sfx.boom(pos,strength,'rocket');
});
const followEmitter=out=>beamOrigin(hero,1,out);
const launchPorts=[-1,1,-1].map((side,i)=>out=>{
  hero.kit[side<0?0:1].localToWorld(out.set(i===2?-.034:0,i===2?.032:.085,-.117));
});
function spawnBolt(a,b,color,slot=-1,local=false) {
  const follow=local?(slot<0?followEmitter:launchPorts[slot]):null;
  tracers.emit(a,b,color,follow,slot);
  if(slot<=0)Sfx.zap(a);
}
function updateBolts(dt) { tracers.update(dt,camera); }
// Basınç dalgasını zemine yay. Toz, cephe geçtikten sonra da rüzgârla sürüklenir.
const pounds=[];
function spawnPound(x,y,z,radius){
  if(pounds.length>=6) pounds.shift();
  pounds.push({x,y:Math.max(y,terrainH(x,z))+.12,z,radius,dt:0,duration:Math.max(.38,radius/115),angle:0});
  impacts.wave(x,y,z,radius);
  spawnParticles(new THREE.Vector3(x,y,z),Math.min(220,40+radius*2),SPARK,12+radius*.2,1.5,14);
}
function updatePounds(dt){
  for(let j=pounds.length-1;j>=0;j--){
    const p=pounds[j];p.dt+=dt;
    const f=Math.min(1,p.dt/p.duration),r=f*p.radius;
    const limit=Math.min(24,4+Math.round(p.radius*.25));
    while(p.angle<f*limit){
      const angle=p.angle++*2.4;
      spawnDust(p.x+Math.cos(angle)*r,p.y,p.z+Math.sin(angle)*r,Math.min(24,4+p.radius*.12));
    }
    if(f>=1)pounds.splice(j,1);
  }
}
function spawnRing(p){ impacts.wave(p.x,p.y,p.z,14); }
import {sonic as solarPulse} from './solar-kit.js?v=186';
import {solarRays} from './solar-rays.js?v=190';
const rays=solarRays(scene);
const heatLight = new THREE.PointLight(hero.beamColor, 0, 18, 1.5);
scene.add(heatLight);

// =====================================================================
// SES EFEKTLERİ (Web Audio ile sentezlenir; dosya yok)
// =====================================================================
import { soundscape } from './soundscape.js';
let labSound;
const Sfx = (() => {
  let ctx = null, master = null, noiseBuf = null, laserG = null, laserHiss = null, windG = null, windF = null;
  let lasing=false,laserFilter;
  let voices = [], thanksBuf = null, roomIR = null;
  let rainGain;
  let field, masterLevel=0, lastWind=-1, nextMusic=0, chord, lastScan=false;
  let synthCount=0, voiceUntil=0;
  const last = {};
  const ok = (name, gap) => { const t = performance.now(); if (last[name] && t - last[name] < gap) return false; last[name] = t; return true; };
  function init() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume().catch(()=>{});
      return;
    }
    const Context = window.AudioContext || window.webkitAudioContext;
    if (!audioContext && !Context) return;
    try { ctx = audioContext || new Context(); } catch { return; }
    if (ctx.state === 'suspended') ctx.resume().catch(()=>{});
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -13; comp.ratio.value = 7;
    comp.attack.value = .003; comp.release.value = .21;
    master = ctx.createGain(); master.gain.value = 0;
    field = soundscape(ctx,master,camera,TERR,MAP,motionGuard.occlusion);
    if(LAB)labSound=labTools.labAcoustics(ctx,master);
    // Üst üste gelen darbelerin çok kısa tepeleri kompresörü aşabilir.
    const limiter=ctx.createWaveShaper();
    limiter.curve=Float32Array.from({length:1025},(_,i)=>{
      const x=i/512-1, level=Math.abs(x);
      return level<=.68 ? x : Math.sign(x)*(.68+.26*Math.tanh((level-.68)/.26));
    });
    master.connect(comp); comp.connect(limiter); limiter.connect(ctx.destination);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    // sürekli sesler: rüzgâr + lazer
    const rainFilter=ctx.createBiquadFilter();
    rainFilter.type='highpass';rainFilter.frequency.value=1600;
    rainGain=ctx.createGain();rainGain.gain.value=0;
    loopNoise().connect(rainFilter).connect(rainGain).connect(master);
    const wn = loopNoise();
    windF = ctx.createBiquadFilter(); windF.type = 'bandpass'; windF.frequency.value = 500; windF.Q.value = 0.7;
    windG = ctx.createGain(); windG.gain.value = 0;
    wn.connect(windF); windF.connect(windG); windG.connect(master);
    if(HERO_ID==='solar'){
      const base=121,pulse=31,depth=12,cutoff=2310;
      const o1 = ctx.createOscillator(); o1.type = 'sawtooth'; o1.frequency.value = base;
      const o2 = ctx.createOscillator(); o2.type = 'square'; o2.frequency.value = base*2.012;
      const lfo = ctx.createOscillator(); lfo.frequency.value = pulse; const lfoG = ctx.createGain(); lfoG.gain.value = depth;
      lfo.connect(lfoG); lfoG.connect(o1.frequency); lfoG.connect(o2.frequency);
      const lf = laserFilter=ctx.createBiquadFilter(); lf.type = 'lowpass'; lf.frequency.value = cutoff;
      laserG = ctx.createGain(); laserG.gain.value = 0;
      o1.connect(lf); o2.connect(lf); lf.connect(laserG); laserG.connect(master);
      const hn = loopNoise(); const hf = ctx.createBiquadFilter(); hf.type = 'highpass'; hf.frequency.value = 3500;
      laserHiss = ctx.createGain(); laserHiss.gain.value = 0;
      hn.connect(hf); hf.connect(laserHiss); laserHiss.connect(master);
      o1.start(); o2.start(); lfo.start();
    }
    setVolume(settings.volume);
    document.addEventListener('visibilitychange',()=>setVolume(settings.volume));
    if(MODE === 'gorev' || MODE === 'cok') {
      roomIR = makeIR(1.7, 3.2);
      loadVoices();
    }
  }
  function setVolume(v) {
    if (!master) return;
    masterLevel = document.hidden ? 0 : Math.max(0,Math.min(1,Number(v)/100||0));
    field.mute(!masterLevel);
    field.setAmbience(settings.ambience);
    lastWind=-1;
    master.gain.setTargetAtTime(masterLevel * .74,ctx.currentTime,.018);
  }
  function sample(name,pos,size) {
    return field?.play(name,pos,size);
  }
  // Lois'in gerçek kayıtları (macOS Türkçe sesiyle üretilmiş WAV dosyaları)
  async function loadVoices() {
    const load = async (u) => ctx.decodeAudioData(await (await fetch(resource(u))).arrayBuffer());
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
    if (!ctx || !masterLevel || ctx.state !== 'running' || synthCount >= 12) return;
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
    synthCount++; s.onended = () => synthCount--;
    s.loop = true; s.start(t, Math.random()); s.stop(t + dur + 0.05);
  }
  function tone({ f0 = 200, f1 = null, dur = 0.3, type = 'sine', gain = 0.4, pos = null, delay = 0, attack = 0.005 }) {
    if (!ctx || !masterLevel || ctx.state !== 'running' || synthCount >= 12) return;
    const g0 = gain * att(pos);
    if (g0 < 0.01) return;
    const t = ctx.currentTime + delay;
    const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, t);
    if (f1) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(g0, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    synthCount++; o.onended = () => synthCount--;
    o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.05);
  }
  return {
    init,
    get ready() { return !!ctx; },
    get stats() { return {...field?.stats, synthCount, volume:masterLevel, state:ctx?.state}; },
    tram(pos,bell){
      if(!settings.ambience)return;
      const level=settings.ambience/100;
      if(bell){
        for(const delay of [0,.21]){
          tone({pos,f0:1126,f1:1118,gain:.33*level,delay,dur:1.1});
          tone({pos,f0:2742,f1:2736,gain:.12*level,delay,dur:.48});
          tone({pos,f0:1750,gain:.05*level,delay,dur:.37});
        }
      }else{
        noise({pos,type:'bandpass',freq:392,sweep:175,dur:.29,gain:.15*level,q:1.5});
        tone({pos,f0:134,f1:57,dur:.18,gain:.14*level,delay:.065});
      }
    },
    startSignal(n){
      tone({f0:n?490:870,f1:n?480:920,dur:n?.12:.32,type:'sine',gain:.14});
    },
    circle(phase){
      noise({type:'bandpass',freq:1100,sweep:215,dur:.55,gain:.2,attack:.015});
      tone({f0:phase===1?360:650,f1:135,dur:.42,type:'triangle',gain:.16});
    },
    streetEcho(p,scale){
      if(!ok('streetEcho',135))return;
      // İlk yansımayı en kısa açık cephe yolu ile yaklaşıkla.
      const at=camera.position,straight=p.distanceTo(at);
      let path=Infinity;
      for(const B of allB){
        if(B.touched)continue;
        const {x0,z0,nx,nz,ny}=B.spec;
        const x=THREE.MathUtils.clamp((p.x+at.x)*.5,x0,x0+nx*S);
        const z=THREE.MathUtils.clamp((p.z+at.z)*.5,z0,z0+nz*S);
        const y=Math.min((p.y+at.y)*.5,ny*H);
        const dist=Math.hypot(x-p.x,y-p.y,z-p.z)+Math.hypot(x-at.x,y-at.y,z-at.z);
        if(dist>straight+3 && dist<path)path=dist;
      }
      if(path>115)return;
      const delay=(path-straight)/343;
      noise({type:'bandpass',freq:720,q:.68,sweep:115,dur:.42,delay,gain:.34*scale/(1+path/30),attack:.013});
      tone({f0:82,f1:36,dur:.51,delay,gain:.13*scale/(1+path/28)});
    },
    weapon(pos,id){
      if(!ok('weapon-'+id,58))return;
      if(id==='pulse'){
        noise({type:'highpass',freq:1450,sweep:450,dur:.051,gain:.33,pos});
        tone({f0:248,f1:61,dur:.079,gain:.32,pos});
        noise({freq:4700,q:4,dur:.029,gain:.18,delay:.031,pos});
        return;
      }
      if(id==='volta'){
        tone({f0:760,f1:123,dur:.146,gain:.1,type:'sawtooth',pos});
        noise({freq:3140,sweep:720,q:1.8,dur:.126,gain:.26,pos});
        return;
      }
      const [a,b,l,weight]=({
        titan:[134,36,.31,1],vega:[3400,1480,.085,.32],
        vortex:[835,53,.22,.6],esik:[367,1392,.36,.4],hukum:[202,39,.34,.95],
      })[id];
      tone({f0:a,f1:b,dur:l,gain:weight*.38,type:id==='esik'?'sine':'triangle',pos});
      noise({type:'bandpass',freq:id==='titan'?435:2350,sweep:b*.78,q:.89,dur:l*.84,gain:weight*.58,pos});
      if(id==='hukum'||id==='esik')tone({f0:a*2,f1:b*.81,dur:l*.67,gain:.13,delay:.048,pos});
    },
    power(pos,heroId) {
      if (sample(heroId,pos)) return;
      tone({ f0:210, f1:720, type:'triangle', dur:.32, gain:.24, pos });
      noise({ dur:.51, freq:2200, sweep:420, gain:.46, pos });
    },
    // Ana darbe örneğinin üstünde hareketin yönünü ve ağırlığını duyur.
    deflect(pos){
      tone({f0:930,f1:1760,dur:.087,gain:.22,pos});
      noise({dur:.085,freq:2520,sweep:5100,gain:.1,pos});
    },
    shieldEnd(pos,broken){
      if(broken){sample('glass',pos,.64);tone({f0:260,f1:53,dur:.27,gain:.34,pos});}
      else tone({f0:580,f1:310,dur:.29,gain:.12,pos});
    },
    latch(pos,i){
      const gain=.14+.041*i;
      noise({type:'bandpass',q:1.2,freq:2870,sweep:320,dur:.088,gain,pos});
      tone({f0:212-i*24,f1:64,dur:.18,gain,pos,delay:.025});
    },
    strike(pos,kind,ranged) {
      if(ranged){
        noise({type:'bandpass',freq:2100,sweep:220,q:.86,attack:.003,dur:.138,gain:.18,pos});
        tone({f0:156,f1:59,dur:.15,gain:.135,pos});
      }else if(kind==='jab'||kind==='kick'){
        noise({type:'lowpass',freq:1420,sweep:280,q:1.2,attack:.002,dur:.062,gain:.17,pos});
      }
      if(kind==='jab')return;
      const heavy=kind==='kick'||kind==='spike';
      const lift=kind==='uppercut';
      noise({type:'bandpass',freq:lift?480:1600,sweep:lift?2700:210,q:.8,attack:.022,
        dur:heavy ? .23:.18,gain:heavy ? .27:.17,pos});
      if(heavy){
        tone({f0:96,f1:33,dur:.34,gain:.37,delay:.026,pos});
        noise({freq:330,sweep:90,dur:.38,attack:.03,gain:.21,delay:.04,pos});
      }
    },
    punch(pos,hit,id,surface) {
      if(surface==='glass')sample('glass',pos,.58);
      if(surface==='stone')sample('brick',pos,.92);
      if(surface==='armor'){
        tone({f0:1180,f1:370,dur:.093,gain:.109,pos});
        noise({type:'bandpass',freq:3800,sweep:790,q:2.2,dur:.093,gain:.13,pos});
      }
      if(hit && id && sample('strike-'+id,pos))return;
      if (sample(hit ? 'punch' : 'swing',pos)) return;
      if (hit) { tone({ f0: 150, f1: 45, dur: 0.25, gain: 0.9, pos }); noise({ dur: 0.18, freq: 900, gain: 0.6, pos }); }
      else noise({ dur: 0.22, type: 'bandpass', freq: 600, sweep: 2500, q: 0.8, gain: 0.25 });
    },
    glass(pos) { if (sample('glass',pos)) return; if (!ok('glass', 70)) return; for (let i = 0; i < 4; i++) tone({ f0: 2500 + Math.random() * 3500, dur: 0.12 + Math.random() * 0.25, type: 'triangle', gain: 0.12, pos, delay: i * 0.03 }); noise({ dur: 0.3, type: 'highpass', freq: 4000, gain: 0.35, pos }); },
    brick(pos) { if (sample('brick',pos)) return; if (!ok('brick', 45)) return; noise({ dur: 0.14, type: 'bandpass', freq: 380 + Math.random() * 300, q: 1.2, gain: 0.5, pos }); },
    sizzle(pos) { if (sample('sizzle',pos)) return; if (!ok('sizzle', 60)) return; noise({ dur: 0.25, type: 'highpass', freq: 2500, gain: 0.3, pos }); },
    cut(pos) { if (sample('cut',pos)) return; if (!ok('cut', 80)) return; noise({ dur: 0.4, type: 'bandpass', freq: 1800, sweep: 600, q: 2, gain: 0.5, pos }); tone({ f0: 900, f1: 300, dur: 0.3, type: 'sawtooth', gain: 0.12, pos }); },
    crack(pos) { if (sample('crack',pos)) return; if (!ok('crack', 60)) return; noise({ dur: 0.35, freq: 1400, sweep: 200, gain: 0.8, pos }); tone({ f0: 90, f1: 40, dur: 0.3, gain: 0.5, pos }); },
    rumble(pos, s = 1) { if (sample('rumble',pos,s)) return; if (!ok('rumble', 140)) return; noise({ dur: 1.4 + s * 0.6, freq: 260, gain: Math.min(1, 0.5 + s * 0.25), pos, attack: 0.05 }); tone({ f0: 55, f1: 30, dur: 1.2, gain: Math.min(0.8, 0.3 + s * 0.2), pos }); },
    boom(pos,s=1,kind='boom') { if (sample(kind,pos,s) || !ok('boom',90)) return; noise({ dur: 1.6 * s, freq: 1800, sweep: 120, gain: 1, pos }); tone({ f0: 110, f1: 28, dur: 1.2 * s, gain: 1, pos }); noise({ dur: 2.5, freq: 300, gain: 0.5, pos, attack: 0.1, delay: 0.1 }); },
    slam() { if (sample('slam')) return; tone({ f0: 70, f1: 22, dur: 1.1, gain: 1 }); noise({ dur: 1.0, freq: 700, sweep: 90, gain: 0.9 }); },
    pressurePulse(pos){
      if(!ok('pressurePulse',93))return;
      // Keskin basınç darbesi ve telefon hoparlöründe duyulan üst bileşen.
      tone({pos,f0:161,f1:43,dur:.26,gain:.49,attack:.009});
      tone({pos,f0:498,f1:112,dur:.18,type:'triangle',gain:.19,attack:.012});
      noise({pos,dur:.24,type:'bandpass',freq:2700,sweep:285,q:2.8,gain:.48});
    },
    sonicHit(pos){
      if(!ok('sonicHit',95))return;
      noise({pos,dur:.17,type:'bandpass',freq:720,sweep:102,q:1.2,gain:.65});
      tone({pos,f0:114,f1:51,dur:.16,gain:.28});
    },
    ignition(pos){
      if(!ok('ignition',250))return;
      tone({pos,f0:182,f1:33,dur:.93,gain:.84});
      noise({pos,dur:.62,type:'bandpass',freq:3100,sweep:273,q:.8,gain:.86});
    },
    laser(on, intensity = 1) {
      if (!laserG || lasing===on) return;
      lasing=on;
      const t = ctx.currentTime;
      if(on){
        tone({f0:1250,f1:183,dur:.17,gain:.22,type:'triangle'});
        noise({freq:3200,sweep:650,dur:.14,type:'bandpass',gain:.29});
      }else{
        tone({f0:327,f1:65,dur:.21,gain:.13});
      }
      laserFilter.frequency.cancelScheduledValues(t);
      laserFilter.frequency.setValueAtTime(on?4300:1780,t);
      laserFilter.frequency.exponentialRampToValueAtTime(on?1790:320,t+.17);
      laserG.gain.setTargetAtTime(on ? .125 : 0, t, on?.012:.044);
      laserHiss.gain.setTargetAtTime(on ? .064 * intensity : 0, t, .019);
    },
    rain(amount) {
      if(rainGain) rainGain.gain.setTargetAtTime(amount*.082*settings.ambience/100,ctx.currentTime,.16);
    },
    wind(speed) {
      if (!ctx) return;
      if (Math.abs(lastWind-speed)<.45) return;
      lastWind=speed;
      const k = Math.min(1, speed / 90);
      windG.gain.setTargetAtTime((0.02 + k * k * 0.45)*settings.ambience/100, ctx.currentTime, 0.15);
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
      if (!ctx || ctx.state!=='running') return;
      if (chord && ctx.currentTime >= nextMusic) chord();
      if(!TRAINING)field.tick(droneObjs);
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
      if (!ctx || !masterLevel || ctx.state!=='running' || ctx.currentTime<voiceUntil) return 0;
      voiceUntil=ctx.currentTime+1.7;
      if (!voices.length) return this.call(clarity, 0, 0.8);
      const c = Math.max(0, Math.min(1, clarity));
      const buf = voices[Math.floor(Math.random() * voices.length)];
      const rate = 1.03 + Math.random() * 0.07;               // panik: biraz hızlı ve ince
      const dur = buf.duration / rate;
      voiceUntil=ctx.currentTime+dur+.12;
      field.dialogue(dur+.08);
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
      field.dialogue(thanksBuf.duration);
      const src = ctx.createBufferSource(); src.buffer = thanksBuf; src.playbackRate.value = 1.02;
      const g = ctx.createGain(); g.gain.value = 1.6;
      src.connect(g); g.connect(spatial(pos)); src.start();
    },
    empty() { if (!ok('empty', 250)) return; tone({ f0: 220, f1: 140, dur: 0.12, type: 'square', gain: 0.12 }); },
    grab() { tone({ f0: 120, f1: 60, dur: 0.25, gain: 0.6 }); noise({ dur: 0.2, freq: 600, gain: 0.4 }); },
    ping() { tone({ f0: 1320, dur: 0.18, type: 'sine', gain: 0.12 }); tone({ f0: 1980, dur: 0.12, type: 'sine', gain: 0.06, delay: 0.05 }); },
    xray(on) {
      if (!ctx || lastScan===on) return;
      lastScan=on;
      if (!this._xr) {
        const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = 58;
        const o2 = ctx.createOscillator(); o2.type = 'triangle'; o2.frequency.value = 117;
        this._xr = ctx.createGain(); this._xr.gain.value = 0;
        o.connect(this._xr); o2.connect(this._xr); this._xr.connect(master); o.start(); o2.start();
      }
      this._xr.gain.setTargetAtTime(on ? 0.12 : 0, ctx.currentTime, 0.05);
    },
    // ses duvarı: keskin çatlama + derin gümbürtü + uzayan uğultu
    sonic(pos,id) {
      if(id)sample('boost-'+id,pos);
      if (sample('sonic',pos)) return;
      noise({ dur: 0.08, type: 'highpass', freq: 1800, gain: 1 });
      tone({ f0: 95, f1: 24, dur: 1.6, gain: 1 });
      noise({ dur: 1.4, freq: 900, sweep: 80, gain: 0.95, attack: 0.002 });
      noise({ dur: 3.2, freq: 260, gain: 0.5, attack: 0.15, delay: 0.12 });
    },
    setVolume,
    // Arka plan müziği: yavaş akor yürüyüşü yapan yumuşak sentez ped + derin bas (dosya gerekmez)
    music(on) {
      if (!ctx) return;
      if (!this._mus && !on) return;
      if (!this._mus) {
        const g = ctx.createGain(); g.gain.value = 0;
        const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 620; lp.Q.value = 0.4;
        lp.connect(g); g.connect(master);
        const lfo = ctx.createOscillator(), lg = ctx.createGain(); lfo.frequency.value = 0.07; lg.gain.value = 240; lfo.connect(lg); lg.connect(lp.frequency); lfo.start();
        const os = [0, 1, 2, 3, 4].map((i) => { const o = ctx.createOscillator(); o.type = i === 4 ? 'sine' : i % 2 ? 'sawtooth' : 'triangle'; o.detune.value = (i - 2) * 6; const og = ctx.createGain(); og.gain.value = i === 4 ? 0.5 : 0.16; o.connect(og); og.connect(lp); o.start(); return o; });
        const CH = [[110, 164.8, 220, 261.6, 55], [87.3, 130.8, 174.6, 220, 43.65], [130.8, 196, 261.6, 329.6, 65.4], [98, 146.8, 196, 246.9, 49]];
        let k = 0;
        chord = () => {
          const c=CH[k++ % CH.length], t=ctx.currentTime;
          os.forEach((o,i)=>o.frequency.setTargetAtTime(c[i],t,k>1?1.4:.018));
          nextMusic=t+9;
        };
        chord();
        this._mus = g;
      }
      this._mus.gain.setTargetAtTime(on ? .084 : 0, ctx.currentTime, on ? .7 : .06);
    },
    zap(pos) { if (sample('zap',pos)) return; if (!ok('zap', 60)) return; tone({ f0: 1900, f1: 260, dur: 0.22, type: 'sawtooth', gain: 0.35, pos }); noise({ dur: 0.12, type: 'highpass', freq: 3000, gain: 0.25, pos }); },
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
// OTOMATİK KALİTE: FPS düşerse çözünürlük/gölge/parça sınırı düşer, toparlanınca yükselir
// =====================================================================
// Her seviye: çözünürlük, gölge haritası (boyut/alan/güncelleme sıklığı), serbest parça sınırı,
// detaylı bina yarıçapı, sokak eşyası mesafesi ve sis/görüş mesafesi.
const QUALITY = [
  { name: 'Yüksek', pr: Math.min(devicePixelRatio, 1.6), shadow: 4096, shR: 140, shEvery: 1, pieces: 420, buildR: 170, prop: 330, fog: [320, 1600] },
  { name: 'Orta', pr: Math.min(devicePixelRatio, 1.25), shadow: 2048, shR: 110, shEvery: 2, pieces: 250, buildR: 125, prop: 185, fog: [260, 1300] },
  { name: 'Düşük', pr: .9, shadow: 1024, shR: 82, shEvery: 3, pieces: 160, buildR: 105, prop: 130, fog: [210, 1050] },
  { name: 'Çok düşük', pr: software ? .58 : .72, shadow: 512, shR: 65, shEvery: 5, pieces: 95, buildR: 95, prop: 90, fog: [170, 850] },
];
if(TRAINING)QUALITY.forEach(q=>{q.shR=38;q.fog=[110,280];});
if(BLOCK)QUALITY.forEach((q,i)=>{q.shR=[72,60,44,32][i];q.buildR=[105,96,85,76][i];q.fog=[54,315];});
const VIEW_MUL = [0.75, 1, 1.3];       // Görüş mesafesi: Kısa / Orta / Uzak
import {frameBudget} from './frame-budget.js?v=175';
const budget=frameBudget();
const qual={level:-1,view:-1,ema:16.67,scale:1,shEvery:1};
addEventListener('resize', () => {
  fitViewport();
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});

function fitViewport(){
  const tier = Math.max(0,qual.level);
  const pr = qual.scale*Math.min(QUALITY[tier].pr,Math.sqrt([4200000,2250000,1420000,950000][tier]/(innerWidth*innerHeight)));
  if(renderer.getPixelRatio()!==pr) renderer.setPixelRatio(pr);
}
function applyQuality(level) {
  level = THREE.MathUtils.clamp(level, 0, QUALITY.length - 1);
  const view = THREE.MathUtils.clamp(settings.viewDist ?? 1, 0, 2);
  if (level === qual.level && view === qual.view) return;
  const q = QUALITY[level], k = VIEW_MUL[view];
  qual.level = level; qual.view = view;
  if (distantTraffic) distantTraffic.visible = level < 2;
  fitViewport();
  if (sun.shadow.mapSize.x !== q.shadow) {
    sun.shadow.mapSize.set(q.shadow, q.shadow);
    if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; }
  }
  // Deneyde tüm taşıyıcılar aynı 20 × 16 m parselde. Sabit ışık merkezi
  // hareketli kamerada ince korkuluk gölgelerinin yüzmesini de önler.
  const shadowRadius=LAB?32:q.shR;
  Object.assign(sun.shadow.camera, { left: -shadowRadius, right: shadowRadius, top: shadowRadius, bottom: -shadowRadius });
  sun.shadow.camera.updateProjectionMatrix();
  qual.shEvery = q.shEvery;
  qual.shadowReady=false;
  const near=MAP==='istanbul' ? 345*k : q.fog[0]*k;
  const far=MAP==='istanbul' ? [4250,3730,3220,2830][level]*k : q.fog[1]*k;
  if (frame.under) frame.fogNF=[near,far];
  else {scene.fog.near=near;scene.fog.far=far;}
  camera.far=Math.max(600,far+100);camera.updateProjectionMatrix();
  propDist = q.prop * k;
  updatePropViews(true);
  worker.postMessage({ t: 'set', touch:IS_TOUCH,maxFreePieces: LAB&&mobileDistrict?Math.min(108,q.pieces):q.pieces, buildR: Math.max(BLOCK?72:95, Math.round(q.buildR * k)) });
}
// Kamera matrisini prop, kat ve şehir görünürlüğünden önce güncelle.
// Kulelerin ve çatıların dibinde eller, kahraman ve duvarlar kesilmesin.
function aerialView(){
  if(qual.level<0||TRAINING){camera.updateProjectionMatrix();return;}
  const p=camera.position;
  if(ISTIKLAL){
    // Açık meydanda AKM ile anıt karşılıklı görünsün. Dar caddeye
    // dönerken eski sis menziline yumuşak geç, detay yarıçapını koru.
    const mix=THREE.MathUtils.smoothstep(-p.z,515,675),k=VIEW_MUL[qual.view];
    scene.fog.near=(54+103*mix)*k;
    scene.fog.far=(315+123*mix)*k;
  }
  if(MAP==='hollywood'&&!BLOCK){
    const h=Math.max(0,p.y-95);
    const [near,far]=QUALITY[qual.level].fog,k=VIEW_MUL[qual.view];
    scene.fog.near=near*k+h*.72;
    scene.fog.far=far*k+h*1.7;
    camera.far=scene.fog.far+100;
  }
  outlook?.atmosphere(camera,scene.fog,qual.level,VIEW_MUL[qual.view]);
  let clearance=p.y-terrainH(p.x,p.z);
  if(p.y>40)for(const id of builtSet){
    const b=allB[id];
    if(b.viewBounds.max.y+10<p.y)continue;
    clearance=Math.min(clearance,b.viewBounds.distanceToPoint(p));
    if(clearance===0)break;
  }
  camera.near=aerialNear(p.y,clearance,camera.position.distanceTo(pRender),camMode==='pov');
  camera.updateProjectionMatrix();
}
function updateQuality(rawMs) {
  if (document.hidden) return;
  labCloud?.observe(rawMs);
  if(!settings.autoQuality){
    if(qual.scale!==1){qual.scale=1;fitViewport();}
    budget.reset();
    applyQuality(settings.quality);
    return;
  }
  const change=budget.observe(rawMs,qual.level,compactScreen?1:0,software);
  qual.ema=budget.ema;
  if(!change)return;
  qual.scale=change.scale;
  if(change.tier!==qual.level)applyQuality(change.tier);
  else fitViewport();
}

// =====================================================================
// Uzak binalar aynı kat planını paylaşan kesitler halinde tek havuzda çizilir.
// Geçişte iki model birbirini tamamlayan pikselleri örter.
// =====================================================================
let imposters = null;
let shellRanges, shellRest;
let showMidtownBlock, removeTank;
function buildImposters() {
  cityLod.init(allB);
  const distantLight=software&&urban?{hemi,sun}:null;
  if (midtown) {
    showMidtownBlock = midtown.skyline(scene, allB, S, H, distantLight,cityLod);
    removeTank = midtown.waterTowers(scene, allB, H);
    return;
  }
  const mat = urban ? urban.blockMaterial(distantLight) : stdMat({ color: 0xffffff, roughness: 0.85 });
  if(!urban) mat.onBeforeCompile = (sh) => {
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
  const shells=[],ids=[],roofIds=[];
  shellRanges=[];
  allB.forEach(({spec:b},i)=>{
    shellRanges.push(shells.length);
    const parts=b.lm==='bridge'||b.lm==='capitol'
      ? [{lo:0,hi:b.ny,plan:[0,b.nx,0,b.nz]}] : sections(b);
    for(const part of parts){shells.push(part);ids.push(i);}
    if(b.roof)roofIds.push(i);
  });
  shellRanges.push(shells.length);
  imposters = new THREE.InstancedMesh(new THREE.BoxGeometry().translate(0,.5,0),mat,shells.length);
  if(urban){
    const remove=urban.registerBlocks(imposters,ids.map(i=>allB[i]));
    showMidtownBlock=i=>{
      for(let k=shellRanges[i];k<shellRanges[i+1];k++)remove(k);
    };
  }
  cityLod.bind(imposters,ids);
  if(roofIds.length){
    // İki model de çatıyı en üst kattaki aynı dikdörtgene oturtur.
    impRoofs = new THREE.InstancedMesh(makeHipRoofGeo(),tileRoofMaterial(),roofIds.length);
    impRoofs.castShadow = impRoofs.receiveShadow = true;
    impRoofs.frustumCulled=false;
    cityLod.bind(impRoofs,roofIds,'roof');
    roofIds.forEach((i,k)=>{
      const b=allB[i].spec;
      const [l,r,f,a]=b.foot[b.ny-1];
      const w=(r-l)*S+1.1,d=(a-f)*S+1.1,h=Math.min(5.5,Math.min(w,d)*.3);
      const pos=new THREE.Vector3(b.x0+(l+r)*S*.5,b.ny*H,b.z0+(f+a)*S*.5);
      const size=new THREE.Vector3(Math.max(w,d),h,Math.min(w,d));
      const m=new THREE.Matrix4().compose(pos,w>=d?IDQ:Y90,size);
      impRoof[i]={k,m};
      impRoofs.setMatrixAt(k,m);
      impRoofs.setColorAt(k,C(b.roofC));
    });
  }
  shells.forEach(({lo,hi,plan:[l,r,f,a]},k)=>{
    const i=ids[k],{spec:b,colors}=allB[i];
    const parapet=hi===b.ny&&!b.roof?1.1:0;
    const matrix=_m.makeScale((r-l)*S,(hi-lo)*H+parapet,(a-f)*S);
    matrix.setPosition(b.x0+(l+r)*S*.5,lo*H,b.z0+(f+a)*S*.5);
    if(b.lm==='bridge')matrix.makeScale(0,0,0);
    imposters.setMatrixAt(k,matrix);
    const col=b.facade==='curtain'?colors.metal.clone().lerp(colors.glass,.6):b.facade==='brick'?colors.brick:colors.wall;
    imposters.setColorAt(k,urban?col.clone().lerp(C(0xffffff),.48).multiplyScalar(.95+(i%9)*.052):col);
  });
  shellRest=imposters.instanceMatrix.array.slice();
  allB.forEach((B, i) => { if (B.spec.lm) { buildLandmarkFar(i); if (lmFar[i]) setImposter(i, true); } });
  imposters.renderOrder=mobileDistrict?2:-2;
  imposters.castShadow = imposters.receiveShadow = !software;
  imposters.frustumCulled = false;
  addCityLayer(scene,imposters,software?58:CITY.water?235:110);
  if(impRoofs)addCityLayer(scene,impRoofs);
  if(urban) urban.bakeBlocks(imposters);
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
    // En kesitleri birleştirerek dışa açılan baş, kıç aynası ve derinde daralan karina.
    const profile=[[-.5,.70],[-.475,.90],[-.42,.99],[-.32,1],[.24,1],[.327,.964],[.403,.79],[.46,.42],[.50,.025]];
    const pos=[],rgb=[];
    function quad(a,b,c,d,col) {
      const tint=new THREE.Color(col);
      for(const v of [a,b,c,a,c,d]) {pos.push(...v);rgb.push(tint.r,tint.g,tint.b);}
    }
    const rings=[[-draft,.57,bottom],[-draft*.57,.86,bottom],[.34,.95,top],
      [free*.79,1,type==='ferry'?0x212b34:top],[free*.89,1,top],[free,1]];
    const profileAt=(i,j,side)=>{
      const [x,w]=profile[i],[y,f]=rings[j];
      return [x*L*(1-(1-f)*.15),y,W*.5*f*w*side];
    };
    const last=profile.length-1,cap=rings.length-1;
    for(const s of [-1,1]){
      for(let j=0;j<cap;j++){
        for(let k=0;k<last;k++){
          const a=s>0?k:k+1,b=a+s;
          quad(profileAt(a,j,s),profileAt(b,j,s),profileAt(b,j+1,s),profileAt(a,j+1,s),rings[j][2]);
        }
        const i=s>0?last:0;
        quad(profileAt(i,j,-s),profileAt(i,j+1,-s),profileAt(i,j+1,s),profileAt(i,j,s),rings[j][2]);
      }
      const j=s>0?cap:0;
      for(let k=0;k<last;k++){
        quad(profileAt(k,j,-s),profileAt(k,j,s),profileAt(k+1,j,s),profileAt(k+1,j,-s),
          s<0?bottom:type==='tanker'?0x733c32:0x776d60);
      }
    }
    const g=new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
    g.setAttribute('color',new THREE.Float32BufferAttribute(rgb,3));
    g.computeVertexNormals();parts.push(g);
    const ivory=0xf3ecda, dark=0x333f46;
    // Filikalar, küpeşte, seyir fenerleri, kılavuz köşkü ve radar.
    const small=type==='ferry';
    const mast=small?11:-L*.4,base=small?8.5:type==='cargo'?20:18;
    for(const s of [-1,1]){
      const oz=(W/2-.4)*s;
      box(L*.702,.17,.18,-L*.039,free+1,oz,ivory);
      for(let i=0;i<=10;i++)box(.15,1,.15,L*(i*.07-.39),free+.48,oz,ivory);
      box(small?4:6,small?.72:1.45,small?1.15:2.3,-L*.22,small?6.94:7.5,(W*.395)*s,0xe55e20);
      box(small?4.2:6.2,.26,small?1.27:2.56,-L*.22,small?6.53:6.7,(W*.395)*s,ivory);
      box(.38,.45,.43,mast+1,base+.65,s*W*.465,s>0?0xd92018:0x09c997);
      box(.38,.84,.38,L*.35,free+.42,W*.29*s,dark);
    }
    box(small?5:6.6,.37,W*.95,mast,base+.16,0,ivory);
    box(.23,6,.23,mast,base+3,0,ivory);
    box(.26,.19,4.8,mast,base+4.95,0,dark);
    box(.39,.29,2,mast,base+6.1,0,ivory);
    box(.43,3.4,.43,L*.425,free+1.58,0,ivory);
  };

  if (type === 'tanker') {
    const L = 182, W = 30;
    hull(L, W, 8, 5, 0x1f2326, 0x8e2a22);
    box(L * 0.72, 0.3, W - 2.8, -4, 5.1, 0, 0x5d2b28);                     // güverte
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
    const cargoRng=mulberry32(27);
    const cc = [0xb8352a, 0x2f6aa3, 0x3e8a4a, 0xd6a32b, 0x7a7f86, 0xe06a2c, 0x5a3b7a, 0xf0f0ea];
    for (let bay = 0; bay < 8; bay++) for (let row = -3; row <= 3; row++) {
      const h = 1 + Math.floor(cargoRng() * 4);
      for (let lv = 0; lv < h; lv++) box(12, 2.55, 2.4, -L / 2 + 30.3 + bay * 12.32, 6.3 + lv * 2.6, row * 2.6, cc[Math.floor(cargoRng() * cc.length)]);
    }
  } else {   // şehir hatları vapuru
    const L = 62, W = 13;
    hull(L, W, 3, 3, 0xf3f2ee, 0x2a2a2a);
    box(L * 0.73, 0.25, W - 1.3, -1, 3.1, 0, 0x6d5a45);
    box(L * 0.62, 3, W - 1.6, -2, 4.7, 0, 0xf6f5f1); box(L * 0.62 + 0.1, 1.1, W - 1.5, -2, 4.9, 0, 0x2a3640);
    box(L * 0.4, 2.6, W - 3, -4, 7.5, 0, 0xf6f5f1); box(L * 0.4 + 0.1, 0.9, W - 2.9, -4, 7.6, 0, 0x2a3640);
    const cream=0xfffaef;
    for(let s=-1;s<=1;s+=2){
      for(let i=-9;i<=9;i++)box(.18,1.22,.18,-2+i*2,4.91,s*5.74,cream);
      for(let i=-6;i<=6;i++)box(.17,1.04,.16,-4+i*1.86,7.6,s*5.04,cream);
      box(42,.24,.17,-2,6.13,s*5.91,0x50301d);
      box(34,.18,.17,-1,8.78,s*5.23,0x50301d);
    }
    box(5,2.46,10.3,11,7.39,0,cream);
    box(5.15,1.11,10.4,11,7.63,0,0x253443);
    for(let i=-3;i<=3;i++)box(.15,1.12,.16,13.62,7.63,i*1.5,cream);
    for(const [r,h,y,c] of [[1.67,4.6,10.99,0xffae19],[1.70,.94,12.89,0x222426],[1.72,.12,12.04,0x222426]])
      parts.push(colorize(new THREE.CylinderGeometry(r,r,h,12).translate(-4,y,0),()=>new THREE.Color(c)));
  }
  const shipGeo=mergeGeometries(parts);
  const mesh = new THREE.Mesh(shipGeo, stdMat({ vertexColors: true, roughness: 0.6, metalness: 0.15 }));
  mesh.name=type;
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
  const b = allB[i].spec, parts=[], top = b.ny * H;
  const cx = b.x0 + (b.nx * S) / 2, cz = b.z0 + (b.nz * S) / 2;
  if(!b.landmarkTrim)return;
  const add=(geo,color)=>{
    const tint=C(color);
    parts.push(colorize(geo,()=>tint));
  };
  for(const [p,q,size,color] of b.landmarkTrim){
    const geo=new THREE.BoxGeometry(...size);
    add(geo.applyQuaternion(_q.fromArray(q)).translate(...p),color);
  }
  if(b.lm==='capitol'){
    // 16 cephe, kat güneşlikleri ve pencere ritmi silindirik kuleyi tanımlar.
    const ring=(radius,height,y,tint)=>add(new THREE.CylinderGeometry(radius,radius,height,16)
      .translate(cx,y,cz),tint);
    ring(b.R,top,top*.5,b.colors.glass);
    for(let j=0;j<b.ny;j++){
      const base=j*H,h=j===0 ? .22 : .3*CLEAR;
      ring(b.R+.09,h,base+h*.5,b.colors.wall);
      ring(b.R+1.4,.12,base+CLEAR+BEAMH*.5,b.colors.trim);
    }
    for(let k=0;k<16;k++){
      const angle=k*Math.PI/8;
      add(new THREE.BoxGeometry(COLW,top,COLW).rotateY(-angle)
        .translate(cx+b.R*Math.cos(angle),top*.5,cz+b.R*Math.sin(angle)),b.colors.trim);
    }
  }
  const g=new THREE.Mesh(mergeGeometries(parts),stdMat({vertexColors:true,roughness:.8}));
  const lots=new Uint16Array(g.geometry.attributes.position.count).fill(i+1);
  g.geometry.setAttribute('aLot',new THREE.BufferAttribute(lots,1));
  cityLod.patch(g.material,'landmark');
  g.visible=false;
  g.castShadow=true;
  scene.add(g);
  lmFar[i]=g;
}
let impRoofs = null;
const impRoof = [];
function setImposter(i, visible) {
  if (midtown) return showMidtownBlock(i, visible);
  if (impRoof[i]) { impRoofs.setMatrixAt(impRoof[i].k, visible ? impRoof[i].m : _m.makeScale(0, 0, 0)); impRoofs.instanceMatrix.needsUpdate = true; }
  if(lmFar[i]){
    lmFar[i].visible=visible;
    // Capitol'un uzak modeli tüm kuleyi, diğerleri yalnız mimari eklentileri içerir.
    if(allB[i].spec.lm==='capitol')visible=false;
  }
  const start=shellRanges[i]*16,end=shellRanges[i+1]*16;
  const matrix=imposters.instanceMatrix;
  if(visible)matrix.array.set(shellRest.subarray(start,end),start);
  else matrix.array.fill(0,start,end);
  matrix.needsUpdate=true;
}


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
  if(!residentData.length)return;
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

const flashEl = (() => { const d = document.createElement('div'); d.style.cssText = 'position:fixed;inset:0;pointer-events:none;background:radial-gradient(circle,rgba(255,255,255,.85),rgba(200,230,255,.35) 45%,rgba(255,255,255,0) 75%);opacity:0;transition:opacity .45s ease-out;z-index:5'; document.body.appendChild(d); return d; })();
import {vaporMat} from './vapor.js?v=169';
// Paylaşılan geometri, sabit sayıda malzeme. Hız modunu art arda açarken
// geometri derleme ve serbest bırakma işlemleri çizimi bekletmesin.
const coneGeo = new THREE.ConeGeometry(1, 2.4, 32, 1, true).translate(0, -1.2, 0);
const ringGeo = new THREE.TorusGeometry(1, 0.12, 6, 40);
const sonicFx = Array.from({length:software?4:8},()=>{
  const cone=new THREE.Mesh(coneGeo,vaporMat()), ring=new THREE.Mesh(ringGeo,vaporMat(true));
  cone.visible=ring.visible=false;
  scene.add(cone,ring);
  return {cone,ring,t:0};
});
const sonicZ = new THREE.Vector3(0,0,1);
let sonicIndex=0;
function spawnSonic(pos, dir) {
  if(camera.position.distanceToSquared(pos)>400*400)return;
  const s=sonicFx[sonicIndex++ % sonicFx.length];
  s.t=0;
  s.cone.position.copy(pos);
  s.ring.position.copy(pos);
  s.cone.quaternion.setFromUnitVectors(UP,_v.copy(dir).negate());
  s.ring.quaternion.setFromUnitVectors(sonicZ,dir);
  s.cone.visible=s.ring.visible=true;
  if(settings.shake && camera.position.distanceToSquared(pos)<900){
    flashEl.style.transition='none';
    flashEl.style.opacity=settings.softFX?.06:.32;
    requestAnimationFrame(()=>{flashEl.style.transition='opacity .26s ease-out';flashEl.style.opacity=0;});
  }
  spawnParticles(pos,64,new THREE.Color(0xf2f8ff),14,1.2,-.4);
}
function updateSonic(dt) {
  for(const s of sonicFx) {
    if(!s.cone.visible)continue;
    s.t += dt;
    const k = s.t / 0.7;
    s.cone.scale.set(1 + k * 9, 1 + k * 5, 1 + k * 9);
    const opacity=settings.softFX?.42:1;
    s.cone.material.opacity = opacity*Math.max(0, 0.7 * (1 - k));
    s.ring.scale.setScalar(1 + k * 22);
    s.ring.material.opacity = opacity*Math.max(0, 0.8 * (1 - k));
    if (k >= 1) s.cone.visible=s.ring.visible=false;
  }
  // mod sürerken kahramanın etrafında hız (Mach) konisi
  const on = !!(st && st.player.dash&&(!LAB||HERO_ID!=='solar'||Math.hypot(...st.player.vel)>=343));
  machCone.visible = on;
  if (on) {
    const v = new THREE.Vector3().fromArray(st.player.vel).normalize();
    machCone.position.copy(pRender).addScaledVector(v, 0.6);
    machCone.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), v.clone().negate());
    machCone.material.opacity = (settings.softFX?.4:1)*(.25+.052*Math.sin(nowS()*14));
  }
}
// İki omuzdan ayrılan hava izleri. Geçmiş konumlar dairesel tamponda,
// tüm şeritler tek çizimde. Dururken GPU'ya boş tampon gönderilmez.
const TRAIL_N=90;
const trace=Array.from({length:TRAIL_N},()=>({p:new THREE.Vector3(),axis:new THREE.Vector3(),t:0}));
const trailGeo=new THREE.BufferGeometry();
for(const key of ['position','color']){
  trailGeo.setAttribute(key,new THREE.BufferAttribute(new Float32Array(TRAIL_N*12),3).setUsage(THREE.DynamicDrawUsage));
}
const strip=[];
for(let i=0;i<TRAIL_N-1;i++){
  for(const j of [0,2]){
    const a=i*4+j;
    strip.push(a,a+1,a+4,a+1,a+5,a+4);
  }
}
trailGeo.setIndex(strip);
const trailMesh=new THREE.Mesh(trailGeo,new THREE.MeshBasicMaterial({
  vertexColors:true,transparent:true,blending:THREE.AdditiveBlending,
  side:THREE.DoubleSide,depthWrite:false,forceSinglePass:true,
}));
trailMesh.frustumCulled=false;
trailMesh.visible=false;
scene.add(trailMesh);
const vaporTint=C(hero.beamColor).lerp(C(0xe3f5ff),.32);
const trailDir=new THREE.Vector3(), trailSide=new THREE.Vector3();
let newest=0, trailCount=0;
function updateTrail(speed,dashing) {
  const now=nowS(), life=dashing?1.24:.74;
  if(!st || st.player.respawn || now-trace[newest].t>.38)trailCount=0;
  if(speed>14 && now-trace[newest].t>=.012){
    newest=(newest+TRAIL_N-1)%TRAIL_N;
    trailCount=Math.min(TRAIL_N,trailCount+1);
    const a=trace[newest];
    a.p.copy(pRender).addScaledVector(frameVelocity,-.46/speed);
    a.axis.set(1,0,0).applyQuaternion(hero.group.quaternion);
    a.t=now;
  }
  while(trailCount && now-trace[(newest+trailCount-1)%TRAIL_N].t>life)trailCount--;
  trailMesh.visible=trailCount>1;
  if(!trailMesh.visible)return;
  const {position,color}=trailGeo.attributes;
  camera.getWorldDirection(trailDir);
  for(let i=0;i<trailCount;i++){
    const a=trace[(newest+i)%TRAIL_N], next=trace[(newest+Math.min(i+1,trailCount-1))%TRAIL_N];
    const age=(now-a.t)/life, fade=1-age;
    trailSide.subVectors(a.p,next.p).cross(trailDir);
    if(trailSide.lengthSq()<.0001)trailSide.copy(a.axis);
    else trailSide.normalize();
    if(trailSide.dot(a.axis)<0)trailSide.negate();
    const width=(dashing?.19:.07)*fade;
    const alpha=fade*fade*(dashing?.54:.27)*THREE.MathUtils.smoothstep(a.p.distanceTo(camera.position),2,8);
    for(let j=0;j<4;j++){
      const extent=(j<2?-1:1)*(.29+age*.88), w=(j%2?1:-1)*width;
      _v.copy(a.p).addScaledVector(a.axis,extent).addScaledVector(trailSide,w);
      position.setXYZ(i*4+j,_v.x,_v.y,_v.z);
      color.setXYZ(i*4+j,vaporTint.r*alpha,vaporTint.g*alpha,vaporTint.b*alpha);
    }
  }
  trailGeo.setDrawRange(0,(trailCount-1)*12);
  position.needsUpdate=color.needsUpdate=true;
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
let buildMs = 0;
function makeInstanced(geo, mat, d) {
  const mesh = new THREE.InstancedMesh(geo, mat, 0);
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
const builtSet = new Set();
const cellKeyOf = (b) => (b.lm === 'bridge' ? 'kopru' : Math.floor(b.cx / 120) + ',' + Math.floor(b.cz / 120));
const drawCells = new Map();
function cellOf(b) {
  let cell = drawCells.get(b.cellKey);
  if (!cell) drawCells.set(b.cellKey,cell={blocks:[],revision:0});
  return cell;
}
function readLayouts(m){
  for(const [id,start,count] of m.layouts){
    const b=allB[id];
    if(simReady&&b.detail==null)b.detail=0;
    b.start=start;b.count=count;
    cellOf(b).revision++;
  }
}
// Aynı hücrede sağlam bir gökdelen, yıkılan komşusu yüzünden binlerce
// parça olarak çizilmez. Aralık seçimi sadece LOD değişiminde yenilenir.
const cut=mobileDistrict?districtCut():null;
function updateInteriorVis(dt){
  const viewRevision=cut?.update(camera,SUN_DIR);
  const pos=camera.position;
  const radius=BLOCK?[52,41,32,24][qual.level]:[115,72,45,26][qual.level];
  for(const c of drawCells.values()) {c.blocks.length=0;c.interior=false;}
  for(const i of builtSet){
    const b=allB[i], spec=b.spec;
    if(!b.start)continue;
    const dx=Math.max(spec.x0-pos.x,pos.x-spec.x0-spec.nx*S,0);
    const dz=Math.max(spec.z0-pos.z,pos.z-spec.z0-spec.nz*S,0);
    const dy=Math.max(0,pos.y-spec.ny*H);
    const d2=dx*dx+dy*dy+dz*dz;
    // Sağlam kulelerin binlerce tekil paneline yalnız yakından bakarken ihtiyaç var.
    const detail=spec.ny>=20 && !spec.lm ? radius*.67 : radius;
    const inView=d2<12*12||propFrustum.intersectsBox(b.viewBounds);
    const distance=Math.sqrt(d2);
    const amount=LAB?1:detailStep(b,distance,detail,inView,dt);
    // Tente, tabela ve balkon döşemesi uzaktan bile silueti belirler.
    // Bunlar için iç hacmi ya da camları tekrar çizme.
    let accent=amount;
    if((b.count.deco||b.count.marquee)&&!b.spec.lm){
      const trim=b.trim??={};
      trim.detail=detailStep(trim,distance,BLOCK?135:Math.max(84,detail+35),inView,dt);
      accent=Math.max(amount,trim.detail);
    }
    const proxy=amount<=0,shell=amount<1;
    if(b.shell!==shell){setImposter(i,shell);b.shell=shell;}
    if(b.proxy!==proxy){b.proxy=proxy;cellOf(b).revision++;}
    if(b.detail!==amount||b.accent!==accent){
      if((b.accent>0)!==(accent>0))cellOf(b).revision++;
      b.detail=amount;b.accent=accent;
      cityLod.set(i,amount,accent);
    }
    if(proxy&&!accent)continue;
    const c=cellOf(b);
    c.blocks.push(b);
    selectFloors(b,c,d2,propFrustum,software,qual.level);
    if(BLOCK&&!LAB)roomVisibility(b,c,pos,distance,inView);
    const inside=LAB || b.touched || (BLOCK?d2<(b.inside?18**2:14**2):d2<(b.inside?8*8:5*5));
    if(b.inside!==inside){b.inside=inside;c.revision++;}
    c.interior ||= inside;
  }
  cityLod.flush();
  for(const id in staticMeshes){
    const m=staticMeshes[id],u=m.userData,c=drawCells.get(u.cell);
    m.visible=!!c?.blocks.length && (!u.interior||c.interior);
    if(!m.visible)continue;
    const src=meshById[id], a=src.geometry.attributes.aChunk;
    const sameSource=u.mv===src.instanceMatrix.version && u.cv===src.instanceColor.version && u.kv===a.version;
    if(u.layout===c.revision && sameSource && (!u.slots || u.viewRevision===viewRevision))continue;
    u.viewRevision=viewRevision;
    let dirtyStart=sameSource&&u.slots?m.count:0;
    u.layout=c.revision;u.mv=src.instanceMatrix.version;u.cv=src.instanceColor.version;u.kv=a.version;
    let n=0;
    for(const b of c.blocks){
      if((b.proxy&&!u.accent)||(u.interior&&!b.inside))continue;
      const count=b.count[u.type],start=b.start[u.type];
      if(!count)continue;
      const end=start+count;
      const first=n;
      if(BLOCK || b.touched || b.low!==-Infinity || b.high!==Infinity) {
        // Kopan ve havuza geçen parçaların boş yuvalarını tekrar GPU'ya gönderme.
        const transforms=src.instanceMatrix.array, colors=src.instanceColor.array;
        for(let k=start;k<end;k++){
          const off=k*16;
          if(transforms[off]===0 && transforms[off+1]===0 && transforms[off+2]===0) continue;
          if(BLOCK&&!LAB&&a.array[k]===0&&skipPart(b,u,transforms,off))continue;
          if(a.array[k]===0 && ((u.interior && b.hideInner) || transforms[off+13]<b.low || transforms[off+13]>b.high))continue;
          if(u.slots){
            // Kopmuş parçaların matrisi shader'da değişir. Eski konuma bakarak eleme.
            if(u.labRoom&&!a.array[k]&&!b.touched&&labTools.hiddenByFloor(pos,transforms,off))continue;
            if(!a.array[k]&&cut.outside(transforms,off,u.halfSq,m.castShadow&&renderer.shadowMap.enabled))continue;
            if(n<dirtyStart&&u.slots[n]===k&&m.geometry.attributes.aLot.array[n]===b.lot){n++;continue;}
            dirtyStart=Math.min(dirtyStart,n);
            u.slots[n]=k;
          }
          for(let p=0;p<16;p++)m.instanceMatrix.array[n*16+p]=transforms[off+p];
          for(let p=0;p<3;p++)m.instanceColor.array[n*3+p]=colors[k*3+p];
          m.geometry.attributes.aChunk.array[n++]=a.array[k];
        }
        m.geometry.attributes.aLot.array.fill(b.lot,first,n);
        continue;
      }
      m.geometry.attributes.aLot.array.fill(b.lot,n,n+count);
      m.instanceMatrix.array.set(src.instanceMatrix.array.subarray(start*16,end*16),n*16);
      m.instanceColor.array.set(src.instanceColor.array.subarray(start*3,end*3),n*3);
      m.geometry.attributes.aChunk.array.set(a.array.subarray(start,end),n);
      n+=count;
    }
    m.count=n;
    if(n>dirtyStart)for(const attr of [m.instanceMatrix,m.instanceColor,m.geometry.attributes.aChunk,m.geometry.attributes.aLot]){
      // Gölge veya kamera dışında kalan hücrede önceki aktarım henüz gerçekleşmemiş olabilir.
      const from=Math.min(dirtyStart*attr.itemSize,attr.updateRanges[0]?.start??Infinity);
      attr.clearUpdateRanges();attr.addUpdateRange(from,n*attr.itemSize-from);attr.needsUpdate=true;
    }
  }
}
function addStaticMesh(d) {
  const info = d.info;
  const cap=Math.max(1,d.m.length / 16);
  const mesh=new THREE.InstancedMesh(chunkGeo(STATIC_GEO[info.type],cap), STATIC_MAT[info.type],cap);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(d.c.length),3).setUsage(THREE.DynamicDrawUsage);
  mesh.geometry.setAttribute('aLot',new THREE.InstancedBufferAttribute(new Uint16Array(cap),1).setUsage(THREE.DynamicDrawUsage));
  mesh.customDepthMaterial = mobileDistrict&&boxTypes.has(info.type)?boxDepth:CHUNK_DEPTH;
  const interior = info.type.endsWith('I');
  mesh.userData = { cell: info.cell, type:info.type, interior,accent:isAccent(info.type),trim:info.type==='deco'||info.type==='metal' };
  const room=LAB&&furnishings[info.type]&&info.type!=='labRail'&&info.type!=='labHvac';
  mesh.userData.labRoom=!!room;
  mesh.castShadow = info.type !== 'glass' && (!interior||LAB&&!mobileDistrict) && !(mobileDistrict&&room);
  if(LAB)mesh.receiveShadow=info.type!=='glass';
  if(cut&&info.type!=='roof'){
    const geo=STATIC_GEO[info.type];
    if(!geo.boundingBox)geo.computeBoundingBox();
    const half=geo.boundingBox.getSize(new THREE.Vector3()).multiplyScalar(.5);
    // Cephe modüllerinin orijini merkezde değil, döşeme kotundadır.
    if(LAB)half.set(Math.max(half.x,Math.abs(geo.boundingBox.max.x),Math.abs(geo.boundingBox.min.x)),
      Math.max(half.y,Math.abs(geo.boundingBox.max.y),Math.abs(geo.boundingBox.min.y)),
      Math.max(half.z,Math.abs(geo.boundingBox.max.z),Math.abs(geo.boundingBox.min.z)));
    mesh.userData.halfSq=half.multiply(half);
    mesh.userData.slots=new Uint32Array(cap);
  }

  if(mobileDistrict && !mesh.material.transparent){
    mesh.renderOrder=interior?0:mesh.userData.trim?-2:-1;
  }
  mesh.count = 0;                       // havuzun doluluğu kadar çizilir
  mesh.frustumCulled = true;
  mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(info.bs[0], info.bs[1], info.bs[2]), info.bs[3]);
  // Yetkili dizileri simülasyonun yuva numaralarıyla tut, yalnızca çizim kopyasını sıkıştır.
  const aChunk=new THREE.InstancedBufferAttribute(d.k || new Float32Array(cap),1);
  meshById[d.id]={
    instanceMatrix:new THREE.InstancedBufferAttribute(d.m,16),
    instanceColor:new THREE.InstancedBufferAttribute(d.c,3),
    userData:{}, geometry:{attributes:{aChunk}}
  };
  staticMeshes[d.id] = mesh;
  scene.add(mesh);
  return mesh;
}
function removeStaticMesh(id) {
  const mesh = staticMeshes[id];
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
function makePropView(d, geo, mat, farGeo) {
  const src = makeInstanced(geo, mat, d);
  src.count = d.count;
  const cap = src.instanceMatrix.count;
  function batch(geometry, name) {
    const view = new THREE.InstancedMesh(geometry, mat, cap);
    view.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    view.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3).setUsage(THREE.DynamicDrawUsage);
    view.castShadow = view.receiveShadow = true;
    view.frustumCulled = false;
    view.count = 0;
    view.name = name;
    scene.add(view);
    return view;
  }
  const view=batch(geo,d.info.ptype);
  let far=farGeo && batch(farGeo,'car-far');
  if(d.info.ptype==='palm'){
    const [proxy,material]=makeDistantTree(MAP==='hollywood');
    far=batch(proxy,'tree-far');
    far.material=material;
    far.castShadow=false;
  }
  const pv = { src, view, far, dirty: true, radius: d.info.ptype==='car'?4:16 };
  if(BLOCK && view.name==='car')pv.shadows=tireShadows(scene,src);
  src.userData.pv = pv;
  propViews.push(pv);
  return src;
}
const propFrustum=new THREE.Frustum(), propVP=new THREE.Matrix4();
const propRot=new THREE.Quaternion(), propSphere=new THREE.Sphere();
let propAspect=0, propFov=0;
function flushPropView(view) {
  view.visible=view.count>0;
  if (!view.visible) return;
  for(const attr of [view.instanceMatrix,view.instanceColor]){
    attr.clearUpdateRanges();
    attr.addUpdateRange(0,view.count*attr.itemSize);
    attr.needsUpdate=true;
  }
}
const gripMatrix=new THREE.Matrix4();
function updatePropViews(force) {
  camera.getWorldPosition(_pc);
  const moved = _pc.distanceToSquared(propCam)>9 || Math.abs(propRot.dot(camera.quaternion))<.9999 || camera.aspect!==propAspect || Math.abs(camera.fov-propFov)>1;
  if (moved || force) {
    propCam.copy(_pc);
    propRot.copy(camera.quaternion);
    propAspect=camera.aspect; propFov=camera.fov;
    propFrustum.setFromProjectionMatrix(propVP.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
  }
  const r2 = propDist * propDist;
  const detail2 = [110,78,52,34][qual.level] ** 2;
  for (const pv of propViews) {
    const carry=pv.view.name==='car'&&camMode==='pov' ? st?.player.heldCar??-1 : -1;
    if (!pv.dirty && !moved && !force && carry<0 && !pv.carried) continue;
    pv.carried=carry>=0;
    pv.dirty = false;
    pv.shadows?.();
    const sm = pv.src.instanceMatrix.array, sc = pv.src.instanceColor.array;
    const tree=pv.view.name==='palm';
    const radius2=tree ? Math.max(r2,[650,520,380,300][qual.level]**2)
      : parkTypes[pv.view.name] ? Math.max(r2,340**2) : r2;
    pv.view.count=0;
    if(pv.far)pv.far.count=0;
    for (let i = 0, N = pv.src.count; i < N; i++) {
      const o = i * 16;
      if (sm[o] === 0 && sm[o + 1] === 0 && sm[o + 2] === 0) continue;          // gizli
      const dx = sm[o + 12] - propCam.x, dz = sm[o + 14] - propCam.z;
      const dy=sm[o+13]-propCam.y, dist=dx*dx+dz*dz+dy*dy;
      if (dist > radius2) continue;
      // Dönüşler, kenara düşen gölgeler ve taşıtların hareketi için pay bırak.
      propSphere.center.set(sm[o+12],sm[o+13],sm[o+14]);
      propSphere.radius=pv.radius+(renderer.shadowMap.enabled?12:4)+propDist*.032;
      if (!propFrustum.intersectsSphere(propSphere)) continue;
      const view = pv.far && dist > (tree?r2:detail2) ? pv.far : pv.view;
      const vm=view.instanceMatrix.array, vc=view.instanceColor.array, n=view.count++;
      if(i===carry)carPose(gripMatrix,camera).toArray(vm,n*16);
      else for (let k = 0; k < 16; k++) vm[n * 16 + k] = sm[o + k];
      vc[n * 3] = sc[i * 3]; vc[n * 3 + 1] = sc[i * 3 + 1]; vc[n * 3 + 2] = sc[i * 3 + 2];
    }
    flushPropView(pv.view);
    if(pv.far)flushPropView(pv.far);
  }
}
// Three.js görünmeyen modellerin malzemelerini de derler. Bütün şehri
// ve her parçacığı tek karede çizmek yerine ilk gerçek görünümü bekle.
async function onInit(m) {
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
    const B = { lot:allB.length+1,shell:true,spec: b, cx: b.cx, cz: b.cz, cellKey: cellKeyOf(b), touched: false, colors: { wall: C(b.colors.wall), brick: C(b.colors.brick), metal: C(b.colors.metal), glass: C(b.colors.glass) } };
    B.viewBounds = new THREE.Box3(new THREE.Vector3(b.x0,-2,b.z0),
      new THREE.Vector3(b.x0+b.nx*S,b.ny*H+(b.lm?75:7),b.z0+b.nz*S)).expandByScalar(8);
    allB.push(B);
  }
  motionGuard = createMotionGuard(allB,CITY,terrainH,S,H);
  // reklam panoları ve tepe harfleri
  const ads=m.meshProps.filter(o=>o.kind==='billboard');
  if(ads.length) addBillboards(ads);
  const letterMat = stdMat({ color: 0xf6f4ee, roughness: 0.55 });
  for (const o of m.meshProps) {
    let obj;
    if (o.kind === 'ship') obj = makeShip(o.data.type);
    else if (o.kind === 'billboard') continue;
    else {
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
  if(!TRAINING)buildImposters();
  if (CITY.water) buildGulls();
  readLayouts(m);
  for(let i=0;i<m.bc.length;i+=2)if(m.bc[i+1])builtSet.add(m.bc[i]);
  builtCount=builtSet.size;
  buildGround();
  decorations = landmarks?.decorateCity(scene,allB,MAP);
  const detailBuilder = district?.buildBosphorus || district?.buildMidtownStreets;
  streetDetails = detailBuilder?.(scene,CITY,TERR,initialTier,TOON,urban?.shade,propViews);
  traffic=bridgeView?.bridgeTraffic(scene,CITY,allB.find(b=>b.spec.lm==='bridge'));
  if(!TRAINING)navigatorMap = setupCityMap(MAP,CITY,allB,streetDetails?.piers,player,MODE==='cok',toggleMap);
  player.pos.fromArray(m.player.pos); pRender.copy(player.pos);
  player.yaw = m.player.yaw; player.pitch = m.player.pitch;
  camera.position.set(player.pos.x - 8, player.pos.y + 2, player.pos.z);
  if (!TRAINING && !BLOCK && settings.civilians) worker.postMessage({ t: 'set', civilians: true });
  applyQuality(initialTier);

  if(!TRAINING)cityVisuals?.refreshLight(renderer, SUN_DIR, performance.now());
  selectCityLayers(camera);
  if(BLOCK)arms=viewArms(scene,hero,mobileDistrict);
  await renderer.compileAsync(scene,camera);
  loaded();
  simReady = true;
}
const allB = [];
let motionGuard;
let builtCount = 0;
const V = (o) => (o && o.v3 ? new THREE.Vector3(o.x, o.y, o.z) : o);
function applyState(m) {
  for (const id of m.dm) removeStaticMesh(id);
  for (const d of m.nm) addStaticMesh(d);
  prof.nm = (prof.nm || 0) + m.nm.length + m.dm.length;
  for (let i = 0; i < m.zr.length; i += 2) {
    const mesh = meshById[m.zr[i]];
    if (!mesh) continue;
    const r = m.zr[i + 1], attr = mesh.instanceMatrix;
    for (let k = 0; k < r.length; k += 2) { attr.array.fill(0, r[k] * 16, (r[k] + r[k + 1]) * 16); }
    attr.needsUpdate = true;
  }
  // çöken bloklar: dönüşüm tablosu ve blok numarası değişen yuvalar
  if (m.ck) setChunkTable(m.ck);
  for (const u of m.ku) {
    const mesh = meshById[u.id], a = mesh && mesh.geometry.attributes.aChunk;
    if (!a) continue;
    a.array.set(u.d, u.s); a.clearUpdateRanges(); a.needsUpdate = true;
  }
  for (const u of m.upd) {
    const mesh = meshById[u.id];
    if (!mesh) continue;
    if (mesh.userData.pv) mesh.userData.pv.dirty = true;
    const attr = u.k === 'm' ? mesh.instanceMatrix : mesh.instanceColor;
    const stride = u.k === 'm' ? 16 : 3;
    attr.array.set(u.d, u.s * stride);
    if(!staticMeshes[u.id]&&!mesh.userData.pv)attr.addUpdateRange(u.s * stride, u.d.length);
    attr.needsUpdate = true;
    if (u.kd) { const a = mesh.geometry.attributes.aChunk; if (a) { a.array.set(u.kd, u.s); a.clearUpdateRanges(); a.needsUpdate = true; } }
  }
  for (let i = 0; i < m.mp.length; i += 17) {
    const obj = meshPropObjs[m.mp[i]];
    obj.matrix.fromArray(m.mp, i + 1);
    if (obj.batch) {
      obj.batch.setMatrixAt(obj.slot,obj.matrix);
      obj.batch.instanceMatrix.needsUpdate=true;
    } else obj.matrixWorldNeedsUpdate = true;
  }
  for (const i of m.touched) {
    if (urban) { removeTank?.(i); showMidtownBlock(i,false,true); }
    decorations?.remove(i);
    if(LAB&&!allB[i].touched)cellOf(allB[i]).revision++;
    allB[i].touched = true;
  }
  readLayouts(m);
  for (let i = 0; i < m.bc.length; i += 2) {
    const id=m.bc[i], built=m.bc[i+1], b=allB[id];
    if (built) builtSet.add(id);
    else {
      if(!b.shell)setImposter(id,true);
      b.proxy=b.shell=true;b.detail=b.accent=0;b.trim=null;b.detailWanted=false;
      cityLod.set(id,0);
      cellOf(b).revision++;
      builtSet.delete(id);
    }
  }
  builtCount=builtSet.size;
  for (let i = 0; i < m.hw.length; i += 2) { const sm = meshById[m.hw[i]]; if (sm) sm.count = m.hw[i + 1]; }
  if(LAB&&m.game.lab)labButtons.sketch(m.game.lab);
  const newTrial=LAB&&m.game.lab?.run>1&&m.game.lab.run!==st?.game.lab?.run;
  if(newTrial||TRAINING && m.training.resetAt!==st?.training?.resetAt){
    // Düşük kare hızında eski saldırının görseli yeni ölçüme sarkmasın.
    if(newTrial){
      allB[0].touched=false;cellOf(allB[0]).revision++;
      hero.motion.dustGuard=hero.motion.gust=0;
      if(hero.solarPose)hero.solarPose.cover=0;
    }
    graphics.reset();impacts.front.reset();
    skills.clear();
    nextBeamSpark=0;
    tracers.clear();
    hero.motion.contactPending=hero.motion.kickPending=hero.motion.castPending=false;
    pounds.length=0;fragments.reset();
    for(const cloud of dusts)cloud.remain=0;
  }
  if(newTrial){
    // Görüntü duraklatılsa bile önceki koşudan tek karelik enkaz kalmasın.
    debris.clear();masonryFX?.clear();stressFX?.clear();
    impacts.clear();sparks.clear();pressureFX.clear();
    trailCount=0;trailMesh.visible=machCone.visible=false;
    for(const s of sonicFx)s.ring.visible=s.cone.visible=false;
    flashEl.style.opacity=0;shake=0;
    exposedSteel.event(['labReset']);
    labCloud.event(['labReset'],labSound,camera);
    labButtons.sync(m.game.lab);
    const trial=drills[m.game.lab.drill];
    player.yaw=trial?.yaw??labYaw;player.pitch=trial?.pitch??labPitch;
    if(trial){
      camMode='pov';
      const hint=trial.line?'Ucu ısıtıp çizgi boyunca kes':'Sarı çemberi lazerle izle';
      labButtons.hint((IS_TOUCH?'':'F · ')+hint+(IS_TOUCH?' · Yenile ile dön':' · R ile dön'));
    }
    frame.cameraReady=false;
  }else if (!document.hidden && playing()) playEffects(m);
  else shake=0;
  for (const cm of civMeshes) cm.count = m.civCount;
  if (m.res) { m.res.forEach(([al, x, y, z], i) => { residentData[i].alive = !!al; residentData[i].pos.set(x, y, z); }); writeResidents(); }
  if (m.rm && m.rm.length) {
    for (let i = 0; i < m.rm.length; i += 17) residentData[m.rm[i]].m.fromArray(m.rm, i + 1);
    resDirty = true;
  }

  if(m.player.powerT>(st?.player.powerT||0)+.2)hero.motion.castPending=true;
  personalBest(HERO_ID,m.mastery);
  st = m;
}
function spray(kind,x,y,z,force,radius,vx=0,vz=0){
  if(!graphics.active)return;
  const d=(camera.position.x-x)**2+(camera.position.y-y)**2+(camera.position.z-z)**2;
  if(d>175**2||TERR.waterAt(x,z)>.35)return;
  const k=THREE.MathUtils.clamp(force,.36,3);
  const count=(labCloud?.density??1)*(kind===0?170:kind===2?51:radius<1?32:104)*k*(d>73**2?.33:1);
  graphics.emit(kind,x,y,z,count,(kind===0?22:13)*Math.sqrt(k),radius,TERR.terrainH(x,z),
    kind===2?.6:1,kind===2?.82:.56,kind===2?1:.16,vx,vz,LAB?9.81:22);
}
function playEffects(m){
  const P = m.parts;
  for (let i = 0; i < P.length; i += 10) spawnParticles(_v.set(P[i], P[i + 1], P[i + 2]), P[i + 3], new THREE.Color(P[i + 4], P[i + 5], P[i + 6]), P[i + 7], P[i + 8], P[i + 9]);
  for (const f of m.fx) {
    if(f[0]==='noTarget'){
      showToast('Hedef yok · '+f[1]+' m içinde bir rakibe, yapıya veya zemine nişan al');
      continue;
    }
    exposedSteel?.event(f);squareCuts?.(f);
    if(LAB){
      if(f[0]==='labLoads'){labButtons.draw(f[1]);continue;}
      labCloud.event(f,labSound,camera);
      if(f[0]==='impactDust')spray(1,f[1],f[2],f[3],f[4]*.77,.34,f[5],f[6]);
      if(f[0]==='mach')graphics.shock(f[1],f[2],f[3],1.3);
      if(f[0]==='labHeat'&&f[10]==='metal'){
        sparks.burst(_v.set(f[1],f[2],f[3]),.8,0xffdf8d,beamDir.set(f[4],f[5],f[6]));
      }
      if(f[0]==='labHeat'&&f[9]>1){
        graphics.shock(f[1],f[2],f[3],1.13);
        spray(0,f[1],f[2],f[3],.42,.19,f[4]*3,f[6]*3);
      }
      if(f[0]==='collapse'||f[0]==='shear'){
        const d=camera.position.distanceTo(_v.set(f[1],f[2],f[3]));
        const force=Math.max(0,1-d/16)*Math.min(1,(f[4]||1)*.64);
        if(force>(hero.motion.dustGuard||0)){
          hero.motion.dustGuard=force;
          // Basınç cephesinin sağ/sol bileşeni, pelerinin omuzdan
          // eteğe ilerleyen dalgasının yönünü belirler.
          const dx=camera.position.x-f[1],dz=camera.position.z-f[3];
          hero.motion.gust=(dx*Math.cos(player.yaw)-dz*Math.sin(player.yaw))/Math.max(1,d);
        }
      }

      if(f[0]==='labHome'){
        player.yaw=labYaw;player.pitch=labPitch;frame.cameraReady=false;
      }
    }
    if(skills.add(f))continue;
    else if(f[0]==='impact'){
      const at=_v.set(f[1],f[2],f[3]);
      sparks.burst(at,Math.min(2.8,f[5]*.55),f[4]);
      impacts.wave(f[1],f[2],f[3],f[5]);
    }
    else if(f[0]==='pressure')pressureFX.add(f);
    else if(f[0]==='strike') {
      if(f[5]==='kick')hero.motion.kickPending=true;
      else if(f[5]==='jab'||f[5]==='uppercut')hero.motion.contactPending=true;
      const at=_v.set(f[1],f[2],f[3]);
      Sfx.strike(at,f[5],f[7]);
      sparks.burst(at,f[5]==='kick'?2.3:1.1,f[4]);
      impacts.wave(at.x,at.y,at.z,f[5]==='kick'?6:2.5);
    }
    else if(f[0]==='counter') {
      impacts.wave(f[1],f[2],f[3],6);
      sparks.burst(_v.set(f[1],f[2],f[3]),1.8,f[4]);
      spawnParticles(_v.set(f[1],f[2],f[3]),36,C(f[4]),12,.55,4);
    }
    else if(f[0]==='power'){
      const origin=new THREE.Vector3(f[1],f[2],f[3]);
      Sfx.power?.(origin,f[4]);
      sparks.burst(origin,1.25,heroById(f[4]).color);
      impacts.wave(origin.x,origin.y,origin.z,f[4]==='titan'?38:5);
    }
    else if (f[0] === 'ring') spawnRing(new THREE.Vector3(f[1], f[2], f[3]));
    else if (f[0] === 'sonic') spawnSonic(new THREE.Vector3(f[1], f[2], f[3]), new THREE.Vector3(f[4], f[5], f[6]));
    else if(f[0]==='shear'){
      const [,x,y,z,force]=f;
      spawnDust(x,y,z,1.4+force*.93);
      debris.impact(x,y,z,2.2,Math.min(1.4,force));
      spray(1,x,y,z,force,1.1);
    }
    else if(f[0]==='spall'){
      masonryFX?.scatter(f[1],f[2],f[3],f[4],f[5],f[6],f[7]);
      if(f[7]!=='panel')spray(1,f[1],f[2],f[3],.61,.52,f[4],f[6]);
    }
    else if(f[0]==='crackTrace')stressFX?.change(f);
    else if(f[0]==='strain'){
      const [,x,y,z,force]=f;
      spawnDust(x,y+.84,z,1.3+force*.45);
      debris.impact(x,y+.85,z,.85,force*.46);
    }
    else if(f[0]==='collapse') {
      const [,x,y,z,size,force,vx,vz]=f;
      impacts.collapse(x,y,z,size,force,vx,vz);
      spray(1,x,y,z,force,Math.min(8,size*.42),vx,vz);
      if(force>1.35)graphics.shock(x,y,z,force);
      debris.impact(x,y,z,size,force);
      if(force>1.3)impacts.wave(x,y,z,Math.min(18,size*.84));
    }
    else if (f[0] === 'dust') spawnDust(f[1], f[2], f[3], f[4]);
    else if (f[0] === 'pound') {
      spawnPound(f[1], f[2], f[3], f[4]);
      spray(1,f[1],f[2],f[3],2.6,3);
      graphics.shock(f[1],f[2],f[3],2.4);
      impacts.front.emit(f[1],f[2],f[3],Math.min(f[4],17),2.4);
      debris.impact(f[1],f[2],f[3],Math.min(f[4],26),2.3);
    }
    else if (f[0] === 'bolt') spawnBolt(new THREE.Vector3(f[1], f[2], f[3]), new THREE.Vector3(f[4], f[5], f[6]),f[7],f[8],f[9]);
    else if (f[0] === 'dashEnd') spawnParticles(new THREE.Vector3(f[1], f[2], f[3]), 40, new THREE.Color(0xeef6ff), 6, 1, -0.5);
  }
  for (const s of m.sounds) {
    const pos=V(s[1]);
    if(s[0]==='boom' && pos){
      impacts.blast(pos,s[2],s[3]);
      graphics.shock(pos.x,pos.y,pos.z,s[2]||1);
      if(s[3]!=='marine')spray(s[3]==='kinetic'?1:0,pos.x,pos.y,pos.z,s[2]||1,1.25);
      if(BLOCK)Sfx.streetEcho(pos,s[2]||1);
      debris.impact(pos.x,pos.y,pos.z,6,s[2]||1);
      sparks.burst(pos,Math.min(3,1.4*(s[2]||1)));
    }
    if(s[0]==='punch' && s[2] && pos)sparks.burst(pos,.85);
    if(s[0]==='glass' && pos) {
      sparks.burst(pos,.45,0xb6e9ff);
      debris.impact(pos.x,pos.y,pos.z,2,.76,true);
      spray(2,pos.x,pos.y,pos.z,.85,.53);
    }
    if(s[0]==='rumble' && pos)spawnDust(pos.x,pos.y,pos.z,3+(s[2]||1)*2);
    if(s[0]==='punch' && s[2] && pos)impacts.wave(pos.x,pos.y,pos.z,3);
    if(playing()) Sfx[s[0]]?.(pos,...s.slice(2).map(V));
  }
  shake = settings.shake ? Math.max(shake, m.shake) : 0;

}
let evalId = 0;
const evalWait = new Map();
worker.onmessage = (e) => {
  const m = e.data;
  if (m.t === 'init') onInit(m).catch(err=>{worker.terminate();failed(startupError('scene',err));});
  else if (m.t === 'pick' || m.t === 'snap') mpOnWorker(m);
  else if (m.t === 'state') {
    if(MODE === 'cok') mpOnState(m);
    pending.push(m);
    // Gizli sekmede requestAnimationFrame askıya alınır. Şehir güncellemelerini
    // sırayla işle, kullanıcı dönene kadar bellek ve efekt biriktirme.
    if(simReady && document.hidden) {
      for(const state of pending) applyState(state);
      pending.length=0;
    }
  }
  else if (m.t === 'evalr') { const w = evalWait.get(m.id); evalWait.delete(m.id); if (w) w(m.err ? { error: m.err } : m.r); }
};

// =====================================================================
// GİRDİ (simülasyona gönderilir)
// =====================================================================
const keys = new Set();
const actions = [];
let locked = false, heatMouse = false, started = false;
const player = { pos: new THREE.Vector3(), yaw: 0, pitch: 0 };
const pRender = new THREE.Vector3();
const overlay = document.getElementById('overlay');
let freeMouse = false;
export function updateSettings() {
  if(TRAINING&&settings.onlineRules)fightView?.unlock();
  if(!simReady) return;
  if(TRAINING)worker.postMessage({t:'set',practice:{profile:settings.practice,anchor:settings.anchor,online:settings.onlineRules}});
  Sfx.setVolume(settings.volume); Sfx.music(settings.music);
  if (updateSettings.civ !== settings.civilians) {
    worker.postMessage({t:'set',civilians:settings.civilians});
    updateSettings.civ = settings.civilians;
  }
  if(net && settings.playerName && net.me.name !== settings.playerName) net.setProfile({name:settings.playerName});
  applyQuality(settings.autoQuality ? qual.level : settings.quality);
}
export function resumeGame(usingPad = false) {
  skipSample=true;
  if(!simReady || endShown) return;
  Sfx.init(); Sfx.music(settings.music);
  if (!started) {
    started = true;
    if(opening){
      countdown.hidden=false;
      document.body.classList.add('starting');
      countdown.querySelector('small').textContent=BLOCK?districtName:document.querySelector('#loading h2').textContent;
    }
    updateSettings.civ = settings.civilians;
    actions.push('start');
    if (MODE === 'cok') startMultiplayer();
  }
  if(document.activeElement instanceof HTMLElement)document.activeElement.blur();
  locked = !!document.pointerLockElement;
  freeMouse = !locked && !IS_TOUCH && !usingPad;
  setPlaying(true);
  altPlay = !locked;
  if(usingPad)padPrev[9]=true;
  sendInput(); last=performance.now();
}
function returnToStart(){
  fightView.unlock();
  player.yaw=player.pitch=0;
  frame.cameraReady=false;
  actions.push('home');
  sendInput();
}
function toggleMap(usingPad=false) {
  if(!started || endShown || TRAINING || opening?.active)return;
  if(mapDialog.open){mapDialog.close();play(usingPad);return;}
  if(!playing())return;
  pauseGame(true);
  navigatorMap.open(usingPad);
  if(document.pointerLockElement)document.exitPointerLock();
}
function pauseGame(keepHidden=false){
  locked = freeMouse = false;
  keys.clear(); heatMouse=false; actions.length=0;
  setPlaying(false,keepHidden);sendInput();
  Sfx.laser(false);
  audioContext?.suspend();
}
document.addEventListener('pointerlockchange', () => {
  if (!started || endShown || mapDialog.open) return;
  if(document.pointerLockElement) { locked=true;altPlay=freeMouse=false; }
  else pauseGame();
});
addEventListener('blur',()=>{keys.clear();heatMouse=false;if(playing() && !locked && !endShown) pauseGame();});
addEventListener('keydown', (e) => {
  if(LAB&&playing()&&!opening?.active&&!e.ctrlKey&&!e.metaKey&&labButtons.key(e))return;
  const code=mappedKey(e.code,settings.bind);
  if(!code || (opening?.active && code!=='Escape'))return;
  if(code==='KeyM' && !e.ctrlKey && !e.metaKey && (mapDialog.open || playing())){
    e.preventDefault();
    if(!e.repeat){
      if(TRAINING)returnToStart();
      else toggleMap();
    }
    return;
  }
  if (!playing()) return;
  if(code==='Escape'){
    if(document.pointerLockElement) document.exitPointerLock();
    else pauseGame();
    return;
  }
  const step=camMode==='pov'?povShortcut(e):0;
  if(step){
    e.preventDefault();
    showToast('Görüş açısı  '+setPovFov(settings.povFov+step)+'°');
    return;
  }
  keys.add(code);
  if(code==='KeyK' && duelControls() && !e.repeat) actions.push('kick');
  if(code==='KeyJ' && !e.repeat) actions.push('punch');
  if(code==='KeyL' && duelControls() && !e.repeat) fightView.toggle(st);
  if(code==='KeyZ' && duelControls() && !TRAINING && !e.repeat) actions.push('parry');
  if(code==='KeyB' && !e.repeat)actions.push('power');
  if (code === 'KeyE'&&!e.repeat) actions.push('slam');
  if (code === 'KeyG'&&!e.repeat) actions.push('grab');
  if (code === 'KeyV' && !e.repeat) actions.push('dash');
  if (code === 'KeyX'&&!e.repeat) actions.push('pound');
  if (code === 'KeyT'&&!e.repeat) cycleCam();
  if(code==='KeyR' && !e.ctrlKey && !e.metaKey && !e.repeat && MODE!=='cok'){
    if(TRAINING)actions.push('reset');
    else location.reload();
  }
  if (code === 'Space') e.preventDefault();
  if(!e.repeat) sendInput();
});
addEventListener('keyup', (e) => {if(keys.delete(mappedKey(e.code,settings.bind)) && playing()) sendInput();});
addEventListener('mousemove', (e) => {
  if (opening?.active || (!locked && !freeMouse)) return;
  player.yaw -= e.movementX * 0.0022 * settings.sensitivity / 100;
  player.pitch = THREE.MathUtils.clamp(player.pitch - e.movementY * 0.0022 * settings.sensitivity / 100, -1.45, 1.45);
});
addEventListener('mousedown', (e) => {
  if ((!locked && !freeMouse) || (!locked && e.target.closest?.('#mapOpen'))) return;
  if(freeMouse && document.body.requestPointerLock) document.body.requestPointerLock()?.catch(()=>{});
  if(opening?.active)return;
  if (e.button === 0) actions.push('punch');
  if (e.button === 2) heatMouse = true;
  sendInput();
});
addEventListener('mouseup', (e) => { if (e.button === 2 && heatMouse) {heatMouse=false;sendInput();} });
addEventListener('contextmenu', (e) => e.preventDefault());
// Fare kilidi olmadan oynama (oyun kolu / dokunmatik): menü gizlenir, girdiler sanal tuşlardan gelir
let altPlay = false;
const vkeys = new Set();
let vHeat = false;
const playing = () => locked || altPlay;
function setPlaying(on, keepMenuHidden) {
  altPlay = on;
  if (!on) { vkeys.clear(); vHeat = false; touchPad?.reset(); }
  if (keepMenuHidden) return;
  overlay.style.display = on ? 'none' : 'flex';
  document.body.classList.toggle('menu', !on);
  if (!on) {
    if(TRAINING)restorePractice();
    metricPanel.hidden=false;readMetrics();refreshMenu();
  }
}
function duelControls(){return DUEL&&!(TRAINING&&settings.onlineRules);}
const labButtons=labTools?.labControls(scene,action=>{
  if(!playing()||opening?.active)return;
  actions.push(action);sendInput();
},HERO_ID==='solar');
// Son çizilen kamera takip, sarsıntı ve duvar sıkışmasını da içerir.
// Nişan için bu ışını kullan, hareket yönü yine oyuncunun bakış açısıdır.
const sightDirection=new THREE.Vector3();
function sendInput() {
  const k = vkeys.size ? [...keys, ...vkeys] : [...keys];
  if(touchPad)for(const code of touchPad.keys)k.push(code);
  const sight=playing()&&(actions.length||heatMouse||vHeat||k.includes('KeyF')||HERO_ID==='volta'||HERO_ID==='pulse'||(HERO_ID==='solar'&&(k.includes('KeyE')||st?.player.ult)))
    ?camera.getWorldDirection(sightDirection).toArray(camera.position.toArray(),3):null;
  worker.postMessage({ t: 'in', sight, moveX:touchPad?.x||0, moveY:touchPad?.y||0, cam: camMode, syncStart:!!opening?.active, focus:fightView?.lock || 0, keys: k, yaw: player.yaw, pitch: player.pitch, locked: playing() || !!window.__forceLocked,
    heat: heatMouse || vHeat || k.includes('KeyF') || !!window.__forceHeat, xray: k.includes('KeyQ') || !!window.__forceXray, act: actions.splice(0) });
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
  const start = edge(9), select=edge(8);
  if(mapDialog.open){
    if(start||select||edge(1))toggleMap(true);
    else navigatorMap.padMove(Number(edge(13))-Number(edge(12)),edge(0));
    return;
  }
  if(playing() && opening?.active){
    if(start)pauseGame();
    for(let i=0;i<16;i++)padPrev[i]=B(i);
    return;
  }
  if(playing() && select){
    if(TRAINING){actions.push('reset');return;}
    for(const i of [0,1,12,13])padPrev[i]=B(i);
    toggleMap(true);return;
  }
  if (!playing()) {
    if (start && !document.getElementById('panel').open && !endShown) play(true);
    for (let i = 1; i < 16; i++) padPrev[i] = B(i);
    return;
  }
  if (!altPlay) return;                     // fare ile oynanıyor: kol karışmasın
  if (start) { pauseGame(); return; }
  const dz = (v) => (Math.abs(v) < 0.18 ? 0 : v);
  const lx = dz(gp.axes[0]), ly = dz(gp.axes[1]), rx = dz(gp.axes[2]), ry = dz(gp.axes[3]);
  player.yaw -= rx * 2.6 * dt;
  player.pitch = THREE.MathUtils.clamp(player.pitch - ry * 2.0 * dt, -1.45, 1.45);
  const set = (code, on) => { if (on) vkeys.add(code); else vkeys.delete(code); };
  set('KeyW', ly < -0.3); set('KeyS', ly > 0.3); set('KeyA', lx < -0.3); set('KeyD', lx > 0.3);
  set('Space', B(0)); set('KeyC', B(1)); set('ShiftLeft', B(6)); set('KeyQ', B(4));
  set('KeyE',B(3));set('KeyV',B(5));set('KeyG',B(13));
  vHeat = B(7);
  if(edge(14) && duelControls()){
    if(TRAINING)returnToStart();
    else actions.push('parry');
  }
  if (edge(15)) actions.push('power');
  if (edge(2)) actions.push('punch');
  if (edge(3)) actions.push('slam');
  if (edge(5)) actions.push('dash');
  if (edge(11)) { if(duelControls())fightView.toggle(st); else actions.push('pound'); }
  if (edge(10)) actions.push('pound');
  if (edge(13)) actions.push('grab');
  if (edge(12)) cycleCam();
}
import { createTouchPad } from './touch-controls.js?v=186';
const IS_TOUCH=useTouchPad();
const touchPad=IS_TOUCH?createTouchPad({
  spec:heroById(HERO_ID),kit:kits[HERO_ID],settings,duel:DUEL,training:TRAINING,
  camera:BLOCK||TRAINING,playing,starting:()=>opening?.active,send:sendInput,
  look(dx,dy){
    // Keep broad swipes fast. Small corrections while cutting get a
    // lower gain, especially on narrow portrait screens.
    const precise=HERO_ID==='solar'&&st?.laser?.on;
    const gain=precise?.42+.58*Math.min(1,Math.hypot(dx,dy)*14):1;
    dx*=gain;dy*=gain;
    player.yaw-=dx;
    player.pitch=THREE.MathUtils.clamp(player.pitch-dy,-1.45,1.45);
  },
  action(k){
    if(k==='pause')pauseGame();
    else if(k==='cam')cycleCam();
    else if(k==='home')returnToStart();
    else if(k==='lock')fightView.toggle(st);
    else actions.push(k);
  }
}):null;
function lookDir() {
  const cp = Math.cos(player.pitch);
  return camForward.set(-Math.sin(player.yaw) * cp, Math.sin(player.pitch), -Math.cos(player.yaw) * cp);
}

const toastEl = (() => { const d = document.createElement('div'); d.style.cssText = 'position:fixed;left:50%;top:18%;transform:translateX(-50%);padding:8px 16px;border-radius:10px;background:rgba(10,14,24,.75);color:#fff;font:600 15px system-ui;opacity:0;transition:opacity .3s;pointer-events:none;z-index:6'; document.body.appendChild(d); return d; })();
let toastT = 0;
function showToast(t) { toastEl.textContent = t; toastEl.style.opacity = 1; clearTimeout(toastT); toastT = setTimeout(() => (toastEl.style.opacity = 0), 1300); }

// =====================================================================
// ÇOK OYUNCULU: başka kahramanların çizimi, hareket/olay alışverişi, Lois turları ve puanlar.
// Fizik her bilgisayarda yerel; ağdan yalnızca konumlar ve hareketler (yumruk, lazer, süper hız…) gelir.
// =====================================================================
import { kits, HEROES as mpRoster, heroById, playableHeroes, playableHero } from './roster.js?v=186';
let net = null;
const remotes = new Map();
const mp = {
  score: 0, found: 0, kos: 0, loisKills: 0, lastKills: 0, outActs: [],
  seq: 0, sendT: 0, shipsT: 0, peerT: 0, boardT: 0, round: null,
  seenEvents: new Set(), pickPending: false, roundTimer: null,
};
const mpToastEl = document.createElement('div');
mpToastEl.id = 'mp-toast';
mpToastEl.style.opacity = 0;
document.body.appendChild(mpToastEl);
let mpToastT = 0;
function toast(msg) {
  mpToastEl.textContent = msg; mpToastEl.style.opacity = 1;
  clearTimeout(mpToastT); mpToastT = setTimeout(() => (mpToastEl.style.opacity = 0), 3200);
}
const boardEl = document.createElement('div');
boardEl.id = 'mp-board';
boardEl.hidden = true;
document.body.appendChild(boardEl);

function createPeer(id, type) {
  const h = makeHero(type.id, { lite: true });
  h.group.visible = false;
  const canvas = document.createElement('canvas');
  canvas.width = 320; canvas.height = 80;
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.generateMipmaps = false; map.minFilter = THREE.LinearFilter;
  const label = new THREE.Sprite(new THREE.SpriteMaterial({ map, depthTest: false, depthWrite: false, transparent: true }));
  label.renderOrder = 998; label.visible = false;
  scene.add(h.group, label);
  const r = { hero: h, type, motion: new mp.MotionBuffer(), label,
    roll: 0, lastYaw: null, name: '', hp: type.hp, labelHp: -1, phase: Math.random() * 5 };
  remotes.set(id, r);
  return r;
}
function removeRemote(id) {
  const r = remotes.get(id);
  if (!r) return;
  r.hero.dispose();
  scene.remove(r.label);
  r.label.material.map.dispose(); r.label.material.dispose();
  remotes.delete(id);
}
function updatePeerLabel(r, name) {
  const hp = Math.ceil(r.hp);
  if (r.name === name && r.labelHp === hp) return;
  r.name = name; r.labelHp = hp;
  const map = r.label.material.map;
  const x = map.image.getContext('2d'), accent = '#' + r.type.color.toString(16).padStart(6, '0');
  x.clearRect(0, 0, 320, 80);
  x.fillStyle = 'rgba(8,12,19,.86)'; x.fillRect(4, 4, 312, 72);
  x.fillStyle = accent; x.fillRect(4, 4, 5, 72);
  x.fillStyle = '#fff'; x.font = 'bold 26px system-ui'; x.textBaseline = 'middle';
  x.fillText(name.slice(0, 14), 19, 31, 195);
  x.fillStyle = accent; x.font = 'bold 18px system-ui'; x.fillText(r.type.name.toUpperCase(), 224, 32, 81);
  x.fillStyle = '#454752'; x.fillRect(20, 55, 282, 8);
  x.fillStyle = hp < r.type.hp * 0.25 ? '#ff514b' : accent;
  x.fillRect(20, 55, Math.min(1, hp / r.type.hp) * 282, 8);
  map.needsUpdate = true;
}
function receiveMotion(id, s) {
  const p = net.peers.get(id);
  if (!p) return;
  const type = playableHero(mpRoster[s[12]]?.id ?? p.hero);
  const r = remotes.get(id) || createPeer(id, type);
  if (!r.motion.push(s, performance.now())) return;
  r.hp = s[13] ?? type.hp;
  updatePeerLabel(r, p.name || 'Kahraman');
}
function receiveActs(id, list) {
  if(!net.isHost()&&!mp.resyncAt)mp.resyncAt=performance.now()+4500;
  const p = net.peers.get(id);
  if (!p) return;
  const r = remotes.get(id);
  // Görsel zamanlayıcılar mevcut eylem iletilerinden türetilir.
  // Ağda yeni bir alan veya ikinci bir hasar olayı üretme.
  if(r){
    const now=performance.now();
    for(const a of list){
      if(a.k==='f')r.shotAt=now;
      if(a.k==='b')r.ultAt=now;
      if(a.k==='s'&&r.type.id==='solar')r.pulseAt=now;
      if(a.k==='v'&&(!r.moveAt||now-r.moveAt>400))r.moveAt=now;
    }
  }
  for (const a of list) if (a.k === 'ko' && a.by === net.selfId) {
    const now = performance.now();
    if (now - (p.lastKO || -Infinity) < 2500) continue;
    p.lastKO = now; mp.kos++;
    toast(`${p.name} nakavt oldu! +50`);
  }
  // RTT, hedef oyuncuda kısa bir konum geçmişine karşı sınama için kullanılır.
  const rtt = Math.min(400, (net.me.rtt || 0) + (p.ping || 0));
  worker.postMessage({ t: 'mp', k: 'acts', list, from: id, self: net.selfId,
    hero: r?.type.id || p.hero || 'solar', rtt });
}
function receiveSnapshot(data) {
  if (!data.length) return;
  // Önden yakındaki binaları kur, büyük bir şehrin tamamını tek kareye yığma.
  const distance = (s) => {
    const b = allB[s.b];
    return b ? (b.cx - player.pos.x) ** 2 + (b.cz - player.pos.z) ** 2 : Infinity;
  };
  data.sort((a, b) => distance(a) - distance(b));
  // Devam eden bir yıkımda yarım kalan listeyi ezme.
  mp.snapshot = mp.snapshot?mp.snapshot.slice(mp.snapIndex).concat(data):data;
  mp.snapIndex = 0;
}
function requestWorkerSnapshot(resolve) {
  // Birkaç kişi aynı anda katılırsa işçi şehrin durumunu yalnızca bir kez çıkarır.
  if (mp.snapWait) { mp.snapWait.resolvers.push(resolve); return; }
  const id = Math.random();
  mp.snapWait = { id, resolvers: [resolve] };
  worker.postMessage({ t: 'mp', k: 'snapReq', id });
}
async function startMultiplayer() {
  if (net || mp.starting) return;
  mp.starting = true;
  boardEl.hidden = false; boardEl.textContent = 'ÇOK OYUNCULU · Bağlanıyor…';
  const { createNet, MotionBuffer } = await import('./net.js?v=171');
  mp.MotionBuffer = MotionBuffer;
  const name = settings.playerName || `Kahraman-${Math.floor(100 + Math.random() * 900)}`;
  mp.hero = Math.max(0, mpRoster.findIndex((h) => h.id === HERO_ID));
  net = await createNet({ map: MAP, name, color: mpRoster[mp.hero].color, hero: HERO_ID });
  window.__net = net;
  net.on('profile', (id, p) => {
      const r = remotes.get(id);
      if (r) updatePeerLabel(r, p.name || 'Kahraman');
      else mp.sendT = 0;
    })
    .on('leave', (id) => {
      const r = remotes.get(id);
      if (r && net.room) toast(`${r.name} oyundan çıktı`);
      removeRemote(id);
      mp.peerT = 0;
    })
    .on('drop', () => {
      clearTimeout(mp.roundTimer);
      mp.roundTimer = null; mp.round = null; mp.pickPending = false; mp.snapshot = null; mp.snapWait = null;
      mp.synced=false;mp.outActs.length = 0;
      worker.postMessage({ t: 'mp', k: 'peers', list: [] });
    })
    .on('state', receiveMotion)
    .on('acts', receiveActs)
    .on('round', mpOnRound)
    .on('ships', (data) => worker.postMessage({ t: 'mp', k: 'ships', data }))
    .on('snapshot', receiveSnapshot)
    .on('snapRequest', requestWorkerSnapshot)
    .on('claim', mpHostClaim)
    .on('dead', mpHostDead)
    .on('ready', () => {
      toast(`${net.roomName} · Bağlandın`);
      worker.postMessage({ t: 'mp', k: 'ready', self: net.selfId, slot: net.slot ?? net.peers.size });
      if (!mp.tickOn) { mp.tickOn = true; mpHostTick(); }
    });
  try { await net.start(); }
  catch {
    net = null; mp.starting = false;
    boardEl.textContent = 'Bağlanılamadı · Yeniden deneniyor…';
    setTimeout(startMultiplayer, 5000);
  }
}
function mpHostTick() {
  if (!net?.round) { mp.tickOn = false; return; }
  if (net.room && net.isHost() && !mp.pickPending) {
    const v = net.round.get();
    const pick = () => {
      mp.roundTimer = null;
      if (!net?.room || !net.isHost() || net.round.get().n !== v.n) return;
      mp.pickPending = true;
      worker.postMessage({ t: 'mp', k: 'pick', n: v.n + 1 });
    };
    if (!v.spec) pick();
    else if ((v.found || v.dead) && !mp.roundTimer) mp.roundTimer = setTimeout(pick, 5000);
  }
  setTimeout(mpHostTick, 1000);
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
    if (m.spec && net?.room && net.isHost()) net.round.set({ n: m.spec.n, spec: m.spec, found: null, dead: null });
  } else if (m.t === 'snap' && mp.snapWait && mp.snapWait.id === m.id) { for (const res of mp.snapWait.resolvers) res(m.data); mp.snapWait = null; }
}
function mpOnRound(v) {
  if (!v) return;
  const prev = mp.round;
  mp.round = v;
  if (prev?.n !== v.n) mp.seenEvents.clear();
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
const mpRound = (v) => Math.round(v * 1000) / 1000;
function sendMotion(m, now) {
  const P = m.player, L = m.laser;
  const flags = (P.dash ? 1 : 0) | (L.on||P.hidden ? 2 : 0) | (P.held ? 4 : 0) |
    (P.knock > 0 ? 8 : 0) | (P.pound ? 16 : 0) | (P.respawn > 0 ? 32 : 0);
  const yaw = Math.atan2(Math.sin(player.yaw), Math.cos(player.yaw));
  const idle = !flags && !P.hit && !P.powerT && !P.punchAnim && Math.hypot(...P.vel) < 0.1 &&
    Math.abs(mp.yaw - yaw) < 0.002 && Math.abs(mp.pitch - player.pitch) < 0.002;
  // Yön değişiminde ve ilk vuruşta bekleme. Duruşta 5 Hz, harekette 30 Hz.
  const interval = idle ? 200 : 1000 / 30;
  if (now < mp.sendT && idle === mp.idle && flags === mp.flags && P.hp === mp.hp) return;
  mp.sendT = Math.max(now - interval * 0.5, Math.min(now, mp.sendT)) + interval;
  mp.idle = idle; mp.yaw = yaw; mp.pitch = player.pitch; mp.flags = flags; mp.hp = P.hp;
  const s = [...P.pos, ...P.vel, yaw, player.pitch, P.tilt, flags, P.punchAnim, L.on ? L.dist : 0,
    mp.hero, P.hp, P.hit, Math.min(1, P.powerT / 3), ++mp.seq & 65535, Math.round(now) >>> 0];
  net.sendState(net.binary ? s : s.map(mpRound));
}
// Ağ güncellemesi işçi mesajıyla çalışır. Vuruşlar ekran karesi beklemez.
function mpOnState(m) {
  if (!net?.room) return;
  const now = performance.now();
  if(!net.isHost()&&!mp.resyncAt&&(m.touched.length||m.mpe.length))mp.resyncAt=now+4500;
  let urgent = false;
  for (const e of m.mpe) {
    if (e.k === 'claim') net.toHost('claim', { round: e.round });
    else if (e.k === 'dead') net.toHost('dead', { round: e.round, me: e.me, reason: e.reason });
    else if (net.peers.size) {
      const last = mp.outActs[mp.outActs.length - 1];
      if (e.k === 'l' && last?.k === 'l' && last.dt + e.dt <= 0.1) {
        last.d1 = e.d1; last.o = e.o; last.dt += e.dt; last.e = e.e;
      } else {
        if (!['l', 'k', 'd', 'm'].includes(e.k)) urgent = true;
        mp.outActs.push(e);
      }
    }
  }
  if (net.peers.size) {
    if (urgent) mp.sendT = 0;
    sendMotion(m, now);
    if (mp.outActs.length && (urgent || !(now < mp.actT) || mp.outActs.length >= 10)) {
      // Lazer ve hız örneklerini küçük gruplar halinde taşı.
      while (mp.outActs.length) net.sendActs(mp.outActs.splice(0, 16));
      mp.actT = now + 30;
    }
  } else mp.outActs.length = 0;
  mp.lastKills = m.myKills;
  const score = mp.found * 100 + mp.kos * 50 - mp.loisKills * 50 - mp.lastKills * 10;
  if (score !== mp.score) { mp.score = score; net.setProfile({ score }); }
  if (m.ships?.length && net.isHost() && now - mp.shipsT > 3000 && net.ships) {
    mp.shipsT = now; net.ships.set(m.ships);
  }
}
const mpDirection = new THREE.Vector3(), mpEnd = new THREE.Vector3();
function drawPeer(r, s, dt, now) {
  const g = r.hero.group;
  if (!s || (s[9] & 32)) {
    g.visible = r.label.visible = false;
    return;
  }
  motionGuard.peer(g.position,r.motion,r.type.id,s,now);
  confine(zone,g.position);
  const dist = g.position.distanceTo(pRender);
  const laser = r.type.id==='solar' && !!(s[9] & 2) && s[11] > 0;
  if(r.type.id==='vega'&&(s[9]&2)){g.visible=r.label.visible=false;return;}
  g.visible = dist < 450;
  r.label.visible = dist < 300;
  if (!g.visible) return;
  const yaw = s[6], pitch = s[7], speed = Math.hypot(s[3], s[4], s[5]);
  const blend = THREE.MathUtils.clamp((speed - 4) / 18, 0, 1);
  const turn = yaw - (r.lastYaw ?? yaw); r.lastYaw = yaw;
  const yawRate = Math.atan2(Math.sin(turn), Math.cos(turn)) / Math.max(dt, 1e-3);
  r.roll += (THREE.MathUtils.clamp(-yawRate * 0.22, -0.7, 0.7) * blend - r.roll) * (1 - Math.exp(-6 * dt));
  g.rotation.set(s[8], yaw, r.roll, 'YXZ');
  const id=r.type.id,shotAge=(now-(r.shotAt??-Infinity))*.001;
  const moveAge=(now-(r.moveAt??-Infinity))*.001;
  const state={
    ground:!!r.type.jump&&Math.abs(s[4])<.1,jumps:r.type.jump?0:undefined,
    vel:[s[3],s[4],s[5]],tilt:s[8],hit:s[14],knock:s[9]&8?1:0,powerT:s[15]*3,
    laser,held:!!(s[9]&4),pound:!!(s[9]&16),dash:!!(s[9]&1),
    shotT:Math.max(0,.3-shotAge),shotCd:Math.max(0,r.type.weapon.period-shotAge),
    burst:id==='hukum'?0:Math.max(0,(id==='volta'?.28:.34)-moveAge),
    rageT:id==='titan'?Math.max(0,8-(now-(r.ultAt??-Infinity))*.001):0,
    thrust:id==='pulse'&&!!(s[9]&1)
  };
  if(id==='solar'){
    state.ult=Math.max(0,7-(now-(r.ultAt??-Infinity))*.001);
    state.sonicBeat=Math.max(0,solarPulse.interval-(now-(r.pulseAt??-Infinity))*.001);
    state.pitch=pitch;
  }
  poseHero(dt, speed, blend, now / 1000 + r.phase, r.hero, s[10], state);
  const size = THREE.MathUtils.clamp(dist * 0.047, 0.7, 8);
  r.label.scale.set(4 * size, size, 1);
  r.label.position.copy(g.position); r.label.position.y += 1.8 + size * 0.78;
  if (!laser) return;
  const cp = Math.cos(pitch);
  mpDirection.set(-Math.sin(yaw) * cp, Math.sin(pitch), -Math.cos(yaw) * cp);
  mpEnd.copy(g.position).addScaledVector(mpDirection, s[11]);
  rays.trace(r.hero,mpEnd,s[11]<r.type.weapon.range?mpEnd:null);
}
function mpFrame(dt) {
  if (!net) return;
  const now = performance.now();
  // Fizik parçaları istemcide kalır. Duvar ve geçit kayıpları tek yönlü
  // olduğundan ev sahibinin eksik elemanları güvenle tekrar uygulanabilir.
  if(net.requestSnapshot&&!net.isHost()&&!mp.snapshot&&mp.resyncAt&&now>mp.resyncAt){
    net.requestSnapshot();mp.resyncAt=0;
  }
  if (mp.snapshot) {
    const data = mp.snapshot.slice(mp.snapIndex, mp.snapIndex + 2);
    worker.postMessage({ t: 'mp', k: 'snap', data });
    mp.snapIndex += data.length;
    if (mp.snapIndex >= mp.snapshot.length) {
      mp.snapshot=null;
      if(!mp.synced)toast('Şehir eşitlendi');
      mp.synced=true;
    }
  }
  const peers = now >= mp.peerT && (remotes.size || mp.hadPeers) ? [] : null;
  for (const [id, r] of remotes) {
    const s = r.motion.sample(now);
    drawPeer(r, s, dt, now);
    if (peers && s && r.hp > 0 && !(s[9] & 32)) peers.push({
      id, pos: r.hero.group.position.toArray(), hidden:r.type.id==='vega'&&!!(s[9]&2),hp: r.hp, hero: r.type.id, yaw: s[6],pitch:s[7], tilt: s[8],
    });
  }
  if (peers) {
    worker.postMessage({ t: 'mp', k: 'peers', list: peers });
    mp.hadPeers = remotes.size > 0; mp.peerT = now + 55;
  }
  if (now < mp.boardT) return;
  mp.boardT = now + 350;
  const rows = [{ name: net.me.name + ' (sen)', score: mp.score, ping: net.me.rtt }, ...net.peers.values()];
  rows.sort((x, y) => y.score - x.score);
  const title = net.room ? `${MAP} · ${rows.length}/10 · ${net.status}` : net.status;
  const body = rows.map((p, i) => `${i+1}. ${p.name.padEnd(16).slice(0, 16)} ${String(p.score).padStart(5)}  ${p.ping == null ? '—' : p.ping + ' ms'}`);
  boardEl.textContent = [title, ...body].join('\n');
}
function mpHudText(G) {
  const v = mp.round;
  const state = !net?.room ? 'Oyuncular aranıyor…' : !v?.spec ? `${RESCUE_NAME} saklanıyor…` :
    v.found ? `${v.found.name} buldu, yeni tur geliyor…` : v.dead ? 'Tur bitti, yeni tur geliyor…' :
    `Tur ${v.n} · ${RESCUE_NAME}'i ilk bulan +100`;
  return `${state}\n${mp.score} puan · ${mp.kos} nakavt · ${mp.found} kurtarma · ${mp.lastKills} sivil kayıp` +
    (v?.spec && !v.found && !v.dead ? `\n${RESCUE_NAME}'in sesi ${clarityLabel(G.clarity)}` : '');
}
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
  cEl.textContent = G.combo > 1 ? `YIKIM ×${G.combo}` : '';
  cEl.style.opacity = G.combo > 1 ? Math.min(1, 0.35 + G.comboT / 3) : 0;
  scoreEl.classList.toggle('warn', MODE === 'yaris' && G.state === 'play' && G.left < 15);
}
function checkEnd() {
  if ((MODE !== 'gorev' && MODE !== 'yaris' && !DUEL) || endShown || !st || !st.game.end) return;
  endShown = true;
  document.body.classList.add('finished');
  const E = st.game.end;
  setTimeout(() => {
    if (document.pointerLockElement) document.exitPointerLock();
    locked=false;keys.clear();audioContext?.suspend();
    setPlaying(false, true);
    const el = document.getElementById('endscreen');
    const h1 = el.querySelector('h1'), why = el.querySelector('.why'), stats = el.querySelector('.stats');
    if(BLOCK){
      h1.textContent=E.won?'MEYDAN SENİN':E.place+'. SIRA';
      why.textContent=districtName+'  ·  '+DIFF_NAMES[DIFF]+'  ·  '+heroById(HERO_ID).name;
      const best=E.won?saveBest([ISTIKLAL?sel.district:'mahalle',HERO_ID,DIFF].join(':'),Math.round(E.time*100),true):null;
      stats.textContent=E.kills+' nakavt · '+E.counters+' kontra · '+fmtTime(E.time)+(best?.better?'  ·  Yeni rekor':'');
      const review=document.createElement('div');review.className='resultReview';
      const {incoming,dealt,zone,last}=E.stats;
      const top=Object.entries(dealt).sort((a,b)=>b[1]-a[1])[0];
      const ability={F:heroById(HERO_ID).weapon.name,B:heroById(HERO_ID).power,J:'Yumruk',K:'Tekme',V:heroById(HERO_ID).dash,E:kits[HERO_ID].e,X:kits[HERO_ID].x,G:kits[HERO_ID].g,land:'İniş'};
      const summary=top?'En etkili · '+ability[top[0]]+'  '+Math.round(top[1]):'İsabet yok';
      review.textContent=summary+'   /   Çember '+Math.round(zone)+'\n'+incoming.map(s=>s.source+' '+s.key+' −'+Math.ceil(s.amount)).join('   ·   ');
      stats.after(review);
      if(last){
        const rematch=document.createElement('button');
        rematch.textContent=heroById(last).name+' ile düello';
        rematch.onclick=()=>{sel.mode='arena';sel.rival=last;sel.map='hollywood';el.style.display='none';play();};
        el.querySelector('.box').append(rematch);
      }
    }else if(E.story) {
      const c=chapterFor(MAP);
      const prize=finishChapter(E);
      h1.textContent=E.won ? (c===chapters[2]?'ŞEHİRLER AYDINLANDI':'BÖLÜM TAMAM') : 'SİNYAL KESİLDİ';
      why.textContent=E.won?c.ending:E.stage==='boss'?c.hint:E.stage==='guards'?'Muhafızlara kilitlen. Son anda kontra yapıp tekmeyle karşılık ver.':c.goal;
      stats.textContent=E.kills+' nakavt'+'  ·  '+fmtTime(E.time);
      const gain=document.createElement('div');
      gain.className='nextGoal'; gain.textContent=prize;
      stats.append(gain);
      if(E.won){
        const badge=document.createElement('div');
        const earned=c.earned(E);
        badge.className='chapterBadge'+(earned?' earned':'');
        badge.textContent=earned?'★ Ustalık yıldızı kazandın':'☆ Ustalık hedefi · '+c.challenge;
        stats.append(badge);
      }
    } else if(E.arena&&RIVAL){
      h1.textContent=E.won?'ZAFER':'YENİLGİ';
      const best=E.won?saveBest(['duel',MAP,HERO_ID,RIVAL,DIFF].join(':'),Math.round(E.time*100),true):null;
      why.textContent=heroById(HERO_ID).name+'  /  '+heroById(RIVAL).name+'  ·  '+DIFF_NAMES[DIFF];
      stats.textContent=E.counters+' kontra · '+fmtTime(E.time)+(best?.better?'  ·  Yeni rekor':'');
    } else if(E.arena) {
      h1.textContent=E.won ? 'ZAFER' : 'YENİLGİ';
      const category=`arena:${MAP}:${HERO_ID}:${DIFF}:${Number(E.dronesOn)}`;
      const best=E.won ? saveBest(category,Math.round(E.time*100),true) : null;
      const record=best?.better ? 'Yeni rekor' : best ? 'En iyi '+fmtTime(best.old/100) : '';
      why.textContent=E.won ? '★'.repeat(E.stars)+'☆'.repeat(3-E.stars)+'  ·  '+record : `${E.wave}. dalgada düştün.`;
      stats.textContent=`${E.kills} nakavt · ${E.counters} kontra · ${E.drones} dron · ${fmtTime(E.time)}`;
      if(E.won && E.stars<3){
        const goal=document.createElement('div');
        goal.className='nextGoal';
        const goals=[];
        if(E.counters<3)goals.push('3 kontra yap');
        if(E.time>120)goals.push('2 dakika içinde kazan');
        goal.textContent='Üç yıldız için '+goals.join(' ve ')+'.';
        stats.append(goal);
      }
    } else if (E.race) {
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
import { battleView } from './battle-view.js?v=186';
const battle = battleView(scene,camera,HERO_ID,MODE,MAP);
const coach=TRAINING?practiceHints(heroById(HERO_ID),settings,IS_TOUCH):null;
const fightView=DUEL?encounters(scene,camera,MAP,MODE,player,settings):null;
const hud = document.getElementById('hud');
import {frameMeter} from './telemetry.js';
const times=frameMeter();
// Çevrimiçi odanın saati başka bir oyuncunun bilgisayarını bekleyemez.
const opening=MODE==='cok'?null:matchStart();
const countdown=document.getElementById('matchStart');
const startLabel=countdown.querySelector('strong');
let graphicsWait=0,calibrated=false,warmFence=null;
// Sürücü komutları kuyruğa alabilir. Isınma sırasında önceki karenin
// tamamlandığını beklemeden yenisini yollama. Ana iş parçacığını kilitleme.
function waitingForGpu(){
  if(!warmFence)return false;
  if(gl.clientWaitSync(warmFence,0,0)===gl.TIMEOUT_EXPIRED)return true;
  gl.deleteSync(warmFence);warmFence=null;
  return false;
}
function showNumber(n){
  countdown.dataset.step=n;
  startLabel.textContent=n?String(n):'BAŞLA';
  Sfx.startSignal(n);
  if(n)return;
  document.body.classList.remove('starting');
  worker.postMessage({t:'set',drawn:true});
  skipSample=true;
  setTimeout(()=>{countdown.hidden=true;},650);
}
// İlk tam görüntülerle maliyeti ölç. Yavaş cihazda sayaç boyunca aynı
// kareyi koru, rakamları tarayıcı çizsin. Fizik yalnız BAŞLA ile uyanır.
function waitForStart(now,ms){
  if(!st?.staged)return true;
  if(opening.number===null){
    if(!graphicsWait){
      graphicsWait=now;
      startLabel.textContent='Görüntü hazırlanıyor';
    }
    if(graphics.stats.pending && now-graphicsWait<4000)return true;
    const cost=opening.sample(ms);
    if(!cost)return false;
    const change=!calibrated && settings.autoQuality && openingQuality(cost,qual.level,software);
    if(change){
      calibrated=true;
      budget.reset(change.scale);
      qual.scale=change.scale;
      if(change.tier!==qual.level)applyQuality(change.tier);
      else fitViewport();
      return false;
    }
    opening.begin();
    showNumber(3);
  }else{
    const previous=opening.number;
    opening.advance(ms);
    if(opening.number!==previous)showNumber(opening.number);
  }
  return software||opening.slow||!opening.active;
}
function metrics(){
  const m=performance.memory;
  return {...times.read(),tier:QUALITY[qual.level].name,software,buffer:[renderer.domElement.width,renderer.domElement.height],
    graphics:graphics.stats,gpuResources:{...renderer.info.memory},heapMiB:m?Math.round(m.usedJSHeapSize/1048576):null};
}
const metricPanel=document.getElementById('metrics');
const readMetrics=()=>{
  const m=metrics();
  document.getElementById('metricsText').textContent=m.count?
    `${graphics.name} · ${m.seconds.toFixed(1)} sn · ${m.tier} · ${m.buffer.join('×')} · ${m.fps.toFixed(1)} FPS · P95 ${m.p95} ms · P99 ${m.p99} ms`:
    'Ölçüm oyuna dönünce başlar';
};
document.getElementById('resetMetrics').onclick=()=>{times.reset();readMetrics();};
document.getElementById('saveMetrics').onclick=()=>{
  const report={build:187,mode:MODE,map:avenue?sel.district:MAP,hero:HERO_ID,frames:metrics(),dpr:devicePixelRatio,
    camera:camMode,fov:camera.fov,povFov:settings.povFov,povSpeed:settings.povSpeed,
    viewport:[innerWidth,innerHeight],auto:settings.autoQuality,softFX:settings.softFX};
  const file=new Blob([JSON.stringify(report,null,2)],{type:'application/json'});
  const a=document.createElement('a');
  a.href=URL.createObjectURL(file);a.download='yikim-'+MODE+'-'+HERO_ID+'.json';a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),2000);
};
let hudDebug = false;
addEventListener('keydown', (e) => { if (e.code === 'F3') { hudDebug = !hudDebug; e.preventDefault(); } });
let hudT = 0, punchAnim = 0, shake = 0, loisAttached = false;
function updateHud(dt) {
  hudT += dt;
  if (!st || (hudT < 0.5 && updateHud.lastDash === st.player.dashLevel)) return;
  updateHud.lastDash = st.player.dashLevel;
  const timing=hudDebug||st.game.lab?.scan?metrics():null;
  const S2 = st.stats, sp = new THREE.Vector3().fromArray(st.player.vel).length(), G = st.game;
  const P=st.player,spec=heroById(P.hero);
  const move=P.slowed?'Yavaşladı':P.dash||P.flight||P.ram?spec.dash:P.hero==='vega'?'Sıçrayış ×'+P.jumps:spec.move;
  const lifted=P.rubbleKg?' · '+P.rubbleKg+' kg':'';
  const velocity=`${Math.round(sp)} m/sn · ${move}${lifted}${P.held?' · Fırlat [G]':''}`;
  labButtons?.sync(G.lab,timing,S2);
  const title=LAB?'YIKIM LABORATUVARI   /   '+(G.lab?.run||1)+'\n'+fmtTime(G.elapsed):TRAINING?'TEST SAHASI':BLOCK?districtName.toLocaleUpperCase('tr-TR')+'   /   '+(G.leftBots+1)+' KİŞİ\n'+G.kills+' nakavt · '+fmtTime(G.elapsed)+' · '+(G.countdown?'Çember '+G.countdown+' sn':G.phase===3?'Son düello':Math.ceil(G.radius)+' m'):
    STORY?chapterFor(MAP).city.toLocaleUpperCase('tr-TR')+'   /   '+fmtTime(G.elapsed)+'\n'+G.kills+' nakavt':
    RIVAL?'DÜELLO   /   '+heroById(RIVAL).name.toLocaleUpperCase('tr-TR')+'\n'+fmtTime(G.elapsed)+' · '+G.counters+' kontra':
    MODE==='arena'?`ARENA   /   DALGA ${G.wave} / ${G.waves}\n${G.leftBots} rakip · ${G.kills} nakavt · ${fmtTime(G.elapsed)}`:
    MODE==='cok'?mpHudText(G):MODE==='gorev'?`KURTARMA   /   ${fmtTime(G.elapsed)}\nLois’in sesi ${clarityLabel(G.clarity)}`:
    (MODE==='yaris'?'YIKIM YARIŞI':'SERBEST YIKIM')+`\n${G.destroyed} bina · ${G.drones} dron`;
  const progress=MODE==='arena'&&!RIVAL ? '\n'+Math.min(3,G.counters)+'/3 kontra · ' : ' · ';
  hud.textContent=title+progress+velocity+(G.civDead?`\n${G.civDead} sivil kayıp`:'')+
    (hudDebug?`\n${graphics.name}${timing.graphics.indirect&&graphics.active?' · Işık '+timing.graphics.indirect.join('×'):''}${timing.graphics.postMs!=null&&graphics.active?' · GPU '+timing.graphics.postMs+' ms':''} · ${Math.round(timing.fps)} FPS · en uzun kare ${Math.round(timing.worst)} ms · ${QUALITY[qual.level].name} · ×${renderer.getPixelRatio().toFixed(2)}\nP50 / 95 / 99 · ${timing.p50} / ${timing.p95} / ${timing.p99} ms · ${timing.buffer.join('×')} ${timing.heapMiB?timing.heapMiB+' MiB':''}\nFizik ${S2.phys.toFixed(1)} ms · ${renderer.info.render.calls} çizim · ${Math.round(renderer.info.render.triangles/1000)} bin üçgen\n${builtSet.size} detaylı bina · ${S2.active} aktif · ${S2.pieces} parça · ${S2.chunks} blok`:'');
  hudT = 0;
}
const beamEnd=new THREE.Vector3(),firstHit=new THREE.Vector3(),beamDir=new THREE.Vector3();
const starOrigin=new THREE.Vector3(),starDir=new THREE.Vector3();
let nextBeamSpark=0;
function illuminateHit(contact,strong){
  beamDir.subVectors(camera.position,contact).normalize();
  heatLight.position.copy(contact).addScaledVector(beamDir,strong?.78:.38);
  heatLight.intensity=(settings.softFX?.46:1)*(strong?74:34)*(1+.08*Math.sin(nowS()*37));
  if(st.game.elapsed>=nextBeamSpark){
    const lite=software||qual.level>=2||settings.softFX;
    sparks.burst(contact,strong?(lite?.43:.82):(lite?.25:.44),0xff7e13,beamDir);
    nextBeamSpark=st.game.elapsed+(lite?.14:.075);
  }
}
function updateLaserView() {
  if(LAB&&HERO_ID==='solar')scene.userData.laser=settings.softFX?null:heatLight;
  const L=st?.laser,pov=camMode==='pov'?camera:null;
  const exposure=settings.softFX?.69:1;
  heatLight.intensity=0;
  if(L?.on){
    beamEnd.fromArray(L.end);
    const range=heroById(hero.id).weapon.range;
    const contact=L.gdist<range ? firstHit.fromArray(L.glow) : null;
    if(!contact&&!fightView?.lock){
      camera.getWorldDirection(beamDir);
      beamEnd.copy(camera.position).addScaledVector(beamDir,L.dist);
    }
    const age=hero.solarPose?.laserAge||0;
    rays.trace(hero,contact||beamEnd,contact,pov,exposure*(1+.18*Math.exp(-age*12)));
    if(contact)illuminateHit(contact,false);
  }
  for(const z of st?.zones||[]){
    if(z[0]!=='star')continue;
    const local=z[9],hit=z.length>=13?firstHit.fromArray(z,10):null;
    starOrigin.fromArray(z,1);starDir.fromArray(z,6);
    const gain=Math.min(1,(7-z[4])*5)*exposure;
    rays.star(starOrigin,starDir,hit,local?pov:null,gain,z[4]);
    if(local&&hit)illuminateHit(hit,true);
  }
  if(!heatLight.intensity)nextBeamSpark=0;
  if(st?.bots)for(const b of st.bots){
    if(!b.beamTarget||b.hp<=0)continue;
    const h=battle.bots.get(b.id)?.h;
    if(h)rays.trace(h,beamEnd.fromArray(b.beamTarget),beamEnd,null,Math.min(1,b.beamTime*14));
  }
  rays.finish();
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
const shadowAnchor=new THREE.Vector3();
const followPos = new THREE.Vector3(), camForward = new THREE.Vector3();
const camTarget=new THREE.Vector3(), camKick=new THREE.Vector3(), frameVelocity=new THREE.Vector3();
function cameraImpulse(dt) {
  // Aynı sarsıntıyı sonraki karenin takip konumuna taşımadan sönümle.
  camera.position.sub(camKick);
  shake=settings.shake?Math.max(0,shake-dt*2.5):0;
  const t=nowS(), amplitude=shake*shake*(camMode==='pov'?.067:.19);
  camKick.set(Math.sin(t*93)+.3*Math.cos(t*38),Math.sin(t*74),Math.cos(t*57)*.45).multiplyScalar(amplitude);
}
const CAM = { third: TRAINING?rangeCamera:{ dist: 5.9, up: 1.14 }, far: { dist: 22, up: 5 } };
import {viewArms} from './first-person.js?v=190';
let arms;
let camMode = BLOCK?'pov':'third';
function cycleCam() { camMode = CAM_MODES[(CAM_MODES.indexOf(camMode) + 1) % CAM_MODES.length]; showToast(`Kamera: ${CAM_NAMES[camMode]}`); }
function updateCameraView(dt) {
  if (window.__camOverride) { if (typeof window.__camOverride === 'function') window.__camOverride(camera, player); return; }
  const f = lookDir();
  const speed=frameVelocity.length(),size=titanScale(st?.player.rageT);
  cameraImpulse(dt);
  hero.group.visible = camMode !== 'pov';
  if (camMode === 'pov') {
    frame.cameraReady=false;followPos.copy(pRender);
    camera.position.copy(pRender).addScaledVector(UP,1.72*size-.97).addScaledVector(f,.25*size).add(camKick);
    if(settings.shake){
      const stride=Math.min(1,speed/12)*hero.body.stand;
      camera.position.y+=.018*stride*Math.cos(hero.body.stride*2)-.088*hero.motion.land;
      camera.position.addScaledVector(f,.025*hero.motion.attack-.048*hero.motion.sz);
    }
    camTarget.copy(camera.position).add(f);
    fightView?.aimPoint(st,f,camTarget);
    camera.lookAt(camTarget);
    camera.fov += (povTarget(settings,speed,st?.player.held) - camera.fov) * (1 - Math.exp(-4 * dt));
    if(LAB)sun.target.position.set(0,7,0);
    else sun.target.position.copy(pRender);
    sun.position.copy(sun.target.position).addScaledVector(SUN_DIR,350);
    return;
  }
  camera.position.add(_v.subVectors(pRender,followPos)); followPos.copy(pRender);
  const cm = CAM[camMode];
  const dist = cm.dist*size + Math.min(speed * 0.05, 4);
  const k = st ? st.camK : 1;
  const target=camTarget.copy(pRender).addScaledVector(UP,1.47*size-.97+cm.up*k*size).addScaledVector(f,-dist*k);
  const ty = terrainH(target.x, target.z) + 0.6;
  if (target.y < ty) target.y = ty;
  // Yüksek hızlı savrulmada kamera oyuncunun gerisinde veya içinde kalmasın.
  // Kamera ışını duvara vurduysa önceki kareden kalan uzaklığı taşımayalım.
  if(k<1 || camera.position.distanceToSquared(target)>dist*dist || !frame.cameraReady) camera.position.copy(target);
  else camera.position.lerp(target,1-Math.exp(-(st?.player.knock?34:17)*dt));
  frame.cameraReady=true;
  // Duvar çok yaklaşınca zırhın içinden bakma. Darbe titreşiminin
  // kamerayı yeniden yüzeyin ötesine sürüklemesini engelle.
  if(k<1){
    hero.group.visible=dist*k>.83;
    camKick.multiplyScalar(THREE.MathUtils.smoothstep(k,.12,.61));
  }
  camera.position.add(camKick);
  if(TRAINING)rangeAim(camTarget.copy(pRender),f);
  else camTarget.copy(pRender).addScaledVector(f,12).addScaledVector(UP,1.2);
  fightView?.aimPoint(st,f,camTarget);
  camera.lookAt(camTarget);
  const inertia=settings.shake ? 3.2*hero.surge-2.2*hero.brake : 0;
  camera.fov += ((camMode === 'third' ? 59 : 70) + inertia + Math.min(speed * 0.18, 18) - camera.fov) * (1 - Math.exp(-4 * dt));
  if(LAB)sun.target.position.set(0,7,0);
  else sun.target.position.copy(pRender);
  sun.position.copy(sun.target.position).addScaledVector(SUN_DIR,350);
}
const predErr = new THREE.Vector3(), previousPrediction = new THREE.Vector3(), predictionVelocity = new THREE.Vector3();
function predictPlayer(out, stamp) {
  const age = THREE.MathUtils.clamp((stamp - st.tw) / 1000, 0, .07);
  out.fromArray(st.player.pos).addScaledVector(predictionVelocity.fromArray(st.player.vel),age);
}
const prof = { apply: 0, render: 0, msgs: 0, reset() { this.apply = this.render = this.msgs = 0; } };
let last = performance.now();
function frame(now) {
  if(!simReady || (!playing() && MODE!=='cok' && !endShown)){
    if(simReady) pollPad(.016);
    requestAnimationFrame(frame);return;
  }
  if(endShown && document.getElementById('endscreen').style.display==='flex')return;
  const rawMs = Math.max(0,now - last);
  if(opening?.active && (document.hidden || waitingForGpu())){
    requestAnimationFrame(frame);return;
  }
  const startMs=skipSample?0:rawMs;
  if(!skipSample&&playing()&&!document.hidden&&!opening?.active)times.sample(rawMs);
  skipSample=!playing()||document.hidden;
  const dt = Math.min(0.05, rawMs / 1000);
  last = now;
  if (simReady) {
    const tA = performance.now();
    const stamp = performance.timeOrigin + tA;
    const correct = pending.length && st?.tw && !st.player.contact && !st.player.respawn;
    if (correct) predictPlayer(previousPrediction,stamp);
    for (const m of pending) applyState(m);
    prof.apply = Math.max(prof.apply, performance.now() - tA); prof.msgs = Math.max(prof.msgs, pending.length);
    pending.length = 0;
    if(opening?.active && waitForStart(now,startMs)){
      if(opening.active)pollPad(dt);
      requestAnimationFrame(frame);return;
    }
    if (st) {
      player.pos.fromArray(st.player.pos);
      punchAnim = hero.motion.contactPending?1-5*contactTime(hero.id,false):st.player.punchAnim;
      hero.motion.contactPending=false;
    }
    // Temasta veya yeniden doğuşta eski hızı ve düzeltmeyi anında bırak.
    // Yumuşatma da tahminle aynı gövde sınırından geçer.
    if (!st?.tw || st.player.contact || st.player.respawn) {
      predErr.set(0,0,0);
      pRender.copy(player.pos);
    } else {
      predictPlayer(pRender,stamp);
      if (correct) predErr.add(previousPrediction).sub(pRender);
      if (predErr.lengthSq()>2.25) predErr.set(0,0,0);
      pRender.add(predErr.multiplyScalar(Math.exp(-14*dt)));
      if (motionGuard.limit(pRender,st.player.pos,HERO_ID,player.yaw,st.player.tilt)) predErr.set(0,0,0);
    }
    confine(zone,pRender);
    fightView?.aim(st,dt);
    if(st)frameVelocity.fromArray(st.player.vel);
    else frameVelocity.set(0,0,0);
    const speed=frameVelocity.length();
    const blend = THREE.MathUtils.clamp((speed - 4) / 18, 0, 1);
    hero.group.position.copy(pRender);
    hero.floorAt=terrainH;
    // dönüşlerde gövde içe yatar, havada süzülürken nefes alır
    const yawRate = (player.yaw - (frame.lastYaw ?? player.yaw)) / Math.max(dt, 1e-3);
    frame.lastYaw = player.yaw;
    frame.roll = (frame.roll || 0) + (THREE.MathUtils.clamp(-yawRate * 0.22, -0.7, 0.7) * blend - (frame.roll || 0)) * (1 - Math.exp(-6 * dt));
    hero.group.rotation.set(st ? st.player.tilt : 0, player.yaw, frame.roll, 'YXZ');
    hero.torso.scale.set(1 + 0.012 * Math.sin(nowS() * 2.1) * (1 - blend), 1, 1 + 0.02 * Math.sin(nowS() * 2.1) * (1 - blend));
    const pose={...st?.player,jumps:heroById(hero.id).jump?st?.player.jumps:undefined,laser:!!st?.laser?.on};
    if(hero.id==='solar'){
      const star=pose.ult&&st.zones.find(z=>z[0]==='star'&&z[9]);
      pose.pitch=star?Math.asin(THREE.MathUtils.clamp(star[7],-1,1)):player.pitch;
    }
    if(hero.motion.kickPending){
      pose.kick=.46-contactTime(hero.id,true);
      hero.motion.kickPending=false;
    }
    if(hero.motion.castPending){
      pose.powerT=Math.max(pose.powerT,.39);
      hero.motion.castPending=false;
    }
    poseHero(dt,speed,blend,nowS(),hero,punchAnim,pose);
    pressureFX.update(dt,settings.softFX);
    rays.begin(nowS());
    if (MODE === 'cok') mpFrame(dt);
    updateCameraView(dt);
    aerialView();
    curbs?.(camera,qual.level);
    if(camMode==='pov' && !arms)arms=viewArms(scene,hero);
    arms?.(camMode==='pov',camera,dt,pose,speed);
    if((climate.rain>.25)!==wetSkills)worker.postMessage({t:'set',rain:wetSkills=!wetSkills});
    if(skyUpdate)climate=skyUpdate(Math.min(.25,rawMs*.001),qual.level,camera.position.y<WATER_Y && CITY.water,playing(),Sfx);
    if(st)drawDistrict?.(st.game);
    if(st&&avenueView)avenueView(st.game.elapsed,climate,camera,playing()?Sfx:null);
    navigatorMap?.update(BLOCK?st:null);
    showPerimeter(pRender,frameVelocity,player.yaw);
    decorations?.update(now*.001);
    streetDetails?.update(camera,dt,qual.level);
    traffic?.(camera,dt,qual.level);
    battle.step(st,dt,nowS(),motionGuard);
    drawTraining?.(st,fightView.lock);
    coach?.(st,fightView.lock);
    touchPad?.update(st.player,fightView?.lock,st.energy);
    updateLaserView();
    lightFighters(sun,SUN_DIR,hemi,climate);
    contacts.begin();
    contacts.draw(hero,SUN_DIR,climate.rain,qual.level);
    for(const {h} of battle.bots.values())contacts.draw(h,SUN_DIR,climate.rain,qual.level);
    if(MODE==='cok')for(const {hero:h} of remotes.values())contacts.draw(h,SUN_DIR,climate.rain,qual.level);
    contacts.finish();
    signature.begin();
    if(hero.motion.cast || hero.motion.guard || hero.motion.fly || hero.motion.attack || hero.motion.shot || ['volta','esik','hukum'].includes(hero.id))signature.draw(hero);
    for(const {h} of battle.bots.values())if(camera.position.distanceToSquared(h.group.position)<75**2)signature.draw(h,false);
    if(MODE==='cok')for(const {hero:h} of remotes.values())if(camera.position.distanceToSquared(h.group.position)<75**2)signature.draw(h,false);
    signature.finish();
    skills.light.setExposure(settings.softFX?.45:.88);
    skills.step(st,dt,nowS(),pRender,battle.bots,remotes,camMode==='pov'?camera:null,settings.softFX);
    fightView?.draw(st,nowS(),battle);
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
    illuminate?.(propViews,climate,qual.level);
    updateInteriorVis(dt);
    compactResidents();
    updateLoisView(dt);
    updateXrayView(dt, !!(st && st.xray));
    updateEnergyView();
    const effectDt=Math.min(.12,rawMs/1000);
    updatePounds(effectDt); updateDust(effectDt); updateBolts(dt); updateDrones(st && st.dr, dt); updateScoreView();
    checkEnd();
    fragments.step(effectDt,renderer.domElement.height);

    updateSonic(effectDt);
    walkUniforms.uTime.value = nowS();
    updateWalkAmp();
    updateTrail(speed, !!(st && st.player.dash));
    Sfx.wind(st && st.player.dash ? 120 : speed);
    Sfx.listener(camera);
    if(playing()&&!opening?.active) updateQuality(rawMs);
    updateHud(rawMs/1000);
    pollPad(dt);
    if(!opening?.active)sendInput();
  }
  if (!playing() && !endShown) { requestAnimationFrame(frame); return; }
  if (cityVisuals && simReady && !TRAINING) {
    cityVisuals.refreshLight(renderer, SUN_DIR, now, !software && qual.level<=1 && qual.ema<20, pRender);
    sun.shadow.intensity = (1-.41*climate.rain)*(1-THREE.MathUtils.smoothstep(camera.position.y,365,485));
  }
  selectCityLayers(camera);
  qual.frameN = (qual.frameN || 0) + 1;
  renderer.shadowMap.autoUpdate = false;
  const every=qual.shEvery+(settings.autoQuality && qual.ema>22?1:0);
  const shifted=!LAB&&shadowAnchor.distanceToSquared(pRender)>(QUALITY[qual.level].shR*.23)**2;
  renderer.shadowMap.needsUpdate=renderer.shadowMap.enabled && sun.shadow.intensity>0 &&
    (!qual.shadowReady || shifted || qual.frameN%every===0);
  if(renderer.shadowMap.needsUpdate){
    // Işık izdüşümünü gölge dokusunun piksel merkezine sabitle.
    const unit=2*QUALITY[qual.level].shR/sun.shadow.mapSize.x;
    if(LAB)shadowAnchor.set(0,7,0);
    else snapSun(shadowAnchor,pRender,SUN_DIR,unit);
    sun.target.position.copy(shadowAnchor);
    sun.position.copy(shadowAnchor).addScaledVector(SUN_DIR,350);
    qual.shadowReady=true;
  }
  const tR = performance.now();
  graphics.render(scene,camera,qual.level,Math.min(.095,rawMs*.001),rawMs,climate,SUN_DIR,hero);
  if(opening?.number===null){
    warmFence=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0);
    gl.flush();
  }
  const rMs = performance.now() - tR;
  prof.render = Math.max(prof.render, rMs);
  if (rMs > 12 && prof.log) prof.log.push({ ms: +rMs.toFixed(1), progs: renderer.info.programs.length, geos: renderer.info.memory.geometries, tex: renderer.info.memory.textures, nm: prof.nm, calls: renderer.info.render.calls });
  prof.nm = 0;
  requestAnimationFrame(frame);
}
for (const event of initialMessages) worker.onmessage(event);
initialMessages.length = 0;
requestAnimationFrame(frame);

window.__game = {
  metrics,resetMetrics:times.reset,remoteHealth:id=>remotes.get(id)?.hp,
  get countdown(){return opening?.number;},prof, battle, hero, rays, signature, skills, impacts, cinema, graphics, software, debris, masonryFX, get climate(){return climate;}, THREE, camera, renderer, scene, worker, player, pRender, staticMeshes, allB, get builtCount() { return builtCount; }, settings, qual, applyQuality, Sfx, keys, actions,
  fxStep: (dt) => { updatePounds(dt); updateDust(dt); updateBolts(dt); fragments.step(dt,renderer.domElement.height); updateDrones(st && st.dr, dt); }, dusts, droneObjs,
  cycleCam, get camMode() { return camMode; }, get st() { return st; }, get lois() { return lois; }, render: () => renderer.render(scene, camera),
  // simülasyon iş parçacığında kod çalıştır (test için): __game.sim('return S.pieces.size')
  sim(src) { const id = ++evalId; return new Promise((res) => { evalWait.set(id, res); worker.postMessage({ t: 'eval', id, src }); }); },
};
