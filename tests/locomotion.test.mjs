import test from 'node:test';
import assert from 'node:assert/strict';
import {HEROES,heroById,playableHeroes,playableHero,isPlayable} from '../roster.js';
import {legs} from '../locomotion.js';

function path(id,dt,control){
  const spec=heroById(id);
  const a={spec,hero:id,vel:{y:0},jet:1,jumps:0,grace:0};
  let y=0,peak=0,launches=0,fall=0;
  for(let frame=0;frame*dt<12;frame++){
    const t=frame*dt,up=control(t);
    if(legs(a,dt,y===0,up,false))launches++;
    y=Math.max(0,y+a.vel.y*dt);
    peak=Math.max(y,peak);fall=Math.min(fall,a.vel.y);
    if(!y&&launches)return {peak,t,fall,launches,a};
  }
  assert.fail('Yere dönüş eksik');
}
test('Pasif karakter listede çıkmaz, diğer kahramanların ağ sırası korunur',()=>{
  assert.deepEqual(HEROES.map(h=>h.id),['solar','titan','vega','volta','vortex','pulse','esik','hukum']);
  assert.deepEqual(playableHeroes.map(h=>h.id),['solar','titan','vega','volta','pulse','esik','hukum']);
  for(const h of playableHeroes)assert.equal(playableHero(h.id),h);
  assert.equal(isPlayable('vortex'),false);
  assert.equal(playableHero('vortex').id,'solar');
});
test('Sadece Solar lazer, Solar ve Volta sınırsız uçuş kullanır',()=>{
  assert.deepEqual(HEROES.filter(h=>h.beam>0).map(h=>h.id),['solar']);
  assert.deepEqual(HEROES.filter(h=>!h.jump).map(h=>h.id),['solar','volta']);
  for(const k of ['move','dash','power','passive'])assert.equal(new Set(HEROES.map(h=>h[k])).size,8);
  assert.equal(new Set(HEROES.map(h=>h.weapon.name)).size,8);
});
for(const h of HEROES.filter(h=>h.jump))test(h.name+' · sıçrama, yere dönüş ve ikinci basış',()=>{
  const jump=path(h.id,1/60,()=>true),release=path(h.id,1/60,t=>t<.1);
  assert.equal(jump.launches,1);
  assert.ok(jump.peak>release.peak);
  assert.ok(Math.abs(path(h.id,1/30,()=>true).peak-jump.peak)<2.1);
  if(h.id==='esik')assert.ok(jump.fall>=-5.501);
  if(h.id==='pulse')assert.equal(jump.a.jet,0);
  assert.equal(path(h.id,1/60,t=>t<.28||t>.38).launches,h.jumps);
});

test('28 eşleşmenin ortalaması sabit mesafe modelinde %45–55 aralığında',async()=>{
  const {compare}=await import('../tools/denge.mjs');
  const {pairs,stats}=compare();
  assert.equal(pairs.length,28);
  for(const a of stats)assert.ok(a.rate>=45&&a.rate<=55,JSON.stringify(a));
});
