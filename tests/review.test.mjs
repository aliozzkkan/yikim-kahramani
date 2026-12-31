import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3} from '../vendor/three.module.min.js';
import {releaseMotion} from '../structural.js';
import {mappedKey} from '../preferences.js';
import {missingEnergy,contactTime,lockScore} from '../combat.js';
import {createRun} from '../mastery.js';
import {heroById} from '../roster.js';
import {groundOpening,garageRise,routes} from '../neighborhood.js';
import {frameMeter} from '../telemetry.js';
import {trainingMeter} from '../training.js';

test('Yük yönü ve kolu, ayrılan döşemenin dönme yönünü değiştirir',()=>{
  const center=new Vector3(), inertia=new Vector3(12,12,12);
  const response=x=>releaseMotion([{pos:center}],center,{center,inertia,mass:8},
    {p:new Vector3(0,0,1),v:new Vector3(x,0,0)});
  const a=response(18),b=response(-18);
  assert.ok(a.angular.y>0&&b.angular.y<0);
  assert.equal(a.v.x,-b.v.x);
  assert.equal(a.v.y,b.v.y);
  assert.ok(response(500).angular.length()<1.141);
});

test('Test sahası, normal ve kilitli enerji eşikleri',()=>{
  const spec=heroById('titan');
  for(const v of [0,6,11.9,12,44])assert.equal(missingEnergy(spec,{}, {v},'power'),v<12);
  assert.ok(missingEnergy(spec,{}, {v:14,lock:true},'power'));
  assert.equal(missingEnergy(heroById('esik'),{returnT:2},{v:0},'move'),false);
  const mage=heroById('hukum');
  assert.equal(missingEnergy(mage,{}, {v:1},'move'),false);
  assert.equal(missingEnergy(mage,{}, {v:0,lock:true},'move'),true);
  assert.equal(missingEnergy(mage,{domain:true}, {v:0,lock:true},'move'),false);
  assert.equal(missingEnergy(mage,{}, {v:19.9},'dive'),true);
  assert.equal(missingEnergy(mage,{}, {v:20},'dive'),false);
  assert.ok(contactTime('titan')>contactTime('solar'));
  assert.ok(lockScore(.72,22,false)<lockScore(.82,5,true));
  assert.equal(lockScore(-1,3,false),Infinity);
});

test('Geçiş yüzeyleri aynı koordinatları paylaşır',()=>{
  assert.equal(routes.length,3);
  for(const route of routes){
    assert.ok(groundOpening(route.id,route.x,route.z));
    assert.ok(!groundOpening(route.id,route.x+10,route.z+8));
  }
  assert.equal(garageRise(-16,-44),.46);
  assert.equal(garageRise(-16,-55),0);
  assert.ok(garageRise(-16,-52)>0&&garageRise(-16,-52)<.46);
});

test('Atanmış harf eskisini bırakır, değiştirilmeyen tuşlar çalışır',()=>{
  const bindings={J:'U',F:'J'};
  assert.equal(mappedKey('KeyU',bindings),'KeyJ');
  assert.equal(mappedKey('KeyJ',bindings),'KeyF');
  assert.equal(mappedKey('KeyF',bindings),'');
  assert.equal(mappedKey('Space',bindings),'Space');
});

test('Kişisel rekorlarda süre, aynı hedef, farklı hedef ve deneme ayrımı',()=>{
  const laser=createRun();
  laser.event('solar','F',1,2,.05);
  laser.event('solar','F',1.05,2,.05);
  laser.event('solar','F',1.10,3,.05);
  assert.equal(laser.best,.1);
  const field=createRun();
  for(const id of [1,2,2,1,3])field.event('esik','B',1,id);
  field.reset();
  field.event('esik','B',5,4);
  assert.equal(field.best,3);
  const hooks=createRun();
  for(const t of [0,1,7,9,10])hooks.event('vega','hook',t);
  assert.equal(hooks.best,3);
  const defense=createRun();
  for(const n of [19,22,19])defense.event('hukum','ward',1,null,n);
  defense.reset();defense.event('hukum','ward',5,null,10);
  assert.equal(defense.best,60);
});

test('Antrenman kıyaslaması önceki toplamı korur',()=>{
  const p=trainingMeter(),target={id:2,hp:500,hitAt:-10};
  p.hit(target,7,2,'B');p.hit(target,14,2,'F');
  assert.deepEqual(p.stats.skills,{B:7,F:14});
  assert.equal(p.stats.targets[2],21);
  p.reset(2.2);assert.equal(p.stats.previous,21);
  assert.deepEqual(p.stats.skills,{});
  assert.equal(p.stats.total,0);
});

test('Kare sürelerinde uç değerler ve sıfırlama',()=>{
  const meter=frameMeter();
  for(let i=0;i<100;i++)meter.sample(i<90?15:i<97?30:i<99?65:2800);
  const {p50,p95,p99,long,worst}=meter.read();
  assert.deepEqual([p50,p95,p99,long,worst],[15,30,65,3,2800]);
  meter.reset();assert.equal(meter.read().count,0);
});

test('Pulse · mobil ve masaüstü enerji uyarıları yeni eşiklerde kapanır',()=>{
  const pulse=heroById('pulse');
  for(const [key,threshold] of Object.entries({weapon:.42,move:10,slam:8,power:6,dive:10})){
    assert.ok(missingEnergy(pulse,{},{v:threshold-.001},key));
    assert.equal(missingEnergy(pulse,{},{v:threshold},key),false);
    assert.ok(missingEnergy(pulse,{},{v:threshold,lock:true},key));
  }
  assert.ok(missingEnergy(heroById('solar'),{},{v:19.9},'move'));
});
