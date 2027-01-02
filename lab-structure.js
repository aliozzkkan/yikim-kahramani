// Birinci derece düşey çerçeve modeli. Her kolon başında tek serbestlik
// derecesi vardır. Kolon eksenel, kiriş iki ucu rijit eğilme yayıdır.
// İç kuvvetler ton-kuvvet, uzunluk metre. Eşikler oyun için ayarlanır.
import {Vector3} from './vendor/three.module.min.js';

import {occupied} from './lab-cut.js?v=190';
import {wallConnections} from './lab-wall.js?v=189';

const cache=new WeakMap();
const clamp=(x,a,b)=>Math.max(a,Math.min(x,b));
const connected=e=>e.type==='col'||e.type==='beam';
const active=e=>e.state==='static'&&!e.scheduled;
const elastic=2.9e6;

function frame(B){
  // 0 numaralı düğüm ankastre temeli temsil eder. Düğüm eşleştirmesi
  // konum yuvarlamasıyla değil doğrudan simülasyonun bağlantı listesiyle.
  const elements=B.elems,cols=elements.filter(e=>e.type==='col').sort((a,b)=>a.story-b.story||a.id-b.id);
  const sockets=[],member=[],edges=[];
  let n=1,band=1;
  function add(e,a,b,k,area){
    const edge={e,a,b,k,area};
    edges.push(edge);member[e.id]=edge;
    if(a&&b)band=Math.max(band,Math.abs(a-b));
  }
  for(const e of cols){
    const lower=e.nbrs.find(u=>u.type==='col'&&u.story===e.story-1);
    const foot=lower?sockets[lower.id].top:e.story===0&&e.pos.y-e.half.y<.05?0:n++;
    const top=n++,area=4*e.half.x*e.half.z;
    sockets[e.id]={foot,top};
    add(e,foot,top,elastic*area/Math.max(.1,2*e.half.y),area/.3025);
  }
  for(const e of elements)if(e.type==='beam'){
    const nodes=[];
    for(const u of e.nbrs)if(u.type==='col'){
      const end=u.story===e.story?sockets[u.id].top:sockets[u.id].foot;
      if(!nodes.includes(end))nodes.push(end);
    }
    // Tek bağlantılı bir kirişin diğer ucu serbesttir.
    const a=nodes[0]??n++,b=nodes[1]??n++;
    const h=2*e.half.y,w=2*e.half.z,L=Math.max(.25,e.clearSpan??2*e.half.x);
    add(e,a,b,elastic*w*(h/L)**3,w*h*h/(.45**3));
  }
  const incident=Array.from({length:n},()=>[]);
  for(const edge of edges){
    incident[edge.a].push(edge);incident[edge.b].push(edge);
  }
  return {elements,n,band,edges,member,incident,matrix:new Float64Array(n*(band+1)),rhs:new Float64Array(n)};
}

// Bandın dışında değer üretilmez. Pozitif taşıyıcısı kalmayan adaları
// çözümden önce ayırmak tekil matrise yapay dayanak eklemeyi önler.
function displacements({matrix:A,rhs:b,n,band}){
  const stride=band+1;
  for(let i=1;i<n;i++){
    const p=stride*i,lo=Math.max(1,i-band);
    for(let j=lo;j<=i;j++){
      const q=stride*j;
      let v=A[p+i-j];
      for(let k=lo;k<j;k++)v-=A[p+i-k]*A[q+j-k];
      if(j===i)A[p]=Math.sqrt(v);
      else{
        A[p+i-j]=v/A[q];
        b[i]-=A[p+i-j]*b[j];
      }
    }
    b[i]/=A[p];
  }
  for(let i=n-1;i>0;i--){
    b[i]/=A[i*stride];
    for(let j=Math.max(1,i-band);j<i;j++)b[j]-=A[i*stride+i-j]*b[i];
  }
}

