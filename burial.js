// Kül Meydanı. Oturan parçaların izdüşümü, Rapier'deki serbest parçalar
// ve hâlâ birlikte düşen katlar üç ayrı evredir. Aynı beton iki kez sayılmaz.
import {Matrix4,Quaternion,Vector3} from './vendor/three.module.min.js';
import {makeCapsule,setHeroCapsule} from './hero-hitbox.js?v=171';

const n=256, step=.5, edge=n*step/2;
const cell=v=>Math.floor((v+edge)/step);
const coord=i=>(i+.5)*step-edge;
const clamp=v=>Math.max(0,Math.min(1,v));

export function rubbleField(){
  // Metre ve ton/m². Dökülen enkaz arttıkça alan sorgusunun maliyeti sabit.
  const height=new Float32Array(n*n),load=new Float32Array(n*n);
  function lay(x,z,w,d,h,yaw,rho){
    const c=Math.cos(yaw),s=Math.sin(yaw);
    const rx=(Math.abs(c)*w+Math.abs(s)*d)*.5,rz=(Math.abs(s)*w+Math.abs(c)*d)*.5;
    let count=0,base=0;
    for(let j=Math.max(0,cell(z-rz));j<=Math.min(n-1,cell(z+rz));j++){
      for(let i=Math.max(0,cell(x-rx));i<=Math.min(n-1,cell(x+rx));i++){
        const dx=coord(i)-x,dz=coord(j)-z;
        if(Math.abs(c*dx-s*dz)>w*.5||Math.abs(s*dx+c*dz)>d*.5)continue;
        const k=j*n+i;
        base+=height[k];count++;
        const cover=Math.min(1,w/step)*Math.min(1,d/step);
        height[k]=Math.min(2.45,height[k]+h*cover);
        load[k]+=h*cover*rho;
      }
    }
    return count?base/count:0;
  }
  function sample(x,z,feet,r){
    // Gövdenin bir kenarı yığının dışına çıktığında basınç da azalır.
    let total=0;
    for(let i=0;i<5;i++){
      const u=cell(x+(i===1?r:i===2?-r:0)),v=cell(z+(i===3?r:i===4?-r:0));
      if(u<0||v<0||u>=n||v>=n)continue;
      const k=v*n+u,depth=height[k]-Math.max(0,feet);
      if(depth>.17)total+=load[k]*clamp((depth-.17)/.55)*depth/height[k];
    }
    return total/5;
  }
  return {lay,sample};
}

const inverse=new Matrix4(),q=new Quaternion(),local=new Vector3(),cap=makeCapsule();
function crown(a){
  setHeroCapsule(cap,a);
  return cap.a.y>cap.b.y?cap.a:cap.b;
}
// Düşen katın sınırlayıcı kutusunun içindeki merdiven boşluğu güvenli
// kalmalı. Başın, gerçek bir kolon/kiriş/döşeme ile temasını doğrula.
export function floorHit(a,chunk,world,speed,dt){
  const head=crown(a),r=cap.radius;
  const p=local.copy(head).applyMatrix4(inverse.copy(world).invert());
  const margin=r+Math.min(.8,speed*dt);
  for(const g of chunk.st.values()){
    if(p.x<g.x0-margin||p.x>g.x1+margin||p.z<g.z0-margin||p.z>g.z1+margin||
      p.y<g.y0-margin||p.y>g.y1+margin)continue;
    for(const e of g.list){
      if(e.chunk!==chunk||e.type==='panel')continue;
      const t=cap.center.copy(p).sub(e.pos).applyQuaternion(q.copy(e.quat).invert()),h=e.half;
      if(Math.abs(t.x)>h.x+r||Math.abs(t.z)>h.z+r||Math.abs(t.y)>h.y+margin)continue;
      return Math.min(42,Math.sqrt(g.mass)*speed*.21);
    }
  }
  return 0;
}

// Serbest parçanın iki örnek arasında baş hizasını geçişini de yakala.
// Duran betonun basıncı ancak gövdeyle kesiştiği sürece geçerli.
function piecePressure(a,p,t,dt,impact){
  const d=Math.hypot(p.hx,p.hy,p.hz)+.85;
  if(Math.abs(a.pos.x-t.x)>d||Math.abs(a.pos.z-t.z)>d)return 0;
  const head=crown(a),r=cap.radius;
  const speed=(p.lastY-t.y)/dt;
  q.copy(p.body.rotation()).invert();
  function overlaps(point,y){
    local.set(point.x-t.x,y-t.y,point.z-t.z).applyQuaternion(q);
    const x=Math.max(0,Math.abs(local.x)-p.hx),dy=Math.max(0,Math.abs(local.y)-p.hy);
    const z=Math.max(0,Math.abs(local.z)-p.hz);
    return x*x+dy*dy+z*z<=r*r;
  }
  if(speed>3.5&&overlaps(head,Math.max(head.y-speed*dt,Math.min(head.y,t.y)))){
    impact(a,Math.min(28,Math.sqrt(p.mass)*speed*.82));
  }
  if(Math.abs(speed)>1.2)return 0;
  if(overlaps(head,head.y)||overlaps(cap.center,cap.center.y))return p.mass/Math.max(.5,p.area);
  return 0;
}

export function rubblePressure(field,actors,pieces,terrainH,dt,impact){
  for(const a of actors){
    setHeroCapsule(cap,a);
    const feet=Math.min(cap.a.y,cap.b.y)-cap.radius-terrainH(a.pos.x,a.pos.z);
    a.load=field.sample(a.pos.x,a.pos.z,feet,cap.radius);
  }
  for(const p of pieces.values()){
    if(!p.K.big||!p.alive)continue;
    const t=p.body.translation();
    for(const a of actors)a.load+=piecePressure(a,p,t,dt,impact);
    p.lastY=t.y;
  }
  for(const a of actors)a.pressure=Math.min(52,a.load*10);
}
