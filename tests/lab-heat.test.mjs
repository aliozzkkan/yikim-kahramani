import test from 'node:test';
import assert from 'node:assert/strict';
import {Scene} from '../vendor/three.module.min.js';
import {warm,soften,dissipate} from '../lab-heat.js';
import {heatMarks} from '../lab-effects.js';

test('Lazerin temas süresi kare hızından bağımsız, ahşap betondan önce yanar',()=>{
  function run(hz,mat){
    const p={};
    for(let i=0;i<hz/5;i++)warm(p,mat,1/hz);
    return p.temperature;
  }
  assert.ok(Math.abs(run(30,'col')-run(120,'col'))<1e-6);
  assert.ok(run(60,'wood')>run(60,'col'));
  assert.equal(run(60,'plaster'),1);
  const p={hp:127,state:'static',B:{}};
  soften(p,warm(p,'beam',.42));
  assert.ok(p.softening>0);
  p.B.supportDirty=false;
  const set=new Set([p]);
  dissipate(set,6);
  assert.equal(p.softening,0);
  assert.equal(p.hp,127);
  assert.equal(set.size,0);
  assert.ok(p.B.supportDirty);
});
test('Isı izleri cephe ile birlikte temizlenir, mobilde tek havuz kullanır',()=>{
  const scene=new Scene(),marks=heatMarks(scene,true);
  const glow=(key,x)=>marks.event(['labHeat',x,4,8,0,0,1,key,.7,1]);
  for(let i=0;i<80;i++)glow(i,i);
  glow(79,79.001);
  marks.step(.1);
  assert.equal(scene.children.length,1);
  assert.equal(marks.mesh.count,20);
  marks.event(['labCool',79]);marks.step(.1);
  assert.equal(marks.mesh.count,19);
  marks.step(14);assert.equal(marks.mesh.visible,false);
  glow(0,1);glow(0,2);marks.step(.1);
  marks.event(['labCool',0]);
  assert.equal(marks.mesh.visible,false);
  glow(4,1);marks.step(.1);
  marks.event(['labReset']);
  assert.equal(marks.mesh.visible,false);
});
