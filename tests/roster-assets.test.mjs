import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import * as T from '../vendor/three.module.min.js';
import {contactTime} from '../combat.js';
import {HEROES} from '../roster.js';
import {makeHero,prepareHero,poseHero} from '../fighters.js';
import {viewArms} from '../first-person.js';
import {heroLight} from '../heroes/light.js';
import {footShadows,snapSun} from '../foot-shadows.js';
import {islands,releaseMotion,debrisMaterial,blastSpeed} from '../structural.js';
import {impactFX,sparkTrails} from '../impact-fx.js';

for(const {id,name} of HEROES)test(name+' · iki Blender yüzeyi, silah ve hareket geçişleri',async()=>{
  let low;
  for(const lite of [true,false]){
    const data=await readFile(new URL('../assets/'+id+(lite?'-low':'')+'.glb',import.meta.url));
    const bytes=data.buffer.slice(data.byteOffset,data.byteOffset+data.length);
    assert.equal(await prepareHero(id,lite,bytes),true);
    const h=makeHero(id,{lite}),g=h.mesh.geometry;
    assert.ok(g.name.startsWith(name));
    if(lite)low=g.index.count;
    else assert.ok(g.index.count>low*2.7&&g.index.count<76000);
    assert.equal(g.groups.length,0);
    const w=g.attributes.skinWeight,b=g.attributes.skinIndex,n=g.attributes.normal;
    assert.ok(g.boundingSphere.radius>.78&&g.boundingSphere.radius<2);
    for(let i=0;i<w.count;i++){
      const len=Math.hypot(n.getX(i),n.getY(i),n.getZ(i));
      assert.ok(len<1.002&&Number.isFinite(len));
      assert.ok(Math.abs(w.getX(i)+w.getY(i)+w.getZ(i)+w.getW(i)-1)<1e-5);
      for(let j=0;j<4;j++)assert.ok(b.getComponent(i,j)<h.mesh.skeleton.bones.length);
    }
    const scene=new T.Scene(),cam=new T.PerspectiveCamera(),arms=viewArms(scene,h);
    const fx=heroLight(scene,360);
    const poses=new Set();
    for(const [action,params,hit] of [
      ['Breath',{}],['Air',{ground:false,vel:[0,11,0]}],['Rush',{burst:.15}],
      ['Strike',{strikePoint:[.18,.05,-1.14]},1-5*contactTime(id,false)],['Fire',{shotT:.24,shotCd:.053}],
      ['Power',{powerT:id==='pulse'?2.79:.34}],['Guard',{wardT:2}]
    ]){
      const state={preview:true,ground:true,hp:100,maxHp:100,heldCar:-1,...params};
      poseHero(.016,0,0,.26,h,hit,state);
      h.group.updateMatrixWorld();
      if(action==='Strike'){
        const i=h.hand===1?1:0;
        const wrist=h.hands[i].getWorldPosition(new T.Vector3());
        const shoulder=h.arms[i].getWorldPosition(new T.Vector3());
        assert.ok(wrist.toArray().every(Number.isFinite)&&wrist.z<shoulder.z);
        assert.ok(wrist.distanceTo(shoulder)<1.25);
      }
      if(id!=='solar'&&id!=='titan'){
        assert.equal(h.suitPose.action,action);
        poses.add(h.torso.quaternion.toArray().join(','));
      }
      arms(true,cam,.016,state,0);scene.updateMatrixWorld();
      fx.begin();fx.draw(h);fx.finish();
      if(action==='Power')assert.ok(fx.count>0&&fx.count<360);
      for(const bone of [...h.mesh.skeleton.bones,...scene.getObjectByName('Birinci şahıs').skeleton.bones])
        assert.ok(bone.matrixWorld.elements.every(Number.isFinite),bone.name);
    }
    if(h.suitPose){
      assert.equal(poses.size,7);
      for(const [action,more] of [['Kick',{kick:.31}],['Flinch',{hit:.77,impactX:-.8}],['Land',{land:.25}]]){
        poseHero(.016,0,0,.34,h,0,{ground:true,preview:true,...more});
        assert.equal(h.suitPose.action,action);
      }
      poseHero(.016,0,0,.27,h,0,{held:true,shotT:.25});
      assert.equal(h.suitPose.weight,0);
    }
    fx.dispose();h.dispose();
  }
});

test('Kırık bağlantı, eksantrik moment ve yüzey başına basınç',()=>{
  const block=x=>({type:'slab',nbrs:[],pos:new T.Vector3(x,3,0),half:new T.Vector3(1,.25,1),quat:new T.Quaternion()});
  const a=block(-2),b=block(0),c=block(2);
  a.nbrs.push(b);b.nbrs.push(a,c);c.nbrs.push(b);
  assert.equal(islands([a,b,c]).length,1);
  assert.equal(islands([a,c]).length,2);
  const spin=x=>releaseMotion([a,b,c],new T.Vector3(x,0,0)).angular.z;
  assert.ok(spin(-3)>0&&spin(3)<0);
  assert.equal(Math.abs(spin(0)),0);
  assert.ok(debrisMaterial('metal')[2]>debrisMaterial('slab')[2]);
  assert.ok(blastSpeed(1,9,1,2,10)>blastSpeed(1,9,1,5,10));
  assert.equal(blastSpeed(10,9,1,2,10),0);
});

test('Ayaklar, çatı ve gölge kamerasının piksel hizası',()=>{
  const h=makeHero('vega'),scene=new T.Scene(),cam=new T.PerspectiveCamera();
  const terrain={waterAt:()=>0,terrainH:()=>0};
  const shadows=footShadows(scene,cam,terrain,false),dir=new T.Vector3(.7,.3,.24).normalize();
  const draw=(ground,y)=>{
    h.group.position.set(1,y,1);
    poseHero(.016,0,0,.26,h,0,{ground,preview:true,soleDrop:.91});
    shadows.begin();shadows.draw(h,dir,.3,3);shadows.finish();
    return shadows.mesh.geometry.instanceCount;
  };
  assert.equal(draw(true,1),3);
  assert.equal(draw(true,12),3);
  assert.ok(shadows.mesh.geometry.attributes.anchor.getY(0)>11);
  assert.equal(draw(false,12),0);
  const target=new T.Vector3(14.2,31.46,-44.6);
  const anchor=snapSun(new T.Vector3(),target,dir,.125);
  const right=new T.Vector3(dir.z,0,-dir.x).normalize();
  for(const basis of [right,new T.Vector3().crossVectors(dir,right)]){
    const px=anchor.dot(basis)/.125;
    assert.ok(Math.abs(px-Math.round(px))<1e-6);
  }
  h.dispose();
});

test('Çöküş tozu, gecikmeli kıvılcım ve ışık bütçesi',()=>{
  const scene=new T.Scene(),cam=new T.PerspectiveCamera();
  const terrain={waterAt:()=>0,terrainH:()=>0};
  const dust=impactFX(scene,cam,terrain,true),sparks=sparkTrails(scene,cam,true,terrain);
  dust.collapse(3,.1,0,9,2,9,0);
  assert.ok(dust.slots.filter(s=>s.remain>0).some(s=>s.v.x>20));
  dust.blast(new T.Vector3(3,1,0),1,'fuel');sparks.burst(new T.Vector3(2,0,0),2);
  for(let i=0;i<360;i++){dust.step(.016,3);sparks.step(.016,3);}
  assert.equal(scene.getObjectByName('Kıvılcımlar').visible,false);
  assert.ok(dust.slots.every(s=>!s.remain||s.kind===3||s.remain<0));
});
