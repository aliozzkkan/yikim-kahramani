import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import * as THREE from '../vendor/three.module.min.js';
import {perimeterView} from '../perimeter-view.js';
import {istiklalZone} from '../istiklal.js';
import {parkTypes,parkFurniture} from '../park-props.js';
import {expandCity} from '../districts.js';
import {edgeX,zones,fieldSize,atLimit,brake,confine,contains,constrainActor,sides,warningLevel} from '../flight-zone.js';
import {makeTerrain,mapFile,MAPS} from '../terrain.js';

for(const map of MAPS){
  const zone=zones[map];
  test(map+' · yeni mahalleler karada, uçuş alanı içinde ve tekrarlanabilir',async()=>{
    const raw=await readFile(new URL('../'+mapFile(map),import.meta.url),'utf8');
    const input=JSON.parse(raw), original=input.bounds;
    const city=expandCity(map,input);
    const again=expandCity(map,JSON.parse(raw));
    assert.deepEqual(again.extension,city.extension);
    assert.deepEqual(again.sites,city.sites);
    assert.ok(city.sites.length>=4);
    assert.ok(city.extension.length>600);
    assert.ok(contains(zone,original.minX,original.minZ)&&contains(zone,original.maxX,original.maxZ));
    const {terrainH,waterAt}=makeTerrain(city);
    for(const {x,z} of city.sites)assert.ok(contains(zone,x,z,10)&&!waterAt(x,z));
    const fixtures=parkFurniture(city.sites);
    for(const name of Object.keys(parkTypes)){
      const n=fixtures.filter(p=>p.type===name).length;
      assert.ok(n>0 && n<=32);
    }
    for(const {x,z} of fixtures)assert.ok(contains(zone,x,z,10)&&!waterAt(x,z));
    const links=city.roads.filter(r=>r.link);
    assert.ok(links.length>=10);
    for(const {pts:[p,q]} of links){
      assert.ok(city.roads.some(r=>!r.outer && r.pts.includes(q)));
      assert.ok(city.roads.some(r=>r.outer && !r.link && r.pts.includes(p)));
    }
    for(const b of city.extension){
      const {nx,ny,nz,x0,z0}=b;
      assert.ok(nx>=3&&nz>=3&&ny>=1);
      for(const x of [x0,x0+nx*2,x0+nx*4])for(const z of [z0,z0+nz*2,z0+nz*4]){
        assert.ok(contains(zone,x,z,10));
        assert.ok(terrainH(x,z)===0,'Arazi yüksekliği '+[x,z,terrainH(x,z)]);
      }
    }
    for(const r of city.roads.filter(r=>r.outer)){
      assert.ok(r.pts.length>=2);
      for(let i=1;i<r.pts.length;i++){
        const [x,z]=r.pts[i-1],[x1,z1]=r.pts[i],len=Math.hypot(x1-x,z1-z);
        assert.ok(len>1);
        for(let t=0;t<1;t+=4/len){
          const a=x+t*(x1-x),b=z+t*(z1-z);
          assert.ok(contains(zone,a,b,r.w/2)&&waterAt(a,b)<.25);
        }
      }
    }
    for(const d of sides)assert.ok(Math.abs(zone[d.key])<fieldSize/2-100);
  });

  test(map+' · yüksek hızda beş yüzey, teğet uçuş, geri dönüş ve kamera tahmini',()=>{
    for(const hz of [10,20,60,120])for(const {axis,key,sign} of sides){
      const p={x:0,z:0,y:350},v={x:7,y:8,z:9};
      p[axis]=zone[key]-sign*160;
      for(let i=0;i<2*hz;i++){
        v[axis]=450*sign;
        brake(zone,p,v,1/hz);
        for(const a in p)p[a]+=v[a]/hz;
        constrainActor(zone,{pos:p,vel:v});
        assert.ok(contains(zone,p.x,p.z) && p.y<=zone.ceiling);
      }
      assert.ok(Math.abs(zone[key]-p[axis])<.01);
      const dir={x:0,y:0,z:0,[axis]:sign};
      assert.equal(atLimit(zone,p,dir),true);
      dir[axis]=-sign;
      assert.equal(atLimit(zone,p,dir),false);
      const tangent=axis==='x'?'z':'x';
      assert.equal(v[tangent],tangent==='x'?7:9);
      v[axis]=-77*sign;
      brake(zone,p,v,1/hz);
      assert.equal(v[axis],-77*sign);
      const predicted={...p,[axis]:zone[key]+sign*220};
      confine(zone,predicted);
      assert.equal(predicted[axis],zone[key]);
    }
  });
}
test('Uyarı süper hızda daha erken görünür, merkezde kapanır',()=>{
  assert.ok(warningLevel(250,450)>0);
  assert.equal(warningLevel(250,30),0);
  assert.equal(warningLevel(900,450),0);
  assert.equal(warningLevel(0,0),1);
});

