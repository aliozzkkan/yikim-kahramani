import {zones,contains} from './flight-zone.js?v=158';
import {makeTerrain} from './terrain.js?v=7';

// Merkezler OSM'den gelir. Çevre sokakları oyuna özgü ve her istemcide
// aynı sırada üretilir. Bu sıra, ortak yıkım kayıtlarındaki kimlikleri korur.
const plans = {
  hollywood: [
    ['Stüdyo Meydanı','plaza',-1450,130],
    ['Günbatımı Spor Parkı','track',160,970],
    ['Doğu Heliportu','heli',1480,-250],
    ['Palmiye Kortları','courts',-930,900],
  ],
  istanbul: [
    ['Avrupa Spor Parkı','track',-1800,-410],
    ['Anadolu Meydanı','plaza',1780,420],
    ['Kuzey Heliportu','heli',630,-1580],
    ['Koru Kortları','courts',-850,1510],
  ],
  manhattan: [
    ['West Side Heliport','heli',-1350,1220],
    ['East Side Plaza','plaza',1020,-1400],
    ['Midtown Athletics','track',-200,1700],
    ['Uptown Courts','courts',-1040,-1640],
  ],
};
const sequence=(start,step,n)=>Array.from({length:n},(_,i)=>start+step*i);
function avenues(map){
  if(map==='manhattan')return [
    [-1500,-1221,-948,-674,-401,-127,183,337,499,650,802,1019,1246,1440],
    sequence(-2038,80,50),
  ];
  if(map==='istanbul')return [sequence(-1950,150,27),sequence(-1700,100,35)];
  return [sequence(-1716,143,25),sequence(-672,112,17).concat(1180)];
}
// Küçük hücrelerde kaynak yollara, binalara ve kıyıya ayrılan payı işaretle.
// Yeni bir parsel yalnız tamamı karadaysa ve boşsa üretilebilir.
function parcels(city,waterAt) {
  const step=6, n=768, cells=new Uint8Array(n*n);
  const at=p=>Math.floor(p/step)+n/2;
  function box(x,z,w,d,mark=0,ignoreStreets=false) {
    const x1=at(x+w),z1=at(z+d),x0=at(x),z0=at(z);
    for(let j=z0;j<=z1;j++)for(let i=x0;i<=x1;i++){
      const k=j*n+i;
      if(mark)cells[k]|=mark;
      else if((cells[k] & (ignoreStreets?1:3)) || waterAt((i-n/2+.5)*step,(j-n/2+.5)*step)>.04)return false;
    }
    return true;
  }
  for(const b of city.buildings)box(b.x0-2,b.z0-2,b.nx*4+4,b.nz*4+4,1);
  function markRoad(r){
    if(r.name?.includes('Tunnel'))return;
    const h=r.w/2+3;
    for(let i=1;i<r.pts.length;i++){
      const [x,z]=r.pts[i-1], [u,v]=r.pts[i];
      const len=Math.ceil(Math.hypot(u-x,v-z)/step);
      for(let j=0;j<=len;j++){
        const t=j/(len||1);
        box(x+(u-x)*t-h,z+(v-z)*t-h,2*h,2*h,2);
      }
    }
  }
  for(const r of city.roads)markRoad(r);
  return {free:box,markRoad};
}
// Merkezle buluşan sokakların sonunu yakındaki caddeye bağla. Köprü ve
// tünelleri, suyu, binaları ve keskin geri dönüşleri bağlantı dışında tut.
function connectStreets(roads,first,clear,markRoad){
  const outer=roads.slice(first);
  const old=roads.slice(0,first).filter(r=>
    (r.c==='minor'||r.c==='major')&&!/tunnel|tünel|köprü/i.test(r.name||''));
  const endCount=new Map();
  for(const r of outer)for(const p of r.pts)endCount.set(p.join(),(endCount.get(p.join())||0)+1);
  for(const road of outer)for(const start of [true,false]){
    const p=start?road.pts[0]:road.pts.at(-1);
    if(endCount.get(p.join())>1)continue;
    const [x,z]=p,[u,v]=start?road.pts[1]:road.pts.at(-2);
    const len=Math.hypot(x-u,z-v),dx=(x-u)/len,dz=(z-v)/len;
    let best=null,score=140;
    for(const r of old)for(let i=1;i<r.pts.length;i++){
      const [a,b]=r.pts[i-1],[c,d]=r.pts[i];
      if(x<Math.min(a,c)-126 || x>Math.max(a,c)+126 ||
         z<Math.min(b,d)-126 || z>Math.max(b,d)+126)continue;
      const l2=(c-a)**2+(d-b)**2;
      if(!l2)continue;
      const t=Math.max(0,Math.min(1,((x-a)*(c-a)+(z-b)*(d-b))/l2));
      const q=t*t*l2<36?r.pts[i-1]:(1-t)**2*l2<36?r.pts[i]:[a+t*(c-a),b+t*(d-b)];
      const ex=q[0]-x,ez=q[1]-z,L=Math.hypot(ex,ez);
      const forward=ex*dx+ez*dz;
      if(L<2 || L>126 || forward<.55*L)continue;
      const cost=L+1.8*(L-forward)+(road.c==='major' && r.c!=='major'?18:0);
      if(cost>=score)continue;
      const w=Math.min(road.w,Math.max(8,r.w)),half=w/2;
      let valid=true;
      for(let j=0;j<=L;j+=4)if(!clear(x+ex*j/L-half,z+ez*j/L-half,w,w,0,true)){
        valid=false;
        break;
      }
      if(valid){
        best={r,i,q,w};
        score=cost;
      }
    }
    if(!best)continue;
    const {r,i,q,w}=best;
    // Ortak düğümü trafik simülasyonuna da ver.
    if(q!==r.pts[i-1] && q!==r.pts[i])r.pts.splice(i,0,q);
    const link={c:road.c,w,pts:[p,q],outer:true,link:true};
    roads.push(link);
    markRoad(link);
  }
}
export function expandCity(map,city){
  if(city.extension)return city;
  const ny=map==='manhattan', la=map==='hollywood', zone=zones[map];
  const core=city.bounds;
  // Tepedeki yazı için Hollywood'un kuzey yamacını uçuş alanında tut.
  city.bounds={minX:zone.minX,maxX:zone.maxX,minZ:la?-730:zone.minZ,maxZ:zone.maxZ};
  const {waterAt}=makeTerrain(city);
  const outside=ny ? (x,z)=>Math.abs(.87462*x-.48481*z)>1190 || Math.abs(.48481*x+.87462*z)>1010
    : (x,z)=>!contains(core,x,z);
  const park=(x,z)=>ny && x>-674 && x<183 && z<-1398;
  const {free,markRoad}=parcels(city,waterAt);
  const first=city.roads.length;
  const [xs,zs]=avenues(map);
  const extension=city.extension=[],sites=city.sites=[],groves=city.groves=[];
  let seed=la?293:ny?991:621;
  function roll(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;}
  function patch(x,z,w,d,k='grass'){
    city.areas.push({k,pts:[[x,z],[x+w,z],[x+w,z+d],[x,z+d]]});
  }
  // Bağlantıları mevcut merkezin kenarında sonlandır. Yürüyüş yolları
  // ve park sınırları ana şeritten ayrıdır. Suya asfalt döşenmez.
  function avenue(fixed,points,vertical,major) {
    const width=major?17:9,rad=width/2+3.5;
    const point=t=>vertical?[fixed,t]:[t,fixed];
    let path=[],last;
    function flush(){
      if(path.length && last && last!==path.at(-1))path.push(last);
      if(path.length>1)city.roads.push({c:major?'major':'minor',w:width,pts:path,outer:true});
      path=[];last=null;
    }
    for(let i=1;i<points.length;i++){
      const a=points[i-1],b=points[i],steps=Math.ceil((b-a)/6);
      for(let j=i===1?0:1;j<=steps;j++){
        const p=point(a+(b-a)*j/steps), [x,z]=p;
        const land=waterAt(x,z)<.04 && waterAt(x+(vertical?rad:0),z+(vertical?0:rad))<.04 &&
          waterAt(x-(vertical?rad:0),z-(vertical?0:rad))<.04;
        if(!land || !outside(x,z) || park(x,z)){flush();continue;}
        last=p;
        if(!path.length || j===steps)path.push(p);
      }
    }
    flush();
  }
  xs.forEach((x,i)=>avenue(x,zs,true,ny||i%3===1));
  zs.forEach((z,i)=>avenue(z,xs,false,i%3===0));
  connectStreets(city.roads,first,free,markRoad);
  const lots=[];
  for(let i=1;i<xs.length;i++)for(let j=1;j<zs.length;j++){
    const x=xs[i-1]+15,z=zs[j-1]+15,w=xs[i]-x-15,d=zs[j]-z-15;
    const cx=x+w/2,cz=z+d/2;
    if(park(cx,cz)||!outside(cx,cz))continue;
    lots.push({x,z,w,d,cx,cz,clear:free(x,z,w,d)});
  }
  // Halka açık spor tesislerini geniş, boş parsellerden seç.
  for(const [name,type,tx,tz] of plans[map]){
    let best=null,dist=Infinity;
    for(const lot of lots){
      if(lot.type || !lot.clear || lot.w<92 || lot.d<48)continue;
      const l=Math.hypot(lot.cx-tx,lot.cz-tz);
      if(l<dist){best=lot;dist=l;}
    }
    if(!best)continue;
    best.type=type;
    const {x,z,w,d,cx,cz}=best;
    sites.push({name,type,x:cx,z:cz,w:Math.min(145,w),d});
    patch(x,z,w,d);
    for(let i=0;i<=6;i++)for(const dz of [-1,1])
      groves.push([x+w*i/6,cz+dz*(d/2+1.5)]);
  }
  for(const {x,z,w,d,cx,cz,clear,type} of lots){
    if(type)continue;
    if(clear && roll()<.115){
      patch(x,z,w,d);
      city.roads.push({c:'foot',w:3,pts:[[x,cz],[cx,cz],[x+w,cz]]});
      for(let t=0;t<12;t++)groves.push([x+w*roll(),cz+(t%2?1:-1)*d*(.15+.32*roll())]);
      continue;
    }
    const cols=Math.max(2,Math.round(w/(ny?43:la?38:32)));
    const rows=d>57 && roll()>.17?2:1;
    const ww=w/cols,dd=d/rows, cluster=roll();
    for(let u=0;u<cols;u++)for(let v=0;v<rows;v++){
      const mx=x+(u+.5)*ww,mz=z+(v+.5)*dd;
      if(!outside(mx,mz))continue;
      const nx=Math.max(3,Math.floor((ww-4-roll()*7)/4));
      const nz=Math.max(3,Math.min(12,Math.floor((dd-4-roll()*7)/4)));
      const x0=Math.round(mx-2*nx),z0=Math.round(mz-2*nz);
      if(!clear && !free(x0,z0,nx*4,nz*4))continue;
      const landmark=cluster>.87 && u===0 && v===0;
      const floors=ny ? Math.floor(5+cluster*8+roll()*7)+(landmark?25:0) :
        la ? Math.floor(2+roll()*4)+(landmark?12:0) : Math.floor(3+roll()*6)+(landmark?11:0);
      const kind=floors>14?'tower':floors<=3?'shop':ny?'deco':'apartment';
      extension.push({x0,z0,nx,nz,ny:floors,kind,name:''});
    }
  }
  if(ny){
    patch(-660,-2090,830,686);
    const trail=(dx,dz,rx,rz)=>{
      const pts=[];
      for(let i=0;i<=52;i++){
        const a=i*Math.PI/26;
        const x=dx+rx*Math.cos(a)+21*Math.sin(3*a),z=dz+rz*Math.sin(a);
        pts.push([x,z]);
        if(i<52)for(const s of [-1,1])groves.push([x+s*11*Math.cos(a),z+s*11*Math.sin(a)]);
      }
      city.roads.push({c:'foot',w:6,pts});
    };
    trail(-245,-1740,354,288);trail(-245,-1740,204,134);
    // Parkın dört girişini iç yürüyüş halkasına bağla.
    for(const s of [-1,1]){
      city.roads.push({c:'foot',w:5,pts:[[-245+s*412,-1740],[-245+s*300,-1740],
        [-245+s*246,-1740+s*28],[-245+s*187,-1740]]});
      city.roads.push({c:'foot',w:5,pts:[[-245,-1740+s*336],[-245,-1740+s*288],
        [-206,-1740+s*222],[-245,-1740+s*128]]});
    }
    // Rıhtım boyunca gezinti yolları ve ağaç sıraları.
    for(const x of [-1548,1477]){
      patch(x-16,-2038,32,3920);
      city.roads.push({c:'foot',w:7,pts:[[x,-2038],[x,1882]]});
      for(let z=-2010;z<1870;z+=25)groves.push([x+Math.sign(x)*9,z]);
    }
    for(let i=0;i<320;i++){
      const x=-645+796*roll(),z=-2082+659*roll();
      if(Math.hypot((x+245)/233,(z+1740)/150)>1)groves.push([x,z]);
    }
    sites.push({name:'Central Park · Güney Çayırı',type:'lawn',x:-245,z:-1740,w:300,d:154});
  }
  if(la)sites.push({name:'Yıkımwood Tepesi',type:'hill',x:250,z:city.bounds.minZ-300});
  return city;
}
