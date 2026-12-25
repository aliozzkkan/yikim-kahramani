import assert from 'node:assert/strict';
import test from 'node:test';
import { Vector3 } from '../vendor/three.module.min.js';
import { createMotionGuard } from '../motion-view.js';
import { makeCapsule, setHeroCapsule } from '../hero-hitbox.js';
import { MotionBuffer } from '../net.js';
import { HEROES } from '../roster.js';

function scene(roof = false) {
  const foot = Array.from({ length: 6 }, (_, i) => i < 2 ? [0, 3, 0, 3] : [1, 2, 1, 2]);
  const block = { spec: { x0: 32, z0: -32, nx: 3, nz: 3, ny: 6, foot, roof } };
  return { block, guard: createMotionGuard([block], {}, () => 0, 4, 3.2) };
}

test('Gecikmeli karede sekiz kahramanın gövdesi dört cepheyi, çatıyı ve kademeli katı geçmez', () => {
  const { guard } = scene();
  const cap = makeCapsule(), out = new Vector3();
  for (const { id: hero } of HEROES) for (const yaw of [-Math.PI/2, 0, Math.PI/2, Math.PI]) {
    for (const tilt of [0, .7, Math.PI/2, -Math.PI/2]) {
      function sweep(start, end, axis, sign, plane) {
        out.fromArray(end);
        assert.ok(guard.limit(out, start, hero, yaw, tilt));
        setHeroCapsule(cap, { hero, yaw, tilt }, out);
        const lead = Math.max(sign * cap.a[axis], sign * cap.b[axis]) + cap.radius;
        assert.ok(lead <= sign * plane + .001, hero + ' ' + axis);
      }
      sweep([30, 3, -26], [84, 3, -26], 'x', 1, 31.72);
      sweep([46, 3, -26], [-8, 3, -26], 'x', -1, 44.28);
      sweep([39, 3, -34], [39, 3, 20], 'z', 1, -32.28);
      sweep([39, 3, -18], [39, 3, -72], 'z', -1, -19.72);
      sweep([38, 21, -26], [38, -33, -26], 'y', -1, 19.2);
      sweep([34, 8, -26], [88, 8, -26], 'x', 1, 35.72);
    }
  }
});

test('Çatının üstünde, zemin yakınında ve duvara paralel uçuşta tahmin sınırları', () => {
  const { guard } = scene(true);
  const out = new Vector3();
  function limit(start, end) {
    guard.limit(out.fromArray(end), start, 'solar', 0, 0);
    return out;
  }
  assert.ok(limit([38, 23, -26], [38, 10, -26]).y > 19.2 + 1.53 + .95);
  assert.equal(limit([31.5, 2, -26], [31.5, 2, -23]).z, -23);
  assert.equal(limit([31.5, 2, -26], [30, 2, -26]).x, 30);
  assert.equal(limit([38, 2, -13], [38, -13, -13]).y, 1);
  assert.equal(limit([10, 9, 26], [26, 9, 26]).x, 14);
  assert.equal(limit([30, 10, -26], [33, 10, -26]).x, 33);
});

test('Ağdaki oyuncu yıkım doğrulanınca iki paket arasında duvarı geçebilir', () => {
  const { guard, block } = scene();
  const motion = new MotionBuffer(), out = new Vector3();
  const sample = (x, seq) => [x, 3, -26, 450, 0, 0, 0, 0, 0, 0, 0, 0, 0, 135, 0, 0, seq, seq * 33];
  motion.push(sample(30, 0), 10);
  guard.peer(out, motion, 'solar', motion.sample(120), 120);
  assert.ok(Math.abs(out.x - 31.4) < .001);
  motion.push(sample(45, 1), 43);
  const t = motion.delay + 26;
  guard.peer(out, motion, 'solar', motion.sample(t), t);
  assert.ok(Math.abs(out.x - 31.4) < .001);
  block.touched = true;
  guard.peer(out, motion, 'solar', motion.sample(t), t);
  assert.ok(out.x > 36 && out.x < 45);
  guard.limit(out.set(45, 3, -26), [39, 3, -26], 'solar', 0, 0);
  assert.equal(out.x, 39);
});

test('Ses ışınında sağlam duvar, hasarlı cephe, çatı üstü ve yakın kaynak',()=>{
  const {block,guard}=scene();
  const through=y=>guard.occlusion(new Vector3(12,y,-26),new Vector3(60,y,-26));
  assert.equal(through(3),1);
  assert.equal(through(25),0);
  block.touched=true;
  assert.equal(through(3),.35);
  assert.equal(guard.occlusion(new Vector3(31,3,-26),new Vector3(33,3,-26)),0);
  assert.equal(guard.occlusion(new Vector3(20,3,-26),new Vector3(32,3,-26)),0);
});