function solve(graph,massOf,hp,original){
  const {elements,n,band,member,edges,incident,matrix,rhs}=graph;
  const len=elements.length,support=new Uint8Array(len),tied=new Uint8Array(n);
  const loads=new Float64Array(len),ratios=new Float64Array(len),strength=new Float64Array(len);
  const deflection=new Float64Array(len),stiff=new Float64Array(len),transfer=new Float64Array(len);
  const direct=new Uint8Array(n),queue=[0];
  const live=e=>original||active(e);
  direct[0]=tied[0]=1;
  for(const e of elements)if(live(e)&&e.type!=='panel'){
    const f=original?1:clamp((e.hp??hp[e.type])/hp[e.type],0,1)*(1-(e.softening||0));
    strength[e.id]=f*(original?1:e.cut?.capacity??1);
    const edge=member[e.id];
    if(edge&&strength[e.id])stiff[e.id]=edge.k*(.14+.86*strength[e.id]**2);
  }
  for(let i=0;i<queue.length;i++){
    const joint=queue[i];
    for(const {e,a,b} of incident[joint]){
      if(!stiff[e.id])continue;
      const next=a===joint?b:a;
      if(!tied[next]){tied[next]=1;queue.push(next);}
    }
  }
  // Düşey diziler temelden tepeye sıralı. Dolaylı yük yolu için kod 2.
  for(const {e,a,b} of edges){
    const id=e.id;
    if(!stiff[id]||!tied[a])continue;
    if(e.type==='col'&&direct[a])direct[b]=1;
    support[id]=e.type==='col'&&direct[b]?1:2;
    loads[id]=massOf(e,original);
  }
  const slabs=[],wallCuts=[],torsion=new Float64Array(len);
  for(const e of elements)if(e.type==='slab'&&strength[e.id]){
    const mask=original?15:e.cut?.edges??15;
    let contact=0;
    const beams=e.nbrs.filter(u=>{
      if(u.type!=='beam'||!support[u.id])return false;
      const dx=u.pos.x-e.pos.x,dz=u.pos.z-e.pos.z;
      const edge=Math.abs(dx)>Math.abs(dz)?dx<0?1:2:dz>0?4:8;
      contact|=mask&edge;
      return mask&edge;
    });
    if(!original&&e.cut?.open)e.cut.contact=contact;
    if(!beams.length)continue;
    if(!original&&e.cut?.groups?.length>1){
      const fragments=e.cut.groups.filter(group=>!group.some(c=>c.sides&contact));
      if(fragments.length)wallCuts.push({e,fragments,trim:true,loose:[]});
    }
    support[e.id]=2;loads[e.id]=massOf(e,original);
    slabs.push({e,beams});
  }
  // Raf, masa ve diğer donanım yalnız kendi döşemesine yük verir.
  // Cephe ise sağlam durumdaki komşu kiriş ve kolonlara bağlanır.
  for(const e of elements)if(e.type==='panel'&&live(e)){
    if(!original&&e.fixture?.type==='slab'&&e.fixture.cut?.open&&!e.partition){
      const s=e.fixture,dx=e.pos.x-s.pos.x,dz=e.pos.z-s.pos.z;
      if(Math.abs(dx)<s.half.x&&Math.abs(dz)<s.half.z&&!occupied(s.cut,dx,-dz))continue;
    }
    const wall=!original&&e.mount?wallConnections(e,support):null;
    const links=wall?wall.links:e.fixture?(support[e.fixture.id]?[e.fixture]:[]):e.nbrs.filter(u=>connected(u)&&support[u.id]);
    if(wall&&links.length&&(wall.loose.length||wall.fragments?.length||!wall.trim&&(e.glass?.alive||e.decos?.length))){
      wallCuts.push({e,loose:wall.loose,trim:wall.trim,fragments:wall.fragments});
    }
    if(!links.length)continue;
    support[e.id]=2;loads[e.id]=massOf(e,original);
    // Korkuluk önce konsola, konsol da taşıyıcı kirişe yük verir.
    // Bağlantılı panellerin sahibi üretim sırasında her zaman önce gelir.
    for(const link of links){
      const u=link.deck?link.fixture:link;
      const load=loads[e.id]/links.length;
      loads[u.id]+=load;
      if((e.deck||link.deck)&&u.type==='beam'){
        // Kirişin uzun eksenine dik uzaklık. Düşey yükü ikinci kez
        // eklemeden dışarı taşan konsolun burulma momentini tut.
        const dx=e.pos.x-u.pos.x,dz=e.pos.z-u.pos.z,q=u.quat;
        torsion[u.id]+=load*(dx*2*q.y*q.w+dz*(1-2*q.y*q.y));
      }
    }
  }
  for(const {e,beams} of slabs){
    const id=e.id;
    let sum=0,x=0,z=0;
    for(const beam of beams){
      const k=Math.sqrt(stiff[beam.id]);
      sum+=k;x+=k*(beam.pos.x-e.pos.x);z+=k*(beam.pos.z-e.pos.z);
    }
    for(const beam of beams)loads[beam.id]+=loads[id]*Math.sqrt(stiff[beam.id])/sum;
    // Aynı sayıda dayanakta bitişik iki kenar, karşılıklı iki kenardan
    // daha büyük burulma yaratır. Merdivenin eğiminden etkilenmez.
    const span=Math.max(1,e.half.x,e.half.z);
    const twist=Math.hypot(x,z)/(sum*span);
    const lever=e.cut?.open&&!original&&beams.length===1?2.38:1;
    ratios[id]=loads[id]*(1+.53*twist)*4*lever/beams.length;
  }
  let carriedMass=0,groundMass=0;
  matrix.fill(0);rhs.fill(0);
  const stride=band+1;
  for(let i=1;i<n;i++)if(!tied[i])matrix[i*stride]=1;
  for(const {e,a,b} of edges){
    const id=e.id;
    if(!support[id])continue;
    const k=stiff[id],weight=loads[id];
    carriedMass+=weight;
    for(const j of [a,b])if(j){
      rhs[j]+=.5*weight;matrix[j*stride]+=k;
    }
    if(a&&b)matrix[Math.max(a,b)*stride+Math.abs(a-b)]-=k;
  }
  displacements(graph);
  for(const {e,a,b} of edges)if(support[e.id]){
    const id=e.id;
    const force=transfer[id]=stiff[id]*(rhs[b]-rhs[a]);
    // Uç kesme kuvveti, yay tepkisi ile açıklığın kendi yükünden gelir.
    const mid=loads[id]*.5;
    if(!a)groundMass+=mid+force;
    loads[id]=Math.abs(force)+mid;
    deflection[id]=Math.max(rhs[a],rhs[b]);
  }
  for(const {e,beams} of slabs)for(const beam of beams)
    deflection[e.id]=Math.max(deflection[e.id],deflection[beam.id]);
  return {loads,transfer,torsion,deflection,support,ratios,strength,groundMass,carriedMass,wallCuts};
}

