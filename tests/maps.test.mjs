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

import {neighborhood,districtZone,safeRadius,spawns} from '../neighborhood.js';
test('Kül Meydanı · sokaklar, doğma noktaları, tavan ve çember',()=>{
  const city=neighborhood();
  assert.deepEqual(city,neighborhood());
  assert.equal(new Set(city.buildings.map(b=>b.name)).size,20);
  assert.equal(new Set(spawns.map(([x,z])=>x+','+z)).size,8);
  for(const b of city.buildings){
    assert.ok(b.ny*3.2<districtZone.ceiling);
    const x1=b.x0+4*b.nx,z1=b.z0+4*b.nz;
    assert.ok(x1<=60 && z1<=60 && b.x0>=-60 && b.z0>=-60);
    for(const [x,z] of spawns)assert.ok(x<b.x0-1.5||x>x1+1.5||z<b.z0-1.5||z>z1+1.5);
    for(const a of city.buildings)if(b!==a)
      assert.ok(a.x0>=x1||a.z0>=z1||a.x0+a.nx*4<=b.x0||a.z0+a.nz*4<=b.z0);
  }
  assert.equal(safeRadius(15),86);
  assert.equal(safeRadius(60),5);
  assert.equal(safeRadius(160),5);
});
