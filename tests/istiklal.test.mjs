import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {istiklal,istiklalArea,localPoint,rails,stationZ,tramAt,tripSeconds,fixedParts} from '../istiklal.js';
import {makeTerrain} from '../terrain.js';
import {districtPlan,artBase} from '../neighborhood.js';

const plan=JSON.parse(await readFile(new URL('../docs/istiklal/plan.json',import.meta.url)));
function points(p){
  return p.flatMap((x,i)=>i%2?[]:[localPoint(x,p[i+1])]);
}

test('İstiklal · T2 rayları, makas ve durak kaynak planla aynı ölçekte',()=>{
  rails.forEach((line,i)=>{
    const ref=points(plan.tracks[i]);
    for(const [x,z] of line)assert.ok(ref.some(([a,b])=>Math.hypot(x-a,z-b)<.01));
  });
  const stops=plan.stops.filter(p=>p[2]==='Galatasaray Lisesi').map(([x,z])=>localPoint(x,z));
  assert.equal(stops.length,2);
  for(const [,z] of stops)assert.ok(Math.abs(z-stationZ)<.1);
});

test('İstiklal · tramvay iki yönde durur, makastan geçer ve kesintisiz döner',()=>{
  const branch=new Set(),directions=new Set();
  let last=tramAt(0);
  for(let n=1;n<=Math.ceil(120*tripSeconds);n++){
    const t=tramAt(n/60);
    if(t.dwell&&t.z===stationZ){
      directions.add(t.dir);branch.add(t.x);
      assert.equal(t.speed,0);
    }
    assert.ok(Math.hypot(t.x-last.x,t.z-last.z)<=.100001);
    assert.ok(t.speed>=0&&t.speed<=6);
    last=t;
  }
  assert.equal(branch.size,2);
  assert.equal(directions.size,2);
  assert.deepEqual(tramAt(tripSeconds),tramAt(0));
});

test('İstiklal · karşılıklı cepheler, kaynak bina sınırları, oyun alanı ve doğuş noktaları',()=>{
  const city=istiklal(),{buildings,spawns,bounds:{minX,minZ,maxX,maxZ}}=city;
  const {terrainH}=makeTerrain(city);
  assert.equal(terrainH(-16,-44),0);
  assert.equal(istiklalArea,(maxX-minX)*(maxZ-minZ));
  assert.ok(buildings.length<artBase);
  for(const [i,b] of buildings.entries()){
    const x=b.x0+b.nx*2,z=b.z0+b.nz*2;
    const ring=points(plan.buildings[b.plot].p);
    for(const [axis,val] of [x,z].entries()){
      const range=ring.map(p=>p[axis]);
      assert.ok(val>=Math.min(...range)&&val<=Math.max(...range),b.name);
    }
    assert.ok(b.x0>=minX&&b.z0>=minZ&&b.x0+4*b.nx<=maxX&&b.z0+4*b.nz<=maxZ,b.name);
    for(const [x0,x1,z0,z1] of districtPlan(b,i).foot)
      assert.ok(x1>x0&&z1>z0&&x1<=b.nx&&z1<=b.nz);
    for(const a of buildings.slice(i+1))
      assert.ok(Math.abs(a.x0+2*a.nx-x)>=2*(a.nx+b.nx)||Math.abs(a.z0+2*a.nz-z)>=2*(a.nz+b.nz),b.name+' / '+a.name);
    for(const [a,c] of spawns)assert.ok(Math.abs(a-x)>2*b.nx+.8||Math.abs(c-z)>2*b.nz+.8,b.name);
  }
  for(const [x,z] of spawns){
    assert.ok(minX<x&&x<maxX&&minZ<z&&z<maxZ);
    for(const [a,y,c,w,h,d] of fixedParts)
      assert.ok(y-h*.5>3||Math.abs(a-x)>w*.5+.8||Math.abs(c-z)>d*.5+.8);
  }
});
