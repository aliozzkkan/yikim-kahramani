// İskeleler ve rıhtım mobilyaları yalnızca görseldir. OSM bina parsellerine,
// yol şeritlerine, bağlı teknelere ve gemi koridorlarına yerleştirilmezler.
import * as THREE from 'three';
import { WATER_Y } from './terrain.js?v=6';

// Yerel OSM'deki iskele girişleri. Kuzguncuk'ta çarşıya çıkan sahil yolu referans.
const STOPS = [
  ['Ortaköy', -661, -196, .35, .94],
  ['Beylerbeyi', 932, 56, -.48, -.88],
  ['Çengelköy', 1512, -610, -.89, .46],
  ['Kuzguncuk', -350, 965, -.64, -.77],
];
const sides = [-1,1];
const deck = WATER_Y + 1.31;
const clamp = (x,a,b) => Math.max(a,Math.min(b,x));
const rect = (x,z,minX,minZ,maxX,maxZ) => x>=minX && x<=maxX && z>=minZ && z<=maxZ;

// Uzamsal dizin yalnızca kurulumda kullanılır. Dar yaya yollarına giriş
// sağlanabilir, fakat bunların üstüne korkuluk ya da kulübe yerleştirilmez.
function clearances(scene,city) {
  const bins = new Map(), size = 32;
  function put(x,z,X,Z,test) {
    for(let i=Math.floor(x/size); i<=Math.floor(X/size); i++) {
      for(let j=Math.floor(z/size); j<=Math.floor(Z/size); j++) {
        const key=i*256+j;
        if (!bins.has(key)) bins.set(key,[]);
        bins.get(key).push(test);
      }
    }
  }
  function obstacle(x,z,rx,rz) {
    put(x-rx,z-rz,x+rx,z+rz,(a,b)=>rect(a,b,x-rx,z-rz,x+rx,z+rz));
  }
  function corridor(points,r,foot=false) {
    for(let i=1;i<points.length;i++) {
      const [x,z]=points[i-1], [X,Z]=points[i];
      const dx=X-x, dz=Z-z, len=dx*dx+dz*dz || 1;
      put(Math.min(x,X)-r,Math.min(z,Z)-r,Math.max(x,X)+r,Math.max(z,Z)+r,(a,b,access)=>{
        if (foot && access) return false;
        const t=clamp(((a-x)*dx+(b-z)*dz)/len,0,1);
        return (x+t*dx-a)**2+(z+t*dz-b)**2 < r*r;
      });
    }
  }
  for(const b of city.buildings) obstacle(b.x0+2*b.nx,b.z0+2*b.nz,2*b.nx+1.3,2*b.nz+1.3);
  for(const [x,z] of city.trees) obstacle(x,z,2.5,2.5);
  for(const r of city.roads) {
    const margin = r.c==='foot' ? .65 : r.c==='service' ? 1.2 : 3.9;
    corridor(r.pts,r.w*.5+margin,r.c==='foot');
  }
  // En geniş tankerin yarı eni 15 m. İskelelerle gövde arasında en az 10 m bırak.
  for(const route of city.lanes) corridor(route,25);
  const model=new THREE.Matrix4(), point=new THREE.Vector3();
  scene.traverse(o=>{
    if(!o.isInstancedMesh || !o.userData.moored) return;
    o.updateWorldMatrix(true,false);
    for(let i=0;i<o.count;i++){
      o.getMatrixAt(i,model);
      point.setFromMatrixPosition(model).applyMatrix4(o.matrixWorld);
      obstacle(point.x,point.z,7.8,7.8);
    }
  });
  return (x,z,access=false)=>{
    const tests=bins.get(Math.floor(x/size)*256+Math.floor(z/size));
    if(tests) for(const overlaps of tests) if(overlaps(x,z,access)) return false;
    return true;
  };
}

