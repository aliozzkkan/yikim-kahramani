// Midtown'un yakın plan ayrıntıları. Bütün kavşaklar tek örneklemeli çizim,
// meydanlar ve park ise yalnızca yakındaki dizinleri içeren ikinci bir çizim.
import * as THREE from './vendor/three.module.min.js';

const PI = Math.PI, half = PI / 2, tau = 2 * PI;
const metal = 0x8a9192, zinc = 0xb2b6b7, iron = 0x283332, green = 0x1e4e40;
const stone = 0xbcb4a1, gold = 0xf5a91a;

// Oyundaki eksenlere döndürülmüş OSM düğümleri. Aynı noktayı paylaşmayan
// altgeçit ve üstgeçitlere trafik ışığı yerleştirme.
function junctions(city) {
  const nodes = new Map();
  for (const r of city.roads) {
    if (!['minor','major'].includes(r.c) || !r.name || r.name.includes('Tunnel')) continue;
    r.pts.forEach(([x,z],i,p) => {
      const [a,b] = p[i+1] || p[i-1] || [x,z];
      const u = Math.abs(x-a), v = Math.abs(z-b);
      if (Math.min(u,v) >= .12*Math.max(u,v)) return;
      const key = Math.round(x)+','+Math.round(z);
      if (!nodes.has(key)) nodes.set(key,{x,z});
      const n = nodes.get(key), axis = u>v ? 'st' : 'av';
      if (!n[axis] || n[axis].w < r.w) {
        const name = r.name.replace(/^East /,'E ').replace(/^West /,'W ')
          .replace(/(\d)(st|nd|rd|th) /,'$1 ').replace(/Street$/,'St').replace(/Avenue$/,'Av');
        n[axis] = {name,w:r.w};
      }
    });
  }
  return [...nodes.values()].filter(n=>n.st && n.av);
}

// Her nesnenin yaya alanına sığdığını bina, ağaç, yol ve önceden yerleştirilen
// nesnelerin sınırlarıyla sınar. Izgara yalnızca sahne kurulumunda kullanılır.
function occupancy(city,props=[]) {
  const grid = new Map();
  const cell = x => Math.floor(x/32);
  function visit(x,z,w,d,fn) {
    for(let i=cell(x-w); i<=cell(x+w); i++) for(let j=cell(z-d); j<=cell(z+d); j++)
      if(fn(i*512+j)) return true;
    return false;
  }
  function add(x,z,w,d,road) {
    const rect = {x,z,w,d,road};
    visit(x,z,w,d,key=>{
      if(!grid.has(key)) grid.set(key,[]);
      grid.get(key).push(rect);
    });
  }
  for(const b of city.buildings) add(b.x0+b.nx*2,b.z0+b.nz*2,b.nx*2+.32,b.nz*2+.32);
  for(const [x,z] of city.trees) add(x,z,.48,.48);
  for(const {src,view} of props) {
    if(view.name!=='palm' && view.name!=='lamp') continue;
    const m=src.instanceMatrix.array, radius=view.name==='lamp'?.21:.44;
    for(let i=0;i<src.count*16;i+=16)
      if(m[i] || m[i+2]) add(m[i+12],m[i+14],radius,radius);
  }
  for(const r of city.roads) {
    if(r.c==='foot' || r.name?.includes('Tunnel')) continue;
    for(let i=1; i<r.pts.length; i++) {
      const [x,z]=r.pts[i-1], [a,b]=r.pts[i];
      const l=Math.hypot(a-x,b-z);
      if(l<.01) continue;
      const u=(a-x)/l, v=(b-z)/l, radius=r.w*.5+.08;
      add((x+a)*.5,(z+b)*.5,Math.abs(a-x)*.5+Math.abs(v)*radius,Math.abs(b-z)*.5+Math.abs(u)*radius,
        {u,v,radius,half:l*.5});
    }
  }
  return (x,z,w,d,yaw=0)=>{
    const c=Math.abs(Math.cos(yaw)),s=Math.abs(Math.sin(yaw));
    const hw=(w*c+d*s)*.5, hd=(d*c+w*s)*.5;
    const blocked=visit(x,z,hw,hd,key=>{
      const entries=grid.get(key);
      if(entries) for(const o of entries) {
        const dx=x-o.x,dz=z-o.z;
        if(Math.abs(dx)>=o.w+hw || Math.abs(dz)>=o.d+hd) continue;
        // Dikdörtgen yol parçasının iki yerel eksenini de kontrol et (Broadway).
        if(o.road) {
          const {u,v,radius,half}=o.road;
          if(Math.abs(dx*v-dz*u)>radius+hw*Math.abs(v)+hd*Math.abs(u) ||
             Math.abs(dx*u+dz*v)>half+hw*Math.abs(u)+hd*Math.abs(v)) continue;
        }
        return true;
      }
    });
    if(!blocked) add(x,z,hw,hd);
    return !blocked;
  };
}

