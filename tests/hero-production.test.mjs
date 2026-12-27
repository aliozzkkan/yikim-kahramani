import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../vendor/three.module.min.js';
import {contactTime} from '../combat.js';
import {HEROES,heroById} from '../roster.js';
import {makeHero,poseHero,beamOrigin} from '../fighters.js';
import {heroLight} from '../heroes/light.js';
import {makeTracers} from '../ordnance.js';
import {detonation,blasts} from '../detonation.js';
import {indexTerrain,selectCityLayers} from '../city-visibility.js';
import {cinemaPass} from '../cinema.js';

for(const {id,name} of HEROES)test(name+' · tam ve sade iskelet, iniş, vuruş, güç ve ışık',()=>{
  for(const lite of [false,true]){
    const h=makeHero(id,{lite}),scene=new THREE.Scene(),fx=heroLight(scene);
    const pose=(p=0,state={},speed=0)=>{
      poseHero(.016,speed,speed?1:0,.85,h,p,{preview:true,...state});
      h.group.updateMatrixWorld();
      for(const b of h.mesh.skeleton.bones)assert.ok(b.matrixWorld.elements.every(Number.isFinite),b.name);
      return h.kit.flatMap(b=>b.quaternion.toArray());
    };
    const idle=pose();
    assert.equal(h.motion.returning,0);
    const flight=pose(0,{vel:[11,-28,12],tilt:1.28},35);
    assert.notDeepEqual(flight,idle);
    // Aynı iniş sokakta yükseklikle, damda temasla algılanır.
    pose(0,{ground:!lite,contact:lite,vel:[0,0,0]});
    assert.ok(h.motion.land>.6);
    pose(.95);
    assert.ok(h.motion.load>.25);
    pose(1-5*contactTime(id,false));
    assert.ok(h.motion.attack>.75);
    pose(.35);
    assert.ok(h.motion.returning>.6);
    pose(0,{kick:.46-contactTime(id,true)});
    assert.ok(h.motion.kick>.99);
    pose(0,{kick:.22});
    assert.ok(h.motion.kick>0&&h.motion.kick<.9,'Temastan sonra diz geri çekilir');
    assert.ok(Object.values(h.motion.channels).some(x=>x.some(n=>n!==0)));
    const power=pose(0,{powerT:id==='pulse'?2.84:.39});
    assert.notDeepEqual(power,flight);
    assert.ok(h.motion.cast>.95);
    const v=beamOrigin(h,1,new THREE.Vector3());
    assert.ok(v.toArray().every(Number.isFinite));
    fx.begin();fx.draw(h);fx.finish();
    assert.ok(fx.count>0 && fx.count<360);
    const geometry=scene.children[0].geometry;
    for(const key of ['startRad','endAmp','tint'])assert.ok(geometry.attributes[key].array.every(Number.isFinite));
    pose(0,{knock:1});
    assert.ok(Object.values(h.motion.channels).every(x=>x.every(n=>n===0)));
    fx.begin();fx.draw(h,false);fx.finish();
    assert.equal(fx.count,0);
    fx.dispose();h.dispose();
    assert.equal(scene.children.length,0);
  }
});

test('Pulse üç namludan sırayla çıkar ve her füze bir kez patlar',()=>{
  const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(),hits=[];
  const from=new THREE.Vector3(),to=new THREE.Vector3(4,1,-25);
  const fx=makeTracers(scene,(p,slot)=>{assert.deepEqual(p,to);hits.push(slot);});
  const body=scene.getObjectByName('Pulse · salvo');
  for(let i=0;i<3;i++)fx.emit(from,to,heroById('pulse').color,null,i);
  fx.update(.016,camera);assert.equal(body.count,1);
  for(let i=0;i<9;i++)fx.update(.016,camera);
  assert.equal(body.count,3);
  assert.ok(body.instanceMatrix.array.every(Number.isFinite));
  assert.equal(hits.length,0);
  for(let i=0;i<40;i++)fx.update(.016,camera);
  assert.deepEqual(hits,[0,1,2]);
  assert.ok(scene.children.every(m=>!m.visible));
  fx.emit(from,to,heroById('pulse').color);
  fx.update(.45,camera);
  assert.deepEqual(hits,[0,1,2]);
  fx.emit(from,to,heroById('pulse').color,null,0);
  fx.update(.45,camera);fx.update(.01,camera);
  assert.deepEqual(hits,[0,1,2,0]);
});

