import test from 'node:test';
import assert from 'node:assert/strict';
import {doppler} from '../soundscape.js';

test('Dronun perdesi yaklaşırken yükselir, uzaklaşırken düşer ve kesintide sıfırlanır',()=>{
  assert.equal(doppler(32,32,.1),1);
  assert.equal(doppler(30,28,.1),343/323);
  assert.equal(doppler(28,30,.1),343/363);
  assert.equal(doppler(80,2,.1),343/283);
  assert.equal(doppler(1,70,.8),1);
  assert.equal(doppler(undefined,8,.1),1);
});
