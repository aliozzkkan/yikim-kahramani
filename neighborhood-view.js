import {lettering,stainedGlass} from './pera-art.js?v=182';
import * as T from './vendor/three.module.min.js';
import {shops as defaultShops,addresses as defaultAddresses,circle,routes,garageRise} from './neighborhood.js?v=182';
import {heroById} from './roster.js?v=171';

// Tek atlas, tek malzeme. Tabela indisi örnek renginin kırmızı kanalında.
// Panel ile aynı blok matrisini aldığı için tabela da döşemeyle devrilir.
export function signMaterial(shops=defaultShops,addresses=defaultAddresses,pera=false){
  const canvas=document.createElement('canvas'),c=canvas.getContext('2d');
  const cols=pera?4:2;
  const titles=pera?[...shops,'ATLAS SİNEMASI','İSTANBUL SİNEMA MÜZESİ','AY YILDIZ','SİNEMA MÜZESİ']:shops;
  const rows=Math.ceil(titles.length/cols)+(pera?4:0);
  canvas.width=512*cols;canvas.height=Math.min(2048,rows*96);
  c.scale(1,canvas.height/(rows*96));
  titles.forEach((title,i)=>{
    c.save();c.translate(512*(i%cols),0);
    const y=Math.floor(i/cols)*96;
    if(pera){
      c.translate(0,y);lettering(c,title,addresses[i]??addresses[0]);c.restore();return;
    }
    c.fillStyle='#'+addresses[i][3].toString(16).padStart(6,'0');
    c.fillRect(0,y,512,96);
    c.fillStyle=['#ffd592','#fff4da','#ffc0aa','#8dfaff'][i%4];
    for(const v of [8,86]) c.fillRect(9,y+v,494,2);
    c.textBaseline='middle';c.textAlign='center';
    c.font=i%2?'bold 54px sans-serif':'bold 56px serif';
    c.shadowBlur=8;c.shadowColor=c.fillStyle;
    c.fillText(title.split('').join(' '),256,y+40,375);
    c.font='bold 17px sans-serif';
    c.fillText(addresses[i][0].split('').join(' '),256,y+73,300);
    for(const x of [26,486])for(let v=24;v<80;v+=16){
      c.beginPath();c.arc(x,y+v,3,0,Math.PI*2);c.fill();
    }
    c.restore();
  });
  if(pera){
    c.save();c.translate(0,(rows-4)*96);stainedGlass(c);c.restore();
  }
  const tex=new T.CanvasTexture(canvas);
  tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4;
  const m=new T.MeshBasicMaterial({map:tex,color:0xffffff});
  m.onBeforeCompile=sh=>{
    sh.vertexShader=sh.vertexShader.replace('#include <uv_vertex>',`#include <uv_vertex>
      vMapUv.x = (mod(instanceColor.r,${cols}.) + clamp(uv.x,.004,.996)) / ${cols}.;
      ${pera?'if(instanceColor.g>.5)vMapUv.x=(mod(instanceColor.r,4.)+(instanceColor.g-1.+uv.x)*.2)*.25;':''}
      vMapUv.y = 1. - (floor(instanceColor.r/${cols}.) + 1. - clamp(uv.y,.035,.965)) / ${rows}.;
      ${pera?'if(instanceColor.r>='+titles.length+'.)vMapUv=(vec2(.005)+uv*.99)*vec2(.25,4./'+rows+'.);':''}
      if(abs(normal.z)<.5)vMapUv=vec2(.006,.999);`)
      .replace('#include <color_vertex>','vColor=vec3(1.45);');
  };
  m.customProgramCacheKey=()=>`signs-${rows}-${cols}-${titles.length}`;
  return m;
}
export function districtView(scene){
  const feed=document.createElement('div');
  feed.id='districtFeed';document.body.append(feed);
  const warning=document.createElement('div');
  warning.id='buried';warning.hidden=true;document.body.append(warning);
  // Aynı küre denklemi uçan ve yerdeki savaşçıları kapsar.
  const wall=new T.Mesh(new T.SphereGeometry(1,64,32),new T.ShaderMaterial({
    side:T.DoubleSide,transparent:true,depthWrite:false,
    uniforms:{danger:{value:0},time:{value:0}},
    vertexShader:`varying vec3 p;void main(){
      p=(modelMatrix*vec4(position,1.)).xyz;
      gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
    }`,
    fragmentShader:`varying vec3 p;uniform float danger,time;void main(){
      float line = 1.-smoothstep(.025,.19,abs(fract(p.y*.34-time*.28)-.5));
      float base = 1.-smoothstep(.1,1.3,p.y);
      float beam = pow(max(0.,sin(atan(p.z,p.x)*48.)),26.);
      gl_FragColor=vec4(mix(vec3(.1,.79,1.),vec3(1.,.25,.07),danger),.073+.23*line+.13*beam+.5*base);
    }`
  }));
  wall.position.y=circle.centerY;wall.visible=false;scene.add(wall);
  let last='';
  return g=>{
    wall.visible=g.phase>0 && g.state==='play';
    wall.position.set(g.ringX??0,circle.centerY,g.ringZ??0);
    wall.scale.setScalar(g.radius);
    wall.material.uniforms.time.value=g.elapsed;
    wall.material.uniforms.danger.value=g.outside?1:0;
    const under=g.pressure>0;
    warning.hidden=g.state!=='play'||(!under&&!(g.elapsed-g.crushedAt<.75));
    if(!warning.hidden){
      const note=under?'ENKAZ  −'+g.pressure.toFixed(1).replace('.',',')+' can/sn  ·  Uzaklaş':'ENKAZ DARBESİ';
      if(warning.textContent!==note)warning.textContent=note;
    }
    const rows=g.feed.filter(item=>g.elapsed-item.at<4.5);
    const key=rows.map(item=>item.to).join();
    if(key===last)return;
    last=key;feed.replaceChildren();
    for(const row of rows){
      const line=document.createElement('div'),killer=row.from?heroById(row.from):null;
      line.style.setProperty('--accent',killer?'#'+killer.color.toString(16).padStart(6,'0'):'#ff9944');
      line.textContent=(killer?.name||(row.tram?'Tramvay':row.debris?'Enkaz':'Çember'))+'   ›   '+heroById(row.to).name;
      feed.append(line);
    }
  };
}

