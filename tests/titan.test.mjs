import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {PerspectiveCamera,Scene} from '../vendor/three.module.min.js';
import {makeHero,poseHero,prepareTitan} from '../fighters.js';
import {viewArms} from '../first-person.js';
import {addresses,neighborhood,districtPlan} from '../neighborhood.js';
import {masonry} from '../rubble.js';
import {impactFX} from '../impact-fx.js';

test('Titan · Blender iskeleti, dokuz klip, iki ayrıntı düzeyi ve POV elleri',async()=>{
  const bytes=await readFile(new URL('../assets/titan.glb',import.meta.url));
  const old=makeHero('titan');
  assert.equal(await prepareTitan(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength)),true);
  old.dispose();
  for(const lite of [false,true]){
    const h=makeHero('titan',{lite}),g=h.mesh.geometry;
    assert.equal(g.name,'Titan · Ocak');
    assert.ok(g.index.count>30000);
    const {skinIndex:ids,skinWeight:w}=g.attributes;
    for(let i=0;i<w.count;i++){
      assert.ok(Math.abs(w.getX(i)+w.getY(i)+w.getZ(i)+w.getW(i)-1)<.0001);
      for(let j=0;j<4;j++)assert.ok(ids.getComponent(i,j)<h.mesh.skeleton.bones.length);
    }
    const scene=new Scene(),cam=new PerspectiveCamera();
    const arms=viewArms(scene,h);
    const poses=new Set();
    for(const [name,state,punch] of [
      ['Breath',{}],['Stride',{vel:[0,0,-8]}],['Leap',{ground:false,jumps:0,vel:[0,18,0]}],
      ['Brace',{land:.23}],['Cast',{shotT:.18}],['Hammer',{},.64],
      ['Kick',{kick:.31}],['Ram',{burst:.2}],['Fault',{powerT:.35}]
    ]){
      poseHero(.016,0,0,.71,h,punch,{preview:true,ground:true,...state});
      h.group.updateMatrixWorld();
      assert.equal(h.titanPose.name,name);
      assert.ok(h.titanPose.weight>0);
      arms(true,cam,1/60,{heldCar:-1,hp:200,maxHp:200,ground:true,...state},0);
      scene.updateMatrixWorld();
      const pov=scene.getObjectByName('Birinci şahıs');
      for(const joint of pov.skeleton.bones)assert.ok(joint.matrixWorld.elements.every(Number.isFinite));
      for(const joint of h.mesh.skeleton.bones)assert.ok(joint.matrixWorld.elements.every(Number.isFinite));
      poses.add(h.arms.map(a=>a.quaternion.toArray().join(',')).join('/'));
    }
    assert.equal(poses.size,9);
    const count=scene.getObjectByName('Birinci şahıs').geometry.index.count;
    assert.ok(count>300&&count<g.index.count);
    h.dispose();
  }
});

test('Kül Meydanı · cepheler, çatı sınırları ve daralan katlar',()=>{
  const {buildings}=neighborhood();
  assert.equal(addresses.length,buildings.length);
  const plans=buildings.map(districtPlan);
  assert.equal(new Set(plans.map(a=>a.style)).size,6);
  assert.equal(new Set(plans.map(a=>a.top)).size,4);
  assert.equal(new Set(plans.map(a=>a.wall)).size,buildings.length);
  plans.forEach(({foot},i)=>{
    const {nx,nz,ny}=buildings[i];
    assert.deepEqual(foot[0],[0,nx,0,nz]);
    assert.equal(foot.length,ny);
    for(const [j,[x,X,z,Z]] of foot.entries()){
      const [ax,aX,az,aZ]=foot[Math.max(j-1,0)];
      assert.ok(ax<=x&&x<X&&X<=aX&&az<=z&&z<Z&&Z<=aZ);
    }
  });
});

test('Kopuntular · eğik atış, zeminde yığılma ve sabit bellek',()=>{
  const cam=new PerspectiveCamera(),scene=new Scene();
  let impacts=0;
  const fx=masonry(scene,cam,{terrainH:()=>0},true,()=>impacts++);
  const step=n=>{for(let i=0;i<n;i++)fx.step(1/60,2);};
  fx.scatter(300,1,0,0,0,0,'slab');
  assert.equal(fx.batches[1].active.size,0);
  fx.scatter(3,22,2,0,-4,0,'slab');
  const r=fx.batches[1].items[0];
  // Dar bir döşeme de uzun kenarının etkisiyle ağır olabilir.
  r.scale.set(.54,.55,1.2);
  step(30);
  assert.ok(r.p.y<22&&r.v.y<0);
  step(340);
  assert.ok(impacts>0&&r.bounces>0&&r.p.y<1);
  for(let i=0;i<160;i++){
    fx.scatter(0,1,0,0,0,0,'slab');
    step(1);
  }
  step(360);
  for(const {mesh,active,items} of fx.batches){
    assert.equal(active.size,0);
    assert.equal(mesh.count,items.length);
    assert.ok(mesh.instanceMatrix.array.every(Number.isFinite));
  }
  assert.equal(scene.children.length,2);
});

test('Yakıt patlamasının basıncı yalnız zemine yakınken dışarı toz süpürür',()=>{
  const scene=new Scene(),cam=new PerspectiveCamera();
  const fx=impactFX(scene,cam,{waterAt:()=>0,terrainH:()=>0},true);
  function blown(y){
    fx.blast(cam.position.clone().set(0,y,-20),1,'fuel');
    const ring=fx.slots.filter(p=>p.remain>0&&p.kind===0&&p.v.length()>9);
    for(let i=0;i<300;i++)fx.step(1/60,1);
    return ring.length;
  }
  assert.equal(blown(16),0);
  assert.ok(blown(1)>4);
});
