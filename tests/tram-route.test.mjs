import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Vector3} from '../vendor/three.module.min.js';
import {trackSampler,wagon} from '../docs/istiklal/tramvay.js';
const city=JSON.parse(readFileSync(new URL('../docs/istiklal/plan.json',import.meta.url)));
test('İstiklal kesiti · Tünel, Galatasaray ve Hüseyin Ağa aynı hat üzerinde',()=>{
  const [line,loop,siding]=city.tracks;
  const route=trackSampler(line),p=new Vector3();
  assert.ok(Math.abs(route.length-1026.54)<.1);
  assert.deepEqual(loop.slice(0,2),line.slice(72,74));
  assert.deepEqual(loop.slice(-2),line.slice(76,78));
  assert.deepEqual(siding.slice(0,2),line.slice(6,8));
  assert.deepEqual(siding.slice(-2),line.slice(4,6));
  for(const i of [12,22,37,45]){
    route.at(route.km[i],p);
    assert.ok(city.stops.some(([x,z])=>Math.hypot(p.x-x,p.z-z)<.01));
  }
  for(let s=0;s<=route.length;s+=.25){
    route.at(s,p);
    assert.ok(p.distanceTo(route.at(s+.25,new Vector3()))<=.250001);
  }
  assert.equal(wagon().isInstancedMesh,true);
});
test('İstiklal kesiti · maketteki geometri kayıtları yerel metre cinsinden',()=>{
  assert.equal(city.buildings.length,716);
  for(const b of city.buildings){
    assert.ok(b.h>0&&Number.isFinite(b.h));
    assert.ok(b.p.length>=6 && b.p.length%2===0 && b.p.every(Number.isFinite));
  }
  assert.ok(city.streets.some(s=>s.name==='İstiklal Caddesi'));
});