function signs(crossings,low) {
  const canvas=document.createElement('canvas');
  canvas.width=low?1024:2048; canvas.height=canvas.width/2;
  const g=canvas.getContext('2d'), uv=new Map();
  g.scale(canvas.width/2048,canvas.width/2048);
  g.fillStyle='#fff';g.fillRect(0,0,2048,1024);
  const fill=(color,x,y,w,h)=>{g.fillStyle=color;g.fillRect(x,y,w,h);};
  function type(text,x,y,px,color='#fff',w=228) {
    g.fillStyle=color; g.font='bold '+px+'px Arial, sans-serif';g.textAlign='center';g.textBaseline='middle';
    g.fillText(text,x,y,w);
  }
  function tile(id,i,w,h,bg,draw) {
    const x=i%8*256, y=(i>>3)*64;
    g.save();g.translate(x,y);fill(bg,0,0,w*256,h*64);draw();g.restore();
    uv.set(id,[(x+4)/2048,1-(y+h*64-4)/1024,(x+w*256-4)/2048,1-(y+4)/1024]);
  }
  let i=0;
  for(const {av,st} of crossings) for(const {name} of [av,st]) {
    if(uv.has(name)) continue;
    tile(name,i++,1,1,'#005739',()=>{
      g.strokeStyle='#e4f4e5';g.lineWidth=2;g.strokeRect(8,8,240,48);
      type(name,128,34,43);
    });
  }
  const routes={1:'#e53739',2:'#e53739',3:'#e53739',4:'#12854a',5:'#12854a',6:'#12854a',7:'#a42498',
    N:'#ffd311',R:'#ffd311',W:'#ffd311',Q:'#ffd311',B:'#fc6814',D:'#fc6814',F:'#fc6814',M:'#fc6814',S:'#687178'};
  ['Times Sq – 42 St','42 St – Bryant Park','Grand Central – 42 St','34 St – Herald Sq'].forEach((label,j)=>{
    tile('sub'+j,80+j*2,2,2,'#101319',()=>{
      fill('#e9ebe8',9,10,494,5);type(label,256,44,49,'#fcfcfb',482);
      const lines=['123NQRW7S','BDFM7','4567S','BDFMNQRW'][j];
      [...lines].forEach((id,k)=>{
        const x=256+(k-(lines.length-1)/2)*49;
        g.beginPath();g.arc(x,94,21,0,tau);g.fillStyle=routes[id];g.fill();
        type(id,x,96,30,'NQRW'.includes(id)?'#111':'#fff');
      });
    });
  });
  tile('news',96,1,1,'#203e4a',()=>type('NEWS • NYC',128,34,39));
  tile('taxi',97,1,1,'#ffc327',()=>type('Ⓣ  TAXI STAND',128,34,34,'#141617'));
  tile('park',98,1,1,'#18432d',()=>type('BRYANT PARK',128,34,32));
  tile('plaza',99,1,1,'#ad172f',()=>type('TIMES SQUARE',128,34,33));
  tile('newsstand',100,1,4,'#172027',()=>{
    const palette=['#d5d2c9','#a4bbc2','#ce7b49','#dec663','#c0c0a1','#d24b44'];
    for(let j=0;j<4;j++) for(let k=0;k<6;k++) {
      const x=9+k*40,y=10+j*61;
      fill(palette[(j*5+k)%6],x,y,37,51);
      type(['CITY','Post','LIVE','News'][j],x+18,y+7,12,'#112331',34);
      fill(palette[(j*5+k+3)%6],x+3,y+14,22,21);
      for(let a=0;a<3;a++) fill('#535153',x+3,y+38+a*4,31,2);
      fill('#8d9c9e',x,y+52,40,4);
    }
  });
  tile('stairs',101,1,4,'#080b0f',()=>{
    for(let j=0;j<16;j++){
      g.globalAlpha=(j/16)**1.8;
      fill('#656760',0,j*16,256,13);fill('#c5c2b7',0,j*16+12,256,2);
    }
    g.globalAlpha=1;fill('#e5ac48',0,238,256,11);
  });
  tile('lawn',102,2,4,'#52753b',()=>{
    for(let k=0;k<15;k++) fill(k%2?'#52743d':'#587b40',k*36,0,36,256);
    let seed=53;
    for(let k=0;k<10600;k++) {
      seed=Math.imul(seed,1664525)+1013904223|0;
      fill(k%2?'#76914955':'#29461e33',seed&511,(seed>>>16)&255,2,1);
    }
  });
  // Yaya sinyalinin iki durumu yan yana, süreyi sinyal direğiyle paylaşır.
  for(let i=0;i<2;i++) tile(i?'stop':'walk',104+i,1,1,'#161c21',()=>{
    g.scale(4,1);
    if(i) {
      fill('#ff7432',20,26,24,24);
      for(let j=0;j<4;j++) fill('#ff7432',20+j*6,11+Math.abs(2-j)*2,4,20);
      g.rotate(-.4);fill('#ff7432',-1,33,7,16);
    } else {
      g.beginPath();g.arc(31,16,6,0,tau);g.fillStyle='#fff';g.fill();
      g.strokeStyle='#fff';g.lineWidth=5;g.lineJoin='round';
      g.beginPath();g.moveTo(16,33);g.lineTo(30,25);g.lineTo(45,34);
      g.moveTo(30,24);g.lineTo(30,36);g.lineTo(18,50);
      g.moveTo(30,36);g.lineTo(42,50);g.stroke();
    }
  });
  tile('pool',106,2,3,'#417b86',()=>{
    for(let j=0;j<110;j++) {
      g.strokeStyle=j%2?'#96d9de40':'#c5fbf52c';
      g.lineWidth=j%3+1;
      g.beginPath();
      for(let x=0;x<=512;x+=5)
        g.lineTo(x,j*1.86+8*Math.sin(.046*x+j*.15)+3*Math.sin(.21*x-j*.41));
      g.stroke();
    }
    for(let j=0;j<14;j++) for(const r of [5,10,16]) {
      g.beginPath();g.ellipse(256+158*Math.cos(j*tau/14),96+58*Math.sin(j*tau/14),r*2.61,r,0,0,tau);
      g.strokeStyle='#e8ffff70';g.lineWidth=1.5;g.stroke();
    }
  });
  const map=new THREE.CanvasTexture(canvas);
  map.colorSpace=THREE.SRGBColorSpace; map.anisotropy=low?1:4;
  return {uv,map};
}

