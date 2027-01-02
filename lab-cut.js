// Yalnız ilk darbede açılır. Çekirdekler duvarın yerel metre koordinatında.
// Bir Voronoi kenarı komşu hücre ile paylaşılır. Tek bir köşede değmek bağ sayılmaz.
import {bisect} from './lab-cells.js?v=188';
export function section(width,height,seed,pitch=.16,seamed=false){
  const nx=Math.ceil(width/pitch),ny=Math.ceil(height/pitch);
  const dx=width/nx,dy=height/ny,X=width/2,Y=height/2;
  const jitter=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296-.5)*.54;
  const offset=i=>seamed&&(i%nx===0||i%nx===nx-1||i<nx||i>=nx*(ny-1))?0:jitter();
  const cells=Array.from({length:nx*ny},(_,i)=>({
    i,p:[-X+dx*(i%nx+.5+offset(i)),-Y+dy*(Math.floor(i/nx)+.5+offset(i))],edges:[],live:true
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
  if(w.patches)return w.patches.some(t=>x>=t.x0-1e-7&&x<=t.x0+t.width+1e-7&&
    y>=t.y0-1e-7&&y<=t.y0+t.height+1e-7&&occupied(t,x,y));
  const ix=Math.floor((x-(w.x0??-w.width*.5))/w.dx),iy=Math.floor((y-(w.y0??-w.height*.5))/w.dy);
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
    for(const group of connectedGroups(w)){
      const supported=group.some(c=>c.anchor);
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
export function guideGaps(w,trial){
  let arcs='';
  for(let i=0;i<guideSteps;i++){
    const angle=(i+.25)*Math.PI*2/guideSteps,next=angle+Math.PI/guideSteps;
    const r=trial?.radius??1.03;
    const solid=trial?.line?a=>trial.vertical?occupied(w,0,.436*(a/(2*Math.PI)-.5)):occupied(w,.53*(a/(2*Math.PI)-.5),0):a=>occupied(w,r*Math.cos(a),r*Math.sin(a));
    arcs+=solid(angle)||solid(next)?'1':'0';
  }
  return arcs;
}

// Cephe modüllerinde pencere geometrisini daraltmadan hücre sınırlarını
// birbirine bağla. Aynı sıradaki komşuların kenar örnekleri çakışır.
export function facadeSection(width,height,st,items,seed,pitch){
  const cells=[],patches=[],pairs=new Map();
  const dx=width/st.cols;
  const point=p=>Math.round(p[0]*1e5)+','+Math.round(p[1]*1e5);
  let y=-height*.5,remaining=0;
  for(let r=0;r<st.rows.length;r++){
    const dy=height*st.rows[r];
    for(const it of items){
      if(it.r!==r||!it.alive)continue;
      const x=it.c*dx-width*.5;
      const tile=section(dx,dy,seed+113*r+it.c,pitch,true);
      tile.x0=x;tile.y0=y;tile.item=it;
      patches.push(tile);
      for(const c of tile.cells){
        c.i=cells.length;c.owner=it;
        c.p[0]+=x+dx*.5;c.p[1]+=y+dy*.5;
        for(const pt of c.ring){pt[0]+=x+dx*.5;pt[1]+=y+dy*.5;}
        cells.push(c);remaining+=c.area;
        for(const edge of c.edges)if(!edge.other){
          const a=point(edge.a),b=point(edge.b),pair=pairs.get(b+';'+a);
          if(pair){edge.other=pair.c;pair.edge.other=c;}
          else pairs.set(a+';'+b,{edge,c});
        }
      }
    }
    y+=dy;
  }
  const w={patches,cells,width,height,remaining};
  markSupports(w,'facade');
  return w;
}

// Bir serbest kenar (ör. pencerenin iç kenarı) mesnet değildir.
export function markSupports(w,kind,mask=15){
  for(const c of w.cells){
    let sides=0;
    for(const {a,b,other} of c.edges)if(!other){
      const x=(a[0]+b[0])*.5,y=(a[1]+b[1])*.5;
      if(Math.abs(x+w.width*.5)<1e-6)sides|=1;
      if(Math.abs(x-w.width*.5)<1e-6)sides|=2;
      if(Math.abs(y+w.height*.5)<1e-6)sides|=4;
      if(Math.abs(y-w.height*.5)<1e-6)sides|=8;
    }
    c.sides=sides;
    c.anchor=!!(sides&(kind==='col'?12:kind==='beam'?3:mask));
  }
}

export function connectedGroups(w,owner){
  const seen=new Set(),groups=[];
  for(const c of w.cells)if(c.live&&(!owner||c.owner===owner)&&!seen.has(c)){
    const group=[c];seen.add(c);
    for(const part of group){
      for(const {other} of part.edges)if(other?.live&&(!owner||other.owner===owner)&&!seen.has(other)){
        seen.add(other);group.push(other);
      }
    }
    groups.push(group);
  }
  return groups;
}

// En zayıf yatay kesiti çokgenlerin yatay kesişimlerinden bul.
// Uçlardan yalnız birine bağlı bir çıkıntı eksenel kuvvet iletmez.
export function columnCapacity(w){
  const n=2*w.ny,step=w.height/n,spans=new Float64Array(n);
  let path=false;
  for(const group of connectedGroups(w)){
    if(!group.some(c=>c.sides&4)||!group.some(c=>c.sides&8))continue;
    path=true;
    for(const c of group){
      let bottom=Infinity,top=-Infinity;
      for(const [,y] of c.ring){bottom=Math.min(bottom,y);top=Math.max(top,y);}
      for(let i=Math.max(0,Math.floor((bottom+w.height/2)/step));i<n;i++){
        const y=(i+.5)*step-w.height*.5;
        if(y>=top)break;
        let low=Infinity,high=-Infinity;
        for(const {a,b} of c.edges)if((a[1]>y)!==(b[1]>y)){
          const x=a[0]+(y-a[1])*(b[0]-a[0])/(b[1]-a[1]);
          low=Math.min(low,x);high=Math.max(high,x);
        }
        if(high>low)spans[i]+=high-low;
      }
    }
  }
  return path?Math.min(1,Math.min(...spans)/w.width):0;
}

// XZ döşemesinin kenarlarından hangilerinde kirişe temas kalmış?
export function slabEdges(w){
  let mask=0;
  for(const cell of w.cells)if(cell.live)mask|=cell.sides;
  return mask;
}
