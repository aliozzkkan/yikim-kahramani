import {Vector3} from './vendor/three.module.min.js';

// Birleşik katın yere dönük yüzlerini yerel uzayda örnekle. Yan dönmüş
// blokta döşeme kenarı, ters düşüşte tavan önce temas edebilir. Bölünmüş
// plandaki kutular ayrı tutulur. Dört kutu için en fazla 36 nokta.
export function contactPatch(floor,W,lowest,dv){
  const m=W.elements,up=[m[1],m[5],m[9]];
  let axis=0;
  if(Math.abs(up[1])>Math.abs(up[axis]))axis=1;
  if(Math.abs(up[2])>Math.abs(up[axis]))axis=2;
  const a=(axis+1)%3,b=(axis+2)%3;
  const depth=Math.min(.84,.12+.023*dv);
  let total=0;
  const samples=[];
  for(const box of floor.boxes||[floor]){
    const lo=[box.x0,box.y0,box.z0],hi=[box.x1,box.y1,box.z1];
    const u=hi[a]-lo[a],v=hi[b]-lo[b];
    const nx=Math.min(3,Math.max(1,Math.ceil(u/3))),ny=Math.min(3,Math.max(1,Math.ceil(v/3)));
    const pt=[0,0,0];
    pt[axis]=up[axis]>0?lo[axis]:hi[axis];
    const span=(i,n,s)=>n===1?.5:(i+.5)/n+(i/(n-1)-.5)*Math.min(1,Math.abs(s)/depth)/n;
    const area=u*v/(nx*ny);
    for(let i=0;i<nx;i++)for(let j=0;j<ny;j++){
      pt[a]=lo[a]+u*span(i,nx,u*up[a]);pt[b]=lo[b]+v*span(j,ny,v*up[b]);
      const point=new Vector3(...pt).applyMatrix4(W);
      const fraction=1-Math.max(0,point.y-lowest.y)/depth;
      if(fraction<=0)continue;
      const weight=area*fraction*fraction;
      samples.push({point,weight,radius:Math.min(4.2,1.25+Math.sqrt(area)*.56)});
      total+=weight;
    }
  }
  if(!total)return [{point:lowest.clone(),weight:1,radius:2.1}];
  for(const s of samples)s.weight/=total;
  return samples;
}

// Temas başına tek bir enerji bütçesi (ton, m/s, kJ). Yakın elemanlar
// ortak bütçeyi paylaşır. Aynı düğümü çakışan örneklerde iki kez kırma.
export function resolveLoad(samples,candidates,distance,energy){
  const loads=new Map();
  const receivers=[];
  for(const s of samples){
    receivers.length=0;
    let sum=0;
    for(const e of candidates){
      const d=distance(e,s.point);
      if(d>=s.radius)continue;
      const w=(1-d/s.radius)**2*(e.type==='col'?1.6:e.type==='panel'?.42:1);
      receivers.push(e,w);sum+=w;
    }
    const share=energy*s.weight/Math.max(.75,sum);
    for(let i=0;i<receivers.length;i+=2){
      const e=receivers[i];
      loads.set(e,(loads.get(e)||0)+share*receivers[i+1]);
    }
  }
  return loads;
}

// Kırılma hızı malzemeye ve çarpma hızına göre değişir. Hareket yönündeki
// bağlantılar önce gerilir. Temas uzaklığı akış yönünün etkisini sınırlar.
export function fractureTime(x,y,z,type,dv,v){
  const d=Math.hypot(x,y,z);
  const along=(x*v.x+z*v.z)/Math.max(1,d*Math.hypot(v.x,v.z));
  const speed=17+Math.min(24,Math.max(0,dv))*.97;
  const hold=type==='col'?.081:type==='beam'?.054:type==='slab'?.032:.006;
  return Math.min(.88,d*(1-.23*along)/speed)+hold;
}