// Kavşakta aşınmış döküm rozet, taş halkalar ve şerit süzgeçleri.
// Saydam bölgelerde mevcut yol ve ıslak asfalt gölgelendiricisi görünür.
export function plaza(scene){
  routeSurfaces(scene);
  const canvas=document.createElement('canvas');
  // Meydanın merkezindeki rozet, tabela atlasından bağımsız bir kare dokudur.
  const size=1024;
  canvas.height=canvas.width=size;
  const ctx=canvas.getContext('2d');
  ctx.translate(size/2,size/2);
  const ring=(r,w,color)=>{
    ctx.strokeStyle=color;ctx.lineWidth=w;
    ctx.beginPath();ctx.arc(0,0,r,0,Math.PI*2);ctx.stroke();
  };
  ctx.fillStyle='#484a49';ctx.beginPath();ctx.arc(0,0,350,0,Math.PI*2);ctx.fill();
  const tau=Math.PI*2;
  for(let i=0;i<8;i++){
    const n=(i+2)*6;
    for(let j=0;j<n;j++){
      const start=(j+i*.5)/n*tau;
      ctx.beginPath();ctx.arc(0,0,73+i*37,start,start+tau/n-.007);
      ctx.lineWidth=35;ctx.strokeStyle='hsl(28,8%,'+(31+((i*71+j*23)%10))+'%)';ctx.stroke();
    }
  }
  for(const r of [55,134,306,350]){
    ring(r,11,'#292a29');ring(r,6,'#c19a60');ring(r-3,1,'#f9dfaa');
  }
  for(let i=0;i<8;i++){
    ctx.rotate(tau/8);
    for(const s of [-1,1]){
      ctx.beginPath();ctx.moveTo(0,-46);ctx.lineTo(s*45,-100);
      ctx.lineTo(0,i%2?-195:-280);ctx.closePath();
      ctx.fillStyle=s===1?'#95754d':'#f1d6a1';ctx.fill();
      ctx.lineWidth=4;ctx.strokeStyle='#27251e';ctx.stroke();
    }
  }
  for(let i=0;i<4;i++){
    ctx.rotate(tau/4);
    for(let j=-3;j<4;j++){
      ctx.fillStyle='#1d2024';ctx.fillRect(j*66-30,458,60,25);
      ctx.fillStyle='#656768';
      for(let k=-4;k<=4;k++)ctx.fillRect(j*66+6*k-1,459,2,23);
    }
  }
  let seed=830;
  const next=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)>>>16)/65536;
  for(let i=0;i<46000;i++){
    ctx.fillStyle=i%3?'#16181a38':'#ffe7ca28';
    const x=next()*size-size/2,y=next()*size-size/2;
    if(x*x+y*y<350**2)ctx.fillRect(x,y,1+next()*6,1+next()*3);
  }
  const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.anisotropy=8;
  const mesh=new T.Mesh(new T.PlaneGeometry(11,11).rotateX(-Math.PI/2),
    new T.MeshStandardMaterial({map,roughness:.74,metalness:.21,alphaTest:.4,polygonOffset:true,polygonOffsetFactor:-3,polygonOffsetUnits:-4}));
  mesh.position.y=.066;mesh.receiveShadow=true;scene.add(mesh);
}