// Kıyı çizgisi, oyundaki deniz duvarıyla aynı 8 m hücre kenarlarını izler.
// Dar havuzları ve sınır dışındaki hücreleri atla.
function coastline(city,terrain) {
  const {w,h,x0,z0,cell,rows}=city.water, bounds=city.bounds;
  const result=[], grid=new Uint8Array(w*h);
  rows.forEach((r,j)=>{
    for(let i=0;i<r.length;i+=2) grid.fill(1,j*w+r[i],j*w+r[i]+r[i+1]);
  });
  function edge(i,j,nx,nz) {
    const x=x0+(i+.5-nx*.5)*cell, z=z0+(j+.5-nz*.5)*cell;
    if(!rect(x,z,bounds.minX+4,bounds.minZ+4,bounds.maxX-4,bounds.maxZ-4)) return;
    if(terrain.waterAt(x+nx*23,z+nz*23)<.9) return;
    result.push({x,z,nx,nz});
  }
  for(let j=1;j<h-1;j++) for(let i=1;i<w-1;i++) {
    const k=j*w+i;
    if(!grid[k]) continue;
    if(!grid[k-1]) edge(i,j,1,0);
    if(!grid[k+1]) edge(i,j,-1,0);
    if(!grid[k-w]) edge(i,j,0,1);
    if(!grid[k+w]) edge(i,j,0,-1);
  }
  return result;
}

function berth(edges,clear,terrain,stop,index) {
  const [name,x,z,nx,nz]=stop;
  const options=[];
  for(const e of edges) {
    const d=(x-e.x)**2+(z-e.z)**2;
    if(d>63**2 || nx*e.nx+nz*e.nz<.15) continue;
    for(const delta of [0,-.31,.31,-.58,.58]) {
      const yaw=Math.atan2(nx,nz)+delta, dx=Math.sin(yaw), dz=Math.cos(yaw);
      if(dx*e.nx+dz*e.nz<.45) continue;
      options.push({e,yaw,dx,dz,score:d+delta*delta*225});
    }
  }
  options.sort((a,b)=>a.score-b.score);
  for (const compact of [false,true]) {
    const length=compact ? 11 : 23, scale=compact ? .68 : 1;
    search: for(const {e,yaw,dx,dz} of options) {
      // Yaklaşım köprüsü en dar kesimde 4 m. Bekleme salonu tamamen su üzerinde.
      for(let t=-1;t<=length+Math.ceil(7*scale);t+=1) {
        const end=t<length-7*scale ? 2.4 : compact ? 9 : 12.5;
        const step=end===2.4 ? 1.2 : compact ? 1.125 : 1.25;
        for(let u=-end;u<=end+.01;u+=step) {
          const a=e.x+t*dx+u*dz, b=e.z+t*dz-u*dx;
          if(!clear(a,b,t<length-5*scale) || (t>=5 && terrain.waterAt(a,b)<.72)) continue search;
        }
      }
      return {name,index,x:e.x+length*dx,z:e.z+length*dz,dx,dz,yaw,scale,length};
    }
  }
}

