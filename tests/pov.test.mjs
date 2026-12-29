import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {Scene,PerspectiveCamera,Vector3} from '../vendor/three.module.min.js';
import {playableHeroes} from '../roster.js';
import {makeHero,prepareHero,poseHero} from '../fighters.js';
import {viewArms} from '../first-person.js';
import {DEFAULT_FOV,povFov,povTarget,povShortcut} from '../pov-camera.js';

test('POV açısı kayıttan güvenle okunur, hıza bağlı değişim kapatılabilir',()=>{
  for(const bad of [undefined,null,NaN,Infinity,'abc'])assert.equal(povFov(bad),DEFAULT_FOV);
  assert.equal(povFov(59),60);
  assert.equal(povFov(89.7),90);
  assert.equal(povFov(170),110);
  const settings={povFov:87,povSpeed:true};
  assert.equal(povTarget(settings,0,false),87);
  assert.equal(povTarget(settings,450,false),98);
  assert.equal(povTarget({...settings,povFov:108},450,false),110);
  assert.equal(povTarget({...settings,povFov:60},0,true),60);
  settings.povSpeed=false;
  assert.equal(povTarget(settings,450,true),87);
  assert.equal(povTarget(settings,0,false),87);
});

test('POV kısayolları farklı klavye düzenlerinde tarayıcı yakınlaştırmasına dokunmaz',()=>{
  for(const code of ['Equal','NumpadAdd'])assert.equal(povShortcut({code}),2);
  for(const code of ['Minus','NumpadSubtract'])assert.equal(povShortcut({code}),-2);
  assert.equal(povShortcut({key:'+',code:'Digit4',shiftKey:true}),2);
  assert.equal(povShortcut({key:'-',code:'Slash'}),-2);
  for(const key of ['ctrlKey','metaKey','altKey'])assert.equal(povShortcut({key:'+',code:'Equal',[key]:true}),0);
  assert.equal(povShortcut({code:'KeyF'}),0);
});

for(const {id} of playableHeroes)test(id+' · yakın plan el iskeleti ve bilek oranları',async()=>{
  const bytes=await readFile(new URL('../assets/'+id+'.glb',import.meta.url));
  assert.ok(await prepareHero(id,false,bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength)));
  const hero=makeHero(id),original=hero.mesh.geometry,scene=new Scene();
  const cam=new PerspectiveCamera(110,16/9,.1,400),draw=viewArms(scene,hero);
  const mesh=scene.getObjectByName('Birinci şahıs'),geo=mesh.geometry;
  assert.equal(hero.mesh.geometry,original);
  assert.notEqual(geo,original);
  assert.ok(geo.index.count/3<15000);
  const {position,normal,skinIndex,skinWeight}=geo.attributes;
  for(const attr of [position,normal,skinIndex,skinWeight]){
    assert.equal(attr.count,position.count);
    assert.ok(attr.array.every(Number.isFinite));
  }
  const weighted=new Set();
  for(let i=0;i<position.count;i++){
    let total=0;
    for(let j=0;j<4;j++){
      const weight=skinWeight.getComponent(i,j);
      if(weight)weighted.add(mesh.skeleton.bones[skinIndex.getComponent(i,j)].name);
      total+=weight;
    }
    assert.ok(Math.abs(1-total)<1e-4);
  }
  assert.equal([...weighted].filter(name=>name.startsWith('digit')).length,24);
  const hands=mesh.skeleton.bones.filter(b=>/^hand-?1$/.test(b.name));
  assert.equal(hands.length,2);
  for(const aspect of [16/9,9/16]){
    cam.aspect=aspect;
    cam.updateProjectionMatrix();
    for(const action of [{},{strike:'punch'},{parry:1},{powerT:.48},{held:true,heldCar:0}]){
      const p={hp:150,maxHp:180,ground:true,vel:[0,0,0],heldCar:-1,...action};
      for(let i=0;i<20;i++){
        poseHero(1/60,0,0,i/60,hero,p.strike?.63:0,p);
        draw(true,cam,1/60,p,0);
      }
      scene.updateMatrixWorld();
      for(const hand of hands){
        const scale=hand.getWorldScale(new Vector3());
        assert.ok(scale.x>0&&Math.abs(scale.x-scale.y)+Math.abs(scale.x-scale.z)<1e-5);
        assert.ok(hand.position.z<-.1);
      }
      if(id==='volta'){
        const tip=mesh.getObjectByName('kit1').getWorldPosition(new Vector3());
        assert.ok(tip.z<-.1 && tip.x>0);
      }
    }
  }
});
