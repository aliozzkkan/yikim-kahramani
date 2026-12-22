// Yol yüzeyleri bir defa üretilir. Mevcut şerit geometrisi ve ışıklandırma korunur.
// Döküm kapaklar, ızgaralar ve yön okları tek atlas ile tek çizim çağrısı ekler.
import * as THREE from './vendor/three.module.min.js';

function randomSource(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function line(ctx, color, width, x, y, u, v) {
  ctx.strokeStyle = color; ctx.lineWidth = width;
  ctx.beginPath(); ctx.moveTo(x,y); ctx.lineTo(u,v); ctx.stroke();
}

// Gezici ışığa ek piksel maliyeti yüklemeden agrega, yıpranmış boya ve küçük çakıllar.
function weather(ctx) {
  const pixels = ctx.getImageData(0, 0, ctx.canvas.width, ctx.canvas.height);
  const d = pixels.data;
  let seed = 344;
  for (let i = 0; i < d.length; i += 4) {
    if (!d[i+3]) continue;
    seed = Math.imul(seed, 1664525) + 1013904223 | 0;
    const n = seed >>> 24;
    let v = (n >> 3) - 16;
    if (d[i] > 182 && n < 31) v -= 96;
    else if (n > 250) v += 34;
    d[i] += v; d[i+1] += v; d[i+2] += v;
  }
  ctx.putImageData(pixels, 0, 0);
}

function pave(map, kind, city, low) {
  // 36 m uzunlukta dikişsiz doku. Geometri 9 veya 6 m'de bir V birimi ilerliyor.
  const major = kind === 'major', service = kind === 'service';
  // Yeni 2B bağlam yazma/okuma için CPU'da kalır, WebGL komutlarını beklemez.
  const c = document.createElement('canvas');
  c.width = (major ? 512 : service ? 128 : 256) / (low ? 2 : 1);
  c.height = low ? 512 : 1024;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  const rand = randomSource(52737 + c.width);
  const w = major ? 18 : service ? 5 : 9;
  // Metre cinsinden çizim.
  ctx.scale(c.width / w, c.height / 36);
  ctx.fillStyle = service ? '#464648' : major ? '#404246' : '#424448';
  ctx.fillRect(0,0,w,36);
  function wash(x, width, color) {
    const g = ctx.createLinearGradient(x - width, 0, x + width, 0);
    g.addColorStop(0, color + '00'); g.addColorStop(0.5, color + 'ff'); g.addColorStop(1, color + '00');
    ctx.fillStyle = g; ctx.fillRect(x - width,0,2 * width,36);
  }
  // Her şeritte iki tekerlek izi, ortada yağ ve kenarlarda yol tozu.
  const lanes = major ? [.105,.26,.42,.58,.74,.895] : service ? [.5] : [.25,.75];
  ctx.globalAlpha = .28;
  for (const u of lanes) {
    wash(u*w, .55, '#1d1c20');
    for (const side of [-1,1]) {
      wash(u*w + .74*side, .45, '#15181c');
      wash(u*w + .89*side, .12, '#303336');
    }
  }
  ctx.globalAlpha = .4;
  for (const x of [0,w]) wash(x,.92,'#ad9f87');
  // Parça parça asfalt yamaları ve kılcal çatlakların zift dolguları.
  for (let i=0; i<35; i++) {
    const x = rand()*w, y = rand()*32 + .4;
    const dw = .1 + rand()*1.8, dh = .4 + rand()*2.2;
    ctx.globalAlpha = .05+rand()*.11;
    ctx.fillStyle = rand() < .6 ? '#110f13' : '#a59f90';
    ctx.fillRect(x,y,dw,dh);
    line(ctx,'#121116',.04,x,y,x,y+dh);
  }
  ctx.globalAlpha = .62;
  for (let i=0; i<(major ? 16 : 9); i++) {
    let x = rand()*w, y = 2 + rand()*30;
    const dx = rand()-.5;
    for (let k=0; k<9; k++) {
      const xx = x + dx + rand()*.28-.14, yy = y + rand()*.49-.31;
      line(ctx, '#18191d', .025 + rand()*.033, x,y,xx,yy);
      if (rand() < .24) line(ctx, '#1d1e20', .025,xx,yy,xx-.08,yy+.35);
      x=xx; y=yy;
    }
  }
  ctx.globalAlpha = .92;
  const white = '#d6d0c0', center = city === 'istanbul' ? white : '#e7af46';
  if (major) {
    for (const s of [-1,1]) {
      ctx.fillStyle = center; ctx.fillRect(w*.5 + s*.14 - .06,0,.12,36);
      ctx.fillStyle = white;
      for (const u of [.16,.32]) for (let y=.5; y<36; y+=9) {
        ctx.fillRect((.5 + s*u)*w - .065,y,.13,3);
      }
      ctx.fillRect((.5 + .465*s)*w - .055,0,.11,36);
    }
  } else if (!service) {
    ctx.fillStyle = center;
    for (let y=.5; y<36; y+=6) ctx.fillRect(w*.5-.06,y,.12,2.7);
  }
  for (const x of [0,w-.23]) {
    ctx.fillStyle = '#706f6b'; ctx.fillRect(x,0,.23,36);
    line(ctx,'#292929',.05,x+.22,0,x+.22,36);
    for (let y=1.2; y<36; y+=2.4) line(ctx,'#403e3a',.04,x,y,x+.23,y);
  }
  weather(ctx);
  map.image = c;
  map.repeat.y = major ? .25 : 1/6;
  map.anisotropy = low ? 2 : 4;
  map.needsUpdate = true;
}

function pavement(map, kind, city, low) {
  // "walk" şeridinin ortasını asfalt kapatır. "foot" bağımsız yaya yollarıdır.
  const walk = kind === 'walk', blocks = city === 'istanbul';
  const c = document.createElement('canvas');
  c.width = (walk ? 1024 : 256) / (low ? 2 : 1);
  c.height = (walk ? 512 : 384) / (low ? 2 : 1);
  const ctx = c.getContext('2d', {willReadFrequently:true});
  const rand = randomSource(9511+c.width);
  const w = walk ? 20 : 3, h = walk ? 12 : 6;
  const dx = blocks ? .55 : city==='manhattan' ? 1 : 1.45;
  const dy = blocks ? .3 : city==='manhattan' ? 1.2 : 1.5;
  ctx.scale(c.width/w,c.height/h);
  ctx.fillStyle = '#595858'; ctx.fillRect(0,0,w,h);
  const tone = blocks ? [148,143,134] : city==='manhattan' ? [149,149,143] : [171,161,146];
  for(let row=0; row<Math.round(h/dy); row++) {
    const y=row*dy, offset=blocks && row%2 ? -.5 : 0;
    for(let x=offset*dx; x<w; x+=dx) {
      if(walk && x>6 && x<w-6-dx) continue;
      const n=Math.floor((rand()-.5)*(blocks?28:16));
      ctx.fillStyle=`rgb(${tone[0]+n},${tone[1]+n},${tone[2]+n})`;
      ctx.fillRect(x+.012,y+.012,dx-.021,dy-.021);
      line(ctx,'#ece4d38a',.018,x+.02,y+.025,x+dx-.02,y+.025);
      if(rand()<.045) {
        let a=x+rand()*dx;
        for(let j=0; j<6; j++) {
          const b=a+(rand()-.5)*dx*.35;
          line(ctx,'#39353073',.016,a,y+j*dy/6,b,y+(j+1)*dy/6);
          a=b;
        }
      }
    }
  }
  if(walk) {
    for (let i=0;i<2;i++) {
      const x=i?w:0;
      const g=ctx.createLinearGradient(x,0,x+(i?-1:1)*1.3,0);
      g.addColorStop(0,'#2c241b77'); g.addColorStop(1,'#2c241b00');
      ctx.fillStyle=g; ctx.fillRect(i?w-1.3:0,0,1.3,h);
    }
  }
  weather(ctx);
  map.image=c; map.repeat.y = walk ? .25 : 1;
  map.anisotropy=low?2:4; map.needsUpdate=true;
}

function hardwareAtlas(city, low) {
  const c = document.createElement('canvas'); c.width = c.height = 512;
  const ctx = c.getContext('2d', {willReadFrequently:true}), rand = randomSource(901);
  const ink = '#d9d6ca';
  // Her hücrenin kenarında mipmap için boşluk bırak.
  function tile(x,y,paint) {
    ctx.save(); ctx.translate(x*128,y*128); paint(); ctx.restore();
  }
  function disc(x,y,r,color) {
    ctx.fillStyle = color; ctx.beginPath(); ctx.arc(x,y,r,0,Math.PI*2); ctx.fill();
  }
  function frame(w,h) {
    for (const [i,col] of [[0,'#191c1f'],[3,'#9b9588'],[6,'#3f4040'],[10,'#101316']]) {
      ctx.fillStyle = col; ctx.fillRect(6+i,6+i,w-2*i,h-2*i);
    }
  }
  tile(0,0, () => {
    for (const [r,col] of [[60,'#222325'],[56,'#89857a'],[53,'#393b3c'],[50,'#1c1f20'],[47,'#847b6e'],[44,'#4f504f']]) disc(64,64,r,col);
    for (let j=-4;j<=4;j++) for(let i=-4;i<=4;i++) {
      if(i*i+j*j>20) continue;
      const x=64+9*i, y=64+9*j;
      line(ctx,'#232528',4,x-2,y+3,x+2,y-1);
      line(ctx,'#98958e',3,x-2,y+1,x+2,y-3);
    }
    ctx.fillStyle='#282c2f'; ctx.fillRect(26,53,76,22);
    ctx.font='bold 16px sans-serif'; ctx.textAlign='center'; ctx.fillStyle='#c1b9a3';
    ctx.fillText({istanbul:'İSKİ',hollywood:'LA CITY',manhattan:'NYC'}[city],64,70);
    for (const x of [27,101]) disc(x,64,3,'#111216');
  });
  tile(1,0, () => {
    frame(116,116);
    for (let i=0;i<8;i++) {
      const x=19+i*12;
      line(ctx,'#57554f',6,x,15,x,113);
      line(ctx,'#a39c90',2,x-2,16,x-2,112);
    }
    for(const y of [43,85]) line(ctx,'#696760',5,14,y,114,y);
  });
  tile(0,1, () => {
    frame(116,116);
    for(const y of [17,66]) {
      ctx.fillStyle='#595857'; ctx.fillRect(17,y,94,45);
      for(let i=23;i<110;i+=9) line(ctx,'#303438',3,i,y+7,i,y+36);
      for(const x of [21,107]) disc(x,y+21,3,'#17191b');
    }
  });
  tile(1,1, () => {
    // Onarılmış çukurun pürüzlü sınırı ve kesilmiş asfalt.
    ctx.fillStyle='#313237'; ctx.strokeStyle='#24262a'; ctx.lineWidth=3; ctx.beginPath();
    for(let i=0;i<44;i++) {
      const a=i*Math.PI/22, r=47+rand()*11;
      ctx.lineTo(64+Math.cos(a)*r,64+Math.sin(a)*r);
    }
    ctx.closePath(); ctx.fill(); ctx.stroke();
  });
  // Fren sırasında tekerleklerin bıraktığı çift iz.
  for (let i=0;i<2;i++) tile(i,2, () => {
    for(const x of [24,98]) for(let j=-6;j<=6;j+=2) {
      const y0=8+rand()*40, y1=246-rand()*60;
      const x0=x+j, d=i===0 ? 12 : -10;
      ctx.lineWidth = 1.8; ctx.strokeStyle = j%4 ? '#1b1d20' : '#28282d';
      ctx.beginPath(); ctx.moveTo(x0,y0); ctx.quadraticCurveTo(x0,124,x0+d,y1); ctx.stroke();
    }
  });
  for(let i=0;i<3;i++) tile(2+i%2,i>=2 ? 2 : 0, () => {
    ctx.fillStyle=ink;
    ctx.fillRect(56,66,16,174);
    ctx.beginPath(); ctx.moveTo(64,10); ctx.lineTo(34,88);
    ctx.lineTo(64,72); ctx.lineTo(94,88); ctx.fill();
    if (i===1 || i===2) {
      ctx.save();
      if(i===1) {ctx.translate(128,0);ctx.scale(-1,1);}
      line(ctx,ink,16,64,179,97,119);
      ctx.beginPath(); ctx.moveTo(116,79);ctx.lineTo(80,106);ctx.lineTo(112,140);ctx.fill();
      ctx.restore();
    }
    ctx.globalCompositeOperation = 'destination-out';
    for (let j=0; j<360; j++) ctx.fillRect(16+rand()*96,8+rand()*230,rand()*3,rand()*7);
  });
  weather(ctx);
  const tex=new THREE.CanvasTexture(c);
  tex.colorSpace=THREE.SRGBColorSpace; tex.anisotropy=low ? 2 : 4;
  return tex;
}

export function detailStreets(scene, streets, city, qualityLevel) {
  const low = qualityLevel >= 2;
  let surface;
  for(const m of scene.children) {
    const c = m.userData.roadClass;
    if (!c || !m.material?.map) continue;
    if (c==='major' || c==='minor' || c==='service') {
      pave(m.material.map,c,city,low);
      surface=m.material;
    } else if (c==='walk' || c==='foot') pavement(m.material.map,c,city,low);
  }
  const pos=[], uv=[], indices=[];
  const rand=randomSource(city==='manhattan'? 911 : city==='istanbul'? 342 : 213);
  // Aynı yükseklikteki mevcut asfaltın üzerinde, kavşak ve yaya geçidi katmanının altında.
  function stamp(x,z,dx,dz,w,h,col,row,tall=1) {
    const k=pos.length/3;
    const nx=-dz*w*.5, nz=dx*w*.5, fx=dx*h*.5, fz=dz*h*.5;
    const y=.052;
    pos.push(x+fx-nx,y,z+fz-nz, x-fx-nx,y,z-fz-nz, x-fx+nx,y,z-fz+nz, x+fx+nx,y,z+fz+nz);
    const u=col*.25, v=1-row*.25, t=v-tall*.25;
    uv.push(u,v,u,t,u+.25,t,u+.25,v);
    indices.push(k,k+1,k+2,k,k+2,k+3);
  }
  for (const r of streets) {
    if (r.c!=='major' && r.c!=='minor' && r.c!=='service') continue;
    const major=r.c==='major', service=r.c==='service';
    for(let i=1; i<r.pts.length; i++) {
      const [x,z]=r.pts[i-1], [u,v]=r.pts[i];
      const len=Math.hypot(u-x,v-z);
      if(len < (low?28:18)) continue;
      const dx=(u-x)/len, dz=(v-z)/len;
      function place(t,offset,dir,...tile) {
        stamp(x+t*dx-offset*dz,z+t*dz+offset*dx,dir*dx,dir*dz,...tile);
      }
      // Sağdan akan trafiğin okları gerçek şerit merkezlerine oturur.
      if(major && len>36) for(const side of [-1,1]) {
        if (rand()>.56) continue;
        const t=side>0 ? len-16 : 16, width=Math.min(1.55,r.w*.092);
        place(t,side*.24*r.w,side,width,4.8,2,0,2);
        if (rand()<.68) place(t,side*.08*r.w,side,width,4.8,3,0,2);
        if (rand()<.68) place(t,side*.395*r.w,side,width,4.8,2,2,2);
      }
      const step=low ? 57 : 41;
      for(let t=7+rand()*Math.min(step,len-13); t<len-6; t+=step) {
        const side=rand()<.5?-1:1;
        if(!service) {
          place(t,side*(r.w*.5-.4),side,.42,.83,1,0);
          if(!low && major) place(t+.9,-side*(r.w*.5-.4),side,.42,.83,1,0);
        }
        const lane=(major ? .23 : service ? .06 : .27)*r.w;
        if(rand()<.66) place(t-1.5,-side*lane,side,.92,.92,0,rand()<.82?0:1);
        if(!low && rand()<.36) place(t+3,side*lane,side,1.35,2+rand()*2,1,1);
        if(!low && len>38 && rand()<.24) place(t,side*lane,side,2.18,9+rand()*4,rand()<.5?0:1,2,2);
      }
    }
  }
  if(!indices.length) return;
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  const normals=new Int8Array(pos.length);
  for(let i=1;i<normals.length;i+=3) normals[i]=127;
  geo.setAttribute('normal',new THREE.BufferAttribute(normals,3,true));
  geo.setIndex(indices);
  const mat=new THREE.MeshStandardMaterial({map:hardwareAtlas(city,low),roughness:.89,alphaTest:.46,
    polygonOffset:true,polygonOffsetFactor:-4.5,polygonOffsetUnits:-9});
  if(surface) {
    mat.onBeforeCompile=surface.onBeforeCompile;
    mat.customProgramCacheKey=surface.customProgramCacheKey;
  }
  const details=new THREE.Mesh(geo,mat);
  details.receiveShadow=true;
  details.name='Sokak ayrıntıları';
  scene.add(details);
}
