// node --test tests/hero-motion.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { Euler, Quaternion, Vector3 } from '../vendor/three.module.min.js';
import RAPIER from '../vendor/rapier.es.js';
import { heroSweep, flightPitch } from '../hero-motion.js';

await RAPIER.init();
const v = (x = 0, y = 0, z = 0) => new Vector3(x, y, z);
const actor = (pos, hero = 'solar') => ({ pos, hero, hp: 100, yaw: 0, tilt: 0 });
const beam = (pos, half, quat = new Quaternion()) => ({ type: 'beam', state: 'static', pos, half, quat });
const skin = .018;
function building(element, bridge = false) {
  const y = element.pos.y, r = element.half.length();
  return { spec: { bridge }, maxY: y + r, byStory: [[element]], nStatic: [1],
    stLo: [y], stHi: [y], stRad: [r] };
}
function near(a, b, tol = .002) { assert.ok(Math.abs(a - b) < tol, a + ' ≠ ' + b); }
function contact(hit, part, normal, travel, depth = 0) {
  assert.equal(hit.part, part);
  near(hit.normal.length(), 1);
  near(hit.normal.dot(normal), 1);
  near(hit.depth, depth);
  near(hit.time, travel, .0003);
}

test('Eğimli köprü kirişinde temas ve başlangıç çakışması dünya normalini verir', () => {
  const sweep = heroSweep(4, 3.2);
  const q = new Quaternion().setFromEuler(new Euler(.22, .87, 0, 'YXZ'));
  const part = beam(v(15, 65, 13), v(8, 2, .12), q), bridge = building(part, true);
  const n = v(0, 0, 1).applyQuaternion(q);
  const start = part.pos.clone().addScaledVector(v(1, 0, 0).applyQuaternion(q), 5);
  // Solar'ın merkezi 2,5 cm aşağıda. Kapsül ekseninin normal üzerindeki payını da kat.
  const reach = .12 + .32 + .605 * Math.abs(n.y) + .025 * n.y;
  const pilot = actor(start.clone().addScaledVector(n, 8));
  let hit = sweep.begin(pilot, n.clone().multiplyScalar(-16));
  sweep.building(bridge);
  contact(hit, part, n, (8 - reach - skin) / 16);
  pilot.pos.copy(start).addScaledVector(n, reach - .08);
  hit = sweep.begin(pilot, v());
  sweep.building(bridge);
  contact(hit, part, n, 0, .08);
});

test('Cam ve duvar parçaları tek tek kırıldığında yalnızca açılan bölümden geçilir', () => {
  const sweep = heroSweep(4, 3.2);
  const panel = beam(v(0, 1.6), v(3, 1.6, .1));
  panel.type = 'panel';
  panel.items = [-2, 2].map(x => ({ alive: true, pos: v(x, 1.6), hc: v(1, 1.6, .1) }));
  panel.glass = { alive: true, pos: panel.pos, size: v(2, 3.2, .04) };
  function cross(x) {
    const hit = sweep.begin(actor(v(x, 1.6, 6)), v(0, 0, -12));
    sweep.building(building(panel));
    return hit;
  }
  contact(cross(0), panel, v(0, 0, 1), (6 - .02 - .32 - skin) / 12);
  panel.glass.alive = false;
  panel.items[0].alive = false;
  assert.equal(cross(0).part, null);
  assert.equal(cross(-2).part, null);
  contact(cross(2), panel, v(0, 0, 1), (6 - .1 - .32 - skin) / 12);
});

test('Uçuşa geçen kahraman alçak kirişin altından geçer', () => {
  const sweep = heroSweep(4, 3.2), pilot = actor(v(0, 1, 4));
  const obstacle = building(beam(v(0, 2), v(3, .3, .25)));
  let hit = sweep.begin(pilot, v(0, 0, -8));
  sweep.building(obstacle);
  assert.ok(hit.part);
  pilot.tilt = -Math.PI / 2;
  hit = sweep.begin(pilot, v(0, 0, -8));
  sweep.building(obstacle);
  assert.equal(hit.part, null);
  near(hit.time, 1);
});

test('Tek adımda 200 metre süpürme en yakın ince engelde durur', () => {
  const sweep = heroSweep(4, 3.2);
  const wall = beam(v(0, 2, 12), v(3, 2, .015));
  const far = beam(v(0, 2, -36), v(3, 2, .015));
  for (const order of [[wall, far], [far, wall]]) {
    const hit = sweep.begin(actor(v(0, 2, 100)), v(0, 0, -200));
    for (const part of order) sweep.building(building(part));
    contact(hit, wall, v(0, 0, 1), (88 - .015 - .32 - skin) / 200);
  }
});

test('Solar ve Titan kapsülleri temas eder, nakavt olan rakip yolu kapatmaz', () => {
  const sweep = heroSweep(4, 3.2);
  const a = actor(v(0, 2, 5)), b = actor(v(0, 2), 'titan');
  let hit = sweep.begin(a, v(0, 0, -10));
  sweep.fighter(b);
  contact(hit, b, v(0, 0, 1), (5 - .32 - .50 - skin) / 10);
  a.pos.z = .7;
  hit = sweep.begin(a, v());
  sweep.fighter(b);
  contact(hit, b, v(0, 0, 1), 0, .12);
  b.hp = 0;
  hit = sweep.begin(a, v(0, 0, -1));
  sweep.fighter(b);
  assert.equal(hit.part, null);
  near(hit.depth, 0);
});

test('Köşede düzeltme derinliği ve normal aynı yüzeye aittir', () => {
  const sweep = heroSweep(4, 3.2);
  const deep = beam(v(-.2, 2), v(.1, 2, 4));
  const shallow = beam(v(0, 2, -.4), v(4, 2, .1));
  for (const order of [[deep, shallow], [shallow, deep]]) {
    const hit = sweep.begin(actor(v(0, 2)), v(-1, 0, -1));
    for (const part of order) sweep.building(building(part));
    contact(hit, deep, v(1), 0, .22);
  }
});

test('Yana uçuşta gövde ters dönmez, dalış ve geri uçuş açıları süreklidir',()=>{
  near(flightPitch(v(0,0,-27),0),-Math.PI/2);
  near(flightPitch(v(27,0,0),0),0);
  near(flightPitch(v(0,-60,0),0),-Math.PI);
  near(flightPitch(v(0,0,0),0),0);
  assert.ok(Math.abs(flightPitch(v(0,0,27),0))<.75);
  for(const y of [-45,0,45]){
    const a=flightPitch(v(30,y,-.001),0), b=flightPitch(v(30,y,.001),0);
    assert.ok(Math.abs(a-b)<.001);
  }
});
