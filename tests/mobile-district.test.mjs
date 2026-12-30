import test from 'node:test';
import assert from 'node:assert/strict';
import {PerspectiveCamera,Vector3,Matrix4,Frustum,Quaternion} from '../vendor/three.module.min.js';
import {districtCut,frontIndices} from '../mobile-district.js';

test('Mobil meydan · sekiz yönde de üç dış yüzün sarımı ve boyutları korunur',()=>{
  const half=new Vector3(.1,1.75,3);
  const v=i=>new Vector3(i&1?1:-1,i&2?1:-1,i&4?1:-1);
  for(let i=0;i<8;i++){
    const eye=v(i),verts=frontIndices.map(index=>{
      const p=v(index);
      if(eye.x*eye.y*eye.z<0)[p.x,p.y]=[p.y,p.x];
      return p.multiply(eye).multiply(half);
    });
    const normals=[];
    for(let j=0;j<verts.length;j+=3){
      const [a,b,c]=verts.slice(j,j+3);
      const n=b.clone().sub(a).cross(c.clone().sub(a)).normalize();
      assert.ok(Math.abs(n.dot(eye)-1)<1e-8);
      assert.ok(n.dot(a)>0);
      normals.push(n.toArray().join(','));
    }
    assert.equal(new Set(normals).size,3);
    assert.equal(normals.length,6);
  }
});

test('Mobil meydan · küçük kayma, ani dönüş, uzak köşe ve kayan gölge',()=>{
  const cut=districtCut(),camera=new PerspectiveCamera(70,2,.1,600);
  const light=new Vector3(0,1,1).normalize(),size=new Vector3(.25,.25,.25);
  const box=(x,y,z)=>new Matrix4().makeTranslation(x,y,z).elements;
  camera.updateMatrixWorld();
  const first=cut.update(camera,light);
  assert.ok(cut.outside(box(0,0,12),0,size,false));
  assert.ok(!cut.outside(box(0,0,-12),0,size,false));
  assert.ok(cut.outside(box(0,10,5),0,size,false));
  assert.ok(!cut.outside(box(0,10,5),0,size,true));
  camera.position.x=.55;
  camera.rotation.y=.039;
  camera.fov+=.45;camera.updateProjectionMatrix();camera.updateMatrixWorld();
  assert.equal(cut.update(camera,light),first);
  const frustum=new Frustum().setFromProjectionMatrix(new Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
  for(let i=0;i<320;i++){
    const m=new Matrix4().compose(new Vector3(i%27-13,3-i%9,3-i%17),
      new Quaternion().setFromAxisAngle(light,i*.17),new Vector3(6,.1,.3));
    for(let j=0;j<8;j++){
      const p=new Vector3(j&1?.5:-.5,j&2?.5:-.5,j&4?.5:-.5).applyMatrix4(m);
      if(frustum.containsPoint(p))assert.equal(cut.outside(m.elements,0,size,false),false);
    }
  }
  camera.rotation.y=Math.PI;camera.updateMatrixWorld();
  assert.ok(cut.update(camera,light)>first);
  assert.ok(!cut.outside(box(0,0,12),0,size,false));
});