// Yerel eksende yüzleri doğrudan tek dizine yazar. Her küçük perçin veya
// trabzan için ayrı bir Three.js geometrisi ve malzemesi oluşturulmaz.
function parts(uv) {
  const positions=[], colors=[], textures=[], special=[], indices=[];
  const solid=[.08,.1,.08,.1], color=new THREE.Color();
  let x0=0,z0=0,c=1,s=0;
  function at(x,z,yaw=0) { x0=x;z0=z;c=Math.cos(yaw);s=Math.sin(yaw); }
  function face(col,a,b,d,e,tile,fx=0) {
    const i=positions.length/3, [u,v,r,t]=tile?uv.get(tile):solid;
    color.setHex(col);
    for(const [x,y,z] of e?[a,b,d,e]:[a,b,d]) {
      positions.push(x0+x*c+z*s,y,z0+z*c-x*s);
      colors.push(color.r,color.g,color.b);
      special.push(fx);
    }
    if(tile==='lawn') {
      for(const [x,,z] of [a,b,d]) textures.push(u+(x+73)/89*(r-u),t-(z-18)/56*(t-v));
    } else if(tile==='pool') {
      for(const [x,,z] of [a,b,d]) textures.push(u+(.5+x/6)*(r-u),t-(.5+z/6)*(t-v));
    } else textures.push(u,v,r,v,r,t);
    indices.push(i,i+1,i+2);
    if(e) {textures.push(u,t);indices.push(i,i+2,i+3);}
  }
  function floor(x,y,z,w,d,col,tile) {
    const l=x-w*.5,r=x+w*.5,a=z-d*.5,b=z+d*.5;
    face(col,[l,y,b],[r,y,b],[r,y,a],[l,y,a],tile);
  }
  function panel(x,y,z,w,h,tile,dir=0,fx=0) {
    const dx=Math.cos(dir)*w*.5,dz=-Math.sin(dir)*w*.5,b=y-h*.5,t=y+h*.5;
    face(0xffffff,[x-dx,b,z-dz],[x+dx,b,z+dz],[x+dx,t,z+dz],[x-dx,t,z-dz],tile,fx);
  }
  function box(x,y,z,w,h,d,col) {
    const l=x-w*.5,r=x+w*.5,a=z-d*.5,b=z+d*.5,k=y-h*.5,t=y+h*.5;
    const A=[l,k,b],B=[r,k,b],C=[r,t,b],D=[l,t,b],E=[l,k,a],F=[r,k,a],G=[r,t,a],H=[l,t,a];
    face(col,A,B,C,D);face(col,F,E,H,G);face(col,B,F,G,C);face(col,E,A,D,H);
    face(col,D,C,G,H);if(k>.06)face(col,E,F,B,A);
  }
  function taper(x,y,z,base,top,h,col,n=8,cap=true,fx=0,texture) {
    let a=[x+base,y,z],b=[x+top,y+h,z];
    for(let i=1;i<=n;i++) {
      const c=Math.cos(i*tau/n),s=-Math.sin(i*tau/n);
      const d=[x+base*c,y,z+base*s],e=[x+top*c,y+h,z+top*s];
      const shade=Array.isArray(col)?col[i%col.length]:col;
      face(shade,a,d,e,top?b:null,null,fx);
      if(cap && top) face(shade,b,e,[x,y+h,z],null,texture,fx);
      a=d;b=e;
    }
  }
  // Eğimli küpeşte. Kesiti yatay izdüşüme dik tut.
  function rail(x,y,z,u,v,w,size,col) {
    const l=Math.hypot(u-x,w-z),dx=(w-z)*size*.5/l,dz=(x-u)*size*.5/l;
    const corners=(a,b,c)=>[[a+dx,b,c+dz],[a-dx,b,c-dz],[a-dx,b+size,c-dz],[a+dx,b+size,c+dz]];
    const A=corners(x,y,z),B=corners(u,v,w);
    for(let j=0;j<4;j++) face(col,A[j],B[j],B[(j+1)%4],A[(j+1)%4]);
  }
  function geometry() {
    const g=new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
    g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
    g.setAttribute('uv',new THREE.Float32BufferAttribute(textures,2));
    g.setAttribute('fx',new THREE.Float32BufferAttribute(special,1));
    g.setIndex(indices);g.computeVertexNormals();g.computeBoundingSphere();
    return g;
  }
  return {at,face,floor,panel,box,taper,rail,geometry,count:()=>indices.length};
}

