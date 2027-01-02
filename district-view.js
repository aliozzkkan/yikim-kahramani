import {resource} from './resources.js';
import * as T from './vendor/three.module.min.js';
import {addresses as defaultAddresses,shops as defaultShops,artOffset} from './neighborhood.js?v=182';

// Posterlerin tümü aynı atlası, mobilya, ışıklar ve parke aynı çizimi kullanır.
function wallArt(shops=defaultShops,addresses=defaultAddresses){
  const artBase=artOffset(shops.length),rows=artBase/4+2;
  const canvas=document.createElement('canvas');
  // Artan afiş sayısına rağmen atlası 2048 piksel sınırında tut.
  const tile=Math.min(256,Math.floor(2048/rows));
  canvas.width=tile*8;canvas.height=rows*tile;
  const c=canvas.getContext('2d');
  c.scale(tile/256,tile/256);
  const hex=n=>'#'+n.toString(16).padStart(6,'0');
  addresses.forEach(([label,,wall,accent],i)=>{
    c.save();c.translate((i%4)*512,Math.floor(i/4)*256);
    c.fillStyle=hex(accent);c.fillRect(0,0,512,256);
    c.fillStyle=hex(wall);c.globalAlpha=.4;
    for(let k=0;k<20;k++)c.fillRect(18+k*26,8,1,240);
    c.globalAlpha=1;c.fillStyle='#f4dfbb';c.strokeStyle=c.fillStyle;
    c.lineWidth=3;c.strokeRect(14,14,484,228);
    c.beginPath();c.arc(117,124,79,0,Math.PI*2);c.stroke();
    c.textAlign='center';c.font='bold 119px serif';c.fillText(shops[i][0],116,160);
    c.font='bold 44px serif';c.fillText(shops[i],339,116,226);
    c.font='bold 21px sans-serif';c.fillText(label.split('').join(' '),339,158,223);
    c.fillRect(229,179,217,2);
    c.font='14px sans-serif';c.fillText((shops===defaultShops?'K Ü L   M E Y D A N I':'B E Y O Ğ L U')+'     /     '+(i+1),339,206);
    c.restore();
  });
  // Dört manzara ve dört raf yüzeyi. Kapak, kitap sırtı ve un çizgilerini
  // yüzlerce küçük kutu yerine atlas içinde işle.
  const colors=['#ab4238','#dcb15e','#52867b','#e7d6b1','#243949','#d38652','#33262b'];
  for(let i=0;i<4;i++){
    c.save();c.translate(512*i,artBase/4*256);
    const sky=c.createLinearGradient(0,0,0,216);
    sky.addColorStop(0,['#3e6d79','#252e43','#c86948','#81aaa1'][i]);
    sky.addColorStop(1,['#f5d9af','#db8261','#fac986','#fff2d5'][i]);
    c.fillStyle=sky;c.fillRect(0,0,512,256);
    c.fillStyle='#ffe4ad';c.beginPath();c.arc(100+96*i,81,45,0,Math.PI*2);c.fill();
    for(let k=0;k<5;k++){
      c.fillStyle=['#e9a762','#bd734b','#965245','#385054','#193036'][k];
      c.beginPath();c.moveTo(0,256);
      for(let x=0;x<=520;x+=8){
        const y=x*.018+2*k+i*2;
        c.lineTo(x,119+k*24+26*Math.cos(y)+9*Math.sin(2*y)+7*Math.cos(y*4.5));
      }
      c.lineTo(512,256);c.fill();
    }
    c.translate(0,256);
    c.fillStyle='#402919';c.fillRect(0,0,512,256);
    for(let row=0;row<5;row++){
      c.save();c.translate(0,49+row*51);
      c.fillStyle='#9b643d';c.fillRect(0,-4,512,6);
      c.fillStyle='#eac386';c.fillRect(0,-4,512,1);
      for(let x=4,j=0;x<495;j++){
        const k=(row*5+j*3+i)%7;
        if(i===1){
          const grad=c.createLinearGradient(0,-33,0,-5);
          grad.addColorStop(0,'#f0cd89');grad.addColorStop(.55,'#ce8135');grad.addColorStop(1,'#743b20');
          c.fillStyle=grad;c.beginPath();c.ellipse(x+31,-17,31,11+k*.61,0,0,Math.PI*2);c.fill();
          c.strokeStyle='#fce4a6';c.lineWidth=1.7;
          for(let v=21;v<=51;v+=10){
            c.beginPath();c.moveTo(x+v,-26);c.lineTo(x+v-8,-17);c.stroke();
          }
          x+=71;
        }else if(i===0){
          c.fillStyle='#e7e5d4';c.fillRect(x+10,-43,14,8);
          c.fillStyle=colors[k];c.fillRect(x+4,-35,26,30);
          c.fillStyle='#fff5d6';c.fillRect(x+5,-26,24,14);
          c.fillStyle='#336e5d';c.fillRect(x+13,-20,8,2);c.fillRect(x+16,-23,2,8);
          x+=36;
        }else{
          const width=i===3?4+k:9+k*1.5,h=29+(k*4+j)%14;
          c.fillStyle=colors[k];c.fillRect(x,-h,width,-4+h);
          c.fillStyle='#e4bb7e';c.fillRect(x,-h+4,width,1);c.fillRect(x,-9,width,1);
          c.fillStyle='#21151066';c.fillRect(x,-h,2,h-4);
          x+=width+1;
        }
      }
      c.restore();
    }
    c.restore();
  }
  const sheet=new T.CanvasTexture(canvas);
  sheet.colorSpace=T.SRGBColorSpace;
  sheet.anisotropy=4;
  return sheet;
}
export function roomMaterial(shops,addresses,lit=false){
  const mat=lit?new T.MeshStandardMaterial({roughness:.73}):new T.MeshBasicMaterial();
  const rows=artOffset(shops?.length)/4+2;
  const posters=wallArt(shops,addresses);
  const parquet=shops&&new T.TextureLoader().load(resource('assets/pera-parquet.jpg').href);
  if(parquet){
    parquet.colorSpace=T.SRGBColorSpace;
    if(lit){parquet.anisotropy=4;mat.userData.parquet=parquet;}
    parquet.wrapS=parquet.wrapT=T.RepeatWrapping;
  }
  mat.onBeforeCompile=sh=>{
    sh.uniforms.artSheet={value:posters};
    if(parquet)sh.uniforms.parquet={value:parquet};
    const vary='varying vec3 localP,roomN; varying vec2 boardUV;';
    sh.vertexShader=sh.vertexShader.replace('#include <common>','#include <common>\n'+vary)
      .replace('#include <begin_vertex>',`#include <begin_vertex>
        localP=(chunkRestM()*vec4(position,1.)).xyz;
        roomN=normalize(mat3(instanceMatrix)*normal);
        boardUV=uv;`);
    sh.fragmentShader=sh.fragmentShader.replace('#include <common>','#include <common>\n'+vary+`
      uniform sampler2D artSheet;
      ${parquet?'uniform sampler2D parquet;':''}
      float roomHash(vec2 p){vec3 r=fract(p.xyx*.1031);r+=dot(r,r.yzx+33.33);return fract((r.x+r.y)*r.z);}
    `).replace('#include <color_fragment>',`#include <color_fragment>
      vec3 tone=diffuseColor.rgb;
      vec2 loc=boardUV-.5;
      float h=mod(localP.y+.015,3.2);
      float light=.5+.5*max(0.,dot(roomN,normalize(vec3(.46,.87,.52))));
      if(tone.r< -2.5){
        vec2 glass=fract(vec2(boardUV.x,boardUV.y*4.));
        vec2 edge=min(glass,1.-glass);
        float lead=smoothstep(.01,.045,min(edge.x,edge.y));
        float foil=1.-smoothstep(.012,.035,abs(dot(abs(glass-.5),vec2(1.))-.4));
        tone=mix(vec3(.047,.052,.05),mix(vec3(.76,1.06,1.12),vec3(.73,.42,.14),foil),lead);
      }else if(tone.r< -1.5){
        float tileId=floor(tone.g+.5);
        vec2 tile=vec2(mod(tileId,4.),${rows-1}.-floor(tileId/4.));
        tone=texture2D(artSheet,(tile+.012+boardUV*.976)/vec2(4.,${rows}.)).rgb*1.22;
      }else if(tone.r<0.){
        vec2 f=localP.xz;
        // Renk niteliği perspektif enterpolasyonundan sonra birkaç ULP
        // oynayabilir. Tamsayı malzeme kimliğini en yakın koda al.
        bool wood=abs(tone.g-1.)<.5;
        vec2 t=wood?vec2(f.x*4.,f.y*.66):f*1.45;
        vec2 aa=max(vec2(.005),fwidth(t)*.5);
        if(wood)t.y+=fract(floor(t.x)*.37);
        vec2 seams=smoothstep(vec2(.011)-aa,vec2(.011)+aa,.5-abs(fract(t)-.5));
        float tint=roomHash(floor(t));
        vec3 base=wood?vec3(.32,.154,.072):mix(vec3(.292,.255,.19),vec3(.17,.19,.19),mod(tone.b,3.)*.37);
        float grain=sin(f.x*120.+sin(f.y*7.)+tint*9.)*(1.-smoothstep(.04,.17,aa.x));
        base*=.83+.21*tint+(wood?.055*grain:0.);
        ${parquet?`
        if(wood)base=texture2D(parquet,f*.249).rgb*1.52;
        if(tone.g>1.5){
          vec2 cell=abs(fract(f*2.)-.5);
          float edge=abs(cell.x+cell.y-.45);
          float line=smoothstep(.012,.041,edge);
          float flower=smoothstep(.09,.113,length(cell-.185));
          base=mix(vec3(.5,.425,.326),vec3(.044,.098,.104),step(.46,cell.x+cell.y));
          base=mix(vec3(.37,.129,.054),base,flower)*(.65+.35*line);
          base=mix(base,vec3(.28,.236,.172),smoothstep(.044,.19,aa.x));
          base*=.65+.48*pow(max(0.,1.-2.*dot(loc,loc)),2.);
        }`:''}
        float falloff=max(abs(loc.x),abs(loc.y));
        float occlusion=1.-.44*smoothstep(.26,.51,falloff);
        float pool=pow(max(0.,1.-dot(loc,loc)*3.),3.);
        tone=base*(.65+.35*seams.x*seams.y)*occlusion+pool*vec3(.11,.074,.036);
      }else if(tone.r<2.){
        vec3 grain=localP*vec3(9.,54.,13.);
        float streak=sin(grain.y+grain.x+grain.z+.7*sin(grain.x*1.31));
        float edge=1.-smoothstep(.41,.5,max(abs(loc.x),abs(loc.y)));
        float foot=.67+.33*smoothstep(.0,.58,h);
        float weave=roomHash(floor(localP.xy*320.)+floor(localP.z*71.));
        float rim=1.-smoothstep(.0,.026,.5-max(abs(loc.x),abs(loc.y)));
        tone*=(.91+.09*edge+.02*streak+.048*(weave-.5))*light*foot*vec3(1.1,.98,.89);
        tone+=vec3(.034,.023,.016)*rim*light;
      }
      diffuseColor.rgb=tone;`);
    if(lit)sh.fragmentShader=sh.fragmentShader.replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
      if(tone.r>2.)totalEmissiveRadiance+=tone;
      else totalEmissiveRadiance+=.17*tone;`);
  };
  return mat;
}

// Sadece uzaklık kademesi, bakılan cephe veya kat değişirse aralıklar yenilenir.
// Kamera içerideyken ve kopan elemanlar üzerinde arka cepheyi saklama.
export function roomVisibility(b,c,p,d,inView){
  const {x0,z0,nx,nz}=b.spec;
  const ax=p.x<x0-2?-1:p.x>x0+4*nx+2?1:0;
  const az=p.z<z0-2?-1:p.z>z0+4*nz+2?1:0;
  const direction=b.touched?0:ax+3*az;
  const level=d<25?Math.floor(p.y/3.2):-1;
  const grade=d<12?0:d<25?1:d<42?2:3;
  if(b.direction!==direction||b.grade!==grade||b.level!==level||b.onScreen!==inView){
    b.direction=direction;b.grade=grade;b.level=level;b.onScreen=inView;c.revision++;
    b.ax=b.touched?0:ax;b.az=b.touched?0:az;
  }
}

export function skipPart(b,u,m,k){
  if(!b.onScreen)return true;
  if(u.type==='roomI'){
    if(b.grade>=2)return true;
    const delta=m[k+13]-b.level*3.2;
    return delta< -3.45||delta>6.65;
  }
  if(u.interior||u.type==='roof'||u.type==='slab')return false;
  // Bütün katlarda aynı yerde kalan taşıyıcıların arkasındaki duvarlar.
  if(!b.touched && (b.ax||b.az)){
    const x=m[k+12],z=m[k+14];
    // Köşede iki ayrı cephe görünür. Parçanın yönünü de sına ki
    // yandaki cephenin son pencere pervazı köşeyle beraber kaybolmasın.
    const backX=b.ax*(x-b.cx)<-b.spec.nx*2+1.45;
    const backZ=b.az*(z-b.cz)<-b.spec.nz*2+1.45;
    if((backX||backZ)&&u.type!=='col'&&u.type!=='beam'){
      if(backX&&Math.abs(m[k+8])>Math.abs(m[k+10]))return true;
      if(backZ&&Math.abs(m[k+8])<=Math.abs(m[k+10]))return true;
    }
  }
  if(!b.grade||!u.trim)return false;
  const extent=Math.max(Math.abs(m[k]),Math.abs(m[k+2]),Math.abs(m[k+5]),Math.abs(m[k+8]),Math.abs(m[k+10]));
  return extent<(b.grade===1?.27:b.grade===2?.66:1.22);
}
