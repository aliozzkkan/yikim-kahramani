import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3,Matrix4,Quaternion} from '../vendor/three.module.min.js';
import {makeHero,poseHero} from '../fighters.js';
import {HEROES} from '../roster.js';
import {massOf,floorBoxes,floorProperties,pointVelocity,bearingRisk,firstContact,outerHalf} from '../structural.js';
import {glassShard} from '../fracture-fx.js';

for(const {id,name} of HEROES)test(name+' · taban teması, gövde ağırlıkları ve kavrama',()=>{
  for(const lite of [false,true]){
    const h=makeHero(id,{lite});
    const pose=state=>{
      poseHero(.016,0,0,.85,h,0,{preview:true,ground:true,...state});
      h.group.updateMatrixWorld();
    };
    pose({});
    const weights=h.mesh.geometry.attributes.skinWeight.array;
    let mixed=0;
    for(let j=0;j<weights.length;j+=4){
      assert.ok(Math.abs(weights[j]+weights[j+1]+weights[j+2]+weights[j+3]-1)<1e-6);
      if(weights[j+1]>0&&weights[j+1]<1)mixed++;
    }
    assert.ok(mixed>25);
    for(const l of h.body.limbs){
      for(const p of [l.ankle.localToWorld(new Vector3(0,-.087,0)),l.toe.localToWorld(new Vector3(0,-.035,-.04))]){
        assert.ok(Math.abs(p.y+1)<.015,p.y);
      }
      assert.equal(l.fingers.length,4);
      assert.ok(l.fingers.every(f=>f.length===(lite?1:3)));
    }
    const relaxed=h.body.curl[0];
    if(id==='volta')assert.ok(h.body.curl[1]>.9);
    pose({grip:true});assert.ok(h.body.curl[0]>relaxed);
    pose({laser:true,ground:false});
    if(id==='pulse')assert.ok(h.body.curl[0]<.1);
    assert.equal(h.body.stand,0);
    h.dispose();
  }
});

const member=(x,type='col')=>({type,hp:220,pos:new Vector3(x,0,0),half:new Vector3(.5,.5,.5),quat:new Quaternion(),state:'static'});
test('Kütle, duvardan kopan parçalar, ağırlık merkezi ve açısal hız',()=>{
  const a=member(0),b=member(5,'slab');
  b.half.x=2;
  const g=floorProperties([a,b]);
  assert.equal(g.mass,11.4);
  assert.ok(Math.abs(g.center.x-45/11.4)<1e-6);
  assert.ok(g.inertia.z>g.inertia.x*10);
  b.quat.setFromAxisAngle(new Vector3(0,1,0),Math.PI/4);
  assert.ok(Math.abs(outerHalf(b,new Vector3()).z-2.5/Math.sqrt(2))<1e-6);
  const glass={size:new Vector3(2,2,.06),alive:true};
  const wall={type:'panel',glass,items:[{size:new Vector3(1,2,.25),m:'brick',alive:true}]};
  const before=massOf(wall);glass.alive=false;
  assert.ok(Math.abs(before-massOf(wall)-.6)<1e-6);
  assert.equal(massOf(wall,true),before);
  assert.deepEqual(pointVelocity(b.pos,a.pos,new Vector3(4,1,0),new Vector3(0,2,0)).toArray(),[4,1,-10]);
});

test('Sağlam kat, eksantrik yük, boşaltılan üst kat ve özel yapılar',()=>{
  const floor=Array.from({length:8},(_,id)=>({...member(id*4),id}));
  const slab=member(14,'slab');slab.half.x=30;
  const B={byStory:[floor,[slab]],spec:{}},support=new Uint8Array(8).fill(1);
  assert.equal(bearingRisk(B,support,220),null);
  for(let i=2;i<8;i++)floor[i].state='gone';
  const risk=bearingRisk(B,support,220);
  assert.equal(risk.e,floor[1]);
  assert.ok(risk.delay>0&&risk.delay<1.31);
  for(const spec of [{bridge:true},{round:{}}])assert.equal(bearingRisk({...B,spec},support,220),null);
  slab.state='gone';
  assert.equal(bearingRisk(B,support,220),null);
});

