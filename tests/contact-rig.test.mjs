import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {Vector3, Scene, PerspectiveCamera} from '../vendor/three.module.min.js';
import {HEROES} from '../roster.js';
import {contactTime} from '../combat.js';
import {prepareHero,makeHero,poseHero} from '../fighters.js';
import {viewArms} from '../first-person.js';
import {splitConcrete} from '../rubble.js';
import {fractureStages} from '../structural.js';

const v=new Vector3();
async function model(id){
  const data=await readFile(new URL('../assets/'+id+'.glb',import.meta.url));
  assert.ok(await prepareHero(id,false,data.buffer.slice(data.byteOffset,data.byteOffset+data.length)));
  return makeHero(id);
}
for(const {id,name} of HEROES)test(name+' · ilk direkt ve ayak tabanının dünya konumu',async()=>{
  const h=await model(id);
  const s={ground:true,vel:[0,0,0],strike:'jab'};
  h.group.position.y=1;
  let peak=0,when=0;
  for(let n=-40;n<=20;n++){
    const t=n/60;
    s.strikePoint=n>0&&n<12?[0,1,-5]:null;
    poseHero(1/60,0,0,4+t,h,n<=0?0:Math.max(0,1-5*t),s);
    for(const hand of h.hands){
      const depth=-hand.getWorldPosition(v).z;
      if(n>=0&&depth>peak){peak=depth;when=n;}
    }
  }
  assert.ok(Math.abs(when-60*contactTime(id,false))<1.01,JSON.stringify({when,peak}));
  // Öndeki bilek ölçümünün yanında topuk ve burun işaretlerini de doğrudan örnekle.
  for(const speed of [3,12]){
    const marks=[{},{}];
    let count=0,max=0;
    s.vel=[0,0,-speed];
    for(let n=0;n<300;n++){
      h.group.position.z=-n*speed/60;
      poseHero(1/60,speed,Math.max(0,(speed-4)/18),n/60,h,0,s);
      h.group.updateMatrixWorld(true);
      if(n<60)continue;
      for(const [i,foot] of h.body.limbs.entries()){
        if(!foot.plant)continue;
        const heel=new Vector3(0,-.09,.035).applyMatrix4(foot.ankle.matrixWorld);
        const toe=new Vector3(0,-.03,-.06).applyMatrix4(foot.toe.matrixWorld);
        const last=marks[i];
        if(last.contact===foot.plant){
          count++;
          max=Math.max(max,heel.distanceTo(last.heel),toe.distanceTo(last.toe));
        }else marks[i]={contact:foot.plant,heel,toe};
      }
    }
    assert.ok(count>=20&&max<.04,JSON.stringify({id,speed,count,max}));
  }
  h.dispose();
});

for(const id of ['titan','solar'])test(id+' · tek itiş, geri çekilme ve birinci şahıs ayağı',async()=>{
  const h=await model(id),scene=new Scene(),cam=new PerspectiveCamera(74,1.6,.05,200);
  const draw=viewArms(scene,h),mesh=scene.getObjectByName('Birinci şahıs');
  const s={ground:true,hp:100,maxHp:100,heldCar:-1,vel:[0,0,0],strike:'kick'};
  const boot=mesh.skeleton.bones.find(b=>b.name==='toe-1');
  let hit=0,late=0,peak=0,frame=0;
  for(let n=-30;n<=30;n++){
    s.kick=n>0?Math.max(0,.46-n/60):0;
    poseHero(1/60,0,0,4+n/60,h,n<=0?0:Math.max(0,1-n/12),s);
    draw(true,cam,1/60,s,0);
    const depth=-h.body.limbs[0].toe.getWorldPosition(v).z;
    if(depth>peak){peak=depth;frame=n;}
    if(n>=18)late=Math.max(depth,late);
    if(n===9||n===30){
      if(n===9)hit=depth;
      boot.getWorldPosition(v).project(cam);
      if(n===9)assert.ok(v.y>-.94&&v.y<-.06&&Math.abs(v.x)<.8,JSON.stringify(v));
      else assert.ok(v.y< -1);
    }
  }
  assert.ok(Math.abs(frame-9)<=1&&late<hit*.55,JSON.stringify({frame,late,hit}));
  h.dispose();
});

test('Çelik ve kırık yüzler tek geometri içinde, her taşıyıcıya ayrı kesit',()=>{
  for(const [kind,w,h,d] of [['beamHalf',1.8,.4,.35],['colPart',.4,.9,.4],['slabQ',1.8,.18,1.8]]){
    const g=splitConcrete(kind,w,h,d),a=g.attributes;
    assert.ok(a.position.count>36&&a.position.count<600);
    for(const key of ['position','normal','color','uv']){
      assert.ok(a[key].array.every(Number.isFinite));
      assert.equal(a[key].count,a.position.count);
    }
    // Her çubuğun ilk üçgeni dışa bakmalı. Çevre halkası +X veya +Y yönünde başlar.
    for(const i of [a.position.count-120,a.position.count-60]){
      assert.ok(a.color.getZ(i)<.1);
      assert.ok((kind==='colPart'?a.normal.getX(i):a.normal.getY(i))>0);
    }
    const low=splitConcrete(kind,w,h,d,true);
    const reduced=low.attributes.position;
    assert.ok(reduced.count>36&&reduced.count<.67*a.position.count);
    assert.ok(reduced.array.every(Number.isFinite));
    low.dispose();
    g.dispose();
  }
});
test('Kopma cephesi ters yükte yön değiştirir, aralık ve toplam korunur',()=>{
  const parts=[-2,2].map(x=>({pos:new Vector3(x,1,0),type:'beam',story:0,half:new Vector3(1,.3,.3)}));
  for(const sign of [-1,1]){
    const order=fractureStages(parts,new Vector3(),{cx:0,cz:0},{v:new Vector3(sign*39,0,0)});
    assert.equal(order.length,2);
    assert.equal(Math.sign(order[0].p.x),sign);
    assert.ok(order[1].delay-order[0].delay>=.077);
  }
});

for(const [id,params,angle] of [
  ['esik',{collapse:.04},h=>h.hands[0].rotation.y],
  ['volta',{chainAim:[5,2,-4],powerT:.4},h=>h.head.rotation.y],
  ['hukum',{rock:.8,flight:true},h=>h.elbows[0].rotation.x],
  ['vega',{hook:[2,3,-8],tension:.9},h=>h.torso.rotation.z],
  ['pulse',{powerT:.39},h=>h.kit[0].rotation.x],
  ['vortex',{vel:[33,0,6]},h=>h.body.waist.rotation.z]
])test(id+' · sabit güç pozu 30, 60 ve 120 Hz’de aynı açıyı korur',async()=>{
  const results=[];
  for(const hz of [30,60,120]){
    const h=await model(id);
    const state={ground:true,vel:[0,0,0],...params};
    h.group.position.y=1;
    for(let n=1;n<=hz;n++)poseHero(1/hz,0,0,n/hz,h,0,state);
    results.push(angle(h));
    assert.ok(h.suitPose.applied);
    poseHero(1/hz,0,0,1+1/hz,h,0,{ground:true,vel:[0,0,0],knock:.4});
    assert.equal(h.suitPose.applied,false);
    h.dispose();
  }
  assert.ok(Math.max(...results)-Math.min(...results)<.035,JSON.stringify(results));
});
