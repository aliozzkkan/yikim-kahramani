import test from 'node:test';
import assert from 'node:assert/strict';
import {wallConnections} from '../lab-wall.js';

function facade(story=1){
  const mount={left:{id:0},right:{id:1},head:{id:2},sill:story?{id:3}:null};
  const items=[];
  for(let r=0;r<3;r++)for(let c=0;c<4;c++){
    if(r===1&&(c===1||c===2))continue;
    items.push({r,c,alive:true});
  }
  const panel={mount,items,story,st:{cols:4,rows:[0,1,2]}};
  const support=Uint8Array.of(1,1,1,1);
  return {mount,items,support,check:()=>wallConnections(panel,support)};
}

test('Üst kat duvarı alt kirişini kaybedince iki yan kolonda asılı kalmaz',()=>{
  const {support,mount,items,check}=facade();
  const intact=check();
  assert.deepEqual(new Set(intact.links),new Set(Object.values(mount)));
  assert.equal(intact.trim,true);
  assert.equal(intact.loose.length,0);
  support[mount.sill.id]=0;
  const hanging=check();
  assert.equal(hanging.links.length,0);
  assert.deepEqual(new Set(hanging.loose),new Set(items));
  assert.equal(hanging.trim,false);
});

test('Duvarın bir tarafındaki bağlantı ayrı bir adayı veya tüm balkonu taşımaz',()=>{
  const {mount,items,check}=facade();
  for(const t of items)t.alive=t.r===0&&t.c<2||t.r===2&&t.c===1;
  const cut=check();
  assert.deepEqual(new Set(cut.links),new Set([mount.left,mount.sill]));
  assert.deepEqual(cut.loose,[items.find(t=>t.r===2&&t.c===1)]);
  assert.equal(cut.trim,false);
  for(const t of items)t.alive=t.r===0&&t.c===3;
  assert.deepEqual(new Set(check().links),new Set([mount.right,mount.sill]));
  assert.equal(check().trim,false);
});

test('Zemindeki vitrin ve iki yandan tutunan lento cam olmadan kalabilir',()=>{
  const {items,support,mount,check}=facade(0);
  for(const t of items)t.alive=t.r!==1;
  assert.equal(check().trim,true);
  assert.equal(check().loose.length,0);
  support[mount.head.id]=0;
  assert.deepEqual(check().loose,items.filter(t=>t.r===2));
  assert.equal(check().trim,false);
});