test('Yatay katın ortası, eğimli kenar ve ters dönen kulenin tepesi önce temas eder',()=>{
  const floor={x0:-4,x1:4,y0:0,y1:3,z0:-5,z1:5};
  const stories=new Map([[1,{...floor,y0:3,y1:6}],[0,floor]]);
  const W=new Matrix4();
  assert.deepEqual(firstContact(stories,W).point.toArray(),[0,0,0]);
  const tilted=firstContact(stories,W.makeRotationZ(Math.PI/6));
  assert.equal(tilted.index,0);
  assert.ok(Math.abs(tilted.point.y+2)<1e-6 && tilted.point.x<-3.4);
  const flipped=firstContact(stories,W.makeRotationZ(Math.PI));
  assert.equal(flipped.index,1);
  assert.ok(Math.abs(flipped.point.y+6)<1e-6);
});

test('Cam kırığı ince, kenarları pahlanmış ve yüzey normalleri geçerli',()=>{
  const shard=glassShard();
  shard.computeBoundingBox();
  assert.ok(shard.boundingBox.getSize(new Vector3()).y<.11);
  assert.ok(shard.attributes.normal.array.every(Number.isFinite));
  shard.dispose();
});

test('Çatıya iniş yüksekliği ve yavaş yürüyüşte karşılıklı adım',()=>{
  const h=makeHero('vega');
  const feet=vel=>{
    poseHero(1/60,Math.hypot(...vel),0,.5,h,0,{preview:true,vel,ground:true,soleDrop:.91});
    h.group.updateMatrixWorld();
    return h.body.limbs.map(l=>l.ankle.localToWorld(new Vector3(0,-.087,0)).y);
  };
  const stop=feet([0,0,0]);
  assert.ok(stop.every(y=>Math.abs(y+.91)<.012));
  const steps=[];
  for(let i=0;i<90;i++){
    const [a,b]=feet([0,0,-2.3]);
    steps.push(a-b);
  }
  assert.ok(Math.min(...steps)<-.09&&Math.max(...steps)>.09);
  h.dispose();
});

test('Kopan L planında boş köşe çarpışma ve ilk temas noktası üretmez',()=>{
  const slab=(x,z)=>({type:'slab',pos:new Vector3(x,0,z),quat:new Quaternion(),half:new Vector3(1.98,.14,1.98)});
  const list=[slab(-2,-2),slab(-2,2),slab(2,-2)];
  const g={list,x0:-3.98,x1:3.98,y0:-.14,y1:.14,z0:-3.98,z1:3.98};
  g.boxes=floorBoxes(g);
  assert.ok(g.boxes.length>=2&&g.boxes.length<=4);
  assert.ok(!g.boxes.some(b=>b.x1>1&&b.z1>1));
  const W=new Matrix4().makeRotationAxis(new Vector3(1,0,-1).normalize(),.5);
  const {point,floor}=firstContact(new Map([[2,g]]),W);
  const p=point.applyMatrix4(W.invert());
  assert.equal(floor,g);
  assert.ok(p.x<.1||p.z<.1);
  assert.equal(floorBoxes({...g,list:[...list,slab(2,2)]}).length,1);
});

import {sweptMember,projectFloor} from '../structural.js';
import {viewArms} from '../first-person.js';
import {Scene,PerspectiveCamera} from '../vendor/three.module.min.js';

test('Hızlı yatay göçmede ince duvarı yakala, açıklığı koru',()=>{
  const member={pos:new Vector3(),half:new Vector3(.12,1,.12),quat:new Quaternion()};
  const boxes=[{x0:-.2,x1:.2,y0:-1,y1:1,z0:-4,z1:-1},{x0:-.2,x1:.2,y0:-1,y1:1,z0:1,z1:4}];
  const start=new Matrix4().makeTranslation(-3,0,0),end=new Matrix4().makeTranslation(3,0,0);
  assert.equal(sweptMember(member,start,end,boxes),false);
  member.pos.z=2;
  assert.ok(sweptMember(member,start,end,boxes));
  const out=projectFloor(boxes[0],new Matrix4().makeRotationY(Math.PI/2),{center:new Vector3(),half:new Vector3()});
  assert.ok(Math.abs(out.half.x-1.5)<1e-6&&Math.abs(out.half.z-.2)<1e-6);
});

