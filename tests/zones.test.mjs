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
test('Hüküm kubbesi ve Volta alanları işaretlenen noktada kalır, bıçaklar takip eder',()=>{
  const actor={pos:new Vector3(4,1,0)};
  const dome=area('dome',actor.pos,actor,null);
  const mark=new Vector3(10,0,-15);
  const magnet=area('magnet',mark,actor,null),storm=area('storm',mark,actor,null);
  const blades=area('blades',actor.pos,actor,null);
  actor.pos.x=17;
  for(const z of [dome,magnet,storm,blades])stepArea(z,.1,()=>{});
  assert.equal(dome.radius,35);assert.equal(dome.p.x,4);
  assert.deepEqual(magnet.p,mark);
  assert.deepEqual(storm.p,mark);
  assert.equal(blades.p.x,17);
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

test('Menziği uzayan elektrik alanı yakın hasarını korur, uzakta da etkili olur',()=>{
  const caster={pos:new Vector3()};
  for(const [kind,r] of [['storm',46],['magnet',15]]){
    const scale=d=>area(kind,new Vector3(0,d,0),caster,null).damageScale;
    assert.equal(scale(r),1);
    assert.ok(scale(r*1.1)>.4&&scale(r*1.1)<1);
    assert.equal(scale(220),.4);
    assert.equal(area(kind,new Vector3(0,r*1.2,0),caster,null,null,1.2).damageScale,1);
  }
});
