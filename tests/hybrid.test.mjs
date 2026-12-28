import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Scene,PerspectiveCamera,Vector3,Color} from '../vendor/three.module.min.js';
import {graphicsPolicy} from '../hybrid.js';
import {burstQueue} from '../gpu-effects.js';
import {ballisticPoints} from '../ballistic.js';
import {uploadSpan} from '../instance-range.js';
import {InstancedBufferAttribute} from '../vendor/three.module.min.js';
import {impactFX} from '../impact-fx.js';

test('Grafik seçimi · izin, sürücü ve ekran sınıfı',()=>{
  const good={secure:true,gpu:true,alpha:true,hdr:true};
  assert.equal(graphicsPolicy('auto',good),'');
  assert.ok(graphicsPolicy('webgl',good));
  for(const k of Object.keys(good)){
    assert.ok(graphicsPolicy('auto',{...good,[k]:false}));
    assert.ok(graphicsPolicy('hybrid',{...good,[k]:false}));
  }
  for(const k of ['compact','software']){
    assert.ok(graphicsPolicy('auto',{...good,[k]:true}));
    assert.equal(graphicsPolicy('hybrid',{...good,[k]:true}),'');
  }
});

test('WebGPU · yüz karede halka sarar, öncelikli göçmeye yer kalır, boşta tarama biter',()=>{
  const q=burstQueue();
  const emit=(kind,n)=>q.add(kind,0,1,0,n,6,1.2,0,.9,.8,.7);
  assert.equal(emit(0,NaN),false);
  assert.equal(emit(1,-1),false);
  for(let i=0;i<100;i++){
    q.advance(.016,i%4);
    assert.ok(emit(4,9000));
    assert.ok(!emit(4,20));
    assert.ok(emit(0,5000));
    assert.ok(q.count===[48,30,16,8][i%4]);
    const offsets=new Set();
    for(let j=0;j<q.count;j++){
      const start=q.data[j*16+12],n=q.data[j*16+13];
      assert.ok(start>=0&&start%64===0&&start+n<=16384&&n>0&&n<=64);
      offsets.add(start);
    }
    assert.equal(offsets.size,q.count);
  }
  assert.equal(q.extent,16384);
  q.advance(4,3);
  assert.equal(q.extent,0);
  assert.equal(q.count,0);
  assert.ok(emit(1,3));
  assert.equal(q.extent,64);
});

test('WebGL2 · yalnız değişen parçacık aralığı yüklenir ve yaşlanma yükleme yapmaz',()=>{
  const scene=new Scene(),p=ballisticPoints(scene,10);
  const geo=p.points.geometry,attr=geo.attributes.position.data;
  const add=n=>p.add(new Vector3(0,1,0),n,new Color(.5,.4,.3),8,2,3);
  add(7);p.step(.016,580);
  assert.deepEqual(attr.updateRanges,[{start:0,count:84}]);
  assert.equal(geo.drawRange.count,7);
  const version=attr.version;
  for(let i=0;i<35;i++)p.step(.016,580);
  assert.equal(attr.version,version);
  add(5);p.step(.016,580);
  assert.deepEqual(attr.updateRanges,[{start:84,count:36},{start:0,count:24}]);
  assert.equal(geo.drawRange.count,10);
  p.step(3,480);
  assert.equal(p.points.visible,false);
  add(1);p.step(.016,480);
  assert.equal(geo.drawRange.count,1);
  assert.ok(attr.array.every(Number.isFinite));
});

test('Toz cephesi · su, uçurum ve yüksek patlama elenir, bitişik darbe birleşir',()=>{
  const scene=new Scene(),cam=new PerspectiveCamera();
  const terrain={terrainH:x=>x>35?26:1+.04*x,waterAt:(x,z)=>z< -10?1:0};
  const fx=impactFX(scene,cam,terrain,false,{});
  const front=fx.front;
  front.emit(0,1,-25,5,1);
  front.emit(0,10,-5,5,1);
  front.emit(33,2,-5,5,1);
  fx.step(.01,0);
  assert.ok(!front.mesh.visible);
  fx.collapse(0,1,-4,5,1,17,0);front.emit(.2,1,-4,5,1);
  fx.step(.03,0);
  const geo=front.mesh.geometry;
  assert.equal(geo.instanceCount,1);
  assert.ok(Math.abs(geo.attributes.slope.getX(0)-.04)<1e-4);
  assert.ok(geo.attributes.flow.getZ(0)>0);
  assert.ok(fx.slots.some(s=>s.delay>0));
  for(let i=0;i<180;i++)fx.step(.03,0);
  assert.ok(!front.mesh.visible);
});

test('Enkaz tamponu · görünmeyen karelerde biriken aralık kaybolmaz',()=>{
  const attr=new InstancedBufferAttribute(new Float32Array(960*16),16);
  uploadSpan(attr,83,100);
  uploadSpan(attr,82,90);
  uploadSpan(attr,92,117);
  assert.deepEqual(attr.updateRanges,[{start:82*16,count:36*16}]);
  attr.clearUpdateRanges();
  uploadSpan(attr,1,1);
  assert.deepEqual(attr.updateRanges,[{start:16,count:16}]);
});
