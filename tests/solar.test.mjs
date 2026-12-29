import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import * as T from '../vendor/three.module.min.js';
import {makeHero,prepareSolar,poseHero,beamOrigin} from '../fighters.js';
import {solarRays} from '../solar-rays.js';
import {heroById} from '../roster.js';
import {viewArms} from '../first-person.js';

const data=await readFile(new URL('../assets/solar.glb',import.meta.url));
const bytes=data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength);
const old=makeHero('solar');
await prepareSolar(bytes);
old.dispose();

function animate(h,state={},punch=0,dt=1/60){
  const speed=Math.hypot(...(state.vel||[0,0,0]));
  h.group.rotation.set(state.tilt||0,0,0,'YXZ');
  poseHero(dt,speed,Math.min(1,speed/22),1.3,h,punch,state);
  h.group.updateMatrixWorld();
  for(const bone of h.mesh.skeleton.bones)
    assert.ok(bone.matrixWorld.elements.every(Number.isFinite),bone.name);
  return h.solarPose;
}

test('Solar · ısı lazeri, özel güç, uçuş ve yumruk değerleri',()=>{
  const h=heroById('solar');
  assert.deepEqual([h.hp,h.speed,h.damage,h.force,h.beam,h.cooldown,h.boost],[190,27,30,96,52,30,89]);
  assert.deepEqual([h.weapon.range,h.weapon.damage,h.weapon.cost,h.weapon.period],[300,52,30,0]);
  assert.deepEqual([h.move,h.dash,h.power],['Uçuş','Süper Hız','Yıldız Hüzmesi']);
});

for(const lite of [false,true])test('Solar · 13 Blender hareketi ve pelerin '+(lite?'bot':'oyuncu'),()=>{
  const h=makeHero('solar',{lite}),g=h.mesh.geometry;
  assert.equal(g.name,'Solar · Şafak');
  assert.equal(h.cloth.length,21);
  assert.equal(g.groups.length,0);
  assert.ok(g.index.count/3<27000);
  const w=g.attributes.skinWeight,ids=g.attributes.skinIndex;
  const used=new Set();
  for(let i=0;i<w.count;i++){
    let mass=0;
    for(let j=0;j<4;j++){
      const weight=w.getComponent(i,j),index=ids.getComponent(i,j);
      assert.ok(index<h.mesh.skeleton.bones.length);
      if(weight>.01)used.add(h.mesh.skeleton.bones[index].name);
      mass+=weight;
    }
    assert.ok(Math.abs(mass-1)<.0001);
  }
  for(const b of h.cloth)assert.ok(used.has(b.name));
  const seen=new Set();
  function step(state,punch=0){
    const p=animate(h,state,punch);
    seen.add(p.action||p.base);
    return p;
  }
  step({ground:true});step({});
  const cruise={vel:[0,0,-27],tilt:-1.5};
  for(let i=0;i<43;i++)step(cruise);
  const flight=h.arms[0].quaternion.clone();
  const cape=h.cloth.at(-1).position.clone();
  for(let i=0;i<30;i++)step({...cruise,vel:[8,0,-100],dash:true,dashLevel:3});
  assert.ok(flight.angleTo(h.arms[0].quaternion)>.8);
  assert.ok(cape.distanceTo(h.cloth.at(-1).position)>.02);
  for(let i=0;i<34;i++)step({});
  for(const strike of ['jab','jab','uppercut']){
    const state={ground:true,strike,preview:true};
    step(state,1);
    step(state,.77);
    const hand=h.byName['hand'+h.hand].getWorldPosition(new T.Vector3());
    assert.ok(hand.z<-.26,JSON.stringify({hand,strike}));
    step(state,0);
  }
  for(let i=0;i<16;i++)step({laser:true});
  step({powerT:.34});step({kick:.31});
  assert.deepEqual([...seen].sort(),['Brake','Breath','Cross','Cruise','Focus','Helios','Hover','Jab','Kick','Ray','Sunrush','Takeoff','Uppercut']);
  assert.equal(step({held:true}).weight,0);
  assert.equal(step({knock:1}).weight,0);
  h.dispose();
});

test('Solar · iki vizör çıkışı, ortak hedef, ilk temas ve birinci şahıs',()=>{
  const scene=new T.Scene(),cam=new T.PerspectiveCamera(70,1.6,.1,1000);
  const h=makeHero('solar'),fx=solarRays(scene),eye=new T.Vector3();
  const end=new T.Vector3(-4,6,-32),hit=end.clone().multiplyScalar(.6);
  const arms=viewArms(scene,h);
  scene.add(h.group);
  for(let i=0;i<16;i++)animate(h,{laser:true});
  fx.begin(1);fx.trace(h,end,hit);fx.finish();
  const geo=fx.mesh.geometry,{aWidth:a,bKind:b}=geo.attributes;
  assert.equal(geo.instanceCount,5);
  for(let i=0;i<2;i++){
    beamOrigin(h,i,eye);
    assert.ok(eye.distanceTo(new T.Vector3().fromBufferAttribute(a,i*2))<.0001);
    assert.ok(end.distanceTo(new T.Vector3().fromBufferAttribute(b,i*2))<.0001);
  }
  const head=h.head.getWorldPosition(new T.Vector3());
  const forward=new T.Vector3(0,0,-1).applyQuaternion(h.head.getWorldQuaternion(new T.Quaternion()));
  assert.ok(forward.dot(end.clone().sub(head).normalize())>.999);
  assert.ok(new T.Vector3().fromBufferAttribute(a,4).distanceTo(hit)<.15);
  fx.begin(1.1);h.group.visible=false;
  fx.trace(h,end,null,cam);fx.finish();
  assert.equal(geo.instanceCount,2);
  assert.ok(a.getX(0)<0&&a.getX(1)>0&&a.getZ(0)<-cam.near);
  for(const state of [{laser:true},{strike:'uppercut'},{dash:true,vel:[0,0,-89],tilt:-1.52}]){
    animate(h,state,state.strike?.75:0);
    arms(true,cam,1/60,{...state,hp:174,maxHp:174,heldCar:-1},18);
    scene.updateMatrixWorld();
    const mesh=scene.getObjectByName('Birinci şahıs');
    for(const b of mesh.skeleton.bones)assert.ok(b.matrixWorld.elements.every(Number.isFinite));
    assert.ok(mesh.geometry.index.count>1400);
  }
  fx.begin(2);
  for(let i=0;i<120;i++)fx.trace(h,end,null,cam);
  fx.finish();assert.ok(geo.instanceCount<=a.count);
  fx.begin(3);fx.finish();assert.equal(fx.mesh.visible,false);
  fx.dispose();h.dispose();
});
