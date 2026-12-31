import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3,Quaternion} from '../vendor/three.module.min.js';
import {rubbleField,rubblePressure} from '../burial.js';
import {roomVisibility,skipPart} from '../district-view.js';
import {neighborhood} from '../neighborhood.js';
import {istiklal} from '../istiklal.js';

for(const [name,map] of [['Kül Meydanı',neighborhood],['İstiklal ve Taksim',istiklal]]){
  test(name+' · her binanın merkezinde ve dört köşesinde enkaz birikir',()=>{
    const pile=rubbleField(),{buildings}=map();
    for(const {x0,z0,nx,nz,name} of buildings){
      const x1=x0+4*nx,z1=z0+4*nz;
      for(const [x,z] of [[x0+2*nx,z0+2*nz],[x0+1,z0+1],[x0+1,z1-1],[x1-1,z0+1],[x1-1,z1-1]]){
        const id=name+' ('+x+', '+z+')';
        assert.equal(pile.lay(x,z,1.5,1.5,.5,.23,2.4),0,id);
        assert.equal(pile.support(x,z),.5,id);
        assert.ok(pile.sample(x,z,0,.33)>0,id);
        assert.equal(pile.sample(x,z,.5,.33),0,id);
      }
    }
  });
}

test('Enkaz · uzak karolar yalnız isabette ayrılır, koordinatlar birbirine sarılmaz',()=>{
  const pile=rubbleField();
  for(let i=-1024;i<1024;i++){
    assert.equal(pile.support(i,-i),0);
    assert.equal(pile.sample(-i,i,0,.3),0);
  }
  assert.equal(pile.tileCount,0);
  for(const [i,x] of [-132,-68,68,132].entries()){
    const z=-956;
    assert.equal(pile.support(x,z),0);
    assert.equal(pile.lay(x,z,2,2,.75,0,2.4),0);
    assert.equal(pile.tileCount,i+1);
    assert.equal(pile.support(x,z),.75);
    for(const [u,v] of [[x,68],[x+128,z],[x,z+128],[-x,-z]]){
      assert.equal(pile.sample(u,v,0,.3),0);
      assert.equal(pile.support(u,v),0);
    }
  }
  assert.equal(pile.tileCount,4);
});

test('Enkaz · dört karonun birleşiminde yükseklik iki eksende kesintisiz değişir',()=>{
  const pile=rubbleField(),x=-8,z=-960;
  for(const [dx,dz,h] of [[-.25,-.25,.25],[.25,-.25,.5],[-.25,.25,.75],[.25,.25,1]]){
    pile.lay(x+dx,z+dz,.5,.5,h,0,2.4);
  }
  assert.equal(pile.tileCount,4);
  assert.equal(pile.support(x,z),.625);
  assert.equal(pile.support(x+.125,z+.125),.8125);
  assert.ok(Math.abs(pile.support(x-.001,z)-pile.support(x+.001,z))<.002);
  assert.equal(pile.support(x-.75,z),0);
  assert.equal(pile.lay(x,z,1,1,3,0,2.4),.625);
  const first=pile.sample(x,z,0,.3);
  pile.lay(x,z,1,1,1,0,2.4);
  assert.equal(pile.support(x,z),2.45);
  assert.ok(pile.sample(x,z,0,.3)>first);
  assert.equal(pile.tileCount,4);
});

test('Enkaz · uzaktaki yığının üstünde duran kahraman ile altında kalan ayrılır',()=>{
  const pile=rubbleField(),x=32,z=-960,terrainH=()=>1.25;
  pile.lay(x,z,3,3,.75,.4,2.4);
  const actor=y=>({hero:'solar',pos:new Vector3(x,terrainH()+1+y,z)});
  const above=actor(pile.support(x,z)),below=actor(0);
  rubblePressure(pile,[above,below],[],terrainH,.1,()=>{});
  assert.equal(above.pressure,0);
  assert.ok(below.pressure>0);
});

test('Enkaz · hücreler arasına inen ince kirişin uçları da yük taşır',()=>{
  const pile=rubbleField();
  pile.lay(0,-960,4,.25,.75,0,2.4);
  for(const x of [-1.75,1.75])assert.ok(pile.sample(x,-960,0,.1)>0);
  assert.equal(pile.sample(2.5,-960,0,.1),0);
});