// Aynı atlas bütün rıhtımlarda ve iskelelerde kullanılır.
const STONE=[0,0,256,256], WOOD=[256,0,256,256], TILE=[512,0,256,256];
const ARCH=[768,0,256,256], FLAG=[512,256,384,256], MENU=[512,512,256,256];
const BOARD=[768,512,256,256], DECK=[0,768,512,256], WHITE=[952,892,6,6], CLOCK=[896,256,128,128];
const SIGN=i=>[0,256+i*128,512,128];
function makeAtlas(low) {
  const c=document.createElement('canvas');
  c.width=c.height=low?512:1024;
  const g=c.getContext('2d');
  if(low) g.scale(.5,.5);
  function fill(color,x,y,w,h) {
    g.fillStyle=color; g.fillRect(x,y,w,h);
  }
  function text(value,x,y,size,color,maxWidth=478) {
    g.font='bold '+size+'px Arial, sans-serif';
    g.textAlign='center';
    g.fillStyle=color;
    g.fillText(value,x,y,maxWidth);
  }
  let seed=426;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  fill('#fff',0,0,1024,1024);
  fill('#5f5a51',0,0,256,256);
  for(let j=0;j<8;j++) for(let i=-1;i<4;i++) {
    const x=i*64+(j%2)*32, y=j*32;
    if(x<-32) continue;
    const b=Math.floor(140+rand()*47);
    fill('rgb('+b+','+(b-4)+','+(b-11)+')',Math.max(x,0),y,Math.min(63,255-x,x+63),30);
    fill('#e6d9bd99',Math.max(x,0),y,Math.min(63,255-x,x+63),2);
  }
  for(const [x,y,w,h] of [WOOD,DECK]) {
    fill('#423728',x,y,w,h);
    for(let j=0;j<16;j++) {
      const b=Math.floor(113+rand()*33);
      fill('rgb('+b+','+(b-25)+','+(b-53)+')',x,y+j*16,w,14.6);
      fill('#f3e2bf66',x,y+j*16,w,.9);
      for(let i=0;i<35;i++) fill(rand()<.5?'#3b1e131a':'#f1cc8a1a',x+rand()*(w-72),y+j*16+rand()*14,rand()*66,1);
      for(let i=0;i<w/128;i++) fill('#4d4239',x+i*128+(j%3)*32,y+j*16,2,15);
    }
  }
  // Alaturka kiremitlerin olukları ve bindirme gölgesi.
  for(let x=512;x<768;x+=8) {
    const grad=g.createLinearGradient(x,0,x+8,0);
    grad.addColorStop(0,'#592e20'); grad.addColorStop(.4,'#ba6038');
    grad.addColorStop(.63,'#df875a'); grad.addColorStop(1,'#8a3b23');
    fill(grad,x,0,8,256);
  }
  for(let j=0;j<12;j++) fill('#49221599',512,j*21,256,3);
  fill('#dfd4bb',768,0,256,256);
  g.beginPath(); g.arc(896,102,86,Math.PI,2*Math.PI);
  g.lineTo(982,230);g.lineTo(810,230);g.closePath();
  g.fillStyle='#1b494c';g.fill();g.lineWidth=12;g.strokeStyle='#316766';g.stroke();
  g.save();g.clip();
  const sky=g.createLinearGradient(0,50,0,206);
  sky.addColorStop(0,'#698a95');sky.addColorStop(.55,'#294553');sky.addColorStop(1,'#182e39');
  fill(sky,790,12,218,224);
  for(let x=810;x<987;x+=43) fill('#ecddba',x,90,4,145);
  for(let y=91;y<226;y+=47) fill('#eedfbd',803,y,190,4);
  for(let j=0;j<=6;j++) {
    const a=Math.PI*j/6;
    g.beginPath();g.moveTo(896,94);g.lineTo(896+96*Math.cos(a),94-96*Math.sin(a));
    g.lineWidth=3;g.strokeStyle='#f6eace';g.stroke();
  }
  g.restore();
  fill('#24605b',784,230,224,14);
  for(let i=0;i<STOPS.length;i++){
    const [,y]=SIGN(i);
    fill('#f4ebd4',0,y,512,128);fill('#173549',6,y+6,500,116);
    fill('#ae7e48',14,y+94,484,3);
    text(STOPS[i][0].toLocaleUpperCase('tr-TR'),256,y+80,67,'#fcf5e4');
    text('İ S T A N B U L   •   Ş E H İ R   H A T L A R I',256,y+116,17,'#f0d293');
  }
  fill('#bd1523',...FLAG);
  for(const [color,x,y,r] of [['#fff',645,384,66],['#bd1523',662,384,53]]) {
    g.fillStyle=color;g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.fill();
  }
  g.beginPath();
  for(let i=0;i<10;i++) {
    const a=Math.PI+i*Math.PI/5, r=i%2?12:31;
    g.lineTo(735+r*Math.cos(a),384+r*Math.sin(a));
  }
  g.closePath();g.fillStyle='white';g.fill();
  g.save();
  g.translate(960,320);
  fill('#225d60',-64,-64,128,128);
  for(const [color,r] of [['#bd9566',60],['#102b34',55],['#f8ecd4',50]]) {
    g.fillStyle=color;g.beginPath();g.arc(0,0,r,0,Math.PI*2);g.fill();
  }
  for(let i=0;i<12;i++) {
    fill('#20343a',-2,-47,4,10);g.rotate(Math.PI/6);
  }
  g.rotate(-Math.PI/3);fill('#152d38',-3,-30,6,33);
  g.rotate(2*Math.PI/3);fill('#152d38',-2,-42,4,46);
  g.restore();
  fill('#a83826',...MENU); fill('#f3dfba',518,518,244,244);fill('#902f21',523,523,234,234);
  text('SİMİT',640,606,70,'#ffe9b6',223);
  text('•  ÇAY  •',640,667,48,'#ffcf87',223);
  text('TAZE   •   SICAK',640,728,23,'#fff6e4',223);
  fill('#e9dfc3',...BOARD);fill('#184554',776,520,240,240);
  text('BOĞAZ HATTI',896,556,28,'#ffdd9a',216);
  for (let i=0;i<4;i++) {
    fill('#f4f0df',796,581+48*i,10,10);
    text(STOPS[i][0],898,595+i*48,24,'#fff',175);
  }
  const tex=new THREE.CanvasTexture(c);
  tex.colorSpace=THREE.SRGBColorSpace; tex.anisotropy=low?1:4;
  return tex;
}

