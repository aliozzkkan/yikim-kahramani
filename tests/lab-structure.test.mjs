import test from 'node:test';
import assert from 'node:assert/strict';
import {Quaternion,Vector3} from '../vendor/three.module.min.js';
import {laboratory,labSnapshot} from '../lab.js';
import {bearingRisk,labLoadPaths,massOf,fractureStages,releaseMotion,floorProperties,islands} from '../structural.js';

const v=(...a)=>new Vector3(...a);
const hp={col:220,beam:160,slab:110};
function link(a,b){
  if(a&&b){a.nbrs.push(b);b.nbrs.push(a);}
}
// Deney yapısındaki her kenarın iki ucu, üst ve alt kolonları ile
// bağlanır. Komşu katı doğrudan bağlayan hayalî döşemeler kullanılmaz.
function building(){
  const spec=laboratory().buildings[0];
  const B={spec,elems:[],cx:0,cz:0};
  const {x0,z0,nx,nz,ny}=spec;
  const member=(type,story,pos,half)=>{
    const e={id:B.elems.length,B,type,story,pos,half,hp:hp[type],state:'static',nbrs:[],quat:new Quaternion()};
    B.elems.push(e);
    return e;
  };
  const cols=new Map(),key=(i,j,k)=>i*100+j*10+k;
  const col=(i,j,k)=>cols.get(key(i,j,k));
  for(let j=0;j<ny;j++)for(let i=0;i<=nx;i++)for(let k=0;k<=nz;k++){
    const e=member('col',j,v(x0+4*i,1.375+j*3.2,z0+4*k),v(.275,1.375,.275));
    cols.set(key(i,j,k),e);link(e,col(i,j-1,k));
  }
  const bx=new Map(),bz=new Map();
  for(let j=0;j<ny;j++)for(let i=0;i<=nx;i++)for(let k=0;k<=nz;k++){
    for(const axis of [0,1]){
      const u=i+1-axis,w=k+axis;
      if(u>nx||w>nz)continue;
      const e=member('beam',j,v(x0+2*(i+u),2.975+3.2*j,z0+2*(k+w)),v(1.725,.225,.225));
      if(axis)e.quat.setFromAxisAngle(v(0,1,0),Math.PI/2);
      for(const y of [j,j+1]){link(e,col(i,y,k));link(e,col(u,y,w));}
      (axis?bz:bx).set(key(i,j,k),e);
      if(axis?(i===0||i===nx):(k===0||k===nz)){
        const wall=member('panel',j,e.pos.clone().setY(1.375+3.2*j),v(1.72,1.375,.125));
        wall.items=[{size:v(3.45,2.03,.25),m:'stucco',alive:true}];
        link(wall,e);link(wall,col(i,j,k));link(wall,col(u,j,w));
        if(j)link(wall,(axis?bz:bx).get(key(i,j-1,k)));
      }
    }
  }
  for(let j=0;j<ny;j++)for(let i=0;i<nx;i++)for(let k=0;k<nz;k++){
    const e=member('slab',j,v(x0+4*i+2,3.09+3.2*j,z0+4*k+2),v(1.775,.11,1.775));
    for(const beam of [bx.get(key(i,j,k)),bx.get(key(i,j,k+1)),bz.get(key(i,j,k)),bz.get(key(i+1,j,k))])link(e,beam);
    if(j&&i===0&&k===0){
      const f=member('panel',j+1,e.pos.clone().add(v(0,.64,0)),v(.7,.52,.3));
      f.items=[{size:v(1.4,1.04,.6),m:'roomI',alive:true}];
      f.fixture=e;link(e,f);
    }
  }
  return {B,col,bx:(i,j,k)=>bx.get(key(i,j,k)),bz:(i,j,k)=>bz.get(key(i,j,k))};
}

function equilibrium(B,s){
  let total=0;
  for(const e of B.elems)if(s.support[e.id])total+=massOf(e);
  assert.ok(Math.abs(s.carriedMass-total)<1e-7);
  assert.ok(Math.abs(s.groundMass-total)<1e-7);
  assert.ok(s.loads.every(Number.isFinite)&&s.deflection.every(Number.isFinite));
}

test('Sağlam yapıda yük korunur, kendi ağırlığı göçme başlatmaz',()=>{
  const {B,col}=building();
  const a=labLoadPaths(B,hp);
  equilibrium(B,a);
  assert.deepEqual(a.unsupported,[]);
  assert.equal(a.risk,null);
  assert.ok(a.peak<.7);
  assert.ok(a.loads[col(2,0,2).id]>4*a.loads[col(2,B.spec.ny-1,2).id]);
  assert.ok(a.support.every(x=>x>0));
  assert.deepEqual(labLoadPaths(B,hp).loads,a.loads);
});

