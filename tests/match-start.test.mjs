import test from 'node:test';
import assert from 'node:assert/strict';
import {matchStart,openingQuality} from '../match-start.js';
import {frameBudget} from '../frame-budget.js';

test('Başlangıç ölçümü derlemeyi ve tek karelik takılmayı ayırır',()=>{
  const clock=matchStart();
  for(const ms of [0,3000,16,500])assert.equal(clock.sample(ms),undefined);
  assert.equal(clock.sample(17),17);
  assert.equal(clock.slow,false);
  assert.equal(clock.number,null);
  assert.ok(clock.active);
  assert.equal(openingQuality(17,1,false),undefined);
});

test('Ağır yükte otomatik kalite ilk çatışmadan önce azalır ve sonra toparlanır',()=>{
  const clock=matchStart(),budget=frameBudget();
  let cost;
  for(const ms of [0,1100,121,130,125])cost=clock.sample(ms);
  assert.equal(cost,125);
  assert.equal(clock.slow,true);
  assert.deepEqual(openingQuality(cost,1,false),{tier:3,scale:1});
  assert.deepEqual(openingQuality(52,1,false),{tier:2,scale:1});
  const {scale}=openingQuality(cost,3,true);
  budget.reset(scale);
  let result;
  for(let i=0;i<300&&!result;i++)result=budget.observe(16,3,1,true);
  assert.ok(result.scale>scale && result.scale<=1);
});

test('Geri sayım 3, 2, 1 ve başla sırasını korur, duraklama süresini saymaz',()=>{
  const clock=matchStart();
  clock.advance(8000);
  assert.equal(clock.number,null);
  clock.begin();
  for(const number of [3,2,1]){
    for(let i=0;i<99;i++)clock.advance(10);
    assert.equal(clock.number,number);
    assert.ok(clock.active);
    clock.advance(0);
    assert.equal(clock.number,number);
    clock.advance(10);
  }
  assert.equal(clock.number,0);
  assert.equal(clock.active,false);
  clock.advance(100);
  assert.equal(clock.number,0);
});

test('Görüntü takılması geri sayımda rakam atlatmaz',()=>{
  const clock=matchStart();
  clock.begin();
  clock.advance(5000);
  assert.equal(clock.number,3);
  for(let i=0;i<4;i++)clock.advance(200);
  assert.equal(clock.number,2);
});

test('Maç içinde tek bir donma kaliteyi değiştirmez, ardışık ağır kareler düşürür',()=>{
  const budget=frameBudget();
  for(const ms of [600,16,16,16,700,16,16,16])assert.equal(budget.observe(ms,1,0,false),undefined);
  for(const ms of [415,460])assert.equal(budget.observe(ms,1,0,false),undefined);
  assert.deepEqual(budget.observe(435,1,0,false),{tier:2,scale:1});
});