const cream=0xede0c5, teal=0x225d60, timber=0x684739, iron=0x263639, bronze=0xb79253;
const white=0xffffff, roofEdge=0x713823, stone=0xa59e8a, ochre=0xe5a536;
const colors=new Map();

// Basit katılar ve desenli paneller için tek seferde renk, doku ve indis yazımı.
class Batch {
  xyz=[]; rgb=[]; uv=[]; indices=[];
  quad(a,b,c,d,color,map=WHITE,ao=1,taper=0) {
    const i=this.xyz.length/3;
    this.xyz.push(...a,...b,...c,...d);
    if(!colors.has(color)) colors.set(color,new THREE.Color(color));
    const {r,g,b:blue}=colors.get(color);
    for(let k=0;k<4;k++) this.rgb.push(r*ao,g*ao,blue*ao);
    const [x,y,w,h]=map;
    const u=(x+2)/1024, v=1-(y+h-2)/1024, U=(x+w-2)/1024, V=1-(y+2)/1024;
    const du=(U-u)*taper;
    this.uv.push(u,v,U,v,U-du,V,u+du,V);
    this.indices.push(i,i+1,i+2);
    if(d!==a && d!==c) this.indices.push(i,i+2,i+3);
  }
  front(x,y,z,w,h,map,side=1,color=white) {
    const a=x-side*w/2,b=x+side*w/2;
    this.quad([a,y,z],[b,y,z],[b,y+h,z],[a,y+h,z],color,map);
  }
  box(x,y,z,w,h,d,color=white,top=WHITE) {
    const a=x-w/2, b=x+w/2, l=y-h/2, u=y+h/2, near=z+d/2, far=z-d/2;
    this.quad([a,u,near],[b,u,near],[b,u,far],[a,u,far],color,top);
    this.quad([a,l,far],[b,l,far],[b,l,near],[a,l,near],color,WHITE,.46);
    for(const s of sides) {
      const X=s>0?b:a, Z=s>0?near:far, X2=s>0?a:b, Z2=s>0?far:near;
      this.quad([X,l,Z],[X,l,Z2],[X,u,Z2],[X,u,Z],color,WHITE,.83);
      this.quad([X2,l,Z],[X,l,Z],[X,u,Z],[X2,u,Z],color,WHITE,.91);
    }
  }
  // Koni gövde, direk ve metal palamar babası.
  post(x,y,z,r,h,R,color,n=8) {
    for(let i=0;i<n;i++){
      const a=i*2*Math.PI/n, b=(i+1)*2*Math.PI/n;
      const xa=Math.sin(a),za=Math.cos(a),xb=Math.sin(b),zb=Math.cos(b);
      const p=[x+xa*R,y+h,z+za*R],q=[x+xb*R,y+h,z+zb*R];
      this.quad([x+xa*r,y,z+za*r],[x+xb*r,y,z+zb*r],q,p,color);
      if(R) {
        const center=[x,y+h,z];
        this.quad(center,p,q,center,color);
      }
    }
  }
  ring(x,y,z,r,width,color,life=false) {
    const at=(a,k)=>[x+Math.sin(a)*k,y+Math.cos(a)*k,z];
    for(let i=0;i<16;i++){
      const a=i*Math.PI/8,b=(i+1)*Math.PI/8;
      this.quad(at(a,r),at(a,r-width),at(b,r-width),at(b,r),life&&i%4===0?cream:color);
    }
  }
  geometry() {
    const g=new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.Float32BufferAttribute(this.xyz,3));
    g.setAttribute('color',new THREE.Float32BufferAttribute(this.rgb,3));
    g.setAttribute('uv',new THREE.Float32BufferAttribute(this.uv,2));
    g.setIndex(this.indices);
    g.computeVertexNormals();
    g.computeBoundingSphere();
    return g;
  }
}

