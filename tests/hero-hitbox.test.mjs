// node --test tests/hero-hitbox.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { Euler, Vector3 } from '../vendor/three.module.min.js';
import { HEROES } from '../roster.js';
import {
  makeCapsule, heroDimensions, setHeroCapsule, segmentDistanceSq,
  rayCapsule, segmentCapsule, capsuleContact,
} from '../hero-hitbox.js';

const v = (x = 0, y = 0, z = 0) => new Vector3(x, y, z);
function near(value, expected, eps = 1e-9) {
  assert.ok(Math.abs(value - expected) <= eps, value + ' ≠ ' + expected);
}
function same(p, q) { near(p.distanceTo(q), 0); }
function standing(x = 0, r = .5) {
  const c = makeCapsule();
  c.a.set(x, -1, 0); c.b.set(x, 1, 0); c.center.set(x, 0, 0); c.radius = r;
  return c;
}

test('Sekiz gövde model boyuna uyar ve doğuşta yere gömülmez', () => {
  // fighters.js boşta duruş, pelerinler ve eldeki donanım hariç.
  const expected = {
    solar: [1.82, .30], titan: [2.02, .50], vega: [1.76, .24],
    volta: [1.84, .30], vortex: [1.83, .30], pulse: [1.83, .35],
    esik:[1.84,.3], hukum:[1.95,.43],
  };
  const capsule = makeCapsule(), { a, b, center } = capsule;
  for (const { id } of HEROES) {
    const pos = v(-800, 1, 250), size = heroDimensions(id);
    assert.equal(setHeroCapsule(capsule, { hero: id, pos }), capsule);
    assert.equal(capsule.a, a); assert.equal(capsule.b, b); assert.equal(capsule.center, center);
    assert.ok(a.y >= size.radius && a.y - size.radius < .12);
    near(b.y - a.y + 2 * capsule.radius, expected[id][0], .06);
    near(capsule.radius, expected[id][1], .035);
    near(a.distanceTo(b), size.halfLength * 2);
    same(center, pos.clone().setY(1 + size.offset));
    same(pos, v(-800, 1, 250));
  }
  assert.equal(heroDimensions('toString'), heroDimensions('solar'));
  assert.equal(heroDimensions(undefined), heroDimensions('solar'));
});

test('Uçuş ekseni modelin YXZ açısını, geçmiş konum da merkez kaymasını izler', () => {
  const out = makeCapsule();
  const actor = { pos: v(32, 4, -12), tilt: -Math.PI / 2, yaw: Math.PI / 2, hero: 'titan' };
  setHeroCapsule(out, actor);
  near(out.b.x, actor.pos.x - 1.10 + out.radius);
  near(out.a.x, actor.pos.x + .97 - out.radius);
  near(out.a.y, actor.pos.y);
  near(out.a.z, actor.pos.z);
  const history = v(1, 17, -840);
  for (const { id } of HEROES) {
    actor.hero = id;
    const size = heroDimensions(id);
    for (const tilt of [-Math.PI, -2, -.7, 0, .81, 2.1]) {
      actor.tilt = tilt; actor.yaw = 2 * tilt + .6;
      setHeroCapsule(out, actor, history);
      const rotation = new Euler(actor.tilt, actor.yaw, 0, 'YXZ');
      const point = off => v(0, size.offset + off, 0).applyEuler(rotation).add(history);
      same(out.center, point(0)); same(out.a, point(-size.halfLength)); same(out.b, point(size.halfLength));
    }
  }
  same(actor.pos, v(32, 4, -12));
});

test('Parça uzaklığı uçlar, çapraz, paralel, çakışan ve nokta eksenlerde simetrik', () => {
  const p = v(), q = v();
  for (const [a, b, c, d, result] of [
    [v(), v(2), v(1, -1, 3), v(1, 1, 3), 9],
    [v(), v(2), v(3, 4), v(7, 6), 17],
    [v(), v(2), v(1, -1), v(1, 1), 0],
    [v(), v(2), v(3, 2), v(1, 2), 4],
    [v(), v(2), v(3), v(1), 0],
    [v(), v(2), v(3), v(4), 1],
    [v(), v(2), v(1, 3), v(1, 3), 9],
    [v(), v(), v(3, 4), v(3, 4), 25],
    [v(), v(10000), v(0, 1e-4), v(10000, -1e-4), 0],
  ]) {
    near(segmentDistanceSq(a, b, c, d, p, q), result);
    near(p.distanceToSquared(q), result);
    near(segmentDistanceSq(d, c, b, a), result);
    near(segmentDistanceSq(c, d, a, b), result);
  }
});