test('Tek köşe kaybında komşu kiriş yük alır, karşı köşe yerinde kalır',()=>{
  const {B,col,bx,bz}=building();
  const a=labLoadPaths(B,hp),near=bz(5,0,3),far=bz(0,0,0),upper=col(5,1,4);
  col(5,0,4).state='gone';
  const b=B.labLoad=labLoadPaths(B,hp);
  equilibrium(B,b);
  assert.equal(b.support[upper.id],2);
  assert.equal(b.unsupported.length,0);
  assert.ok(b.loads[near.id]>2*a.loads[near.id]);
  assert.ok(Math.abs(b.loads[far.id]-a.loads[far.id])<.001);
  assert.ok(b.deflection[near.id]>a.deflection[near.id]*2);
  assert.equal(b.risk.e.type,'beam');
  assert.equal(bearingRisk(B,b.support,hp.col),b.risk);
  for(let j=0;j<B.spec.ny;j++)bx(4,j,4).state=bz(5,j,3).state='gone';
  const c=labLoadPaths(B,hp);
  equilibrium(B,c);
  assert.ok(c.unsupported.includes(upper));
  assert.equal(c.support[col(4,1,4).id],1);
});

test('Döşeme kenarlarının konumu burulmayı belirler, mobilya kendi döşemesiyle düşer',()=>{
  const {B}=building();
  const furniture=B.elems.find(e=>e.fixture),slab=furniture.fixture;
  const [x1,x2,z1,z2]=slab.nbrs.filter(e=>e.type==='beam');
  x1.state=x2.state='gone';
  const across=labLoadPaths(B,hp);
  x2.state='static';z1.state='gone';
  const adjacent=labLoadPaths(B,hp);
  assert.ok(adjacent.ratios[slab.id]>across.ratios[slab.id]*1.2);
  assert.equal(adjacent.support[furniture.id],2);
  x2.state=z2.state='gone';
  const none=labLoadPaths(B,hp);
  equilibrium(B,none);
  assert.ok(none.unsupported.includes(slab)&&none.unsupported.includes(furniture));
  slab.scheduled=true;
  assert.ok(!labLoadPaths(B,hp).unsupported.includes(slab));
});

test('Kesit zayıflaması ve darbe yönü yerel aşırı yükü ve kırılma süresini değiştirir',()=>{
  const {B,col,bz}=building(),corner=col(5,0,4),near=bz(5,0,3);
  for(const e of [corner,near]){
    e.hp=.15*hp[e.type];
    assert.equal(labLoadPaths(B,hp).risk.e,e);
    e.hp=hp[e.type];
    assert.equal(labLoadPaths(B,hp).risk,null);
  }
  corner.state='gone';
  const plain=labLoadPaths(B,hp);
  const strike=z=>labLoadPaths(B,hp,{p:corner.pos,v:v(0,0,z)});
  const inward=strike(-68),outward=strike(68);
  assert.ok(inward.ratios[near.id]>outward.ratios[near.id]);
  assert.ok(inward.risk.delay<plain.risk.delay);
  assert.ok(inward.risk.followers.length>0&&inward.risk.followers.length<=3);
  for(const e of inward.risk.followers)assert.ok(inward.ratios[e.id]>1&&e.type!=='col');
});

test('Ön sıra yıkımı aşama aşama yayılır ve arka aksları tahrip etmeden durur',()=>{
  const {B,col}=building();
  for(let i=0;i<=5;i++)col(i,0,4).state='gone';
  const fallen=[];
  let steps=0;
  for(;steps<100;steps++){
    const s=labLoadPaths(B,hp);
    equilibrium(B,s);
    if(!steps)assert.equal(s.unsupported.length,0);
    for(const e of s.unsupported){e.scheduled=true;fallen.push(e);}
    if(!s.risk)break;
    for(const e of [s.risk.e,...s.risk.followers])e.state='gone';
  }
  assert.ok(steps>2&&steps<100);
  assert.ok(fallen.length>20&&fallen.every(e=>e.pos.z>=4));
  assert.ok(B.elems.filter(e=>e.pos.z<=0).every(e=>e.state==='static'&&!e.scheduled));
});