test('Izgara beş yüzde de yalnız şehrin içinden görünür, uzaklaşınca gizlenir',()=>{
  const zone=zones.hollywood,scene=new THREE.Scene();
  const tags={i:{style:{}},span:{},b:{}};
  const cue={querySelector:k=>tags[k],classList:{toggle(){}}};
  const show=perimeterView(scene,zone,cue);
  const p=new THREE.Vector3(),v=new THREE.Vector3();
  for(const [i,{key,axis,sign}] of sides.entries()){
    p.set(0,300,0);
    p[axis]=zone[key]-sign*24;
    show(p,v,0);
    const plane=scene.children[i];
    assert.equal(scene.children.filter(m=>m.visible).length,1);
    assert.ok(plane.visible && !cue.hidden);
    assert.equal(plane.material.side,THREE.FrontSide);
    const normal=new THREE.Vector3(0,0,1).applyQuaternion(plane.quaternion);
    assert.ok(normal[axis]*sign<-.999);
    assert.equal(tags.span.textContent,axis==='y'?'Alçal':'Merkeze dön');
  }
  show(p.set(0,300,0),v,0);
  assert.ok(cue.hidden && scene.children.every(m=>!m.visible));
});

test('Taksim · zeminde ızgara yok, dar ve eğik kesitlerde sınırla uyarı örtüşür',()=>{
  const scene=new THREE.Scene(),tags={i:{style:{}},span:{},b:{}};
  const cue={querySelector:k=>tags[k],classList:{toggle(){}}};
  const show=perimeterView(scene,istiklalZone,cue);
  const p=new THREE.Vector3(),v=new THREE.Vector3(),ray=new THREE.Raycaster();
  const ceiling=scene.children[4];
  scene.updateMatrixWorld();
  for(let i=1;i<istiklalZone.sections.length;i++){
    const z=(istiklalZone.sections[i][0]+istiklalZone.sections[i-1][0])/2;
    const lo=edgeX(istiklalZone,z,1),hi=edgeX(istiklalZone,z,2),x=(lo+hi)/2;
    show(p.set(x,1,z),v.set(0,450,0),0);
    assert.ok(cue.hidden&&!ceiling.visible);
    show(p.set(x,50,z),v.setScalar(0),0);
    assert.ok(ceiling.visible&&tags.span.textContent==='Alçal');
    for(const [side,sign] of [[1,-1],[2,1]]){
      const wall=scene.children[side-1],edge=edgeX(istiklalZone,z,side);
      ray.set(p.set(x,1,z),v.set(sign,0,0));
      assert.ok(Math.abs(ray.intersectObject(wall,false)[0]?.distance-Math.abs(x-edge))<1e-4);
      show(p.set(edge,1,z),v.setScalar(0),0);
      const angle=parseFloat(tags.i.style.transform.slice(7));
      assert.ok(wall.visible&&contains(istiklalZone,edge+.5*Math.sin(angle),z-.5*Math.cos(angle)));
    }
  }
});