function bollard(m,x,z) {
  m.post(x,0,z,.24,.085,.24,iron);
  m.post(x,.085,z,.135,.29,.11,ochre);
  m.post(x,.36,z,.18,.075,.18,iron);
}
function lamp(m,x,z) {
  m.post(x,0,z,.175,.4,.125,iron);
  m.post(x,.37,z,.079,3.06,.053,iron);
  m.post(x,3.34,z,.11,.14,.17,bronze);
  m.post(x,3.48,z,.17,.43,.23,0xffda93,6);
  m.post(x,3.91,z,.32,.24,.035,teal,6);
  m.post(x,4.15,z,.05,.14,0,bronze);
}
function seat(m,x,z) {
  for(const s of sides) m.box(x+s*.84,.225,z,.11,.45,.57,iron);
  for(let i=0;i<3;i++) m.box(x,.47,z-.2+.2*i,2.18,.075,.17,timber);
  m.box(x,.78,z-.25,2.18,.27,.072,timber);
  for(const s of sides) m.box(x+s*.84,.65,z-.25,.07,.54,.085,iron);
}
function rails(m,x,z,width,alongZ=false) {
  const box=(u,y,w,h,d)=>alongZ?m.box(x,y,z+u,d,h,w,teal):m.box(x+u,y,z,w,h,d,teal);
  const count=Math.ceil(width/2.15);
  for(let i=0;i<=count;i++) box((i/count-.5)*width,.51,.083,1.02,.083);
  for(const h of [.34,.63,1.02]) box(0,h,width+.06,h===1.02 ? .078 : .045,.062);
}

// Kırma çatının mahyası ve çıkması birbirinden ayrı, eğimli kiremitler
// her cephede saçağa doğru akar.
function roof(m,x,y,z,w,d,h,tint=white) {
  const ridge=Math.max(.05,(w-d)/2), u=y+h;
  m.box(x,y-.12,z,w,.24,d,roofEdge);
  for(const s of sides) {
    const Z=z+s*d/2, X=x+s*w/2;
    const peak=[x+s*ridge,u,z];
    m.quad([x-s*w/2,y,Z],[X,y,Z],peak,[x-s*ridge,u,z],tint,TILE,1,.5-ridge/w);
    m.quad([X,y,Z],[X,y,z-s*d/2],peak,peak,tint,TILE,.81,.5);
  }
  m.box(x,u+.01,z,ridge*2+.25,.14,.2,roofEdge);
}

