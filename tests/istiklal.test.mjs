import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {istiklal,istiklalArea,localPoint,rails,railX,terminalZ,stationZ,tramAt,tripSeconds,fixedParts} from '../istiklal.js';
import {makeTerrain} from '../terrain.js';
import {districtPlan,artOffset} from '../neighborhood.js';

import {plazaPoint,akmZ,focus} from '../taksim-layout.js';
import {contains,confine} from '../flight-zone.js';
const extension=JSON.parse(await readFile(new URL('../docs/istiklal/taksim.json',import.meta.url)));
const plan=JSON.parse(await readFile(new URL('../docs/istiklal/plan.json',import.meta.url)));
function points(p){
  return p.flatMap((x,i)=>i%2?[]:[localPoint(x,p[i+1])]);
}

test('İstiklal · T2 rayları, makas ve durak kaynak planla aynı ölçekte',()=>{
  rails.forEach((line,i)=>{
    const ref=points(plan.tracks[i]).concat(i?[]:points(extension.tracks));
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
  assert.ok(istiklalArea>100000&&istiklalArea<(maxX-minX)*(maxZ-minZ));
  assert.equal(artOffset(buildings.length),108);
  for(const [i,b] of buildings.entries()){
    const x=b.x0+b.nx*2,z=b.z0+b.nz*2;
    const reference=b.sourceId===undefined?plan.buildings[b.plot]:extension.buildings[b.sourceId];
    if(b.sourceId!==null)assert.ok(reference,b.name);
    const ring=reference?points(reference.p):null;
    for(const [axis,val] of [x,z].entries()){
      if(!ring)continue;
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

test('İstiklal · yeni sokaklara yürünebilir ve vagon Taksim’de yön değiştirir',()=>{
  const {buildings,roads,bounds}=istiklal();
  assert.ok(istiklalArea>25392);
  for(const n of ['Balo Sokağı','Turnacıbaşı Sokağı','Tütüncü Çıkmazı Sokağı'])
    assert.ok(roads.some(r=>r.name===n));
  for(const n of ['ATLAS PASAJI','MEPHISTO','HALEP PASAJI'])
    assert.ok(buildings.find(b=>b.name===n)?.z0 < -120);
  let min=0,max=0;
  for(let i=0;i<10*tripSeconds;i++){
    const {x,z,yaw}=tramAt(i/10);
    min=Math.min(min,z);max=Math.max(max,z);
    // Dönen vagonun fizik kutusu boyunca ön, orta ve arka açıklık.
    for(const along of [-4.28,0,4.28]){
      const u=x+along*Math.sin(yaw),v=z+along*Math.cos(yaw);
      for(const b of buildings)
        assert.ok(u<b.x0-1.11||u>b.x0+4*b.nx+1.11||v<b.z0-1.11||v>b.z0+4*b.nz+1.11,b.name);
    }
  }
  assert.ok(min<-670&&min>bounds.minZ&&max>bounds.maxZ+4.28);
});

test('Taksim · aynı harita, iki giriş, meydan sınırları ve duran T2',()=>{
  const c=istiklal(true);
  assert.deepEqual(c.buildings,istiklal().buildings);
  assert.deepEqual(c.circleCenter,focus);
  assert.equal(c.tramAt(0).speed,0);
  assert.ok(c.tramAt(0).dwell>5);
  assert.ok(c.tramAt(10).z>c.tramAt(0).z);
  for(const [x,z] of [...c.spawns,...[0,akmZ-5].map(z=>plazaPoint(0,z)),...c.rails[0].slice(3)]){
    assert.ok(contains(c.bounds,x,z),x+' '+z);
  }
  for(const [x,z] of c.spawns)for(const [u,y,v,w,h,d,,a=0] of fixedParts){
    const dx=x-u,dz=z-v;
    assert.ok(y-h/2>3||Math.abs(dx*Math.cos(a)-dz*Math.sin(a))>w/2+.6||
      Math.abs(dx*Math.sin(a)+dz*Math.cos(a))>d/2+.6,[x,z,u,v].join(','));
  }
  for(const x of [-500,500])for(let z=-1000;z<130;z+=8){
    const p=confine(c.bounds,{x,y:61,z},.25);
    assert.ok(contains(c.bounds,p.x,p.z,.25));
  }
});

test('Galatasaray’dan Taksim’e rayın iki yanında yaya geçişi kalır',()=>{
  const {buildings}=istiklal();
  for(let z=-165;z>=terminalZ;z-=.5)for(const side of [-1,1]){
    const x=railX(z)+side*2.75;
    for(const [u,y,v,w,h,d,,a=0] of fixedParts){
      const dx=x-u,dz=z-v;
      assert.ok(y-h/2>2||Math.abs(dx*Math.cos(a)-dz*Math.sin(a))>w/2+.6||
        Math.abs(dx*Math.sin(a)+dz*Math.cos(a))>d/2+.6,[x,z,u,v].join(','));
    }
    for(const b of buildings){
      if(z<b.z0-.6||z>b.z0+4*b.nz+.6)continue;
      assert.ok(x<b.x0-.6||x>b.x0+4*b.nx+.6,[b.name,x,z].join(' '));
    }
  }
});