function streetMaterial(map,clock,shade) {
  const mat=new THREE.MeshLambertMaterial({vertexColors:true,map});
  mat.onBeforeCompile=shader=>{
    shader.uniforms.streetClock=clock;
    shader.vertexShader=shader.vertexShader
      .replace('#include <common>',`#include <common>
        attribute float fx;
        uniform float streetClock;
        #ifdef USE_INSTANCING
          attribute vec4 labels;
          attribute float cycle;
        #endif`)
      .replace('#include <color_vertex>',`#include <color_vertex>
        #ifdef USE_INSTANCING
          if(fx == -1.) vMapUv+=labels.xy;
          if(fx == -2.) vMapUv+=labels.zw;
          if(fx == -4.) {
            if(mod(streetClock+cycle,36.)>12.) vMapUv.x+=.125;
            vColor*=2.;
          }
          if(fx>0.) {
            float phase=mod(streetClock+cycle,36.);
            float lit = phase<14. ? 3. : (phase<17. ? 2. : 1.);
            vColor *= (lit==fx) ? 6. : .08;
          }
        #else
          if(fx>0.) vColor *= fx;
        #endif`)
      .replace('#include <begin_vertex>',`#include <begin_vertex>
        if(fx == -3.) transformed.y+=.043*sin(position.x*7.+position.z*8.+streetClock*5.06145);
      `);
  };
  return shade?shade(mat):mat;
}

