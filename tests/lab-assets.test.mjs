import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import * as T from '../vendor/three.module.min.js';
import {GLTFLoader} from '../vendor/GLTFLoader.js';
import RAPIER from '../vendor/rapier.es.js';
import {laboratory,labTypes} from '../lab.js';
import {cells,hull} from '../lab-cells.js';
import {labPieces} from '../lab-view.js';
import {labYard} from '../lab-yard.js';

const v=(...args)=>new T.Vector3(...args);
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-6, a+' ≠ '+b);

test('Blender cepheleri tek malzemeli, yerel ölçekte ve geçiş açıklıkları boş',async()=>{
  const data=await readFile(new URL('../assets/lab.glb',import.meta.url));
  const bytes=data.buffer.slice(data.byteOffset,data.byteOffset+data.length);
  const {scene}=await new GLTFLoader().parseAsync(bytes,'');
  scene.updateMatrixWorld();
  assert.deepEqual(scene.children.map(o=>o.name).sort(),[...labTypes].sort());
  const entry=new T.Box3(v(-1.15,0,-.6),v(1.15,2.3,1));
  // Cam ayrıca kırılabilir. Orta dikmenin yanındaki bölmede ikinci bir yüzey olmasın.
  const pane=new T.Box3(v(.15,.8,-.15),v(.65,1.7,.19));
  for(const m of scene.children){
    assert.ok(m.isMesh&&m.matrixWorld.equals(new T.Matrix4()),m.name);
    assert.equal(m.material,scene.children[0].material);
    const g=m.geometry,{position,normal,color}=g.attributes;
    assert.ok(m.material.vertexColors&&color.count===position.count&&normal.count===position.count);
    assert.ok(color.array.every(Number.isFinite)&&new Set(color.array).size>6);
    assert.ok(g.index.count%3===0&&g.index.count/3<=1000,m.name);
    const box=new T.Box3().setFromBufferAttribute(position);
    near(box.min.x,-2);near(box.max.x,2);
    assert.ok(box.max.z>.3&&box.min.z>=-.31);
    assert.ok(box.min.y>=-.1&&box.max.y<=(m.name==='labCap'?1:3.2));
    const opening=m.name==='labEntry'?entry:m.name==='labCap'?null:pane;
    const tri=new T.Triangle(),n=v();
    for(let i=0;i<g.index.count;i+=3){
      const index=g.index.getX(i);
      tri.setFromAttributeAndIndices(position,index,g.index.getX(i+1),g.index.getX(i+2));
      assert.ok(tri.getArea()>0,m.name);
      assert.ok(tri.getNormal(n).dot(v().fromBufferAttribute(normal,index))>.99,m.name);
      if(opening)assert.ok(!opening.intersectsTriangle(tri),m.name);
    }
  }
});

test('Rapier kabukları ve çizilen kırıklar aynı hacmi kaplar, hücreler çakışmaz',async t=>{
  await RAPIER.init();
  const world=new RAPIER.World(v());
  t.after(()=>world.free());
  const kinds={};
  labPieces(kinds);
  assert.equal(Object.keys(kinds).length,cells.length);
  const size=v(.8625,1.54,.25),volume=size.x*size.y*size.z;
  // Duvar düzleminde hücreler %1,2 küçültülüyor. Derinlik korunuyor.
  const retained=.988**2;
  const bodies=[],centroid=v();
  let total=0;
  for(const cell of cells){
    const {name,area,cx,cy}=cell,coords=hull(cell,size);
    const desc=RAPIER.ColliderDesc.convexHull(coords);
    const body=world.createCollider(desc.setTranslation(cx*size.x,cy*size.y,0));
    assert.equal(body.vertices().length,cell.vertices.length*6);
    for(const other of bodies)assert.ok(!body.intersectsShape(other.shape,other.translation(),other.rotation()),name);
    bodies.push(body);
    const [geometry]=kinds[name],{position}=geometry.attributes;
    const points=Array.from({length:position.count},(_,i)=>v().fromBufferAttribute(position,i).multiply(size));
    for(let i=0;i<coords.length;i+=3){
      const p=v().fromArray(coords,i);
      assert.ok(points.some(q=>q.distanceToSquared(p)<1e-12),name);
      p.add(body.translation());
      assert.ok(Math.abs(p.x)<=size.x/2&&Math.abs(p.y)<=size.y/2&&Math.abs(p.z)<=size.z/2);
    }
    // İşaretli tetrahedron hacimleri ters sarılan ve eksilen yüzleri açığa çıkarır.
    let drawn=0;
    for(let i=0;i<points.length;i+=3){
      const part=points[i].dot(v().crossVectors(points[i+1],points[i+2]))/6;
      assert.ok(part>0,name);
      drawn+=part;
    }
    near(drawn,body.volume());
    near(drawn,volume*area*retained);
    total+=body.volume();
    centroid.addScaledVector(body.translation(),area);
  }
  near(total/retained,volume);
  near(centroid.length(),0);
});

// Node'da yalnızca geometriyi sınarız. Piksel işlemleri için tarayıcı gerekmez.
function canvas(){
  const noop=()=>{};
  const ctx={canvas:{},createImageData:(x,y)=>({data:new Uint8ClampedArray(4*x*y)}),
    createRadialGradient:()=>({addColorStop:noop})};
  for(const fn of ['putImageData','save','restore','scale','rotate','translate','rect','clip',
    'beginPath','moveTo','lineTo','stroke','arc','fillRect','drawImage','fillText'])ctx[fn]=noop;
  ctx.canvas.getContext=()=>ctx;
  return ctx.canvas;
}

test('Mobil ve masaüstü saha dekorları oynanabilir alanı işgal etmez',t=>{
  const previous=globalThis.document;
  t.after(()=>{if(previous===undefined)delete globalThis.document;else globalThis.document=previous;});
  globalThis.document={createElement:canvas};
  const {minX,minZ,maxX,maxZ,ceiling}=laboratory().bounds;
  const play=new T.Box3(v(minX,.001,minZ),v(maxX,ceiling,maxZ));
  for(const mobile of [true,false]){
    const scene=new T.Scene(),tick=labYard(scene,mobile);
    tick(.1,{rain:.75,night:1},new T.PerspectiveCamera());
    scene.updateMatrixWorld();
    let triangles=0;
    assert.ok(scene.children.length>0&&scene.children.length<=12);
    for(const m of scene.children){
      const g=m.geometry,n=m.isInstancedMesh?m.count:1;
      triangles+=n*(g.index?.count??g.attributes.position.count)/3;
      g.computeBoundingBox();
      for(let i=0;i<n;i++){
        const matrix=new T.Matrix4();
        if(m.isInstancedMesh)m.getMatrixAt(i,matrix);
        matrix.premultiply(m.matrixWorld);
        assert.ok(matrix.elements.every(Number.isFinite));
        assert.ok(!play.intersectsBox(g.boundingBox.clone().applyMatrix4(matrix)));
      }
    }
    assert.ok(triangles<20000);
  }
});