function lantern(solid,fine,index) {
  if(index===0 || index===2) {
    // Sekizgen kasnak, kurşun kaplama ve bakır bilezik.
    const metal=index===0 ? 0x548380 : 0x536270;
    solid.post(0,6.11,0,1.72,1.41,1.72,cream);
    solid.post(0,7.47,0,1.8,.14,1.85,bronze);
    solid.post(0,7.61,0,1.85,.52,1.56,metal,12);
    solid.post(0,8.13,0,1.56,.35,1.03,metal,12);
    solid.post(0,8.48,0,1.03,.2,.09,metal,12);
    for(const s of sides) {
      solid.front(0,6.29,s*1.74,1.18,1.18,CLOCK,s);
      for(const x of sides) fine.box(x*.65,6.88,s*1.57,.11,1.25,.16,teal);
    }
  } else {
    solid.box(0,7.06,0,4.25,1.13,1.95,cream);
    for(const s of sides) {
      solid.box(0,7.22,s*.98,3.88,.53,.1,teal);
      for(let i=-4;i<=4;i++) fine.box(i*.44,7.22,s*1.04,.069,.58,.05,cream);
      if(index===3) solid.front(0,6.72,s*1.09,.92,.92,CLOCK,s);
    }
    roof(solid,0,7.78,0,4.81,2.55,.86);
  }
  solid.post(0,8.63,0,.069,3,.049,bronze);
  fine.post(0,11.61,0,.116,.14,.05,bronze);
}
function jetty(pier) {
  const solid=new Batch(), fine=new Batch();
  const reach=(pier.length+1.2)/pier.scale;
  const length=reach-6.5, approach=-(reach+6.5)/2;
  // Tahta yaklaşım köprüsü ve kazıklara oturan yanaşma platformu.
  solid.box(0,-.245,approach,4.3,.48,length,timber);
  for(let j=0;j<4;j++) solid.box(0,-.035,-6.5-(j+.5)*length/4,4.25,.07,length/4,0xfaf8f5,WOOD);
  solid.box(0,-.37,0,24,.72,13,stone);
  for(let j=0;j<4;j++) for(let i=0;i<3;i++) solid.box((i-1)*7.97,-.06,(j-1.5)*3.24,7.97,.12,3.24,0xfffdf5,DECK);
  for(const s of sides) {
    rails(fine,s*2.02,approach,length-.5,true);
    rails(fine,s*11.74,0,12.4,true);
    rails(fine,s*7,-6.25,9.5);
    solid.box(0,-.32,s*6.52,24.3,.56,.24,timber);
    for(let x=-11;x<=11;x+=2.75) {
      solid.box(x,-1.65,s*6.18,.38,3.2,.44,iron);
      if(s>0) fine.ring(x,-.56,6.72,.49,.19,0x171f23);
    }
    for(let j=1;j<=3;j++) solid.box(s*1.85,-1.5,-6.5-j*length/4,.41,2.9,.41,iron);
    for(const x of [5.4,10.75]) bollard(fine,s*x,5.91);
    for(const z of [-5.2,4.5]) lamp(fine,s*10.86,z);
    fine.ring(s*10.86,1.2,4.63,.41,.135,0xe8421d,true);
    seat(fine,s*5.12,3.9);
    rails(fine,s*8.2,6.01,3.65);
    solid.box(s*8.2,.08,6.23,3.95,.08,.24,ochre);
  }
  // Ortası açık geçitli ahşap bekleme salonu. İki yandaki odaların kemerli
  // doğramaları ve çatı altı silmeleri üç yönden de görülebilir.
  for(const s of sides) {
    solid.box(s*4.43,1.82,0,5.36,3.64,6.2,cream);
    solid.box(s*4.43,.29,0,5.48,.58,6.34,teal);
    for(const dir of sides) {
      for(let i=0;i<3;i++) {
        const x=s*(2.69+i*1.73);
        solid.front(x,.53,dir*3.113,1.72,2.89,ARCH,dir);
        fine.box(x,.63,dir*3.15,1.59,.14,.19,teal);
      }
      fine.box(s*7.08,1.89,dir*3.12,.25,3.78,.23,teal);
      fine.box(s*1.75,1.89,dir*3.12,.25,3.78,.23,teal);
      for(const x of [1.31,6.74]) {
        solid.box(s*x,1.91,dir*3.89,.19,3.82,.19,teal);
        fine.box(s*x,.3,dir*3.89,.31,.6,.31,cream);
        fine.box(s*x,3.5,dir*3.89,.34,.24,.34,bronze);
        fine.box(s*x,3.73,dir*3.89,.62,.21,.43,teal);
      }
    }
    for(let j=-1;j<=1;j++) {
      const z=j*1.98, X=s*7.122;
      solid.quad([X,.51,z+s*.99],[X,.51,z-s*.99],[X,3.46,z-s*.99],[X,3.46,z+s*.99],white,ARCH);
    }
    if(s===(pier.index%2 ? 1 : -1)) {
      for(const dir of sides) fine.front(s*8.72,.72,1.2+dir*.08,1.42,1.68,BOARD,dir);
      fine.box(s*8.72,1.47,1.2,1.5,1.94,.09,teal);
      for(const post of sides) fine.box(s*8.72+post*.54,.4,1.2,.1,.8,.12,iron);
    }
  }
  solid.box(0,3.75,0,15.25,.43,8.24,teal);
  solid.box(0,4.03,0,15.69,.29,8.69,cream);
  solid.box(0,4.41,0,15.22,.52,8.18,teal);
  for(const s of sides){
    for(let i=-10;i<=10;i++) fine.box(i*.71,4.42,s*4.13,.26,.29,.16,cream);
    solid.box(0,4.1,s*4.57,7.18,1.62,.44,teal);
    solid.front(0,3.385,s*4.81,6.98,1.43,SIGN(pier.index),s);
  }
  roof(solid,0,4.87,0,16.44,9.34,2.1,[0xeddcbd,white,0xd2c7c0,0xd89f86][pier.index]);
  lantern(solid,fine,pier.index);

  // Seyyar simit arabası, gölgelik, camlı tezgâh ve çay ocağı.
  const x=pier.index%2 ? -9:9;
  fine.box(x,.55,-1,2.03,1.02,1.25,0xa32b20);
  fine.box(x,1.31,-1,1.94,.55,1.13,0x427078);
  fine.front(x,.17,-.36,.91,.81,MENU);
  fine.front(x,.17,-1.64,.91,.81,MENU,-1);
  for(const s of sides) {
    fine.box(x+s*.87,1.54,-1,.066,1.35,.066,bronze);
    fine.ring(x+s*.63,.29,-.31,.257,.085,iron);
  }
  for(let j=-4;j<=4;j++) fine.box(x+j*.27,2.14,-1,.27,.19,1.83,j%2 ? cream : 0xd12a24);
  fine.box(x,1.044,-1,2.13,.09,1.4,cream);
  return [solid.geometry(),fine.geometry()];
}