test('Sekiz kahramanın birinci şahıs iskeleti ayrı çalışıyor',()=>{
  for(const {id} of HEROES){
    const scene=new Scene(),camera=new PerspectiveCamera(80,1.45,.1,400),h=makeHero(id);
    const count=h.mesh.geometry.index.count;
    const draw=viewArms(scene,h);
    const view=scene.children[0],m=view.children[0];
    assert.ok(m.geometry.index.count>500 && m.geometry.index.count<count*.8);
    for(const punch of [0,.82,.2,0]){
      const p={hp:85,maxHp:150,parry:punch===0?.3:0,ground:true,vel:[1,0,0]};
      poseHero(.016,1,0,1,h,punch,p);
      draw(true,camera,.016,p,1);
      scene.updateMatrixWorld();
      assert.ok(m.skeleton.bones.every(b=>b.matrixWorld.elements.every(Number.isFinite)));
    }
    draw(false,camera,.016,{},0);
    assert.equal(view.visible,false);
    assert.equal(h.mesh.geometry.index.count,count);
    h.dispose();
  }
});

test('Yandan gelen isabet omzu doğru yöne iter ve sönümlenir',()=>{
  for(const {id} of HEROES){
    const recoil=(side,hz)=>{
      const h=makeHero(id,{lite:true}),step=1/hz;
      const pose={ground:true,hitSeq:1,impactX:side,impactZ:.2};
      let peak=0;
      for(let i=0;i<hz;i++){
        poseHero(step,0,0,i*step,h,0,pose);
        if(i<hz*.2)peak=Math.max(peak,side*h.motion.sx);
      }
      assert.ok(peak>.1&&Math.abs(h.motion.sx)<.002);
      h.dispose();return peak;
    };
    assert.ok(Math.abs(recoil(-1,30)-recoil(1,120))<.03);
  }
});

test('POV araç tutuşunda iki el birlikte kalkar ve fırlatınca aşağı iner',()=>{
  for(const {id} of HEROES){
    const scene=new Scene(),camera=new PerspectiveCamera(74,1.6,.1,400),h=makeHero(id);
    const draw=viewArms(scene,h),mesh=scene.children[0].children[0];
    const state={hp:100,maxHp:150,ground:true,vel:[0,0,0]};
    const wrists=mesh.skeleton.bones.filter(b=>/^hand-?1$/.test(b.name));
    assert.equal(wrists.length,2);
    function settle(held){
      Object.assign(state,{held,heldCar:held?0:-1});
      for(let i=0;i<36;i++){
        poseHero(1/60,0,0,i/60,h,0,state);
        draw(true,camera,1/60,state,0);
      }
      scene.updateMatrixWorld();
      return wrists.map(b=>b.getWorldPosition(new Vector3()));
    }
    const idle=settle(false),lift=settle(true),released=settle(false);
    for(let i=0;i<2;i++){
      assert.ok(lift[i].y>idle[i].y+.23,id);
      assert.ok(lift[i].y>released[i].y+.23,id);
      assert.ok(lift[i].z<-.3&&lift[i].x*(i?1:-1)>.19,id);
    }
    h.dispose();
  }
});

test('Titan bazaltı iki malzemeli ve Meshopt blokları çözülebiliyor',async()=>{
  const {readFile}=await import('node:fs/promises');
  const {MeshoptDecoder}=await import('../vendor/meshopt_decoder.module.js');
  await MeshoptDecoder.ready;
  const data=await readFile(new URL('../assets/boulder.glb',import.meta.url));
  assert.equal(data.toString('ascii',0,4),'glTF');
  const end=20+data.readUInt32LE(12);
  const model=JSON.parse(data.toString('utf8',20,end));
  assert.equal(model.materials.length,2);
  assert.ok(model.extensionsRequired.includes('EXT_meshopt_compression'));
  let blocks=0;
  for(const view of model.bufferViews){
    const chunk=view.extensions?.EXT_meshopt_compression;
    if(!chunk)continue;
    const start=end+8+(chunk.byteOffset||0);
    const bytes=data.subarray(start,start+chunk.byteLength);
    const target=new Uint8Array(view.byteLength);
    MeshoptDecoder.decodeGltfBuffer(target,chunk.count,chunk.byteStride,bytes,chunk.mode,chunk.filter);
    assert.ok(target.some(Boolean));
    blocks++;
  }
  assert.ok(blocks>=2);
});
