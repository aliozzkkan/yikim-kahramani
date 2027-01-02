// Rapier'in dar fazını doğrudan yapı verisiyle çalıştır. Dünya içindeki
// collider'ların yüklenmesini veya sonraki world.step() çağrısını bekleme.
import * as THREE from './vendor/three.module.min.js';
import RAPIER from './vendor/rapier.es.js';
import {heroDimensions, makeCapsule, setHeroCapsule} from './hero-hitbox.js?v=171';

// İleri hız sıfırı geçerken işaret değiştiren bir açı karakteri ters
// çevirebilir. Yana ve geriye süzülüşü düşey eksene yakın tut.
export function flightPitch(v,yaw) {
  const horizontal=Math.hypot(v.x,v.z);
  const forward=-Math.sin(yaw)*v.x-Math.cos(yaw)*v.z;
  const speed=Math.hypot(horizontal,v.y);
  const drive=THREE.MathUtils.clamp((speed-4)/18,0,1);
  const alignment=forward/Math.max(horizontal,.01);
  const dive=THREE.MathUtils.smoothstep(-v.y/Math.max(speed,.01),.6,.97);
  const pitch=Math.atan2(horizontal,v.y);
  const lean=alignment<0 ? .42*alignment : alignment;
  return -pitch * (lean+(1-lean)*dive)*drive;
}

const SKIN=.018, ID=new THREE.Quaternion(), STILL=new THREE.Vector3();
const vec=()=>new THREE.Vector3();

// Kiremit çatı, çizimdeki dört saçak köşesi ve iki mahya ucuyla aynı
// dışbükey hacim. Yüklenmekte olan bir binada da biçimi biliniyor.
export function hipCollider(spec, grid, storyHeight) {
  const [l,r,f,b]=spec.foot[spec.ny-1];
  const w=(r-l)*grid+1.1,d=(b-f)*grid+1.1;
  const x=Math.max(w,d)*.5,z=Math.min(w,d)*.5,h=Math.min(5.5,z*.6);
  const base=spec.ny*storyHeight;
  const pos=new THREE.Vector3(spec.x0+(l+r)*grid*.5,base,spec.z0+(f+b)*grid*.5);
  const quat=w>=d?ID:new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,1,0),Math.PI*.5);
  const scale=new THREE.Vector3(2*x,h,2*z);
  const shape=new RAPIER.ConvexPolyhedron(new Float32Array([
    -x,0,z, x,0,z, x,0,-z, -x,0,-z, x*.44,h,0, -x*.44,h,0,
  ]));
  return {pos,quat,scale,shape,top:base+h};
}

const impactBall=new RAPIER.Ball(1);
export function hitsRoof(roof, start, dir, length, radius) {
  impactBall.radius=radius;
  return !!impactBall.castShape(start,ID,dir,roof.shape,roof.pos,roof.quat,STILL,0,length,true);
}

