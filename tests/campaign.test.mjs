import test from 'node:test';
import assert from 'node:assert/strict';
import { chapters, readProgress, reward, heroRank, focusPoint } from '../campaign.js';
import { Vector3 } from '../vendor/three.module.min.js';
import { frameBudget } from '../frame-budget.js';
import { conditions } from '../sky-cycle.js';
import { roadNetwork, redLight, driverStep, roadPosition } from '../road-flow.js';

test('Kahramanların kayıtları ayrı tutulur, yenilgi bölüm açmaz ve ödüller birikir',()=>{
  const first=readProgress({},'solar');
  const partial=reward(first,chapters[0],{kills:1,stage:'boss',won:false});
  assert.deepEqual([partial.xp,partial.open,partial.cleared],[30,1,0]);
  const won=reward(partial,chapters[0],{won:true});
  assert.deepEqual([won.xp,won.level,won.hp,won.open,won.cleared],[130,2,20,2,1]);
  const save=JSON.parse(JSON.stringify({solar:won}));
  assert.deepEqual(readProgress(save,'titan'),first);
  assert.deepEqual(readProgress(save,'solar'),won);
  const second=reward(won,chapters[1],{won:true});
  assert.deepEqual([second.level,second.regen,second.open],[3,5,3]);
  const third=reward(second,chapters[2],{won:true});
  assert.deepEqual(third,{xp:300,open:3,cleared:7,badges:0,level:4,hp:20,regen:5,recharge:.8});
  assert.deepEqual(reward(third,chapters[0],{won:true}),third);
  assert.deepEqual(heroRank(-100),heroRank('hata'));
  assert.equal(readProgress({solar:{open:10}},'solar').open,3);
});

test('Ustalık yıldızları yalnız zaferde kazanılır ve tekrar oynayınca kaybolmaz',()=>{
  let p=readProgress({},'vega');
  const runs=[{maxChain:3},{counters:1},{health:.5}];
  for(const [i,goal] of runs.entries()){
    const lost=reward(p,chapters[i],{...goal,won:false});
    assert.equal(lost.badges,p.badges);
    p=reward(p,chapters[i],{...goal,won:true});
    assert.equal(p.badges,(1<<(i+1))-1);
  }
  assert.equal(reward(p,chapters[1],{won:true,counters:0}).badges,7);
  assert.equal(readProgress({vega:p},'vega').badges,7);
});

test('Bölümlerin farklı başlangıç ışıkları ve sabit hava tercihleri',()=>{
  const [sunset,storm,clearing]=chapters.map(c=>conditions(c.startTime,'cycle','auto'));
  assert.ok(sunset.dusk>.9 && sunset.night===0);
  assert.ok(storm.night>.9 && storm.rain>.83);
  assert.ok(clearing.night===0 && clearing.wet>clearing.rain);
  assert.ok(chapters.every(c=>conditions(c.startTime,'day','clear').rain===0));
});

test('Kilitli kamera yalnız görüşe giren hedefi ortalar',()=>{
  const origin=new Vector3(), axis=new Vector3(0,0,-1), aim=new Vector3(0,1.2,-12);
  const target=new Vector3(0,0,-50);
  assert.deepEqual(focusPoint(aim.clone(),target,origin,axis),target);
  assert.deepEqual(focusPoint(aim.clone(),target.negate(),origin,axis),aim);
  assert.deepEqual(focusPoint(aim.clone(),origin,origin,axis),aim);
});

test('Işık altı dakikada başlangıca döner, ıslaklık yağmurdan sonra da sürer',()=>{
  const cycle=t=>conditions(t,'cycle','auto');
  assert.ok(Math.abs(cycle(0).height-cycle(360).height)<1e-9);
  assert.equal(cycle(105).night,1);
  assert.equal(cycle(285).night,0);
  assert.equal(conditions(90,'day','storm').rain,1);
  assert.equal(conditions(90,'night','clear').wet,0);
  assert.ok(Array.from({length:360},(_,i)=>cycle(i)).some(c=>c.rain===0 && c.wet>.1));
});

const road=pts=>({c:'major',w:12,pts});
const empty={x:0,y:40,z:0};
function vehicle(lane,distance){
  return {lane,distance,speed:9,cruise:10,point:roadPosition(lane,distance,{})};
}
test('Sürücü kırmızı ışık, kuyruk ve oyuncu için durur, yeşilde devam eder',()=>{
  const [lane]=roadNetwork([road([[-50,0],[0,0],[50,0]]),road([[0,0],[0,50]])]);
  assert.ok(redLight(lane,12));
  const car=vehicle(lane,30);
  for(let i=0;i<200;i++)driverStep(car,.025,12,empty,Infinity);
  assert.ok(Math.abs(car.distance-46)<.01);
  for(let i=0;i<100;i++)driverStep(car,.025,2,empty,Infinity);
  assert.equal(car.lane,lane.next);
  assert.ok(car.point.x>0);
  const stopped=vehicle(lane,20);
  for(let i=0;i<50;i++)driverStep(stopped,.025,2,empty,6);
  assert.equal(stopped.distance,20);
  for(let i=0;i<150;i++)driverStep(stopped,.025,2,{x:-17,z:2.4,y:1},Infinity);
  assert.ok(Math.abs(stopped.point.x+21)<.01);
});

test('Çıkmaz sokakta araç diğer şeride kesintisiz döner',()=>{
  const [lane]=roadNetwork([road([[0,0],[30,0]])]);
  const car=vehicle(lane,30);
  for(let i=0;i<110 && car.lane===lane;i++){
    const {x,z}=car.point;
    driverStep(car,.025,i/40,empty,Infinity);
    assert.ok(Math.hypot(car.point.x-x,car.point.z-z)<.25);
  }
  assert.equal(car.lane,lane.next);
  assert.ok(car.point.z<0);
});

test('Tek karelik sıçramada çözünürlük korunur, sürekli yükte azaltılıp toparlanır',()=>{
  const budget=frameBudget();
  for(let i=0;i<120;i++)assert.equal(budget.observe(i===36?86:16.6,2,1,false),undefined);
  assert.equal(budget.observe(800,2,1,false),undefined);
  let out;
  for(let i=0;i<80 && !out;i++)out=budget.observe(23,2,1,false);
  assert.deepEqual(out,{tier:2,scale:.92});
  let restored;
  for(let i=0;i<400 && !restored;i++)restored=budget.observe(16,2,1,false);
  assert.deepEqual(restored,{tier:2,scale:1});
  budget.reset();
  for(let i=0;i<1000;i++)assert.equal(budget.observe(16,3,1,true),undefined);
});