function promenade(kind) {
  const m=new Batch();
  m.box(0,-.73,.08,7.99,1.66,.52,stone);
  m.front(0,-1.32,.35,7.99,1.4,STONE);
  m.box(0,.077,-.34,7.96,.13,1.46,0xf2e6d1,STONE);
  if(kind===2) {
    for (const s of sides) {
      bollard(m,s*2.28,-.54);
      m.ring(s*2.28,-.59,.47,.5,.19,0x272829);
    }
  } else rails(m,0,-.23,7.47);
  if (kind===1) {
    m.box(0,.042,-1.9,6.4,.068,2.72,0xf3eadd,STONE);
    seat(m,-.68,-1.98);
    lamp(m,2.06,-2.03);
    m.ring(2.06,1.19,-1.87,.345,.12,0xe2491e,true);
    m.post(-2.56,.08,-2.2,.23,.78,.29,teal,7);
    m.post(-2.56,.86,-2.2,.3,.09,.31,iron,7);
  }
  return m.geometry();
}

function quayFurniture(scene,material,edges,clear,terrain,piers) {
  const sets=[0,1,2].map(kind=>{
    const mesh=new THREE.InstancedMesh(promenade(kind),material,96);
    mesh.name=['Kıyı korkuluğu','Rıhtım feneri','Palamar babaları'][kind];
    mesh.count=0; mesh.visible=false;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.receiveShadow=true;
    scene.add(mesh);
    return {mesh,sites:[]};
  });
  const lamps=[];
  sites: for(let i=0;i<edges.length;i++) {
    const {x,z,nx,nz}=edges[i];
    for(const p of piers){
      const v=(x-p.x)*p.dx+(z-p.z)*p.dz, u=(x-p.x)*p.dz-(z-p.z)*p.dx;
      if ((Math.abs(v)<10 && Math.abs(u)<16) || (Math.abs(u)<7 && v<0 && v> -p.length-6)) continue sites;
    }
    let wide=true;
    for(let j=-3;j<=3;j++) {
      const a=x+j*nz,b=z-j*nx;
      if(!clear(a-.72*nx,b-.72*nz) || terrain.waterAt(a-nx,b-nz)>.48) continue sites;
      if(!clear(a-3*nx,b-3*nz) || terrain.waterAt(a-3*nx,b-3*nz)>.21) wide=false;
    }
    const furnished=wide && !lamps.some(p=>(p.x-x)**2+(p.z-z)**2<22**2);
    if(furnished) lamps.push({x,z});
    const kind=furnished?1:i%5===0?2:0;
    const matrix=new THREE.Matrix4().makeRotationY(Math.atan2(nx,nz)).setPosition(x,0,z);
    sets[kind].sites.push({x,z,matrix});
  }
  // Yalnızca yakındaki mobilyaların dönüşümleri GPU'ya gider. Yüksekten
  // uçarken dar korkulukların ve fenerlerin üçgen maliyetini tamamen kaldır.
  return (camera,level)=>{
    const p=camera.position, r=[325,252,166,106][level], cap=[96,72,52,30][level];
    for(const {mesh,sites} of sets) {
      let n=0;
      if(p.y<r*.65) for(const site of sites) {
        if((site.x-p.x)**2+(site.z-p.z)**2>r*r) continue;
        mesh.setMatrixAt(n++,site.matrix);
        if(n===cap) break;
      }
      mesh.visible=n>0; mesh.count=n;
      if (n) { mesh.instanceMatrix.needsUpdate=true; mesh.computeBoundingSphere(); }
    }
  };
}