function signals(scene,material,uv,nodes,free) {
  const poles=[];
  for(const {x,z,av,st} of nodes) {
    const north=/^(1|3|6|8|10|Madison) Av$/.test(av.name);
    const east=parseInt(st.name.slice(2),10)%2===0;
    const busy=/ 42 | 34 /.test(st.name) || (x>-450 && x<20 && z>-475 && z<130);
    for(let i=0;i<4;i++) {
      const cross=i%2;
      if(!busy && i!==(cross?(east?1:3):(north?0:2))) continue;
      const sx=i===1||i===2?1:-1,sz=i<2?-1:1;
      const px=x+sx*(av.w*.5+2.85),pz=z+sz*(st.w*.5+2.85);
      if(!free(px,pz,.8,.8)) continue;
      const a=uv.get(cross?av.name:st.name),b=uv.get(cross?st.name:av.name);
      poles.push({px,pz,yaw:-i*half,cycle:cross*18+z*.018,a,b});
    }
  }
  const p=parts(uv),{box,taper,panel,rail,face}=p;
  taper(0,0,0,.25,.18,.56,metal,8);
  taper(0,.53,0,.103,.069,6.14,metal,8);
  rail(0,6.36,0,4.92,6.23,0,.089,metal);
  rail(0,5.12,0,3.06,6.26,0,.053,metal);
  box(4.66,6.11,0,.094,.34,.094,iron);
  box(4.66,5.46,0,.51,1.18,.28,gold);
  box(4.66,5.46,.14,.413,1.1,.03,0x42372b);
  for(let i=0;i<3;i++) {
    const y=5.82-i*.36;
    box(4.66,y+.145,.224,.327,.04,.21,gold);
    // Yuvarlak lensler ve siperlikler.
    for(let k=0;k<8;k++) {
      const v=j=>[4.66+.14*Math.cos(j*PI/4),y+.14*Math.sin(j*PI/4),.162];
      face([0xff1910,0xff9b03,0x14e992][i],[4.66,y,.162],v(k),v(k+1),null,null,i+1);
    }
  }
  box(.34,2.72,0,.56,.58,.32,gold);
  box(.34,2.72,.16,.48,.5,.04,iron);
  box(.34,2.98,.215,.56,.06,.21,gold);
  panel(.34,2.72,.188,.45,.45,'walk',0,-4);
  // İki yüzde de yazı soldan sağa okunur. Kavşağın adı örnek verisinden gelir.
  const placeholder=uv.keys().next().value;
  for(const k of [-1,1]) {
    panel(.99,4.36,.038*k,2.02,.46,placeholder,k>0?0:PI,-1);
    panel(.038*k,3.81,-.99,2.02,.46,placeholder,k*half,-2);
  }
  box(.99,4.36,0,2.03,.47,.052,metal);
  box(0,3.81,-.99,.052,.47,2.03,metal);

  const geometry=p.geometry(),cap=poles.length;
  const labels=new THREE.InstancedBufferAttribute(new Float32Array(4*cap),4);
  const cycle=new THREE.InstancedBufferAttribute(new Float32Array(cap),1);
  geometry.setAttribute('labels',labels);geometry.setAttribute('cycle',cycle);
  const mesh=new THREE.InstancedMesh(geometry,material,cap), m=new THREE.Matrix4();
  mesh.name='Midtown • Traffic';mesh.frustumCulled=false;mesh.receiveShadow=true;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.count=0;scene.add(mesh);
  const [u,v]=uv.get(placeholder);
  return (x,y,z,range)=>{
    let n=0;
    for(const p of poles) {
      if((p.px-x)**2+(p.pz-z)**2+y*y>range*range) continue;
      mesh.setMatrixAt(n,m.makeRotationY(p.yaw).setPosition(p.px,0,p.pz));
      labels.setXYZW(n,p.a[0]-u,p.a[1]-v,p.b[0]-u,p.b[1]-v);
      cycle.setX(n,p.cycle);
      n++;
    }
    if(n) {
      for(const attr of [labels,cycle,mesh.instanceMatrix]) {
        attr.clearUpdateRanges();attr.addUpdateRange(0,n*attr.itemSize);attr.needsUpdate=true;
      }
    }
    mesh.count=n;mesh.visible=n>0;
  };
}