// Yatay desteği kesilmiş bir kolon dizisini tek parça kabul et. Bir
// kirişin diğer ucunda başka bir taşıyıcı yoksa o uç yanal destek olamaz.
// Bu eşik oyun ölçeği için kalibre edilmiş bir narinlik sınırıdır.
function freeHeights({edges,incident,n},support){
  const heights=new Float64Array(n);
  for(let i=edges.length-1;i>=0;i--){
    const {e,a,b}=edges[i];
    if(!a||e.type!=='col'||!support[e.id])continue;
    const braced=incident[a].some(edge=>{
      if(edge.e.type!=='beam'||!support[edge.e.id])return false;
      const other=edge.a===a?edge.b:edge.a;
      return incident[other].some(u=>u!==edge&&support[u.e.id]);
    });
    if(!braced)heights[a]=heights[b]+2*e.half.y;
  }
  return heights;
}

export function loadPaths(B,massOf,hp,shock){
  let graph=cache.get(B);
  if(!graph||graph.elements!==B.elems||graph.count!==B.elems.length){
    graph=frame(B);graph.count=B.elems.length;
    graph.design=solve(graph,massOf,hp,true);
    cache.set(B,graph);
  }
  const state=solve(graph,massOf,hp,false);
  const {loads,support,ratios,strength,transfer}=state;
  const {design,member}=graph;
  const free=freeHeights(graph,support);
  let critical=null,peak=0;
  const unsupported=[];
  const speed=shock?.v?.length()||0;
  for(const e of B.elems){
    if(!active(e))continue;
    const id=e.id;
    if(!support[id]){unsupported.push(e);continue;}
    if(e.type==='panel')continue;
    const k=.11+.89*strength[id];
    let stress;
    if(e.type==='slab'){
      stress=ratios[id]/Math.max(.1,2.655*design.ratios[id]);
    }else{
      const beam=e.type==='beam';
      // Askıda kalan kolonun çekme dayanımı basınç dayanımından düşüktür.
      const tension=!beam&&transfer[id]<0?1.65:1;
      const capacity=beam?Math.max(6.6*member[id].area,2.64*design.loads[id]):
        Math.max(15*member[id].area,1.96*design.loads[id]);
      stress=loads[id]*tension/capacity;
      if(beam&&state.torsion[id]){
        const twist=state.torsion[id]/(2*e.half.y*capacity*2.4);
        stress=Math.hypot(stress,twist);
      }
      if(!beam){
        const length=free[member[id].b]+2*e.half.y;
        const slender=length/(18*2*Math.min(e.half.x,e.half.z));
        if(slender>.7)stress=Math.max(stress,slender**2);
      }
    }
    if(speed&&shock.p){
      const arm=e.pos.clone().sub(shock.p),distance=arm.length();
      const along=clamp(arm.dot(shock.v)/(Math.max(.01,distance)*speed),-1,1);
      stress+=Math.min(1.1,speed/68)*Math.exp(-distance/5.2)*(1+.44*along);
    }
    ratios[id]=stress/k;
    if(ratios[id]>peak){peak=ratios[id];critical=e;}
  }
  const risk=peak>1?{e:critical,ratio:peak,delay:clamp(.73/(1+2.77*(peak-1)),.119,.73),
    followers:followers(critical,peak,ratios)}:null;
  return {...state,unsupported,risk,peak,critical};
}

