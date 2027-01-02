// Hacim m³, kütle ton. Kaplamalarda boşluklu duvarın etkin yoğunluğu kullanılır.
import {Vector3, Matrix4} from './vendor/three.module.min.js';
import {loadPaths,labStages,labRelease} from './lab-structure.js?v=189';

const density={roomI:.24,col:2.4,beam:2.4,slab:2.25,metal:.54,brick:1.75,stucco:1.38,glass:2.5};
function wallMass(size,kind){
  return size.x*size.y*size.z*(density[kind]||1.4);
}
export function massOf(e,original=false){
  const h=e.half;
  // Laboratuvarda kirişin kolona giren iki ucu birleşim kütlesine zaten dahil.
  if(e.type!=='panel')return (original||!e.cut?.open?1:e.cut.remaining/e.cut.original)*4*(e.clearSpan??2*h.x)*h.y*h.z*density[e.type];
  let mass=0;
  for(const part of e.items)if(original||part.alive)mass+=(part.mass??wallMass(part.size,part.m))*(original?1:(part.remaining??1));
  if(e.glass&&(original||e.glass.alive))mass+=wallMass(e.glass.size,'glass');
  return mass;
}

const rotation=new Matrix4();
export function outerHalf(e,out){
  const r=rotation.makeRotationFromQuaternion(e.quat).elements,h=e.half;
  return out.set(
    Math.abs(r[0])*h.x+Math.abs(r[4])*h.y+Math.abs(r[8])*h.z,
    Math.abs(r[1])*h.x+Math.abs(r[5])*h.y+Math.abs(r[9])*h.z,
    Math.abs(r[2])*h.x+Math.abs(r[6])*h.y+Math.abs(r[10])*h.z);
}

// Katın ataletini elemanların dağılımından hesapla (paralel eksen).
const extent=new Vector3();
export function floorProperties(list){
  const center=new Vector3(),inertia=new Vector3();
  let mass=0;
  for(const e of list){
    const m=Math.max(.005,massOf(e));
    center.addScaledVector(e.pos,m);
    mass+=m;
  }
  center.divideScalar(mass);
  for(const e of list){
    const m=Math.max(.005,massOf(e)),p=e.pos,h=outerHalf(e,extent);
    const x=(p.x-center.x)**2+h.x*h.x/3;
    const y=(p.y-center.y)**2+h.y*h.y/3;
    const z=(p.z-center.z)**2+h.z*h.z/3;
    inertia.x+=m*(y+z);
    inertia.y+=m*(x+z);
    inertia.z+=m*(x+y);
  }
  return {mass,center,inertia};
}

export function pointVelocity(point,center,velocity,omega){
  const x=point.x-center.x,y=point.y-center.y,z=point.z-center.z;
  return new Vector3(velocity.x+omega.y*z-omega.z*y,velocity.y+omega.z*x-omega.x*z,velocity.z+omega.x*y-omega.y*x);
}

