// node --test tests/maps.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import * as THREE from '../vendor/three.module.min.js';
import {MAPS,makeTerrain,mapFile,bridgeApproaches} from '../terrain.js';
import {addCityLayer,selectCityLayers,selectFloors,indexRoad} from '../city-visibility.js';

const readCity=async id=>JSON.parse(await readFile(new URL('../'+mapFile(id),import.meta.url)));
test('Üç şehrin yol, su ve parsel verileri',async()=>{
  for(const id of MAPS){
    const city=await readCity(id);
    assert.ok(city.roads.length>500 && city.buildings.length>1000);
    assert.ok(city.roads.every(r=>r.pts.length>1 && r.pts.every(([x,z])=>Number.isFinite(x+z))));
    assert.ok(city.buildings.every(b=>b.nx>0 && b.nz>0 && b.ny>0));
    assert.equal(makeTerrain(city).hasWater,id==='istanbul');
    assert.equal(bridgeApproaches(city).length,id==='istanbul'?2:0);
  }
});

test('Boğaz boyunca gemilerin pruvası ve bordaları açık suda kalır',async()=>{
  const city=await readCity('istanbul');
  const {waterAt}=makeTerrain(city);
  assert.equal(city.lanes.length,2);
  for(const route of city.lanes){
    for(let i=1;i<route.length;i++){
      const [x,z]=route[i-1],dx=route[i][0]-x,dz=route[i][1]-z;
      const l=Math.hypot(dx,dz);
      assert.ok(l>0);
      // En büyük gemi 182 × 30 m. Her 5 metrede baş, orta, kıç ve her iki yan.
      for(let s=0;s<l;s+=5)for(const fore of [-91,0,91])for(const side of [-15,0,15]){
        const px=x+(dx*(s+fore)-dz*side)/l,pz=z+(dz*(s+fore)+dx*side)/l;
        assert.ok(waterAt(px,pz)>.99,'Kıyı ihlali '+px+' / '+pz);
      }
    }
  }
});

test('Kamera dönünce doğru cephe ve renk gelir, yıkılan bina geri dönmez',()=>{
  const scene=new THREE.Scene();
  const source=new THREE.InstancedMesh(new THREE.BoxGeometry(),new THREE.MeshBasicMaterial(),2);
  source.geometry.setAttribute('style',new THREE.InstancedBufferAttribute(new Float32Array([4,7]),1));
  source.geometry.setAttribute('aLot',new THREE.InstancedBufferAttribute(new Uint16Array([85,280]),1));
  const m=new THREE.Matrix4();
  for(const direction of [-1,1]){
    const i=direction<0?0:1;
    source.setMatrixAt(i,m.makeScale(20,40,20).setPosition(0,20,600*direction));
    source.setColorAt(i,new THREE.Color(i,1-i,.5));
  }
  addCityLayer(scene,source);
  const visible=scene.children[0],camera=new THREE.PerspectiveCamera(70,1,.1,2000);
  const point=z=>{camera.lookAt(0,0,z);selectCityLayers(camera);};
  point(-1);
  assert.equal(visible.count,1);
  assert.equal(visible.geometry.attributes.style.array[0],4);
  assert.equal(visible.geometry.attributes.aLot.array[0],85);
  point(1);
  assert.equal(visible.count,1);
  assert.equal(visible.geometry.attributes.style.array[0],7);
  assert.equal(visible.geometry.attributes.aLot.array[0],280);
  assert.equal(visible.instanceColor.array[0],1);
  source.setMatrixAt(1,m.makeScale(0,0,0));source.instanceMatrix.needsUpdate=true;
  point(1);
  assert.equal(visible.count,0);
  point(-1);
  assert.equal(visible.count,1);
  assert.equal(visible.instanceMatrix.array[14],-600);
  assert.equal(source.geometry.attributes.style.array[0],4);
  assert.deepEqual([...source.geometry.attributes.aLot.array],[85,280]);
});


test('Sokakta görünmeyen katlar elenir, yukarı bakınca kule tepesi görünür',()=>{
  const cell={revision:0},block={
    viewBounds:new THREE.Box3(new THREE.Vector3(-14,0,-50),new THREE.Vector3(14,230,-20)),
    touched:true
  };
  const cam=new THREE.PerspectiveCamera(55,1.6,.1,2400);
  cam.position.y=3;
  function look(y,level=3){
    cam.lookAt(0,y,-35);
    cam.updateMatrixWorld();
    const pyramid=new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse));
    selectFloors(block,cell,400,pyramid,false,level);
  }
  look(3);
  assert.ok(block.high<120 && block.high>20);
  assert.ok(block.low<=0);
  const version=cell.revision;
  look(3);
  assert.equal(cell.revision,version);
  look(220);
  assert.ok(block.high>225);
  look(3,0);
  assert.equal(block.high,Infinity);
  block.cellKey='kopru';
  look(3);
  assert.equal(block.high,Infinity);
});