test('Enkaz · sıfırlama önceki oturumun son erişilen karosunu da siler',()=>{
  const pile=rubbleField(),drop=()=>pile.lay(36,-956,2,2,.75,0,2.4);
  drop();
  assert.equal(pile.support(36,-956),.75);
  pile.clear();
  assert.equal(pile.tileCount,0);
  assert.equal(drop(),0);
  assert.equal(pile.tileCount,1);
  assert.equal(pile.support(36,-956),.75);
  pile.clear();
  assert.equal(pile.sample(36,-956,0,.3),0);
  assert.equal(pile.support(36,-956),0);
});

test('Enkaz · dönmüş kirişin dar yüzü ve yığının yüksekliği',()=>{
  const pile=rubbleField();
  const lay=()=>pile.lay(0,0,4,.8,.5,Math.PI/2,2.4);
  assert.equal(lay(),0);
  const first=pile.sample(0,1.5,0,.3);
  assert.ok(first>0);
  assert.equal(pile.sample(1.5,0,0,.3),0);
  assert.equal(lay(),.5);
  assert.ok(pile.sample(0,1.5,0,.3)>first);
  assert.equal(pile.sample(0,1.5,1,.3),0);
  pile.lay(63,0,5,4,1,.6,2.4);
  assert.equal(pile.sample(-63,0,0,.5),0);
});

test('Enkaz · aynı hacimde beton ahşaptan ağırdır, ayak hizasındaki kırıntı zarar vermez',()=>{
  const pile=rubbleField();
  for(const [x,h,density] of [[0,.1,2.4],[4,.7,2.4],[8,.7,.24]])pile.lay(x,0,2,2,h,0,density);
  const sample=x=>pile.sample(x,0,.05,.34);
  assert.equal(sample(0),0);
  assert.ok(sample(4)>sample(8)&&sample(8)>0);
});

test('Enkaz · serbest parça baştan geçer, durunca sadece temas ettiği gövdeye yük bindirir',()=>{
  const pile=rubbleField();
  const actor=x=>({hero:'vega',pos:new Vector3(x,1,0)});
  const a=actor(0),b=actor(2),t=new Vector3(0,1,0);
  const part={K:{big:true},alive:true,hx:.9,hy:.2,hz:.4,area:1.44,mass:1.25,lastY:3,
    body:{translation:()=>t,rotation:()=>new Quaternion()}};
  const hits=[];
  const step=()=>rubblePressure(pile,[a,b],[part],()=>0,.1,(target,damage)=>hits.push({target,damage}));
  step();assert.equal(hits.length,1);assert.equal(hits[0].target,a);assert.ok(hits[0].damage>0);
  step();assert.equal(hits.length,1);assert.ok(a.pressure>0);assert.equal(b.pressure,0);
  part.alive=false;step();assert.equal(a.pressure,0);
});

test('Mahalle · uzaktaki eşya çizilmez, yakında ve doğru katta aynı parça geri döner',()=>{
  const b={cx:0,cz:0,spec:{x0:-8,z0:-8,nx:4,nz:4}},c={revision:0};
  const u={type:'roomI',interior:true},m=new Float32Array(16);
  m[13]=1;
  const visible=(d,y,inside=true)=>{
    roomVisibility(b,c,{x:d+8,y,z:0},d,inside);
    return !skipPart(b,u,m,0);
  };
  assert.equal(visible(50,1),false);
  assert.equal(visible(2,1),true);
  const stamp=c.revision;
  assert.equal(visible(1,1),true);assert.equal(c.revision,stamp);
  assert.equal(visible(1,15),false);
  assert.equal(visible(1,1,false),false);
  assert.equal(visible(1,1),true);
});

test('İniş düzlemini okumak enkaza önceden yük eklemez',()=>{
  const pile=rubbleField();
  assert.equal(pile.baseAt(0,0,1,1,0),0);
  assert.equal(pile.tileCount,0);
  pile.lay(0,0,2,2,.65,0,2.4);
  for(const [w,d,yaw] of [[4,.45,.7],[.04,3,0],[3.55,3.55,.3]]){
    const pressure=pile.sample(0,0,0,.33),base=pile.baseAt(0,0,w,d,yaw);
    assert.ok(base>0);
    assert.equal(pile.sample(0,0,0,.33),pressure);
    assert.equal(pile.lay(0,0,w,d,.45,yaw,2.4),base);
  }
});