test('Işın gövdeye veya yuvarlak uçlara ilk girişi metre cinsinden bulur', () => {
  const cap = standing();
  near(rayCapsule(v(2), v(-7), cap), 1.5);
  near(rayCapsule(v(20000), v(-1), cap), 19999.5);
  near(rayCapsule(v(0, 4), v(0, -3), cap), 2.5);
  near(rayCapsule(v(.3, -4), v(0, 3), cap), 2.6);
  near(rayCapsule(v(2, 1.4), v(-1), cap), 1.7);
  near(rayCapsule(v(2, 1.5), v(-1), cap), 2);
  near(rayCapsule(v(2, 0, .5), v(-1), cap), 2);
  near(rayCapsule(v(.5), v(1), cap), 0);
  near(rayCapsule(v(), v(), cap), 0);
  assert.equal(rayCapsule(v(2), v(), cap), Infinity);
  assert.equal(rayCapsule(v(2), v(3), cap), Infinity);
  assert.equal(rayCapsule(v(2), v(-3), cap, 0, 1.4999), Infinity);
  near(rayCapsule(v(2), v(-3), cap, 0, 1.5), 1.5);
  assert.equal(rayCapsule(v(2, 1.5001), v(-1), cap), Infinity);
  assert.equal(rayCapsule(v(.5001, -5), v(0, 1), cap), Infinity);
  cap.b.copy(cap.a);
  near(rayCapsule(v(2, -1), v(-1), cap), 1.5);
  assert.equal(rayCapsule(v(2), v(-1), cap), Infinity);
});

test('Hızlı süpürme hedefi atlamaz ve bitişten sonraki hedefe değmez', () => {
  const cap = standing();
  near(segmentCapsule(v(-150), v(150), cap), 149.5);
  near(segmentCapsule(v(-2), v(-.5), cap), 1.5);
  near(segmentCapsule(v(-2), v(-.75), cap, .25), 1.25);
  near(segmentCapsule(v(), v(), cap), 0);
  assert.equal(segmentCapsule(v(-2), v(-.501), cap), Infinity);
  assert.equal(segmentCapsule(v(-2), v(-2), cap), Infinity);
  assert.equal(segmentCapsule(v(-4, 0, .6), v(4, 0, .6), cap), Infinity);
  near(segmentCapsule(v(-4, 0, .6), v(4, 0, .6), cap, .1), 4);
});

test('Temas derinliği ve normali iki karakterin çakışmasını giderir', () => {
  const a = standing(), b = standing(.6, .3), normal = v(), point = v();
  near(capsuleContact(a, b, normal, point), .2);
  same(normal, v(1)); same(point, v(.375));
  near(capsuleContact(b, a, normal, point), .2);
  same(normal, v(-1)); same(point, v(.375));
  near(capsuleContact(a, standing(.8, .3)), 0);
  near(capsuleContact(a, standing(2), normal, point), 0);
  same(normal, v(-1)); same(point, v(.375));
  const crossed = standing();
  crossed.a.set(-1, 0, 0); crossed.b.set(1, 0, 0);
  const sphere = standing();
  sphere.a.setScalar(0); sphere.b.setScalar(0);
  for (const [left, right] of [[a, standing()], [a, crossed], [a, sphere], [sphere, sphere]]) {
    const depth = capsuleContact(left, right, normal, point);
    near(depth, 1);
    near(normal.length(), 1);
    same(point, v());
    const shifted = {
      radius: right.radius,
      a: right.a.clone().addScaledVector(normal, depth),
      b: right.b.clone().addScaledVector(normal, depth),
    };
    near(capsuleContact(left, shifted), 0);
  }
});

test('Rastgele yönlerde ilk temas ile eksen uzaklığı uyuşur', () => {
  let seed = 203;
  const random = () => ((seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 2 ** 32);
  const cap = makeCapsule();
  const pos = v(-1042, 23, 891);
  const sample = () => v(random() - .5, random() - .5, random() - .5).multiplyScalar(5).add(pos);
  let hits = 0;
  for (let i = 0; i < 3000; i++) {
    const hero = HEROES[i % HEROES.length].id;
    setHeroCapsule(cap, { hero, pos, yaw: random() * 6, tilt: random() * 6 - 3 });
    const start = sample(), end = sample(), pad = random() * .45;
    const r2 = (cap.radius + pad) ** 2;
    const hit = segmentCapsule(start, end, cap, pad);
    const d2 = segmentDistanceSq(start, end, cap.a, cap.b);
    assert.equal(Number.isFinite(hit), d2 <= r2);
    if (!Number.isFinite(hit)) continue;
    hits++;
    const dir = end.clone().sub(start).normalize();
    const p = start.clone().addScaledVector(dir, hit);
    const dist = segmentDistanceSq(p, p, cap.a, cap.b);
    if (!hit) assert.ok(dist <= r2);
    else {
      near(dist, r2);
      p.addScaledVector(dir, -Math.min(hit, 1e-5));
      assert.ok(segmentDistanceSq(p, p, cap.a, cap.b) > r2);
    }
  }
  assert.ok(hits > 250 && hits < 2500);
});