// Yük üstten aşağı aktarılır. Kayıp ve zayıflayan kolonların yükü
// kalanlara dağılır. Eğilme payı yük merkezi yönündeki kolonlara biner.
// Buradaki eşik ve süreler oyun için ayarlanmıştır.
export function labLoadPaths(B,hp={col:220,beam:160,slab:110},shock=null){
  return loadPaths(B,massOf,hp,shock);
}
export function bearingRisk(B,support,fullHealth,reserve=2.08){
  if(B.spec.lab){
    const state=B.labLoad&&B.labLoad.support===support?B.labLoad:labLoadPaths(B,{col:fullHealth??220,beam:160,slab:110});
    return state.risk;
  }
  if(B.spec.bridge||B.spec.round)return null;
  let load=0,design=0,mx=0,mz=0,worst=null;
  for(let level=B.byStory.length-1;level>=0;level--){
    const floor=B.byStory[level];
    let count=0,capacity=0,cx=0,cz=0;
    for(const e of floor){
      design+=massOf(e,true);
      if(e.type==='col')count++;
      if(e.state!=='static')continue;
      const m=massOf(e);
      load+=m;mx+=m*e.pos.x;mz+=m*e.pos.z;
      if(e.type!=='col')continue;
      const k=strength(e,support,fullHealth);
      capacity+=k;cx+=k*e.pos.x;cz+=k*e.pos.z;
    }
    if(!capacity||!load||capacity>=count-.001)continue;
    cx/=capacity;cz/=capacity;
    const dx=mx/load-cx,dz=mz/load-cz;
    let spread=0;
    for(const e of floor)if(e.state==='static'&&e.type==='col'){
      spread+=strength(e,support,fullHealth)*((e.pos.x-cx)**2+(e.pos.z-cz)**2);
    }
    const span=Math.max(4,spread/capacity);
    const pressure=(load/design)*(count/capacity);
    for(const e of floor)if(e.state==='static'&&e.type==='col'){
      const k=strength(e,support,fullHealth);
      if(!k)continue;
      const bending=Math.min(.72,Math.max(0,((e.pos.x-cx)*dx+(e.pos.z-cz)*dz)/span));
      const ratio=pressure*(1+bending)/Math.sqrt(k);
      if(ratio>reserve&&(!worst||ratio>worst.ratio)){
        worst={e,ratio,delay:Math.max(.24,1.3/(1+1.5*(ratio-reserve)))};
      }
    }
  }
  return worst;
}
function strength(e,support,hp){
  const link=support[e.id];
  return link?(link===1?1:.58)*(.28+.72*Math.max(0,e.hp/hp)):0;
}

// Bir kat döndüğünde ilk temas kenarı, hatta tepe katı olabilir.
// Yatay yüzlerde köşeye kaymayı engellemek için küçük eğimleri yumuşat.
export function firstContact(stories,W){
  const m=W.elements;
  let height=Infinity,floor,index,box;
  for(const [key,part] of stories)for(const g of part.boxes||[part]){
    const y=m[1]*(m[1]>0?g.x0:g.x1)+m[5]*(m[5]>0?g.y0:g.y1)+m[9]*(m[9]>0?g.z0:g.z1)+m[13];
    if(y<height){height=y;floor=part;box=g;index=key;}
  }
  const edge=(a,b,s)=>(a+b-(b-a)*Math.max(-1,Math.min(1,s*16)))*.5;
  const point=new Vector3(edge(box.x0,box.x1,m[1]),edge(box.y0,box.y1,m[5]),edge(box.z0,box.z1,m[9])).applyMatrix4(W);
  point.y=height;
  return {floor,index,point};
}

// Kopan bir katta tek kutu, L planının boş tarafında hayali temas yaratır.
// İki eksende de bölmeyi dene. En az %16 boş hacim kazanılıyorsa böl.
// Kat başına dört kutu sınırı yüksek yapılarda sorgu maliyetini sınırlıyor.
export function floorBoxes(floor){
  function bounds(list){
    const g={x0:Infinity,y0:Infinity,z0:Infinity,x1:-Infinity,y1:-Infinity,z1:-Infinity};
    for(const e of list){
      const h=outerHalf(e,extent),p=e.pos;
      g.x0=Math.min(g.x0,p.x-h.x);g.x1=Math.max(g.x1,p.x+h.x);
      g.y0=Math.min(g.y0,p.y-h.y);g.y1=Math.max(g.y1,p.y+h.y);
      g.z0=Math.min(g.z0,p.z-h.z);g.z1=Math.max(g.z1,p.z+h.z);
    }
    return g;
  }
  const volume=g=>(g.x1-g.x0)*(g.y1-g.y0)*(g.z1-g.z0);
  const output=[];
  function split(box,list,depth){
    let best=volume(box)*.84,pair;
    if(depth && list.length>1){
      for(const axis of ['x','z']){
        if(box[axis+'1']-box[axis+'0']<4)continue;
        const mid=(box[axis+'0']+box[axis+'1'])*.5;
        const a=[],b=[];
        for(const e of list)(e.pos[axis]<mid?a:b).push(e);
        if(!a.length||!b.length)continue;
        const left=bounds(a),right=bounds(b);
        const cost=volume(left)+volume(right);
        if(cost<best){pair=[[left,a],[right,b]];best=cost;}
      }
    }
    if(pair)for(const [part,items] of pair)split(part,items,depth-1);
    else output.push(box);
  }
  split(floor,floor.list,2);
  return output;
}

