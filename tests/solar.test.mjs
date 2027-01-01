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

for(const lite of [false,true])test('Solar · 19 Blender hareketi ve pelerin '+(lite?'bot':'oyuncu'),()=>{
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

  assert.equal(step({held:true}).weight,0);
  const light=step({held:true,rubbleKg:42});
  assert.equal(light.action,'Lift');
  const elbow=light.joints.elbow1.x;
  const heavy=step({held:true,rubbleKg:820});
  assert.ok(heavy.joints.elbow1.x>elbow);
  assert.equal(step({castRubble:.31}).action,'Launch');
  step({pound:true});step({sonic:.35});step({crash:1});
  for(let i=0;i<40;i++)step({});
  step({vel:[0,0,-44]});step({ground:true});
  assert.deepEqual([...seen].sort(),['Brake','Breath','Crash','Cross','Cruise','Dive','Focus','Helios','Hover','Jab','Kick','Launch','Lift','Ray','Sonic','Sunrush','Takeoff','Touchdown','Uppercut']);
  h.motion.dustGuard=.9;
  assert.ok(step({ground:true}).cover>0);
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

test('Solar · Ses Dalgası kolları açar ve Helios son darbeye kadar sürer',()=>{
  const h=makeHero('solar');
  for(let n=0;n<20;n++)animate(h,{ground:true});
  const calm=h.arms[0].quaternion.clone();
  for(let n=0;n<6;n++)animate(h,{ground:true,sonic:3-n/60,sonicBeat:.2-n/60});
  assert.equal(h.solarPose.action,'Sonic');
  assert.ok(h.solarPose.beat>.6);
  assert.ok(calm.angleTo(h.arms[0].quaternion)>.42);
  for(let n=0;n<40;n++)animate(h,{ground:true});
  assert.ok(h.solarPose.voice<.001);
  for(let n=0;n<420;n++){
    const p=animate(h,{ground:true,ult:7-n/60});
    assert.equal(p.action,'Helios');
    if(n===105)assert.ok(p.load>.92&&p.release===0&&p.joints.elbow1.x>1);
    if(n===173)assert.ok(p.release===1&&p.joints.elbow1.x<.4);
  }
  assert.equal(animate(h,{}).star,0);
  h.dispose();
});

test('Solar · ses cephesi yönü, yumuşak efekt, sönüm ve tampon sınırı',async()=>{
  const {solarWaves}=await import('../solar-wave.js');
  const {sonic}=await import('../solar-kit.js');
  for(const low of [true,false]){
    const scene=new T.Scene(),fx=solarWaves(scene,low),geo=fx.mesh.geometry;
    const waves=[[2,7,3,0,1,0,6,34,.05],[2,7,3,0,-1,0,6,6,.05]];
    fx.step(waves);
    const {source,axisFade,age}=geo.attributes;
    assert.equal(geo.instanceCount,2);
    assert.equal(axisFade.getY(0),1);
    assert.equal(axisFade.getY(1),-1);
    assert.equal(source.getW(0),6);
    assert.ok(Math.abs(age.getX(0)-.05)<1e-5);
    const first=axisFade.getW(0);
    waves[1][8]+=.12;
    fx.step(waves,true);
    assert.ok(axisFade.getW(0)<first&&axisFade.getW(1)<axisFade.getW(0));
    fx.step(Array(200).fill(waves[0]));
    assert.equal(geo.instanceCount,sonic.capacity);
    fx.step([]);
    assert.ok(!fx.mesh.visible&&geo.instanceCount===0);
    fx.dispose();
    assert.equal(scene.children.length,0);
  }
});

test('Solar · Yıldız Hüzmesi iki kameradan da aynı çarpma noktasına yönelir',()=>{
  const fx=solarRays(new T.Scene()),cam=new T.PerspectiveCamera(75,2,.1,1000);
  const o=new T.Vector3(0,32,5),hit=new T.Vector3(3,2,6),dir=hit.clone().sub(o).normalize();
  cam.position.copy(o);cam.lookAt(hit);
  for(const pov of [cam,null]){
    fx.begin(2.8);fx.star(o,dir,hit,pov,.9);fx.finish();
    const g=fx.mesh.geometry,{aWidth,bKind}=g.attributes;
    assert.equal(g.instanceCount,3);
    assert.ok(new T.Vector3().fromBufferAttribute(bKind,0).distanceTo(hit)<.001);
    assert.equal(bKind.getW(0),3);
    assert.ok(new T.Vector3().fromBufferAttribute(aWidth,2).distanceTo(hit)<.33);
  }
  fx.dispose();
});

test('Solar · dalış, hız, yakalama ve yukarı nişan alırken omuzlar',()=>{
  const h=makeHero('solar'),scene=new T.Scene(),cam=new T.PerspectiveCamera(78,1.8,.1,1000);
  const arms=viewArms(scene,h);
  function frame(action){
    const state={hp:190,maxHp:190,heldCar:-1,...action};
    const p=animate(h,state);
    arms(true,cam,1/60,state,Math.hypot(...(state.vel||[0,0,0])));
    scene.updateMatrixWorld();
    for(const b of scene.getObjectByName('Birinci şahıs').skeleton.bones)
      assert.ok(b.matrixWorld.elements.every(Number.isFinite),b.name);
    return p;
  }
  for(let i=0;i<20;i++)frame({dash:true,vel:[0,0,-450],tilt:-1.55});
  assert.ok(h.solarPose.rush>.95);
  for(let i=0;i<12;i++)frame({pound:true,vel:[0,-170,0],tilt:-3.1});
  assert.equal(h.solarPose.action,'Dive');
  assert.ok(h.solarPose.dive>.99&&h.solarPose.joints.arm1.x>2.9);
  for(let i=0;i<24;i++)frame({grip:2,ground:true});
  assert.equal(h.solarPose.action,'Grasp');
  assert.ok(h.solarPose.grasp>.97&&h.solarPose.joints.elbow1.x>.5);
  for(let i=0;i<30;i++)frame({ground:true});
  const low=frame({ground:true,ult:4,pitch:-.6}).joints.arm1.x;
  assert.ok(frame({ground:true,ult:4,pitch:.6}).joints.arm1.x>low+.65);
  h.dispose();
});
