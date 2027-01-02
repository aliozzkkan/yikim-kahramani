import test from 'node:test';
import assert from 'node:assert/strict';
import {facadeSection,section,markSupports,columnCapacity,incise,connectedGroups,occupied,slabEdges} from '../lab-cut.js';
import {wallConnections} from '../lab-wall.js';
import {massOf} from '../structural.js';

for(const touch of [false,true]){
  const label=touch?'dokunmatik':'masaüstü';
  test('Solar · kolon gücü en dar kesite ve sürekli yük yoluna bağlı · '+label,()=>{
    const column=()=>{
      const w=section(.55,3.2,104,touch?.083:.068);
      markSupports(w,'col');
      assert.ok(columnCapacity(w)>.999);
      return w;
    };
    const w=column(),twin=column();
    incise(w,0,0,.09,{x:-.275,y:0});
    incise(twin,-.22,.14,.09,{x:-.22,y:-.14});
    assert.ok(columnCapacity(w)>.17&&columnCapacity(w)<.55);
    assert.ok(columnCapacity(twin)>columnCapacity(w));
    incise(w,.275,0,.09,{x:0,y:0});
    assert.equal(columnCapacity(w),0);
    assert.equal(connectedGroups(w).length,2);
    assert.ok(w.remaining>.9*.55*3.2);
  });

  test('Solar · pencere açıklığı, modül birleşimi ve bağımsız cephe parçaları · '+label,()=>{
    const st={cols:4,rows:[.24,.56,.20]},items=[];
    for(let r=0;r<3;r++)for(let c=0;c<4;c++){
      if(r!==1||c===0||c===3)items.push({c,r,alive:true});
    }
    const w=facadeSection(3.45,2.75,st,items,78,touch?.185:.151);
    assert.ok(Math.abs(w.remaining-3.45*2.75*(1-.56/2))<1e-6);
    assert.equal(connectedGroups(w).length,1);
    assert.ok(!occupied(w,0,0)&&occupied(w,-1,0));
    assert.equal(connectedGroups(w,items[0]).flat().length,w.patches[0].cells.length);
    // Yatay kesik üst ve alt parçayı aynı özgün hücrenin içinde ayırır.
    incise(w,1.73,.18,.157,{x:-1.73,y:.18});
    w.open=true;w.groups=connectedGroups(w);
    assert.equal(w.groups.length,2);
    const mount={left:{id:0},right:{id:1},head:{id:2},sill:{id:3}};
    const result=wallConnections({cut:w,mount,story:2,st,items},[1,1,1,1]);
    assert.deepEqual(new Set(result.links),new Set([mount.left,mount.right,mount.sill]));
    assert.equal(result.fragments.length,1);
    assert.ok(result.fragments[0].every(c=>c.p[1]>0));
    assert.equal(result.trim,false);
  });

  test('Solar · bir kenarı kesilen döşemenin yükü ve destekleri · '+label,()=>{
    const w=section(3.55,3.55,92,touch?.185:.151);
    markSupports(w,'slab');
    w.original=w.remaining;w.open=true;
    const slab={cut:w,type:'slab',half:{x:1.775,y:.11,z:1.775}};
    assert.equal(slabEdges(w),15);
    incise(w,-1.69,1.78,.163,{x:-1.69,y:-1.78});
    assert.equal(slabEdges(w),14);
    assert.ok(occupied(w,0,0)&&!occupied(w,-1.69,0));
    assert.ok(massOf(slab)<massOf(slab,true));
    assert.ok(Math.abs(massOf(slab)-w.remaining*.22*2.25)<1e-6);
  });
}

test('Koru · Blender kaplamasını ayırırken ortak profiller tam kalır',async()=>{
  const {readFile}=await import('node:fs/promises');
  const {GLTFLoader}=await import('../vendor/GLTFLoader.js');
  const {skins,skinIndices}=await import('../lab-cladding.js');
  const data=await readFile(new URL('../assets/lab.glb',import.meta.url));
  const {scene}=await new GLTFLoader().parseAsync(data.buffer.slice(data.byteOffset,data.byteOffset+data.length),'');
  const boxes={labJambL:3,labJambR:3,labPierL:2,labPierR:2,labSlats:14,labStone:6};
  const signatures={};
  for(const name in skins){
    const g=scene.getObjectByName(name).geometry;
    const parts=skinIndices(name,g);
    assert.equal(Object.values(parts).flat().length,g.index.count);
    for(const [key,index] of Object.entries(parts)){
      if(key===name)continue;
      assert.equal(index.length,36*boxes[key],name+' '+key);
      const signature=index.map(i=>['position','color','normal'].map(k=>{
        const a=g.attributes[k];
        return [a.getX(i),a.getY(i),a.getZ(i)].join();
      }).join('/')).sort();
      signatures[key]??=signature;
      assert.deepEqual(signature,signatures[key],name+' '+key);
    }
  }
});