function flags(scene,map,piers) {
  const material=new THREE.MeshLambertMaterial({map,side:THREE.DoubleSide});
  const g=new THREE.PlaneGeometry(2.58,1.72,12,3);
  const {position,uv}=g.attributes, base=position.array.slice();
  position.setUsage(THREE.DynamicDrawUsage);
  for(let i=0;i<uv.count;i++) uv.setXY(i,(514+uv.getX(i)*380)/1024,(514+uv.getY(i)*252)/1024);
  g.boundingSphere=new THREE.Sphere(new THREE.Vector3(1.27,0,0),2.1);
  const mesh=new THREE.InstancedMesh(g,material,piers.length);
  piers.forEach((p,i)=>mesh.setMatrixAt(i,new THREE.Matrix4().makeRotationY(-.28).setPosition(p.x,deck+10.61,p.z)));
  mesh.name='İskele sancakları';
  scene.add(mesh);
  let phase=0,elapsed=0;
  return (visible,dt)=>{
    mesh.visible=visible;
    if(!visible) return;
    elapsed+=dt;
    if(elapsed<1/24 && phase) return;
    phase+=Math.min(.1,elapsed)*5.3; elapsed=0;
    for(let i=0;i<position.count;i++) {
      const x=base[3*i]+1.29, y=base[3*i+1], u=x/2.58;
      const f=x*4.6-phase+y*.34;
      position.setXYZ(i,x,y-.19*u+.072*u*Math.sin(f),(.18+.17*u)*Math.sin(f)*u+.05*u*Math.cos(f*2.3));
    }
    position.needsUpdate=true;
    g.computeVertexNormals();
  };
}

export function buildBosphorus(scene,CITY,TERR,tier=1,toon=false) {
  if(!CITY.water) return {piers:[],update(){}};
  const edges=coastline(CITY,TERR);
  const clear=clearances(scene,CITY);
  const piers=STOPS.map((stop,i)=>berth(edges,clear,TERR,stop,i)).filter(Boolean);
  const map=makeAtlas(tier>=2);
  const material=new THREE.MeshLambertMaterial({map,vertexColors:true,color:toon?0xfff7ed:0xf0f0ef});
  const stations=piers.map(p=>{
    const parts=jetty(p).map((geometry,i)=>{
      const mesh=new THREE.Mesh(geometry,material);
      mesh.name=p.name+' İskelesi'+(i?' · Donanım':'');
      mesh.position.set(p.x,deck,p.z);
      mesh.rotation.y=p.yaw;
      mesh.scale.set(p.scale,1,p.scale);
      mesh.receiveShadow=true;
      scene.add(mesh);
      return mesh;
    });
    return {p,parts};
  });
  const coastalUpdate=quayFurniture(scene,material,edges,clear,TERR,piers);
  const animateFlags=flags(scene,map,piers);
  const previous=new THREE.Vector3();
  let lastLevel=-1, showFlags=false;
  function update(camera,dt,level=tier) {
    level=clamp(level,0,3);
    const pos=camera.position;
    if(level!==lastLevel || previous.distanceToSquared(pos)>16*16) {
      previous.copy(pos); lastLevel=level;
      coastalUpdate(camera,level);
      showFlags=false;
      for(const {p,parts} of stations) {
        const dist2=(p.x-pos.x)**2+(p.z-pos.z)**2+pos.y*pos.y;
        parts[0].visible=dist2<[1300,1050,790,540][level]**2;
        parts[0].castShadow=level<2 && dist2<158**2;
        parts[1].visible=dist2<[340,248,165,99][level]**2;
        if(dist2<[670,525,420,220][level]**2) showFlags=true;
      }
    }
    animateFlags(showFlags,dt);
  }
  return {piers,update};
}
