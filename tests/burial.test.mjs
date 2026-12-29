import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3,Quaternion} from '../vendor/three.module.min.js';
import {rubbleField,rubblePressure} from '../burial.js';
import {roomVisibility,skipPart} from '../district-view.js';

test('Enkaz · dönmüş kirişin dar yüzü ve yığının yüksekliği',()=>{
  const pile=rubbleField();
  const lay=()=>pile.lay(0,0,4,.8,.5,Math.PI/2,2.4);
  assert.equal(lay(),0);
  const first=pile.sample(0,1.5,0,.3);
  assert.ok(first>0);
  assert.equal(pile.sample(1.5,0,0,.3),0);
  assert.equal(lay(),.5);
  assert.ok(pile.sample(0,1.5,0,.3)>first);
  assert.equal(pile.sample(0,1.5,1,.3),0);
  pile.lay(63,0,5,4,1,.6,2.4);
  assert.equal(pile.sample(-63,0,0,.5),0);
});

test('Enkaz · aynı hacimde beton ahşaptan ağırdır, ayak hizasındaki kırıntı zarar vermez',()=>{
  const pile=rubbleField();
  for(const [x,h,density] of [[0,.1,2.4],[4,.7,2.4],[8,.7,.24]])pile.lay(x,0,2,2,h,0,density);
  const sample=x=>pile.sample(x,0,.05,.34);
  assert.equal(sample(0),0);
  assert.ok(sample(4)>sample(8)&&sample(8)>0);
});

test('Enkaz · serbest parça baştan geçer, durunca sadece temas ettiği gövdeye yük bindirir',()=>{
  const pile=rubbleField();
  const actor=x=>({hero:'vega',pos:new Vector3(x,1,0)});
  const a=actor(0),b=actor(2),t=new Vector3(0,1,0);
  const part={K:{big:true},alive:true,hx:.9,hy:.2,hz:.4,area:1.44,mass:1.25,lastY:3,
    body:{translation:()=>t,rotation:()=>new Quaternion()}};
  const hits=[];
  const step=()=>rubblePressure(pile,[a,b],[part],()=>0,.1,(target,damage)=>hits.push({target,damage}));
  step();assert.equal(hits.length,1);assert.equal(hits[0].target,a);assert.ok(hits[0].damage>0);
  step();assert.equal(hits.length,1);assert.ok(a.pressure>0);assert.equal(b.pressure,0);
  part.alive=false;step();assert.equal(a.pressure,0);
});

test('Mahalle · uzaktaki eşya çizilmez, yakında ve doğru katta aynı parça geri döner',()=>{
  const b={cx:0,cz:0,spec:{x0:-8,z0:-8,nx:4,nz:4}},c={revision:0};
  const u={type:'roomI',interior:true},m=new Float32Array(16);
  m[13]=1;
  const visible=(d,y,inside=true)=>{
    roomVisibility(b,c,{x:d+8,y,z:0},d,inside);
    return !skipPart(b,u,m,0);
  };
  assert.equal(visible(50,1),false);
  assert.equal(visible(2,1),true);
  const stamp=c.revision;
  assert.equal(visible(1,1),true);assert.equal(c.revision,stamp);
  assert.equal(visible(1,15),false);
  assert.equal(visible(1,1,false),false);
  assert.equal(visible(1,1),true);
});