// Düşen katın yerel kutusunu dünya eksenlerine izdüşür. Köşe başına
// dönüşüm yerine her eksende üç yarı uzunluğun izdüşümü yeterli.
export function projectFloor(box,matrix,out){
  const m=matrix.elements;
  const x=(box.x1-box.x0)*.5,y=(box.y1-box.y0)*.5,z=(box.z1-box.z0)*.5;
  out.center.set(box.x0+x,box.y0+y,box.z0+z).applyMatrix4(matrix);
  out.half.set(Math.abs(m[0])*x+Math.abs(m[4])*y+Math.abs(m[8])*z,
    Math.abs(m[1])*x+Math.abs(m[5])*y+Math.abs(m[9])*z,
    Math.abs(m[2])*x+Math.abs(m[6])*y+Math.abs(m[10])*z);
  return out;
}

// Sabit parçanın merkezini düşen katın koordinatlarında iki örnek
// arasında süpür. Bir veya iki adımda ince bir duvar tamamen geçilebilir.
// İki uçtaki yerel izdüşümün büyüğünü kullanarak parçanın kalınlığını koru.
const from=new Vector3(),to=new Vector3(),half=new Vector3();
export function sweptMember(e,previous,current,boxes){
  const h=outerHalf(e,half);
  from.copy(e.pos).applyMatrix4(previous);
  to.copy(e.pos).applyMatrix4(current);
  const a=previous.elements,b=current.elements;
  for(const box of boxes){
    let enter=0,exit=1;
    for(let i=0;i<3;i++){
      const pad=Math.max(Math.abs(a[i])*h.x+Math.abs(a[i+4])*h.y+Math.abs(a[i+8])*h.z,
        Math.abs(b[i])*h.x+Math.abs(b[i+4])*h.y+Math.abs(b[i+8])*h.z);
      const x=from.getComponent(i),dx=to.getComponent(i)-x;
      const lo=(i===0?box.x0:i===1?box.y0:box.z0)-pad;
      const hi=(i===0?box.x1:i===1?box.y1:box.z1)+pad;
      if(Math.abs(dx)<1e-7){
        if(x<lo||x>hi){exit=-1;break;}
      }else{
        const t0=(lo-x)/dx,t1=(hi-x)/dx;
        enter=Math.max(enter,Math.min(t0,t1));
        exit=Math.min(exit,Math.max(t0,t1));
        if(enter>exit)break;
      }
    }
    if(enter<=exit)return true;
  }
  return false;
}

// Desteksiz bir kanadı döşeme derzlerinden böl. En yakın kolonun
// kaybından uzağa ve yukarı doğru ilerleyen kopma cephesini sırala.
export function fractureStages(parts,origin,building,shock=null){
  if(building.spec?.lab)return labStages(parts,origin,building,shock,massOf);
  const {cx,cz}=building;
  const dx=origin.x-cx,dz=origin.z-cz;
  const vx=shock?.v.x||0,vz=shock?.v.z||0;
  const speed=Math.hypot(vx,vz),force=Math.min(1,speed/54);
  // Zayıf hatta en yakın derzi darbenin yatay momenti de etkiler.
  const splitX=Math.abs(dx)+.13*Math.abs(vx)>=Math.abs(dz)+.13*Math.abs(vz);
  const seam=(splitX?cx:cz)+Math.max(-2,Math.min(2,(splitX?dx:dz)*.18))*force;
  const sections=new Map();
  let base=Infinity;
  for(const e of parts)base=Math.min(base,e.story);
  for(const e of parts){
    const side=(splitX?e.pos.x:e.pos.z)>seam?1:0;
    const key=(e.story-base)*2+side;
    let section=sections.get(key);
    if(!section)sections.set(key,section={list:[],p:new Vector3(),mass:0,level:e.story-base});
    const m=Math.max(.005,massOf(e));
    section.list.push(e);
    section.p.addScaledVector(e.pos,m);
    section.mass+=m;
  }
  const stages=[...sections.values()];
  for(const stage of stages){
    const p=stage.p.divideScalar(stage.mass);
    const x=p.x-origin.x,z=p.z-origin.z,d=Math.hypot(x,z);
    const along=(x*vx+z*vz)/Math.max(1,d*speed);
    // Dalgayla aynı yöndeki açıklık önce yüklenir. Ağır kesitlerin
    // hareketi daha yavaş başlar. Katlar arası gecikme sınırlı kalır.
    const inertia=Math.min(1,stage.mass/(stage.list.length*3.5));
    stage.delay=.083+.035*inertia+(.18-.045*force)*stage.level
      +.014*d*(1-.42*force*along)-.035*force*along;
  }
  stages.sort((a,b)=>a.delay-b.delay);
  let last=0;
  for(const stage of stages){
    stage.delay=Math.max(last+.078,stage.delay);
    last=stage.delay;
  }
  return stages;
}

