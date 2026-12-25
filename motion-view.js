// Çizimdeki ek hareketi son doğrulanmış gövde konumundan itibaren sınırla.
// Bu katman simülasyona konum yazmaz. Bir açıklıktan gerçek geçiş veya
// savrulma, enkaz güncellemesiyle aynı fizik karesinde görüntüye gelir.
import * as THREE from './vendor/three.module.min.js';
import { makeCapsule, setHeroCapsule } from './hero-hitbox.js?v=159';
import { bridgeApproaches } from './terrain.js?v=6';

const cell = v => Math.floor(v / 32);
const key = (x,z) => x*65536+z;
const maxLead = 4; // 450 m/sn hızda gecikmiş tek bir kare bir bloğu atlamasın.

// Her katın ayrık parçalarını taramak yerine aynı oturuma sahip katları
// tek hacimde tut. Yalnızca kısa tahmin yolundaki hücreler sorgulanır.
export function createMotionGuard(blocks,city,terrainH,S,H) {
  const grid = new Map();
  function add(owner,x0,y0,z0,x1,y1,z1) {
    const box = new THREE.Box3(new THREE.Vector3(x0,y0,z0),new THREE.Vector3(x1,y1,z1));
    const zone = {owner,box};
    for(let i=cell(x0);i<=cell(x1);i++) for(let j=cell(z0);j<=cell(z1);j++) {
      const k=key(i,j);
      if(!grid.has(k)) grid.set(k,[]);
      grid.get(k).push(zone);
    }
  }
  for(const b of blocks) {
    const {foot,x0,z0,nx,nz,ny,lm,R}=b.spec;
    if(lm==='bridge')continue;
    if(R || !foot?.length) {
      add(b,x0,0,z0,x0+nx*S,ny*H,z0+nz*S);
      continue;
    }
    for(let i=0;i<foot.length;) {
      const [l,r,n,s]=foot[i];
      let j=i+1;
      while(j<foot.length && foot[j][0]===l && foot[j][1]===r && foot[j][2]===n && foot[j][3]===s)j++;
      const top=b.spec.roof && j===foot.length;
      const eave=top ? .55 : 0;
      // Kiremit çatıda tahmini mahya yüksekliğinde kes. Gerçek eğimi
      // simülasyondaki dışbükey hacim belirler.
      const rise=top?Math.min(5.5,(S*Math.min(r-l,s-n)+1.1)*.3):0;
      add(b,x0+S*l-eave,i*H,z0+S*n-eave,x0+S*r+eave,j*H+rise,z0+S*s+eave);
      i=j;
    }
  }
  // Boğaz'ı tek bir dev bina sayma. Sadece tabliyenin ve rampaların
  // yakınında öngörüyü sınırla, altından ve üstünden serbestçe uçulabilir.
  if(city.bridge) {
    const [a,b]=bridgeApproaches(city),path=[...a.reverse(),...b],r=city.bridge.width*.5;
    for(let i=1;i<path.length;i++) {
      const [x,y,z]=path[i-1], [u,v,w]=path[i];
      const count=Math.ceil(Math.hypot(u-x,w-z)/12);
      for(let j=0;j<count;j++) {
        const t=(j+.5)/count, px=x+t*(u-x),pz=z+t*(w-z);
        add(null,px-r,Math.min(y,v)-4,pz-r,px+r,Math.max(y,v)+.4,pz+r);
      }
    }
  }

  const cap=makeCapsule(),actor={hero:'',yaw:0,tilt:0};
  const origin=new THREE.Vector3(),margin=new THREE.Vector3(),delta=new THREE.Vector3();
  const expanded=new THREE.Box3(),ray=new THREE.Ray(),hit=new THREE.Vector3();
  // İki ağ paketi arasında doğrulanmış yol, kırılmış cepheden geçebilir.
  // Son paketten ileri tahminde hasarlı kattaki açıklığı tahmin etmeyiz.
  function limit(out,base,hero,yaw,tilt,between=false) {
    origin.fromArray(base);
    delta.subVectors(out,origin);
    const len=delta.length();
    if(len<1e-6)return false;
    actor.hero=hero;actor.yaw=yaw;actor.tilt=tilt;
    setHeroCapsule(cap,actor,origin);
    // Kapsül ekseninin üç yöndeki izdüşümüne kolonun cepheden taşma payı eklenir.
    margin.subVectors(cap.a,cap.b);
    margin.set(Math.abs(margin.x)*.5+cap.radius+.28,Math.abs(margin.y)*.5+cap.radius+.015,
      Math.abs(margin.z)*.5+cap.radius+.28);
    const start=cap.center;
    ray.origin.copy(start);
    ray.direction.copy(delta).multiplyScalar(1/len);
    let travel=between?len:Math.min(len,maxLead);
    const x=start.x+ray.direction.x*travel,z=start.z+ray.direction.z*travel;
    const ex=cell(Math.max(start.x,x)+margin.x),ez=cell(Math.max(start.z,z)+margin.z);
    for(let i=cell(Math.min(start.x,x)-margin.x);i<=ex && travel>0;i++)
      for(let j=cell(Math.min(start.z,z)-margin.z);j<=ez && travel>0;j++) {
        const zones=grid.get(key(i,j));
        if(!zones)continue;
        for(const {owner,box} of zones) {
          if(between && (!owner || owner.touched))continue;
          expanded.copy(box).expandByVector(margin);
          if(expanded.containsPoint(start)) {
            // Temas düzleminden uzaklaşmak veya duvara paralel kaymak serbest.
            box.clampPoint(start,hit).sub(start);
            if(hit.lengthSq()>0 && hit.dot(delta)<=0)continue;
            travel=0;
            break;
          }
          if(ray.intersectBox(expanded,hit))travel=Math.min(travel,hit.distanceTo(start));
        }
      }
    if(travel<len)out.copy(origin).addScaledVector(ray.direction,travel);
    // Zemin yaklaşırken aşağı yönlü öngörüyle zeminin altına girme.
    if(out.y<origin.y)out.y=Math.max(out.y,Math.min(origin.y,terrainH(out.x,out.z)+1));
    return travel<len;
  }
  function peer(out,motion,hero,s,now) {
    out.fromArray(s);
    const f=motion.frames, t=now-motion.delay;
    let i=f.length-1;
    while(i>0 && f[i].t>t)i--;
    limit(out,f[i].s,hero,s[6],s[8],i<f.length-1);
  }
  // Ses ışını için aynı şehir ızgarası. Yakındaki bir darbenin kendi
  // yüzeyini engel sayma. Hasarlı binanın açıklıklarını yalnızca yaklaşık bil.
  function occlusion(from,to) {
    delta.subVectors(to,from);
    const len=delta.length();
    if(len<5)return 0;
    ray.origin.copy(from);
    ray.direction.copy(delta).divideScalar(len);
    const ex=cell(Math.max(from.x,to.x)), ez=cell(Math.max(from.z,to.z));
    let cover=0;
    for(let i=cell(Math.min(from.x,to.x));i<=ex;i++){
      for(let j=cell(Math.min(from.z,to.z));j<=ez;j++){
        const zones=grid.get(key(i,j));
        if(!zones)continue;
        for(const {owner,box} of zones){
          if(!ray.intersectBox(box,hit) || hit.distanceToSquared(from)>(len-1)**2)continue;
          if(!owner?.touched)return 1;
          cover=.35;
        }
      }
    }
    return cover;
  }
  return {limit,peer,occlusion};
}
