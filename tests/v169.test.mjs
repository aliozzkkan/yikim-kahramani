import test from 'node:test';
import assert from 'node:assert/strict';
import {Matrix4,Vector3,Scene,PerspectiveCamera} from '../vendor/three.module.min.js';
import {contactPatch,resolveLoad,fractureTime} from '../contact-load.js';
import {graphicsBudget} from '../hybrid.js';
import {jointStream} from '../hero-stream.js';
import {makeHero,poseHero} from '../fighters.js';
import {responses,soleSlope} from '../heroes/dynamics.js';
import {streetIndex,streetProfile} from '../street-profile.js';
import {neighborhood} from '../neighborhood.js';
import {makeTerrain} from '../terrain.js';
import {HEROES} from '../roster.js';

const box={x0:-5,x1:5,y0:0,y1:.3,z0:-4,z1:4};
test('Temas alanı · düz, eğik ve ters düşüşler yükü korur',()=>{
  for(const angle of [0,.82,Math.PI,Math.PI/2]){
    const W=new Matrix4().makeRotationZ(angle);
    const point=new Vector3(-5,angle>Math.PI/2?.3:0,0).applyMatrix4(W);
    const patch=contactPatch(box,W,point,14);
    assert.ok(Math.abs(patch.reduce((n,p)=>n+p.weight,0)-1)<1e-6);
    if(angle===0)assert.equal(patch.length,9);
    for(const p of patch)assert.ok(p.point.y-point.y<.45);
  }
});

test('İki kanat · boş köşede ezme yok, paylaşılan enerji sınırlı',()=>{
  const boxes=[{...box,x0:-10,x1:-3},{...box,z0:4,z1:7}];
  const samples=contactPatch({boxes},new Matrix4(),new Vector3(-4,0,0),12);
  const member=(x,z,type)=>({type,p:new Vector3(x,0,z)});
  const free=member(4,-4,'panel'),a=member(-6,0,'col'),b=member(-6,0,'panel');
  const loads=resolveLoad(samples,[free,a,b],(e,p)=>e.p.distanceTo(p),5000);
  assert.ok(!loads.has(free)&&loads.get(a)>loads.get(b));
  assert.ok([...loads.values()].reduce((a,b)=>a+b,0)<=5000);
});

test('Parçalanma · geliş yönü, darbe hızı ve malzeme süreyi belirler',()=>{
  const delay=(x,v,t)=>fractureTime(x,0,0,t,v,{x:12,z:0});
  assert.ok(delay(7,12,'slab')<delay(-7,12,'slab'));
  assert.ok(delay(7,19,'col')<delay(7,4,'col'));
  assert.ok(delay(7,4,'col')>delay(7,4,'panel'));
  assert.ok(delay(350,1,'beam')*32<32);
});

test('Işık bütçesi · seyrek yavaş kare, yük ve cihazın toparlanması',()=>{
  const decide=graphicsBudget();
  assert.equal(decide(0,100,0),0);
  for(let i=0;i<10;i++)assert.equal(decide(0,16,0),0);
  for(let i=1;i<=6;i++)assert.equal(decide(0,17,i,11),Math.floor(i/3));
  for(let i=0;i<800;i++)decide(1,16,6,11);
  assert.equal(decide(1,16,6,11),1);
  for(let i=0;i<300;i++)decide(1,16,7,2);
  assert.equal(decide(1,16,7,2),0);
  assert.equal(decide(3,17,8,2),2);
});

test('Ayak tabanı · eğim, eksen değişimi, uçurum ve çatı',()=>{
  const out={};
  const slope=(x,z)=>.18*x+.09*z;
  soleSlope(slope,0,0,0,0,out);
  assert.ok(out.pitch<-.08&&out.roll>.17);
  soleSlope(slope,0,0,0,Math.PI*.5,out);
  assert.ok(out.pitch<-.17&&out.roll<-.08);
  soleSlope(x=>x>0?40:0,0,0,0,0,out);
  assert.equal(out.roll,0);
  soleSlope(slope,0,0,40,0,out);
  assert.equal(out.pitch,0);
});

test('Sekiz kahraman · yere yaklaştıkça hazırlanır, ağırlığını alıp doğrulur',()=>{
  assert.equal(new Set(Object.values(responses).map(x=>x.join())).size,8);
  for(const {id} of HEROES){
    const h=makeHero(id);h.floorAt=()=>0;
    const at=(y,vy,ground=false)=>{
      h.group.position.y=y;
      poseHero(1/60,Math.abs(vy),0,2,h,0,{ground,vel:[0,vy,0]});
    };
    at(12,-25);assert.equal(h.dynamics.brace,0);
    at(1.5,-25);assert.ok(h.dynamics.brace>.4,id);
    for(let i=0;i<5;i++)at(1,0,true);
    assert.ok(h.dynamics.settle>.4&&h.dynamics.lower>0,id);
    for(let i=0;i<60;i++)at(1,0,true);
    assert.ok(h.dynamics.settle<.002,id);
    h.dispose();
  }
});

test('Eklem izi · son 16 örneği tutar, POV ve düşük parlamada temizlenir',()=>{
  const h=makeHero('vega'),stream=jointStream();
  h.motion.hand=1;h.motion.attack=1;
  for(let i=0;i<31;i++){
    h.group.position.x=.2*i;h.group.updateMatrixWorld(true);
    assert.ok(stream.take(h,i/60,false));
  }
  assert.equal(stream.length,16);
  assert.ok(stream.data[11]>0&&stream.data[7]===0);
  assert.ok(stream.data.every(Number.isFinite));
  h.group.visible=false;assert.equal(stream.take(h,.57,false),false);
  assert.equal(stream.length,0);
  h.group.visible=true;assert.ok(stream.take(h,.59,false));
  assert.equal(stream.take(h,.61,true),false);
  h.dispose();
});

test('Kavşak · bordürler araç yolunu ve suyu kapatmaz',()=>{
  const map=neighborhood();
  const {blocked}=streetIndex(map.roads);
  const road=map.roads.find(r=>r.w===11&&r.pts[0][0]===0);
  assert.ok(blocked(5.5,0,road));
  assert.ok(!blocked(5.5,13,road));
  const cam=new PerspectiveCamera();
  const scene=new Scene(),update=streetProfile(scene,map.roads,'mahalle',makeTerrain(map));
  update(cam,0);
  const mesh=scene.children[0];
  assert.ok(mesh.count>100&&mesh.count<=3600);
  const version=mesh.instanceMatrix.version;
  update(cam,0);
  assert.equal(mesh.instanceMatrix.version,version);
  assert.ok(mesh.instanceColor.array.every(Number.isFinite));
  cam.position.y=400;update(cam,0);
  assert.ok(!mesh.visible);
  const sea=new Scene();
  cam.position.y=0;
  streetProfile(sea,map.roads,'istanbul',{terrainH:()=>0,waterAt:()=>1})(cam,0);
  assert.equal(sea.children[0].count,0);
});
