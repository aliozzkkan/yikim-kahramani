import test from 'node:test';
import assert from 'node:assert/strict';
import {stickVector} from '../touch-controls.js';

test('Mobil joystick · küçük dokunuşlar, ara hız ve tam sapma',()=>{
  assert.deepEqual(stickVector(0,0,50),{x:0,y:0});
  assert.deepEqual(stickVector(3,-4,50),{x:0,y:0});
  assert.ok(Math.abs(stickVector(0,-28,50).y-.5)<1e-6);
  assert.equal(stickVector(-500,0,50).x,-1);
  assert.equal(stickVector(0,100,50).y,-1);
});

test('Mobil joystick · farklı boyutlarda yön ve hız aynı kalır',()=>{
  for(const radius of [35,54,72])for(let deg=0;deg<360;deg+=5){
    const angle=deg*Math.PI/180;
    for(const k of [.25,.56,1,2]){
      const {x,y}=stickVector(radius*k*Math.cos(angle),-radius*k*Math.sin(angle),radius);
      const speed=Math.hypot(x,y);
      assert.ok(Math.abs(speed-Math.min(1,(k-.12)/.88))<1e-6);
      assert.ok(Math.abs(x/speed-Math.cos(angle))<1e-6);
      assert.ok(Math.abs(y/speed-Math.sin(angle))<1e-6);
    }
  }
});