test('Yol şeritleri kamera dönünce eksiksiz ve aynı sırada geri gelir',()=>{
  const g=new THREE.BufferGeometry(), xyz=[], indices=[];
  for(let i=0;i<200;i++){
    const z=i%2?300:-300, a=4*i;
    xyz.push(-1,0,z,1,0,z,-1,0,z+1,1,0,z+1);
    indices.push(a,a+2,a+1,a+1,a+2,a+3);
  }
  g.setIndex(indices);
  g.setAttribute('position',new THREE.Float32BufferAttribute(xyz,3));
  indexRoad(g);
  const cam=new THREE.PerspectiveCamera(65,1,.1,600);
  for(const side of [0,1,0]){
    cam.lookAt(0,0,side?1:-1);
    selectCityLayers(cam);
    assert.equal(g.drawRange.count,600);
    assert.deepEqual(Array.from(g.index.array.subarray(0,600)),indices.filter((_,i)=>Math.floor(i/6)%2===side));
  }
});

import {neighborhood,districtZone,districtFloor,garageRise,safeRadius,spawns,circle,addresses,shops} from '../neighborhood.js';
test('Kül Meydanı · sokaklar, doğma noktaları, tavan ve çember',()=>{
  const city=neighborhood();
  assert.deepEqual(city,neighborhood());
  const {minX,minZ,maxX,maxZ}=districtZone;
  assert.ok(Math.abs((maxX-minX)*(maxZ-minZ)-2*120**2)<1e-6);
  assert.equal(city.buildings.length,36);
  assert.equal(new Set(city.buildings.map(b=>b.name)).size,city.buildings.length);
  assert.equal(addresses.length,shops.length);
  assert.deepEqual(city.buildings.map(b=>b.name),shops);
  assert.equal(city.areas.length,4);
  assert.equal(city.roads.length,10);
  assert.equal(city.roads.filter(r=>r.name==='Çevre Yolu').length,4);
  assert.ok(spawns.some(([x,z])=>Math.max(Math.abs(x),Math.abs(z))>60));
  for(const [x,z] of spawns){
    assert.ok(x>minX+2&&x<maxX-2&&z>minZ+2&&z<maxZ-2);
    for(const [a,b] of spawns)if(a!==x||b!==z)assert.ok(Math.hypot(x-a,z-b)>20);
    for(const obj of city.props)assert.ok(Math.hypot(obj.x-x,obj.z-z)>3);
  }
  assert.equal(new Set(spawns.map(([x,z])=>x+','+z)).size,8);
  for(const b of city.buildings){
    assert.ok(b.ny*3.2<districtZone.ceiling);
    const x1=b.x0+4*b.nx,z1=b.z0+4*b.nz;
    assert.ok(x1<=maxX && z1<=maxZ && b.x0>=minX && b.z0>=minZ);
    for(const road of city.roads){
      const [x,z]=road.pts[0],[u,v]=road.pts.at(-1),half=road.w/2;
      const w=x===u?half:0,h=z===v?half:0;
      assert.ok(x-w>=x1||z-h>=z1||u+w<=b.x0||v+h<=b.z0,b.name+' / '+road.name);
    }
    for(const obj of city.props)assert.ok(obj.x<b.x0||obj.x>x1||obj.z<b.z0||obj.z>z1,b.name+' / '+obj.type);
    for(const [x,z] of spawns)assert.ok(x<b.x0-1.5||x>x1+1.5||z<b.z0-1.5||z>z1+1.5);
    for(const a of city.buildings)if(b!==a)
      assert.ok(a.x0>=x1||a.z0>=z1||a.x0+a.nx*4<=b.x0||a.z0+a.nz*4<=b.z0);
  }
});

test('Kül Meydanı · fizik zemini dış yolları ve garajın iki eğimini kesintisiz örter',async()=>{
  const {default:R}=await import('../vendor/rapier.es.js');
  await R.init({});
  const world=new R.World({x:0,y:-22,z:0});
  try{
    const {vertices,indices}=districtFloor();
    world.createCollider(R.ColliderDesc.trimesh(vertices,indices,R.TriMeshFlags.FIX_INTERNAL_EDGES));
    world.step();
    const check=(x,z)=>{
      const hit=world.castRay(new R.Ray({x,y:2,z},{x:0,y:-1,z:0}),4,true);
      assert.ok(hit && Math.abs(2-hit.timeOfImpact-garageRise(x,z))<.025,`Zemin ${x},${z}`);
    };
    for(let x=-84;x<=84;x+=2)for(let z=-84;z<=84;z+=2)check(x,z);
    for(let i=0;i<=40;i++)for(let j=0;j<=48;j++)check(-18+i/10,-56+j/2);
  }finally{
    world.free();
  }
});

test('Kül Meydanı · tüm köşeler güvenli başlar ve yarıçap 95 saniyede 5 metreye iner',()=>{
  const {maxX,maxZ,ceiling}=districtZone;
  assert.ok(safeRadius(0)>=Math.hypot(maxX,maxZ,ceiling-circle.centerY));
  assert.equal(safeRadius(0),safeRadius(25));
  assert.equal(safeRadius(120),5);
  assert.equal(circle.final,135);
  for(let t=25;t<120;t++){
    const step=safeRadius(t)-safeRadius(t+1);
    assert.ok(step>0 && step<1.8);
  }
  assert.ok(safeRadius(60)>maxX*.9);
  assert.equal(safeRadius(160),5);
});