export function heroSweep(grid,storyHeight) {
  const cap=makeCapsule(), enemy=makeCapsule();
  const shape=new RAPIER.Capsule(0,1), other=new RAPIER.Capsule(0,1);
  const box=new RAPIER.Cuboid(1,1,1);
  const cylinder=new RAPIER.Cylinder(1,1);
  const spin=new THREE.Quaternion(), rotation=new THREE.Quaternion(), axis=vec();
  const up=new THREE.Vector3(0,1,0);
  const next=vec(),low=vec(),high=vec(),face=vec(),size=vec(),center=vec();
  const hit={normal:vec(),time:1,depth:0,part:null,low,high};
  const extents=vec();
  function configure(actor, capsule, collider, q) {
    setHeroCapsule(capsule,actor);
    collider.halfHeight=capsule.a.distanceTo(capsule.b)*.5;
    collider.radius=capsule.radius;
    axis.subVectors(capsule.b,capsule.a).normalize();
    q.setFromUnitVectors(up,axis);
  }
  function begin(actor,delta) {
    configure(actor,cap,shape,spin);
    hit.time=1;hit.depth=0;hit.part=null;
    next.copy(delta);
    extents.subVectors(cap.b,cap.a).multiplyScalar(.5);
    extents.set(Math.abs(extents.x),Math.abs(extents.y),Math.abs(extents.z)).addScalar(cap.radius+SKIN+.002);
    low.copy(cap.center).add(delta).min(cap.center).sub(extents);
    high.copy(cap.center).add(delta).max(cap.center).add(extents);
    return hit;
  }
  // normal2, şekil taramasında ikinci cismin yerel koordinatlarındadır.
  // İç içe başlayan iki şekil için contactShape dünya normalini döndürür.
  function cast(obstacle,p,q,part) {
    const c=shape.castShape(cap.center,spin,next,obstacle,p,q,STILL,SKIN,hit.time,false);
    if(c && c.time_of_impact>=0 && c.time_of_impact<=hit.time) {
      face.copy(c.normal2).applyQuaternion(q);
      if(!hit.depth && face.dot(next)<-1e-6){
        hit.time=c.time_of_impact;
        hit.normal.copy(face).normalize();hit.part=part;
      }
      if(c.time_of_impact>1e-5)return;
    }
    // Dönüşte baş/ayak ucunun ya da hareketli bir teknenin yarattığı
    // başlangıç çakışmasını dışa doğru en kısa düzeltmeyle gider.
    const overlap=shape.contactShape(cap.center,spin,obstacle,p,q,0);
    if(overlap && -overlap.distance>Math.max(.0005,hit.depth)) {
      hit.time=0;hit.normal.copy(overlap.normal2).normalize();
      hit.depth=-overlap.distance;hit.part=part;
    }
  }
  function overlaps(p,h,q) {
    let x=h.x,y=h.y,z=h.z;
    if(q.x===0 && q.z===0){
      if(q.y!==0){
        const c=Math.abs(1-2*q.y*q.y),s=Math.abs(2*q.y*q.w);
        x=c*h.x+s*h.z;z=s*h.x+c*h.z;
      }
    }else{
      const r=h.x+h.y+h.z;
      x=y=z=r;
    }
    return p.x+x>=low.x && p.x-x<=high.x && p.y+y>=low.y &&
      p.y-y<=high.y && p.z+z>=low.z && p.z-z<=high.z;
  }
  function cuboid(pos,h,q,part) {
    if(!overlaps(pos,h,q))return;
    const v=box.halfExtents;v.x=h.x;v.y=h.y;v.z=h.z;
    cast(box,pos,q,part);
  }
  function building(B,frameOnly=false) {
    const br=B.spec.bridge;
    if(low.y>B.maxY+1 || high.y<(br?-12:-.5))return;
    if(B.hip && B.hipRoot?.state==='static' && high.y>=B.hip.pos.y)
      cast(B.hip.shape,B.hip.pos,B.hip.quat,B.hipRoot);
    const first=br?0:Math.max(0,Math.floor(low.y/storyHeight)-1);
    const last=br?B.byStory.length-1:Math.min(B.byStory.length-1,Math.floor(high.y/storyHeight)+1);
    for(let j=first;j<=last;j++){
      if(!B.nStatic[j] || B.stHi[j]+B.stRad[j]<low.y || B.stLo[j]-B.stRad[j]>high.y)continue;
      for(const e of B.byStory[j]){
        if(e.state!=='static' || !overlaps(e.pos,e.half,e.quat))continue;
        if(frameOnly&&e.type==='panel')continue;
        if(e.cut?.open&&e.cut.col){
          cast(e.cut.col.shape,e.pos,e.cut.q,e);
          const g=e.glass;
          if(g?.alive)cuboid(g.pos,size.copy(g.size).multiplyScalar(.5),e.quat,e);
          continue;
        }
        if(e.type!=='panel'){cuboid(e.pos,e.half,e.quat,e);continue;}
        // Tek bir büyük kutu kullanmak, kırılmış cam ve açılmış duvar
        // deliklerini tekrar kapatır. Yalnız kalan malzemeyi sına.
        for(const it of e.items)if(it.alive)cuboid(it.pos,it.hc,e.quat,e);
        const g=e.glass;
        if(g?.alive)cuboid(g.pos,size.copy(g.size).multiplyScalar(.5),e.quat,e);
      }
    }
  }
  // Çizim için kat kat hazırlanan bina bu arada içi boş sayılamaz.
  // Kademeli kulelerin daha dar üst katlarını da hesaba kat.
  function pending(B) {
    const {x0,z0,foot}=B.spec;
    if(B.spec.bridge)return; // Köprü, simülasyon başlamadan kurulur.
    if(B.hip && high.y>=B.hip.pos.y)cast(B.hip.shape,B.hip.pos,B.hip.quat,B);
    if(B.spec.round){
      cylinder.radius=B.spec.round.R+.28;
      cylinder.halfHeight=B.maxY*.5;
      cast(cylinder,center.set(B.cx,cylinder.halfHeight,B.cz),ID,B);
      return;
    }
    const first=Math.max(0,Math.floor((low.y-1.6)/storyHeight));
    const last=Math.min(foot.length-1,Math.floor((high.y+.3)/storyHeight));
    for(let i=first;i<=last;i++){
      const [l,r,f,b]=foot[i];
      const y0=i*storyHeight,y1=y0+storyHeight;
      size.set((r-l)*grid*.5+.28,(y1-y0)*.5,(b-f)*grid*.5+.28);
      center.set(x0+(l+r)*grid*.5,(y0+y1)*.5,z0+(f+b)*grid*.5);
      cuboid(center,size,ID,B);
      // Çatı korkuluğu sadece kenarları kapatır. Merkezde döşemeye inilebilir.
      if(i===foot.length-1 && !B.spec.roof && !B.spec.round && high.y>y1){
        center.y=y1+.55;
        size.set((r-l)*grid*.5,.55,.125);
        center.z=z0+f*grid; cuboid(center,size,ID,B);
        center.z=z0+b*grid; cuboid(center,size,ID,B);
        center.z=z0+(f+b)*grid*.5;
        size.set(.125,.55,(b-f)*grid*.5);
        center.x=x0+l*grid; cuboid(center,size,ID,B);
        center.x=x0+r*grid; cuboid(center,size,ID,B);
      }
    }
  }
  function fighter(actor) {
    if(actor.hp<=0)return;
    const p=actor.pos;
    if(p.x<low.x-2||p.x>high.x+2||p.y<low.y-2||p.y>high.y+2||p.z<low.z-2||p.z>high.z+2)return;
    configure(actor,enemy,other,rotation);
    cast(other,enemy.center,rotation,actor);
  }
  function ship(sh) {
    if(sh.state!=='sail')return;
    const {L,H,W,draft}=sh.T;
    center.set(0,H/2-draft,0).applyQuaternion(sh.q).add(sh.pos);
    cuboid(center,size.set(L/2,H/2,W/2),sh.q,sh);
  }
  return {begin,building,pending,fighter,ship,cuboid};
}