// Son çatlak ile kopma arasında bir kiriş daha kırılmış olabilir.
// Aynı katın bağlantısız parçalarını tek bir kutuyla köprüleme.
export function islands(list){
  const pending=new Set(list),groups=[];
  for(const root of list){
    if(!pending.delete(root))continue;
    const group=[root];
    for(let i=0;i<group.length;i++)for(const joint of group[i].nbrs)
      if(pending.delete(joint))group.push(joint);
    groups.push(group);
  }
  return groups;
}

// Kırılma cephesine en yakın düğümden düşey darbe uygula. Açısal hız
// için r × J ve katın kütle merkezindeki atalet tensörünü kullan.
export function releaseMotion(list,origin,properties=floorProperties(list),shock=null){
  if(list[0]?.B?.spec?.lab){
    // Bitişik kattaki mobilyalar da aynı taşıyıcıda kalmış olabilir.
    if(list.some(e=>e.story!==list[0].story))properties=floorProperties(list);
    return labRelease(list,origin,properties,shock);
  }
  const {center,mass,inertia}=properties;
  let distance=Infinity,edge;
  for(const e of list){
    const d=e.pos.distanceToSquared(origin);
    if(d<distance){distance=d;edge=e.pos;}
  }
  const arm=edge.clone().sub(center);
  const v=new Vector3(arm.x,0,arm.z).clampLength(0,1).multiplyScalar(.22);
  v.y=-Math.min(1.18,.49+Math.sqrt(distance)*.043);
  const angular=arm.cross(v).multiplyScalar(mass);
  if(shock){
    const lever=shock.p.clone().sub(center);
    const transfer=Math.exp(-.17*lever.length())*.092/Math.sqrt(1+mass/42);
    const impulse=shock.v.clone().multiplyScalar(transfer);
    v.add(impulse);
    angular.add(lever.cross(impulse).multiplyScalar(mass));
  }
  angular.x/=Math.max(.01,inertia.x);
  angular.y/=Math.max(.01,inertia.y);
  angular.z/=Math.max(.01,inertia.z);
  return {v,angular:angular.clampLength(0,1.14),mass,edge};
}

// Ton/m³, sürtünme ve sekme. Sac için boşluklu eşdeğer yoğunluk.
const concrete=[2.4,.79,.055];
const materials={room:[.24,.63,.09],brick:[1.75,.74,.16],stucco:[1.38,.83,.08],metal:[.54,.43,.29],
  rebar:[7.8,.53,.26],slab:[2.25,.81,.05],slabQ:[2.25,.81,.07],rubble:[2.12,.9,.13]};
export function debrisMaterial(kind){return materials[kind]||concrete;}

// Aynı basınçta geniş ve hafif bir parça daha çok hız kazanır.
// Yüzey alanı / kütle oranına göre hız değişimini sınırla.
export function blastSpeed(distance,radius,area,mass,strength){
  const attenuation=Math.max(0,1-distance/radius);
  return Math.min(26,strength*attenuation**2*Math.min(2.1,area/Math.max(.02,mass)));
}
