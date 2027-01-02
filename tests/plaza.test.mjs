import test from 'node:test';
import assert from 'node:assert/strict';
import {Scene} from '../vendor/three.module.min.js';
import {plaza} from '../neighborhood-view.js';
import {routes} from '../neighborhood.js';

test('Kül Meydanı · yollar ve merkez rozeti tabela atlasından bağımsız kurulabilir',t=>{
  const original=globalThis.document;
  t.after(()=>{
    if(original===undefined)delete globalThis.document;
    else globalThis.document=original;
  });
  globalThis.document={
    createElement(tag){
      assert.equal(tag,'canvas');
      const ctx={
        translate(x,y){this.center=[x,y];},
        fillRect(){},strokeRect(){},fillText(){},rotate(){},save(){},restore(){},
        beginPath(){},arc(){},moveTo(){},lineTo(){},closePath(){},fill(){},stroke(){}
      };
      return {getContext(type){assert.equal(type,'2d');return ctx;}};
    }
  };
  const scene=new Scene();
  plaza(scene);
  assert.equal(scene.children.length,routes.length+1);
  const center=scene.children.find(mesh=>mesh.geometry.parameters.width===11&&mesh.geometry.parameters.height===11);
  assert.ok(center);
  const canvas=center.material.map.image;
  assert.equal(canvas.width,1024);
  assert.equal(canvas.height,canvas.width);
  assert.deepEqual(canvas.getContext('2d').center,[canvas.width/2,canvas.height/2]);
});
