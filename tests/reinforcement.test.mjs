import test from 'node:test';
import assert from 'node:assert/strict';
import {cage,expose,advanceSteel,heatBars,dose,beamCapacity} from '../reinforcement.js';
import {section,incise,connectedGroups,markSupports} from '../lab-cut.js';
import {transferEnergy} from '../lab-speed.js';

test('Lazer · yerel enerji, soğuma ve kesme hızının etkisi',()=>{
  const fixed={type:'col'},sweep={type:'col'};
  let a,b;
  for(let i=0;i<30;i++){
    a=dose(fixed,0,0,i/60,1/60,1);
    b=dose(sweep,.05*i,0,i/60,1/60,1);
  }
  assert.ok(a>=1&&b<.5);
  assert.ok(dose(fixed,0,0,6,1/60,1)<.1);
});

test('Donatı · iki ayrı oyukta tek sıcak çubuk incelir, kopar ve soğur',()=>{
  const w=section(.55,3.2,51,.065);w.depth=.55;
  cage(w,'col');
  for(const y of [-.4,.4])expose(w,incise(w,-.072,y,.105).broken,-.072,y);
  const b=w.bars[1];
  assert.equal(b.gaps.length,2);
  let tears=0,red=false;
  for(let i=0;i<42;i++){
    heatBars(w,-.072,.4,1/60,1);
    advanceSteel(w,1/60,.6,bar=>{if(bar===b)tears++;});
    red||=b.gaps[1].temp>.8&&b.gaps[1].neck>0&&!b.gaps[1].broken;
  }
  assert.ok(red&&b.gaps[1].broken&&!b.gaps[0].broken);
  assert.equal(tears,1);
  for(let i=0;i<540;i++)advanceSteel(w,1/60,.6,()=>{});
  assert.ok(b.gaps[1].temp<.02&&b.gaps[1].broken);
});

test('Kiriş · bağlantı kopunca kalan çelik yük altında akarak kırılır',()=>{
  const w=section(4,.45,29,.065);w.depth=.45;
  markSupports(w,'beam');cage(w,'beam');
  assert.ok(beamCapacity(w,connectedGroups(w))>.9);
  const loss=incise(w,0,.225,.09,{x:0,y:-.225});
  expose(w,loss.broken,0,0);
  assert.equal(beamCapacity(w,connectedGroups(w)),0);
  w.failure={at:0,vertical:false};
  let left=advanceSteel(w,1/60,.55,()=>{}).count;
  assert.equal(left,6);
  for(let j=0;j<40;j++)left=advanceSteel(w,1/60,.55,()=>{}).count;
  assert.equal(left,0);
});

test('Solar · hız sabitken hasar temas açısı, kalan kesit ve dalışa bağlı',()=>{
  const head=transferEnergy(205,'frame',2),dive=transferEnergy(205,'frame',2,1,1,true);
  const skim=transferEnergy(205,'frame',2,.3,1,true),cut=transferEnergy(205,'frame',2,1,.45);
  assert.ok(!head.perforates&&dive.perforates&&!skim.perforates&&cut.perforates);
  assert.ok(dive.damage>skim.damage&&cut.exit>dive.exit);
});

test('Donatı · yalnız parçaya gömülü uçlar döner, mobil çizim sınırı ve sıfırlama',async()=>{
  const {tornEnds}=await import('../reinforcement.js');
  const {Scene}=await import('../vendor/three.module.min.js');
  const {steelView}=await import('../steel-view.js');
  const w=section(.55,3.2,51,.065);w.depth=.55;
  cage(w,'col');
  expose(w,incise(w,0,0,.105,{x:0,y:0}).broken,0,0);
  const top=w.cells.filter(c=>c.live&&c.p[1]>0);
  const tips=tornEnds(w,top,0,0);
  assert.ok(tips.length>=11);
  assert.equal(tornEnds(w,[],0,0).length,0);
  const scene=new Scene(),view=steelView(scene,true);
  const part=['steel','plug42',tips,0,0,0,0,0,0,1];
  view.event(part);view.step(.016);
  const mesh=scene.children[0],g=mesh.geometry,root=g.attributes.rootR.array;
  assert.ok(mesh.visible&&g.instanceCount);
  const [x,y]=root;
  view.event(['sectionMove','plug42',12,8,0,0,0,1,0]);view.step(.016);
  assert.ok(Math.abs(root[0]-12+x)<1e-5&&Math.abs(root[1]-8+y)<1e-5);
  const hot=new Float32Array(11*180);
  for(let j=0;j<hot.length;j+=11)hot.set([1,0,0,-.2,.2,.01,.7,0,j===0?2:0,0,0],j);
  view.event(['steel',4,hot,0,0,0,0,0,0,1]);view.step(.016);
  assert.equal(g.instanceCount,224);
  assert.ok(g.instanceCount<=g.attributes.tipHeat.count);
  view.event(['labReset']);view.step(.016);
  assert.ok(!mesh.visible&&!g.instanceCount);
});