function subway(p,id) {
  const {box,taper,floor,panel}=p;
  const enamel=0x155448;
  // Zemin kesilmez, koyulaşan basamaklar girişteki sahanlığa basılır.
  box(0,.073,0,2.53,.146,5.56,0x817e72);
  floor(0,.154,0,2.14,5.29,0xffffff,'stairs');
  for(const side of [-1,1]) {
    const x=side*1.16;
    box(x,.24,0,.17,.32,5.53,enamel);
    box(x,1.15,0,.113,.12,5.54,enamel);
    box(x,.48,0,.08,.065,5.46,enamel);
    for(let i=0;i<=21;i++) box(x,.767,-2.62+.25*i,.036,.68,.036,enamel);
    box(x,1.46,2.65,.129,2.86,.13,enamel);
    box(x,.69,-2.66,.13,1.25,.13,enamel);
    taper(x,2.9,2.65,.166,.125,.148,iron);
    taper(x,3.04,2.65,.103,.188,.093,0xedfff4,10,false,1.6);
    taper(x,3.133,2.65,.188,.211,.093,0xedfff4,10,false,1.6);
    taper(x,3.226,2.65,.211,.184,.106,0x1fba6a,10,false,1.7);
    taper(x,3.332,2.65,.184,.115,.074,0x1fba6a,10,false,1.7);
    taper(x,3.406,2.65,.115,.051,.026,0x1fba6a,10,true,1.7);
  }
  box(0,.65,-2.65,2.36,1.1,.15,enamel);
  box(0,2.62,2.65,2.39,.64,.105,0x0d1420);
  for(const s of [-1,1]) {
    panel(0,2.62,2.65+s*.058,2.29,.59,'sub'+id,s===1?0:PI);
    panel(1.24*s,.806,-.39,2.27,.63,'sub'+id,s*half);
  }
}

function newsstand({box,panel}) {
  box(0,1.29,0,3.27,2.58,1.39,0x273638);
  box(0,.31,0,3.32,.56,1.46,metal);
  box(0,2.45,0,3.67,.25,1.87,zinc);
  box(0,2.63,0,3.27,.14,1.49,0x494f53);
  box(0,.67,.84,3.5,.111,.55,zinc);
  for(const side of [-1,1]) {
    box(side*1.6,1.38,.715,.12,2.1,.115,zinc);
    panel(0,1.55,side*.71,3.08,1.61,'newsstand',side===1?0:PI);
    panel(side*1.64,1.48,0,1.3,1.76,'newsstand',half*side);
    panel(0,2.45,side*.951,2.69,.318,'news',side===1?0:PI);
  }
}

function wayfinder({box,taper,panel},tile) {
  taper(0,0,0,.076,.05,3.23,metal,6);
  box(0,2.9,0,1.83,.5,.12,iron);
  panel(0,2.9,.067,1.79,.46,tile);
  panel(0,2.9,-.067,1.79,.46,tile,PI);
}

function terrace({taper,box,rail},park) {
  const frame=park?green:0x913a3f;
  taper(0,.012,0,.31,.25,.1,iron);
  taper(0,.1,0,.044,.034,2.69,metal,6);
  taper(0,.72,0,.54,.54,.069,frame,12);
  for(const s of [-1,1]) {
    box(.82*s,.446,0,.44,.067,.48,frame);
    for(const z of [-.18,.18]) {
      rail(.66*s,.013,z,1.03*s,.94,z,.031,frame);
      rail(.98*s,.013,z,.67*s,.45,z,.031,frame);
    }
    for(let i=0;i<3;i++) box(s*(.91+i*.04),.703+i*.111,0,.043,.074,.46,frame);
  }
  const fabric=park?[0x459060,0x388657]:[0xcd2334,0xeb3649];
  taper(0,2.22,0,1.48,1.48,.12,fabric,10,false);
  taper(0,2.34,0,1.48,.05,.5,fabric,10);
}

function planter({taper},ix) {
  taper(0,.009,0,.488,.622,.623,0x878276,10);
  taper(0,.622,0,.667,.647,.091,stone,10);
  taper(0,.7,0,.609,.381,.264,0x405f32,8);
  for(let i=0;i<7;i++){
    const a=i*tau/7;
    taper(Math.sin(a)*.39,.847,Math.cos(a)*.39,.137,.105,.203,
      [0xf2e8b4,0xac3661,0xe5a844][ix%3],5);
  }
}

function redSteps({box,rail}) {
  // Duffy Square, kuzeydeki gişeye yaslanan basamaklar.
  for(let i=0;i<25;i++) {
    const z=8.16-i*.68, h=(i+1)*.167;
    box(0,h/2,z,12.7,h,.68,i%2?0xcf1633:0xc5172c);
    box(0,h,z+.289,12.73,.037,.091,0xff5449);
  }
  for(const x of [-6.28,-2.3,2.3,6.28]) {
    for(let i=0;i<25;i+=3) box(x,(i+1)*.167+.43,8.16-i*.68,.059,.91,.069,zinc);
    rail(x,1.011,8.36,x,5.078,-8.31,.063,zinc);
  }
  for(const x of [-6.32,6.32]) rail(x,.22,8.36,x,4.29,-8.32,.125,0x853441);
}