// Tam gölge haritası kapalıyken de otomobillerin zemine teması okunur.
// Yerinden sökülen aracın gölgesini her karede yeni dönüşümden çıkar.
export function tireShadows(scene,source){
  const mesh=new T.InstancedMesh(new T.PlaneGeometry(1,1).rotateX(-Math.PI/2),
    new T.ShaderMaterial({transparent:true,depthWrite:false,
      vertexShader:`varying vec2 v;void main(){
        v=uv*2.-1.;
        gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
      }`,fragmentShader:`varying vec2 v;void main(){
        float r=length(max(abs(v)-vec2(.54,.3),vec2(0.)));
        gl_FragColor=vec4(.008,.009,.012,.65*(1.-smoothstep(.04,.6,r)));
      }`}),source.count);
  mesh.frustumCulled=false;scene.add(mesh);
  const m=new T.Matrix4(),scale=new T.Vector3(5.85,1,3.78);
  let version=-1;
  return ()=>{
    if(version===source.instanceMatrix.version)return;
    version=source.instanceMatrix.version;
    mesh.count=0;
    for(let i=0;i<source.count;i++){
      source.getMatrixAt(i,m);
      const e=m.elements;
      if(e[13]>1.1 || Math.abs(e[5])<.2)continue;
      const yaw=Math.atan2(-e[2],e[0]),x=e[12],z=e[14];
      m.makeRotationY(yaw).scale(scale).setPosition(x,.078,z);
      mesh.setMatrixAt(mesh.count++,m);
    }
    mesh.instanceMatrix.needsUpdate=true;
  };
}

function routeSurfaces(scene){
  for(const {id,x,z,w,l,ink,name} of routes){
    const canvas=document.createElement('canvas');
    canvas.width=id===7?512:192;canvas.height=1024;
    const c=canvas.getContext('2d'),W=canvas.width;
    c.fillStyle=id===7?'#605f52':'#313439';c.fillRect(0,0,W,1024);
    c.strokeStyle='#25262a';c.lineWidth=1;
    for(let j=0;j<40;j++)for(let i=0;i<W;i+=38)c.strokeRect(i-19*(j%2),j*26,38,26);
    c.fillStyle=ink;c.strokeStyle=ink;
    for(const start of [10,W-16])c.fillRect(start,0,6,1024);
    for(const s of [-1,1]){
      c.save();c.translate(W/2,512);c.rotate(s<0?Math.PI:0);
      c.textAlign='center';c.font='bold 34px sans-serif';c.fillText(name,0,439);
      c.lineWidth=7;
      for(let i=0;i<6;i++){
        c.beginPath();c.moveTo(-49,340-i*47);c.lineTo(0,315-i*47);c.lineTo(49,340-i*47);c.stroke();
      }
      c.restore();
    }
    if(id===7)for(let j=0;j<6;j++){
      c.lineWidth=5;c.beginPath();c.arc(W/2,512,54+j*23,0,Math.PI*2);c.stroke();
    }
    const tex=new T.CanvasTexture(canvas);tex.colorSpace=T.SRGBColorSpace;
    const g=new T.PlaneGeometry(w,l,14,52).rotateX(-Math.PI/2);
    const p=g.attributes.position;
    for(let i=0;i<p.count;i++)p.setY(i,.084+garageRise(x+p.getX(i),z+p.getZ(i)));
    g.computeVertexNormals();
    const mesh=new T.Mesh(g,new T.MeshStandardMaterial({map:tex,roughness:.83}));
    mesh.receiveShadow=true;mesh.position.set(x,0,z);scene.add(mesh);
  }
}
