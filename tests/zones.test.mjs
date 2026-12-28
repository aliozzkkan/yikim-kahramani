import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from '../vendor/three.module.min.js';
import { area, stepArea, ringStats, sphereStats } from '../skill-zones.js';
import {heroById, kits, playableHeroes} from '../roster.js';

test('Her etkin karakterin altı tuşu tanımlı, ulti bekleme süresi 30 sn',()=>{
  for(const {id,weapon,dash,power,cooldown} of playableHeroes){
    const {e,g,x}=kits[id];
    assert.ok([weapon.name,dash,power,e,g,x].every(Boolean));
    assert.equal(cooldown,30);
  }
});
test('Alan darbeleri 20, 60 ve 144 Hz fizik adımlarında aynı sayıda',()=>{
  const origin=new Vector3(8,2,0);
  for(const [type,count] of Object.entries({star:50,wire:8,orbit:15,storm:10,void:12,blades:8,magnet:10,portal:30})){
    for(const rate of [20,60,144]){
      const z=area(type,origin,null,null);
      let first,actual=0;
      for(let frame=1;frame<=rate*15;frame++){
        const done=stepArea(z,1/rate,(s,index)=>{
          assert.equal(index,actual++);
          first??=s.t;
        });
        if(done)break;
      }
      assert.equal(actual,count,type);
      if(type==='star'||type==='orbit')assert.ok(Math.abs(first-2)<1e-7);
    }
  }
});
test('Hüküm kubbesi sabit kalır, Volta alanı takip eder',()=>{
  const actor={pos:new Vector3(4,1,0)};
  const dome=area('dome',actor.pos,actor,null);
  const magnet=area('magnet',actor.pos,actor,null);
  actor.pos.x=17;
  for(const z of [dome,magnet])stepArea(z,.1,()=>{});
  assert.equal(dome.radius,35);assert.equal(dome.p.x,4);
  assert.equal(magnet.p.x,17);
  assert.equal(stepArea(dome,7.9,()=>{}),true);
});
test('Büyü çemberinin çapı ve hasarı 200 metrede sınıra ulaşır',()=>{
  const ring=heroById('esik').weapon;
  const profile=d=>{const w=ringStats(ring,d);return [w.radius*2,w.damage];};
  assert.deepEqual(profile(0),[1,20]);assert.deepEqual(profile(100),[6.5,50]);
  assert.deepEqual(profile(200),[12,80]);assert.deepEqual(profile(210),[12,80]);
  const orb=heroById('hukum').weapon;
  assert.equal(sphereStats(orb,1).damage,61);
  assert.ok(sphereStats(orb,1).radius>sphereStats(orb,0).radius);
});