function lantern({taper}) {
  taper(0,0,0,.247,.167,.52,iron,6);
  taper(0,.5,0,.091,.052,2.74,iron,6);
  taper(0,3.18,0,.125,.239,.232,iron,6);
  taper(0,3.41,0,.197,.313,.623,0xffdf99,6,false,2.55);
  taper(0,4.03,0,.375,.071,.224,iron,6);
  taper(0,4.25,0,.074,.014,.164,iron,6);
}

function fountain({taper,face}) {
  const granite=0x7c786d,bronze=0x527872;
  taper(0,.009,0,3.37,3.37,.17,stone,24);
  taper(0,.175,0,3.122,3.174,.41,granite,24);
  taper(0,.585,0,3.25,3.24,.104,stone,24);
  taper(0,.686,0,2.944,2.947,.026,0xffffff,24,true,1.18,'pool');
  taper(0,.7,0,.824,.344,1.013,granite,12);
  taper(0,1.67,0,.382,1.18,.414,bronze,16);
  taper(0,2.08,0,1.213,1.213,.119,bronze,16);
  taper(0,2.19,0,1.168,1.168,.016,0x73acae,16);
  taper(0,2.2,0,.244,.151,.637,bronze,10);
  taper(0,2.748,0,.124,.067,.611,0x9dedef,8,true,-3);
  taper(0,3.267,0,.104,.031,.174,0xd6efea,8,true,-3);
  // Kavisli ince su şeritlerinin yalnızca üst noktaları hafifçe salınır.
  for(let j=0;j<14;j++) {
    const a=j*tau/14,c=Math.cos(a),s=Math.sin(a);
    const point=(t,d)=>[c*(1.14+t*.75)+s*d,2.23+.52*t-2.11*t*t,s*(1.14+t*.75)-c*d];
    for(let i=0;i<5;i++) {
      const t=i*.2,u=t+.2;
      const a=point(t,-.052),b=point(t,.052),c=point(u,.052),d=point(u,-.052);
      face(0xccf0ed,a,b,c,d,null,-3);
      face(0xccf0ed,d,c,b,a,null,-3);
    }
  }
}

