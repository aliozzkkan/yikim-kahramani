// Oturan parçaların izdüşümü, Rapier'deki serbest parçalar
// ve hâlâ birlikte düşen katlar üç ayrı evredir. Aynı beton iki kez sayılmaz.
import {Matrix4,Quaternion,Vector3} from './vendor/three.module.min.js';
import {makeCapsule,setHeroCapsule} from './hero-hitbox.js?v=171';

const step=.5, maxHeight=2.45;
const shift=4, size=1<<shift, mask=size-1, cells=size*size;
const cell=v=>Math.floor(v/step);
const coord=i=>(i+.5)*step;
const offset=(i,j)=>(j&mask)*size+(i&mask);
const clamp=v=>Math.max(0,Math.min(1,v));

export function rubbleField(){
  // 8 × 8 m karolar. İlk isabette 2 KiB ayrılır. İlk yarı metre, ikinci
  // yarı ton/m². Okuma boş bir karoyu oluşturmaz. İşaretli kaydırma
  // negatif hücreleri de aşağı yuvarlar (-1 → karo -1, hücre 15).
  const rows=new Map();
  let tileCount=0,lastX,lastZ,last;
  function clear(){
    rows.clear();
    tileCount=0;
    lastX=lastZ=last=undefined;
  }
  function tileAt(i,j,write=false){
    const tx=i>>shift,tz=j>>shift;
    if(tx===lastX&&tz===lastZ&&(!write||last))return last;
    let row=rows.get(tz);
    let tile=row?.get(tx);
    if(!tile&&write){
      if(!row)rows.set(tz,row=new Map());
      row.set(tx,tile=new Float32Array(cells*2));
      tileCount++;
    }
    lastX=tx;lastZ=tz;last=tile;
    return tile;
  }
  function deposit(i,j,h,rho){
    const tile=tileAt(i,j,true),k=offset(i,j),base=tile[k];
    tile[k]=Math.min(maxHeight,base+h);
    tile[k+cells]+=h*rho;
    return base;
  }
  // Önce temas düzlemini oku, yükü yalnızca inişte kaydet. Her iki
  // işlemde de eğik ve dar parçalar aynı hücreleri örneklemeli.
  function baseAt(x,z,w,d,yaw){
    return tileCount?lay(x,z,w,d,1,yaw,0,false):0;
  }
  function lay(x,z,w,d,h,yaw,rho,write=true){
    if(!(w>0&&d>0&&h>0)||!Number.isFinite(x+z+w+d+h+yaw+rho))return 0;
    const c=Math.cos(yaw),s=Math.sin(yaw);
    const rx=(Math.abs(c)*w+Math.abs(s)*d)*.5,rz=(Math.abs(s)*w+Math.abs(c)*d)*.5;
    const thickness=h*Math.min(1,w/step)*Math.min(1,d/step);
    const right=cell(x+rx),end=cell(z+rz);
    let count=0,base=0;
    for(let j=cell(z-rz);j<=end;j++){
      for(let i=cell(x-rx);i<=right;i++){
        const dx=coord(i)-x,dz=coord(j)-z;
        if(Math.abs(c*dx-s*dz)>w*.5||Math.abs(s*dx+c*dz)>d*.5)continue;
        base+=write?deposit(i,j,thickness,rho):height(i,j);
        count++;
      }
    }
    if(count)return base/count;
    // İki hücre merkezinin arasına düşen ince kirişin yükünü uzun
    // ekseni boyunca paylaştır. Küçük bir kırıntı tek hücrede kalır.
    const alongX=w>=d,length=Math.max(w,d),n=Math.ceil(length/step);
    const portion=h*w*d/(n*step*step);
    let prevI,prevJ,prior;
    for(let k=0;k<n;k++){
      const t=((k+.5)/n-.5)*length;
      const i=cell(x+(alongX?c:s)*t),j=cell(z+(alongX?-s:c)*t);
      const value=write?deposit(i,j,portion,rho):height(i,j);
      if(i!==prevI||j!==prevJ)prior=value;
      base+=prior;
      prevI=i;prevJ=j;
    }
    return base/n;
  }
  function height(i,j){
    const tile=tileAt(i,j);
    return tile?tile[offset(i,j)]:0;
  }
  // Zemin üstündeki yerleşmiş moloz yüksekliği. Örnekler hücre
  // merkezindedir. Karo sınırlarında da aynı dört komşu kullanılır.
  function support(x,z){
    if(!tileCount)return 0;
    const u=x/step-.5,v=z/step-.5,i=Math.floor(u),j=Math.floor(v);
    const dx=u-i,dz=v-j;
    const a=height(i,j)*(1-dx)+height(i+1,j)*dx;
    const b=height(i,j+1)*(1-dx)+height(i+1,j+1)*dx;
    return Math.min(maxHeight,a*(1-dz)+b*dz);
  }
  function sample(x,z,feet,r){
    if(!tileCount)return 0;
    // Gövdenin bir kenarı yığının dışına çıktığında basınç da azalır.
    let total=0;
    for(let i=0;i<5;i++){
      const u=cell(x+(i===1?r:i===2?-r:0)),v=cell(z+(i===3?r:i===4?-r:0));
      const tile=tileAt(u,v);
      if(!tile)continue;
      const k=offset(u,v),depth=tile[k]-Math.max(0,feet);
      if(depth>.17)total+=tile[k+cells]*clamp((depth-.17)/.55)*depth/tile[k];
    }
    return total/5;
  }
  return {lay,baseAt,maxHeight,sample,support,clear,get tileCount(){return tileCount;}};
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
    if((!p.K.big&&!p.cutId)||!p.alive)continue;
    const t=p.body.translation();
    for(const a of actors)a.load+=piecePressure(a,p,t,dt,impact);
    p.lastY=t.y;
  }
  for(const a of actors)a.pressure=Math.min(52,a.load*10);
}
