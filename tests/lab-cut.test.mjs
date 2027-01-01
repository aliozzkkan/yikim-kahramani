import test from 'node:test';
import assert from 'node:assert/strict';
import {section,skin,incise,occupied} from '../lab-cut.js';
for(const pitch of [.151,.185]){
  test('Koru · kapalı lazer kesisi tek bir çekirdek bırakır · '+pitch,()=>{
    const w=section(3.5,2.71,27,pitch);
    assert.ok(Math.abs(w.cells.reduce((a,c)=>a+c.area,0)-w.remaining)<1e-7);
    let last,discs=[],lost=0;
    for(let i=0;i<=44;i++){
      const x=.88*Math.cos(i*Math.PI/22),y=.88*Math.sin(i*Math.PI/22);
      const {broken,islands}=incise(w,x,y,.15,last);
      lost+=broken.reduce((s,c)=>s+c.area,0);
      if(i===33)assert.ok(occupied(w,0,0));
      discs.push(...islands);
      last={x,y};
    }
    assert.equal(discs.filter(a=>a.length>8).length,1);
    assert.ok(occupied(w,1.42,0)&&!occupied(w,0,0));
    const mesh=skin(w.cells.filter(c=>c.live),.14);
    assert.ok(mesh.index.every(i=>i<mesh.color.length));
    assert.ok(mesh.color.includes(2));
    assert.ok(Math.abs(discs.flat().reduce((s,c)=>s+c.area,0)+w.remaining+lost-3.5*2.71)<.0001);
  });
}

test('Solar · enerji kaybı malzemeyle değişir, ses duvarı pistin içinde',async()=>{
  const {transferEnergy,labAcceleration,sonicSpeed}=await import('../lab-speed.js');
  assert.ok((sonicSpeed**2-60**2)/(2*labAcceleration)<46);
  assert.ok(!transferEnergy(55,'wall').perforates&&transferEnergy(55,'glass').perforates);
  for(const v of [115,272,450]){
    const pane=transferEnergy(v,'glass'),wall=transferEnergy(v,'wall'),frame=transferEnergy(v,'frame');
    assert.ok(pane.exit<v&&wall.exit<pane.exit&&frame.exit<wall.exit);
  }
});