function plazas(scene,material,uv,city,free) {
  const p=parts(uv), spans=[];
  function place(x,z,yaw,w,d,build,arg) {
    if(!free(x,z,w,d,yaw)) return false;
    p.at(x,z,yaw);
    const first=p.count();
    build(p,arg);
    spans.push({first,last:p.count(),x,z,r:Math.hypot(w,d)/2});
    return true;
  }

  // Gişeyi yeniden üretmeden mevcut TKTS yapısının güney yüzünü bul.
  const tkts=city.buildings.find(b=>b.name==='TKTS');
  if(tkts) place(tkts.x0+tkts.nx*2,tkts.z0+tkts.nz*4+9.1,0,13.06,17.3,redSteps);
  for(const [x,z,yaw,id] of [
    [-389,-17,PI,0],[-386,-50,half,0],[-113,-15,PI,1],[-142,-17,PI,1],
    [425,-52,0,2],[510,-22,-half,2],[-140,567,0,3]
  ]) place(x,z,yaw,2.88,5.73,subway,id);
  for(const [x,z,yaw] of [
    [-415,-303,half],[-377,-167,-half],[-387,-248,-half],[-113,84,-half],[405,-49,0],[-143,534,half]
  ]) place(x,z,yaw,3.86,2.29,newsstand);
  for(const [x,z,yaw,tile] of [
    [-414,-290,0,'plaza'],[-386,-265,PI,'plaza'],[-385,-187,PI,'plaza'],[-373,-106,PI,'plaza'],
    [-115,34, -half,'park'],[-114,58,-half,'park'],[-102,-24,PI,'park'],[-90,117,0,'park'],
    [-412,-69,half,'taxi'],[-138,6,half,'taxi'],[389,-49,0,'taxi'],[445,-49,0,'taxi'],[-138,546,half,'taxi']
  ]) place(x,z,yaw,1.86,.41,wayfinder,tile);

  // Broadway'in yaya kesimleri araç yolundan ayrı ve 7. Caddeye eğimli.
  // Meydan mobilyaları sırayla yalnızca bu şeride oturur.
  let count=0;
  for(const r of city.roads) {
    if(r.name!=='Broadway' || r.c!=='foot' || r.w<6) continue;
    let offset=4;
    for(let i=1;i<r.pts.length;i++) {
      const [a,b]=r.pts[i-1], [u,v]=r.pts[i], dx=u-a,dz=v-b;
      const len=Math.hypot(dx,dz);
      for(;offset<len;offset+=5.75) {
        const x=a+dx*offset/len,z=b+dz*offset/len;
        if(z < -441 || z > -46) continue;
        const yaw=Math.atan2(dx,dz), table=count++%3!==0;
        if(table) place(x,z,yaw,3.15,3.15,terrace,false);
        else place(x,z,yaw,1.51,1.51,planter,count%4);
      }
      offset-=len;
    }
  }

  // Bryant Park'ın çimliği veri kümesindeki eğrisel sınırı izler. Yaya
  // yollarına taşmaması için oyun haritasındaki poligonu üçgenle.
  const lawn=city.areas.find(a=>a.k==='grass' && Math.abs(a.pts[0][0]-10.4)<.5 && Math.abs(a.pts[0][1]-18.7)<.5);
  if(lawn) {
    const pts=lawn.pts.map(([x,z])=>new THREE.Vector2(x,-z));
    const first=p.count();
    p.at(0,0);
    const point=i=>[pts[i].x,.031,-pts[i].y];
    for(const [a,b,c] of THREE.ShapeUtils.triangulateShape(pts,[]))
      p.face(0xffffff,point(a),point(b),point(c),null,'lawn');
    spans.push({first,last:p.count(),x:-28,z:46,r:55});
  }
  place(-103,46,0,7.3,7.3,fountain);
  for(let i=0;i<8;i++) {
    const x=-70+i*11.8;
    for(const z of [16.19,75.06]) {
      place(x,z,0,.92,.92,lantern);
      if(i<7) place(x+5.8,z,0,1.47,1.47,planter,i);
    }
  }
  for(const z of [26,36,56,66]) {
    place(19,z,0,3.23,3.23,terrace,true);
    place(-78,z,0,.92,.92,lantern);
  }
  for(let i=0;i<6;i++) {
    const a=(i-2.5)*.43;
    place(-78+14.51*Math.cos(a),46+14.51*Math.sin(a),-a,3.1,3.1,terrace,true);
  }
  for(const z of [41,51]) for(const x of [-109,-97]) place(x,z,0,.92,.92,lantern);

  const geometry=p.geometry();
  const full=geometry.index.array, visible=new THREE.BufferAttribute(new full.constructor(full.length),1);
  for(const span of spans) span.indices=full.subarray(span.first,span.last);
  geometry.setIndex(visible.setUsage(THREE.DynamicDrawUsage));
  const mesh=new THREE.Mesh(geometry,material);
  mesh.name='Midtown • Plazas';mesh.receiveShadow=true;mesh.visible=false;
  scene.add(mesh);
  return (x,y,z,range)=>{
    let n=0;
    for(const span of spans) {
      if((span.x-x)**2+(span.z-z)**2+y*y>(range+span.r)**2) continue;
      visible.array.set(span.indices,n);
      n+=span.last-span.first;
    }
    mesh.visible=n>0;
    geometry.setDrawRange(0,n);
    if(n) {
      visible.clearUpdateRanges();
      visible.addUpdateRange(0,n);
      visible.needsUpdate=true;
    }
  };
}

export function buildMidtownStreets(scene,CITY,TERR,tier,toon,shade,props) {
  const nodes=junctions(CITY), free=occupancy(CITY,props);
  const {uv,map}=signs(nodes,tier===3),clock={value:0};
  const material=streetMaterial(map,clock,toon?null:shade);
  const traffic=signals(scene,material,uv,nodes,free);
  const details=plazas(scene,material,uv,CITY,free);
  let lastLevel=-1;
  const previous=new THREE.Vector3();
  const distances=[245,193,148,105];
  return {
    update(camera,dt,level=tier) {
      clock.value=(clock.value+dt)%36;
      if(lastLevel===level && previous.distanceToSquared(camera.position)<144) return;
      lastLevel=level;
      const {x,y,z}=previous.copy(camera.position), range=distances[level]||148;
      traffic(x,y,z,range+39);
      details(x,y,z,range);
    }
  };
}
