// Yalnız ilk darbede açılır. Çekirdekler duvarın yerel metre koordinatında.
// Bir Voronoi kenarı komşu hücre ile paylaşılır. Tek bir köşede değmek bağ sayılmaz.
import {bisect} from './lab-cells.js?v=188';
export function section(width,height,seed,pitch=.16){
  const nx=Math.ceil(width/pitch),ny=Math.ceil(height/pitch);
  const dx=width/nx,dy=height/ny,X=width/2,Y=height/2;
  const jitter=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296-.5)*.54;
  const cells=Array.from({length:nx*ny},(_,i)=>({
    i,p:[-X+dx*(i%nx+.5+jitter()),-Y+dy*(Math.floor(i/nx)+.5+jitter())],edges:[],live:true
  }));
  const edges=new Map(),key=([x,y])=>Math.round(x*1e5)+','+Math.round(y*1e5);
  for(const c of cells){
    const x=c.i%nx,y=Math.floor(c.i/nx);
    let ring=[[-X,-Y],[X,-Y],[X,Y],[-X,Y]];
    for(let j=Math.max(0,y-2);j<=Math.min(y+2,ny-1);j++){
      for(let k=Math.max(0,x-2);k<=Math.min(x+2,nx-1);k++){
        const b=cells[j*nx+k];
        if(b!==c)ring=bisect(ring,c.p,b.p);
      }
    }
    c.ring=ring;c.area=0;
    ring.forEach((a,i)=>{
      const b=ring[(i+1)%ring.length],first=key(a),last=key(b),other=edges.get(last+';'+first);
      c.area+=(a[0]*b[1]-b[0]*a[1])*.5;
      const edge={a,b,other:other?.cell};
      c.edges.push(edge);
      if(other)other.edge.other=c;
      else edges.set(first+';'+last,{cell:c,edge});
    });
  }
  for(const c of cells)c.anchor=c.edges.some(e=>!e.other);
  return {width,height,cells,nx,ny,dx,dy,remaining:width*height};
}
export function occupied(w,x,y){
  const ix=Math.floor((x+w.width*.5)/w.dx),iy=Math.floor((y+w.height*.5)/w.dy);
  for(let i=Math.max(0,ix-1);i<=Math.min(w.nx-1,ix+1);i++){
    for(let j=Math.max(0,iy-1);j<=Math.min(w.ny-1,iy+1);j++){
      const c=w.cells[j*w.nx+i];
      if(c.live&&c.edges.every(({a,b})=>(x-a[0])*(b[1]-a[1])<=(y-a[1])*(b[0]-a[0])+1e-8))return true;
    }
  }
  return false;
}
// Işının ardışık iki temasını bir kapsülle kes. Tek bir karedeki fare
// hareketinin oluşturduğu atlamalar, kesitin ortasında köprü bırakmasın.
export function incise(w,x,y,r,prev){
  const ax=prev?.x??x,ay=prev?.y??y,dx=x-ax,dy=y-ay,l2=dx*dx+dy*dy;
  const broken=[],islands=[];
  for(const c of w.cells)if(c.live){
    const u=c.p[0]-ax,v=c.p[1]-ay;
    const t=l2?Math.min(1,Math.max(0,(u*dx+v*dy)/l2)):0;
    if((u-t*dx)**2+(v-t*dy)**2>r*r)continue;
    broken.push(c);c.live=false;w.remaining-=c.area;
  }
  if(broken.length){
    const seen=new Set();
    for(const c of w.cells)if(c.live&&!seen.has(c)){
      const group=[c];seen.add(c);
      let supported=false;
      for(const part of group){
        supported||=part.anchor;
        for(const {other} of part.edges)if(other?.live&&!seen.has(other)){
          seen.add(other);group.push(other);
        }
      }
      if(!supported){
        for(const s of group){s.live=false;w.remaining-=s.area;}
        islands.push(group);
      }
    }
  }
  return {broken,islands};
}
// Both the visible skin and Rapier collider use this closed, indexed shell.
// Only cut edges get the terracotta and plaster cross section.
export function skin(cells,thickness,offsetX=0,offsetY=0){
  const xyz=[],index=[],color=[],set=new Set(cells);
  const z=thickness*.5;
  const point=(v,d,k)=>{xyz.push(v[0]-offsetX,v[1]-offsetY,d);color.push(k);return color.length-1;};
  for(const c of cells){
    for(const dir of [1,-1]){
      const start=color.length;
      for(const a of c.ring)point(a,dir*z,0);
      for(let j=2;j<c.ring.length;j++){
        if(dir>0)index.push(start,start+j-1,start+j);
        else index.push(start,start+j,start+j-1);
      }
    }
    for(const {a,b,other} of c.edges)if(!set.has(other)){
      const layers=other?[[-z,-.71*z,1],[-.71*z,.73*z,2],[.73*z,z,1]]:[[-z,z,0]];
      for(const [lo,hi,k] of layers){
        const i=point(a,lo,k);point(b,lo,k);point(b,hi,k);point(a,hi,k);
        index.push(i,i+1,i+2,i,i+2,i+3);
      }
    }
  }
  return {xyz:new Float32Array(xyz),index:new Uint32Array(index),color:new Uint8Array(color)};
}

// Çember yüzeye aittir. İki taraftan bakıldığında da yalnız sağlam
// malzemeye denk gelen yaylar çizilir. Her dilim için iki örnek.
export const guideSteps=112;
export function guideGaps(w){
  let arcs='';
  for(let i=0;i<guideSteps;i++){
    const angle=(i+.25)*Math.PI*2/guideSteps,next=angle+Math.PI/guideSteps;
    const solid=a=>occupied(w,1.03*Math.cos(a),1.03*Math.sin(a));
    arcs+=solid(angle)||solid(next)?'1':'0';
  }
  return arcs;
}