// Bir uç bağlantısı koptuğunda aynı yük yolundaki komşu birleşimler de
// limitlerini aşmış olabilir. Uzak kolonları tek bir riskten düşürme.
function followers(seed,peak,ratios){
  if(peak<1.26)return [];
  const seen=new Set([seed]),queue=[seed],result=[];
  for(let i=0;i<queue.length;i++){
    for(const next of queue[i].nbrs){
      if(seen.has(next)||next.type==='panel'||!active(next))continue;
      seen.add(next);
      if(Math.abs(next.story-seed.story)>1||next.pos.distanceToSquared(seed.pos)>5.8**2)continue;
      if(i===0||connected(next))queue.push(next);
      if(ratios[next.id]>=Math.max(1.2,.85*peak)&&next.type!=='col')result.push(next);
    }
  }
  return result.sort((a,b)=>ratios[b.id]-ratios[a.id]||a.id-b.id).slice(0,3);
}

// Bir katın ortasına sabit bir kesit atmak yerine, öncelikle darbenin
// ulaştığı bağlantıdan başla. Sağlam bir kenar iki hasarlı kenardan daha
// uzun süre dayanır. Her küme aynı kattaki gerçek bağlantılardan büyür.
export function labStages(parts,origin,B,shock,massOf){
  if(!parts.length)return [];
  const speed=shock?.v?.length()||0,force=clamp(speed/55,0,1);
  const vx=(shock?.v.x||0)/(speed||1),vz=(shock?.v.z||0)/(speed||1);
  const floor=e=>e.fixture?e.fixture.story:e.story;
  const activeParts=new Set(parts),weight=new Map(),front=new Map();
  const hp={beam:160,col:220,slab:110};
  let first=Infinity;
  for(const e of parts){
    first=Math.min(first,floor(e));
    const x=e.pos.x-origin.x,z=e.pos.z-origin.z;
    const d=Math.hypot(x,z),along=d?(x*vx+z*vz)/d:0;
    const integrity=hp[e.type]?clamp((e.hp??hp[e.type])/hp[e.type],0,1)*(1-(e.softening||0)):1;
    const anchored=e.nbrs.some(n=>!activeParts.has(n)&&active(n)&&connected(n));
    front.set(e,d*(1-force*.47*along)+2.2*integrity+(anchored?1.45:0));
    weight.set(e,Math.max(.005,massOf(e)));
  }
  const compare=(a,b)=>front.get(a)-front.get(b)||a.id-b.id;
  const order=[...parts].sort((a,b)=>floor(a)-floor(b)||compare(a,b));
  const remaining=new Set(order),groups=[],owner=new Map();
  const maxMass=71-25*force,maxRadius=6.45-force*1.4;
  for(const seed of order){
    if(!remaining.delete(seed))continue;
    const list=[seed],level=floor(seed);
    let mass=weight.get(seed);
    for(let i=0;i<list.length;i++){
      const links=list[i].nbrs.filter(n=>remaining.has(n)&&floor(n)===level).sort(compare);
      for(const n of links){
        if(n.fixture!==list[i]&&list[i].fixture!==n){
          const r=Math.hypot(n.pos.x-seed.pos.x,n.pos.z-seed.pos.z);
          if(r>maxRadius||mass+weight.get(n)>maxMass)continue;
        }
        remaining.delete(n);list.push(n);mass+=weight.get(n);
      }
    }
    // Birleşim sınırında tek kiriş kalırsa önceki bitişik kümeye ekle.
    // Bağlantısız bir parça için bunu yapmak görünmez bir köprü yaratır.
    let group;
    if(list.length<4){
      for(const e of list){
        for(const n of e.nbrs){
          const adjacent=owner.get(n);
          if(!adjacent||adjacent.level!==level)continue;
          if(!group||adjacent.mass<group.mass)group=adjacent;
        }
      }
    }
    if(!group){group={list:[],mass:0,level,seed};groups.push(group);}
    for(const e of list){group.list.push(e);owner.set(e,group);}
    group.mass+=mass;
  }
  for(const stage of groups){
    const {mass,list,seed}=stage;
    const p=new Vector3(),pivot=new Vector3();
    let count=0,flex=0;
    for(const e of list){
      p.addScaledVector(e.pos,weight.get(e));
      flex=Math.max(flex,B.labLoad?.deflection?.[e.id]||0);
      for(const next of e.nbrs)if(!activeParts.has(next)&&active(next)&&connected(next)){
        pivot.add(next.pos);count++;
      }
    }
    p.divideScalar(mass);
    stage.p=p;
    // Kalan son dayanağı menteşe kabul et. Kopma karşı kenarda başlar.
    if(count)pivot.divideScalar(count);
    else pivot.copy(p).multiplyScalar(2).sub(seed.pos);
    stage.pivot=pivot;
    stage.origin=seed.pos.clone();
    stage.sag=clamp(.072+.031*force+flex*6+.003*p.distanceTo(pivot),.07,.193);
    stage.level-=first;
    stage.delay=.048+.207*stage.level+.019*front.get(seed)+.002*Math.sqrt(mass)+.034*Number(count>0);
  }
  groups.sort((a,b)=>a.delay-b.delay||a.seed.id-b.seed.id);
  let previous=0;
  for(const stage of groups){
    stage.delay=Math.max(previous+.036,stage.delay);previous=stage.delay;
  }
  return groups;
}

