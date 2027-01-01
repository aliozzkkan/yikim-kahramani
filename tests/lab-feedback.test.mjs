import test from 'node:test';
import assert from 'node:assert/strict';
import {Scene} from '../vendor/three.module.min.js';
import {labAcoustics} from '../lab-acoustics.js';
import {detailBudget} from '../lab-dust.js';
import {labClouds} from '../lab-view.js';
import {section,skin} from '../lab-cut.js';

test('Aynı karedeki kesitlerden yalnız sonuncusu görünür, yenileme artıkları siler',()=>{
  const scene=new Scene(),clouds=labClouds(scene,true);
  const cut=section(2,2,17,.22);
  const show=cells=>clouds.event(['section',2,skin(cells,.14),[.5,.5,.7],4,2,0,0,0,0,1]);
  show(cut.cells);show(cut.cells.slice(7));
  clouds.step(.016);
  const planes=()=>scene.children.filter(o=>o.material?.vertexColors&&o.material.isMeshStandardMaterial);
  assert.equal(planes().length,1);
  const g=planes()[0].geometry;
  assert.equal(g.attributes.position.count,skin(cut.cells.slice(7),.14).color.length);
  assert.equal(g.attributes.uv.count,g.attributes.position.count);
  assert.ok(g.attributes.uv.getX(0)>2);
  let retired=0;
  g.addEventListener('dispose',()=>retired++);
  show(cut.cells);clouds.event(['labReset']);clouds.step(.016);
  assert.equal(retired,1);assert.equal(planes().length,0);
});

test('Moloz ayrıntısı tek karede değişmez, yük düşerse yavaşça geri gelir',()=>{
  const b=detailBudget(true);
  for(let i=0;i<12;i++)b.observe(i?28:127);
  assert.equal(b.value,1);
  for(let i=0;i<48;i++)b.observe(47);
  assert.equal(b.value,.46);
  for(let i=0;i<36;i++)b.observe(16);
  assert.equal(b.value,.46);
  for(let i=0;i<260;i++)b.observe(16);
  assert.equal(b.value,1);
});

test('Donatı, metal, darbe ve ses duvarı sesleri sonlu, gecikmeli ve duvar arkasında filtreli',()=>{
  const clips=[],cuts=[],starts=[];
  const param=()=>({setValueAtTime(){},cancelScheduledValues(){},linearRampToValueAtTime(){}});
  const node=()=>({connect(){},disconnect(){},gain:param(),Q:param(),pan:param(),delayTime:param()});
  const ctx={
    sampleRate:48000,currentTime:0,state:'running',createGain:node,createDelay:node,createStereoPanner:node,
    createBuffer(_,n){const data=new Float32Array(n);clips.push(data);return {getChannelData:()=>data};},
    createBiquadFilter(){return {...node(),frequency:{...param(),setValueAtTime:v=>cuts.push(v)}};},
    createBufferSource(){return {...node(),playbackRate:param(),start:t=>starts.push(t),stop(){}};}
  };
  const sound=labAcoustics(ctx,node());
  for(const [i,type] of ['tear','mach','impactDust','metal'].entries()){
    ctx.currentTime=i;
    sound.hit(type,{x:0,y:0,z:-17.15},1,i?3:0);
    sound.clear();
    assert.ok(Math.abs(starts[i]-i-.05)<1e-6);
    assert.ok(i?cuts[i]===1460:cuts[i]>6000);
    assert.ok(clips[i].every(v=>Number.isFinite(v)&&Math.abs(v)<=1));
    assert.ok(clips[i].some(v=>Math.abs(v)>.7));
  }
});