test('Patlamalar ortak havuzda kalır, menzil ve süre dolduğunda çizilmez',()=>{
  const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera();
  const fx=detonation(scene,camera,null,true);
  fx.emit(new THREE.Vector3(0,0,-320),1,'fuel',0);
  fx.update(.02,0);
  assert.equal(fx.mesh.visible,false);
  const origin=new THREE.Vector3(0,0,-32);
  fx.emit(origin,1,'kinetic',0);fx.update(.05,0);fx.update(.02,0);
  assert.equal(fx.mesh.geometry.instanceCount,1);
  assert.equal(fx.mesh.geometry.attributes.ageSeed.getZ(0),4);
  for(let i=0;i<50;i++){
    for(const type of Object.keys(blasts))fx.emit(origin,1,type,i%4);
    fx.update(.02,i%4);
    const n=fx.mesh.geometry.instanceCount;
    assert.ok(n>0 && n<=30);
  }
  for(let i=0;i<120;i++)fx.update(.02,0);
  assert.equal(fx.mesh.visible,false);
  assert.equal(scene.children.length,1);
});

test('Arazi seçimi görüşe dönerken kenardaki yarım hücreleri de geri getirir',()=>{
  const surface=new THREE.PlaneGeometry(100,100,29,27).rotateX(-Math.PI/2);
  const initial=surface.index.array.slice().sort();
  indexTerrain(surface,4);
  const camera=new THREE.PerspectiveCamera(64,1,.1,400);
  function aim(y,x){
    camera.position.set(x,y,0);camera.lookAt(x,0,.01);selectCityLayers(camera);
    return surface.drawRange.count;
  }
  const part=aim(20,0);
  assert.ok(part>0 && part<initial.length);
  const version=surface.index.version;
  aim(20,0);
  assert.equal(surface.index.version,version);
  assert.equal(aim(20,250),0);
  assert.equal(aim(120,0),initial.length);
  assert.deepEqual(surface.index.array.slice().sort(),initial);
});

test('HDR ve temas gölgesi yüksek kalitede beş geçiş ekler ve alt kademede hedefleri serbest bırakır',()=>{
  const fake={extensions:{has:()=>true},domElement:{width:975,height:529},
    info:{autoReset:true,reset(){}},setRenderTarget(target){this.rt=target;},
    render(){this.targets.push(this.rt);},targets:[]};
  const fx=cinemaPass(fake,true);
  fx.render({},null,1);
  assert.equal(fake.targets.length,1);
  fx.render({},null,0);
  const main=fake.targets[1];
  assert.equal(main.width,975);
  assert.equal(fake.targets[2].width,244);
  assert.equal(fake.targets[5].width,488);
  assert.ok(main.depthTexture.isDepthTexture);
  assert.equal(fake.targets.length,7);
  assert.equal(fake.rt,null);
  assert.equal(fake.info.autoReset,true);
  let released=false;
  main.addEventListener('dispose',()=>{released=true;});
  fx.render({},null,2);
  assert.ok(released && !fx.active);
  fake.extensions.has=()=>false;
  const basic=cinemaPass(fake,true);
  basic.render({},null,0);
  assert.equal(basic.active,false);
});

test('Ses işçisi 45 sonlu, kırpılmayan örnek ve kahramana özgü tınılar üretir',async t=>{
  const result={};
  globalThis.self={close(){}};
  globalThis.postMessage=m=>Object.assign(result,m);
  t.after(()=>{delete globalThis.self;delete globalThis.postMessage;});
  await import('../sound-bank.js');
  const {samples,rates}=result;
  assert.equal(Object.keys(samples).length,45);
  let bytes=0;
  for(const [key,wave] of Object.entries(samples)){
    assert.ok(wave.every(v=>Number.isFinite(v) && Math.abs(v)<.92),key);
    assert.ok(wave.some(v=>Math.abs(v)>.5),key);
    assert.ok(!wave[0] && !wave.at(-1));
    bytes+=wave.byteLength;
  }
  assert.ok(bytes<12*1024*1024);
  assert.equal(rates.coast,24000);
  for(const prefix of ['strike-','boost-']){
    const tones=new Set();
    for(const {id} of HEROES){
      const key=prefix+id;
      assert.equal(rates[key],48000);
      tones.add(samples[key].slice(9000,9016).join(','));
    }
    assert.equal(tones.size,HEROES.length);
  }
});