// Düşey hız ½mv² = mgΔh. Son bağlantının taşıdığı yük tarafı daha az
// hareket eder. Kalan darbenin açısal itkisini temas noktasında ekle.
export function labRelease(list,origin,properties,shock){
  const {center,inertia,mass}=properties;
  const hinge=new Vector3(),group=new Set(list);
  let anchors=0,distance=Infinity,edge;
  for(const e of list){
    const d=e.pos.distanceToSquared(origin);
    if(d<distance){distance=d;edge=e.pos;}
    for(const n of e.nbrs)if(!group.has(n)&&active(n)&&connected(n)){
      hinge.add(n.pos);anchors++;
    }
  }
  if(anchors)hinge.divideScalar(anchors);
  else hinge.copy(center);
  const side=center.clone().sub(hinge).setY(0);
  const arm=edge.clone().sub(center).addScaledVector(side,.52);
  const span=Math.sqrt((inertia.x+inertia.z)/Math.max(.005,mass));
  arm.clampLength(0,Math.max(.12,span));
  const drop=clamp(.053+.012*side.length()+.007*Math.sqrt(distance),.05,.191);
  const v=arm.clone().setY(0).clampLength(0,.31);
  v.y=-Math.sqrt(2*9.81*drop);
  const angular=arm.cross(v).multiplyScalar(mass);
  if(shock){
    const r=shock.p.clone().sub(center);
    const scale=.129*Math.exp(-.176*r.length())/Math.sqrt(1+mass/44);
    const impulse=shock.v.clone().multiplyScalar(mass*scale);
    v.addScaledVector(impulse,1/mass);
    angular.add(r.clampLength(0,1.4*span).cross(impulse));
  }
  angular.x/=Math.max(.01,inertia.x);
  angular.y/=Math.max(.01,inertia.y);
  angular.z/=Math.max(.01,inertia.z);
  return {v,angular:angular.clampLength(0,1.72),edge,mass};
}

// Açığa çıkan donatı yalnız çekme alır. Boy uzadıkça kesit akmaya, biriken
// kalıcı uzama arttıkça taşıma kapasitesi azalmaya başlar. Birim kN ve ton.
export function tieResponse(tie,extension,rate,mass,dt){
  if(!(mass>0)||extension>.49||tie.age>.44)return -1;
  tie.age+=dt;
  const strain=Math.max(0,extension-.045-tie.slip);
  tie.slip+=Math.max(0,strain-.073)*(1-Math.exp(-dt*8.2));
  const capacity=95*tie.bars*(1-Math.min(.93,tie.slip*3.1));
  if(tie.slip>.204)return -1;
  if(strain===0)return 0;
  return Math.min(mass*13,capacity,1800*strain+mass*Math.max(0,rate)*1.9)*dt;
}