test('Toplu göçme kütleyi eksiksiz korur, yönlü ve tekrar üretilebilir bağlantılı parçalar verir',()=>{
  const {B}=building();
  for(const e of B.elems)if(e.type==='col'&&!e.story)e.state='gone';
  const s=B.labLoad=labLoadPaths(B,hp);
  assert.equal(s.groundMass,0);
  assert.equal(s.unsupported.length,B.elems.filter(e=>e.state==='static').length);
  const origin=v(0,1,0);
  const stages=(x,list=s.unsupported)=>fractureStages(list,origin,B,{p:origin,v:v(x,0,0)});
  const left=stages(-60),right=stages(60);
  assert.ok(left.length>10&&left[0].p.x<0&&right[0].p.x>0);
  const order=groups=>groups.map(g=>[g.delay,...g.list.map(e=>e.id)]);
  assert.deepEqual(order(left),order(stages(-60,[...s.unsupported].reverse())));
  const ids=left.flatMap(g=>g.list.map(e=>e.id));
  assert.equal(ids.length,s.unsupported.length);
  assert.equal(new Set(ids).size,ids.length);
  let last=0;
  for(const g of left){
    assert.equal(islands(g.list).length,1);
    assert.ok(Math.abs(g.mass-floorProperties(g.list).mass)<1e-7);
    assert.ok(g.delay>last&&g.sag>0&&Number.isFinite(g.pivot.length()));
    last=g.delay;
  }
});

test('Merkezin üzerindeki ters darbeler zıt tork verir, düşüş hızı sonlu kalır',()=>{
  const {B}=building();
  const list=B.elems.filter(e=>e.type==='slab'&&!e.story),props=floorProperties(list);
  const p=props.center.clone().add(v(0,2,0));
  const impact=x=>releaseMotion(list,props.center,props,{p,v:v(x,0,0)});
  const left=impact(-60),right=impact(60);
  assert.ok(left.v.x<0&&right.v.x>0&&left.v.y<0);
  assert.ok(left.angular.z>0&&right.angular.z<0);
  assert.equal(left.mass,props.mass);
  assert.ok(impact(1e4).angular.length()<=1.720001);
});

test('Yük görünümü, ayrılan elemanları siler ve kopmak üzere olanları işaretler',()=>{
  const {B,col}=building();
  B.labLoad=labLoadPaths(B,hp);
  const before=labSnapshot(B);
  assert.equal(before.length,(180+294+120)*5);
  assert.ok(before.every(Number.isFinite));
  col(0,0,0).state='gone';
  col(0,0,1).scheduled=true;
  const after=labSnapshot(B);
  assert.equal(after.length,before.length-5);
  assert.equal(after[4],2);
});

test('Altı kat boyunca yanal bağlantısını kaybeden kolon devrilme eşiğini aşar',()=>{
  const {B,col}=building();
  for(let j=0;j<B.spec.ny;j++){
    for(const n of col(3,j,2).nbrs)if(n.type==='beam')n.state='gone';
  }
  const a=labLoadPaths(B,hp);
  equilibrium(B,a);
  assert.ok(a.ratios[col(3,0,2).id]>1);
  assert.ok(a.ratios[col(0,0,0).id]<1);
});

test('Balkonun yük kolu arttığında burulma artar, toplam ağırlık değişmez',()=>{
  const {B,bx}=building(),beam=bx(1,0,4);
  const deck={id:B.elems.length,story:0,type:'panel',state:'static',deck:true,fixture:beam,
    nbrs:[beam],pos:beam.pos.clone().add(v(0,0,.89)),items:[{mass:2.67,alive:true}]};
  B.elems.push(deck);beam.nbrs.push(deck);
  const a=labLoadPaths(B,hp);
  equilibrium(B,a);
  deck.pos.z+=1;
  const b=labLoadPaths(B,hp);
  equilibrium(B,b);
  assert.equal(b.groundMass,a.groundMass);
  assert.ok(b.ratios[beam.id]>a.ratios[beam.id]);
  beam.state='gone';
  assert.ok(labLoadPaths(B,hp).unsupported.includes(deck));
});

test('Isınan kolon yükü yakına aktarır, soğuyunca eski rijitliğini kazanır',()=>{
  const {B,col}=building(),e=col(2,0,2);
  const cold=labLoadPaths(B,hp);
  e.softening=.27;
  const hot=labLoadPaths(B,hp);
  equilibrium(B,hot);
  assert.ok(hot.deflection[e.id]>cold.deflection[e.id]);
  assert.ok(hot.loads[col(2,0,1).id]>cold.loads[col(2,0,1).id]);
  e.softening=0;
  assert.deepEqual(labLoadPaths(B,hp).loads,cold.loads);
});

test('Kesitte donatı yalnız çekmede yük alır, plastik uzamadan sonra kopar',async()=>{
  const {tieResponse}=await import('../lab-structure.js');
  const t={bars:2,slip:0,age:0};
  assert.equal(tieResponse(t,.03,2,15,.016),0);
  assert.ok(tieResponse(t,.18,2,15,.016)>0);
  let j=0;
  for(let i=0;i<40&&j>=0;i++)j=tieResponse(t,.32,1,15,.016);
  assert.ok(t.slip>.1&&j<0);
});
