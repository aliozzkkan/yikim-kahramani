import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../vendor/three.module.min.js';
import {neighborhood,districtPlan} from '../neighborhood.js';
import {aerialNear,aperture,detailStep,sections} from '../city-lod.js';
import {createFacadeLod} from '../facade-lod.js';

test('Kül Meydanı uzak kesitleri fizik modelinin her kat sınırını korur',()=>{
  const {buildings}=neighborhood();
  let stepped=0;
  buildings.forEach((b,id)=>{
    const {foot}=districtPlan(b,id);
    const parts=sections({...b,foot});
    assert.equal(parts[0].lo,0);
    assert.equal(parts.at(-1).hi,b.ny);
    if(parts.length>1)stepped++;
    for(const [i,{lo,hi,plan}] of parts.entries()){
      assert.ok(hi>lo);
      if(i){
        assert.equal(lo,parts[i-1].hi);
        assert.notDeepEqual(plan,parts[i-1].plan);
      }
      for(let k=lo;k<hi;k++)assert.deepEqual(plan,foot[k]);
    }
  });
  assert.ok(stepped>=5);
});

test('Pencere genişliği, denizlik ve çift açıklık gerçek panelden hesaplanır',()=>{
  const grid={cols:4,rows:[.25,.25,.25,.25],win:(x,y)=>x>0&&x<3&&y>0&&y<3};
  assert.deepEqual(aperture(grid,3.45,2.75),[1.725,.6875,2.0625,0]);
  assert.deepEqual(aperture({...grid,cols:5,win:(x,y)=>y===1&&x%2===1},5,4),[1,1,2,1]);
  assert.deepEqual(aperture({...grid,win:()=>false},5,4),[0,0,0,0]);
  assert.deepEqual(aperture({...grid,win:()=>true},4,4),[4,0,4,0]);
});

test('Sınırda ileri geri uçuşta tercihi korur, yıkımda kabuk anında kapanır',()=>{
  const b={spec:{}};
  const frame=(d,v=true)=>b.detail=detailStep(b,d,40,v,1/60);
  assert.equal(frame(42),0);
  assert.ok(frame(39)>0&&b.detail<1);
  for(let t=0;t<16;t++)frame(t%2?39:41);
  assert.equal(b.detail,1);
  assert.ok(frame(52)<1&&b.detail>0);
  for(let t=0;t<16;t++)frame(41);
  assert.equal(b.detail,0);
  assert.equal(frame(8),1);
  assert.equal(frame(8,false),0);
  b.touched=true;
  assert.equal(frame(950,false),1);
  assert.equal(detailStep({cellKey:'kopru'},950,40,false,0),1);
  const tower={spec:{lm:'capitol'},detail:0};
  const partial=detailStep(tower,39,40,true,1/60);
  assert.ok(partial>0&&partial<1);
});

test('Yakın düzlem uçuşta derinlik sapmasını sınırlar, kahramanı ve çatıyı kesmez',()=>{
  assert.equal(aerialNear(2,2,6,false),.1);
  assert.equal(aerialNear(710,0,20,true),.1);
  assert.equal(aerialNear(710,1,20,false),.35);
  assert.equal(aerialNear(710,710,1,false),.48);
  const near=aerialNear(710,710,0,true);
  assert.equal(near,3.2);
  assert.ok(710**2/(near*(2**24-1))<.01);
  for(let h=2;h<=900;h++){
    const n=aerialNear(h,h,6,false),last=aerialNear(h-1,h-1,6,false);
    assert.ok(n>=last&&n-last<.012);
  }
});

test('Parsel geçişleri satır sınırında duvar ve tabela ağırlıklarını ayrı tutar',()=>{
  const lod=createFacadeLod(),c=new THREE.Color();
  const b={spec:{colors:{trim:0,sign:0},ny:4,opening:[1,2,3,0]},colors:{wall:c}};
  lod.init(Array(259).fill(b));
  const material=lod.patch(new THREE.MeshBasicMaterial(),'panel');
  const sh={uniforms:{},vertexShader:'',fragmentShader:''};
  material.onBeforeCompile(sh);
  const {value:tex}=sh.uniforms.lodWeight,version=tex.version;
  lod.set(254,.25,1);lod.set(255,1,.5);
  lod.flush();
  assert.deepEqual([...tex.image.data.subarray(508,516)],[0,0,64,255,255,128,0,0]);
  assert.equal(tex.version,version+1);
  lod.set(255,1,.5);lod.flush();
  assert.equal(tex.version,version+1);
});
