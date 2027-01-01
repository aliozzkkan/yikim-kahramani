// Cephe parçaları sahneye tek parça bir model olarak eklenmez. Her modül
// kendisini taşıyan fizik elemanının dönüşüm ve görünürlük kaydını kullanır.
import * as T from './vendor/three.module.min.js';
import {GLTFLoader} from './vendor/GLTFLoader.js';
import {resource} from './resources.js';
import {cells} from './lab-cells.js?v=183';
import {labTypes,furnishings} from './lab.js?v=187';
import {heatMarks} from './lab-effects.js?v=187';
import {labDust} from './lab-dust.js?v=183';

// Periyodik mineral lekeleri, agrega ve yüzeydeki küçük gözenekler.
// Eğim ve pürüzlülük aynı yükseklik örneğinden üretilir.
function plaster(mobile){
  const n=mobile?256:512,h=new Float32Array(n*n);
  let seed=319;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  for(let k=4;k<=n;k*=2){
    const noise=Float32Array.from({length:k*k},()=>rand()-.5);
    const amp=k<32?.14:k<128?.06:.17;
    for(let y=0;y<n;y++){
      const j=Math.floor(y*k/n),v=y*k/n-j,b=(j+1)%k;
      for(let x=0;x<n;x++){
        const i=Math.floor(x*k/n),u=x*k/n-i,a=(i+1)%k;
        h[x+y*n]+=amp*((1-v)*(noise[i+j*k]*(1-u)+noise[a+j*k]*u)+v*(noise[i+b*k]*(1-u)+noise[a+b*k]*u));
      }
    }
  }
  const normal=new Uint8Array(n*n*4),color=new Uint8Array(n*n*4);
  for(let i=0;i<n*n;i++)if(rand()<.012)h[i]-=rand()*.43;
  for(let i=0;i<n*n;i++){
    const x=i%n,k=i-x,u=h[i],dx=h[k+(x+1)%n]-h[k+(x+n-1)%n],dy=h[(i+n)%h.length]-h[(i+h.length-n)%h.length];
    const detail=Math.max(32,Math.min(255,219+u*196));
    color.set([detail,detail*.994,detail*.967,255],4*i);
    const v=116/Math.hypot(dx,dy,1);
    normal.set([128-dx*v,128-dy*v,128+v,255],4*i);
  }
  return [color,normal].map((arr,i)=>{
    const tex=new T.DataTexture(arr,n,n);
    if(!i)tex.colorSpace=T.SRGBColorSpace;
    tex.wrapS=tex.wrapT=T.RepeatWrapping;
    tex.magFilter=T.LinearFilter;tex.minFilter=T.LinearMipmapLinearFilter;
    tex.generateMipmaps=true;tex.anisotropy=mobile?2:4;tex.needsUpdate=true;
    return tex;
  });
}

function coat(map,normalMap,stone){
  const m=new T.MeshStandardMaterial({map,normalMap,roughnessMap:map,roughness:stone?.94:.88,
    normalScale:new T.Vector2(.72,.72)});
  m.onBeforeCompile=sh=>{
    sh.vertexShader='varying vec2 edgeUv;varying float elevation;\n'+sh.vertexShader.replace('#include <uv_vertex>',`#include <uv_vertex>
      // Modülün değişmez ilk konumu. Düşüş sırasında sıva kaymaz.
      vec3 p=(chunkRestM()*vec4(position,1.)).xyz;
      vec3 n=normalize(mat3(chunkRestM())*normal);
      edgeUv=uv;
      elevation=p.y;
      vec2 plane=abs(n.y)>.5?p.xz:vec2(abs(n.z)>.5?p.x:p.z,p.y);
      vMapUv=plane*.61;
      vRoughnessMapUv=plane*.48;
      vNormalMapUv=plane*.87;`);
    sh.fragmentShader='varying vec2 edgeUv;varying float elevation;\n'+sh.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
      vec2 dist=min(edgeUv,1.-edgeUv);
      float joint=mod(elevation+.018,3.2);
      float band=smoothstep(.0,.21,min(joint,3.2-joint));
      diffuseColor.rgb*=mix(.76,1.,band);
      // Suyun kiriş altına taşıdığı mineral izleri.
      float fleck=texture2D(map,vMapUv*vec2(3.7,.25)).r;
      diffuseColor.rgb*=1.-.38*(1.-fleck)*smoothstep(1.65,2.82,joint);
      float seam=smoothstep(.002,.026,min(dist.x,dist.y));
      float dirt=smoothstep(.12,1.26,elevation+.21*diffuseColor.r);
      diffuseColor.rgb*=mix(vec3(.54,.51,.44),vec3(1.08),dirt);
      diffuseColor.rgb*=mix(${stone?'.82':'.965'},1.,seam);`);
  };
  m.customProgramCacheKey=()=>stone?'lab-travertine':'lab-lime';
  return m;
}

function fragmentMesh(cell){
  const pos=[],color=[],ring=cell.vertices;
  const wall=new T.Color(0xe0dad0),brick=new T.Color(0x873d27),lime=new T.Color(0xe3c6a0);
  function tri(a,b,c,tint){
    pos.push(...a,...b,...c);
    for(let i=0;i<3;i++)color.push(tint.r,tint.g,tint.b);
  }
  for(let j=0;j<ring.length;j++){
    const a=ring[j],b=ring[(j+1)%ring.length];
    tri([0,0,.5],[...a,.5],[...b,.5],wall);
    tri([0,0,-.5],[...b,-.5],[...a,-.5],lime);
    for(const [low,high,c] of [[-.5,-.39,lime],[-.39,.36,brick],[.36,.5,lime]]){
      tri([...a,low],[...b,low],[...a,high],c);
      tri([...b,low],[...b,high],[...a,high],c);
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  g.setAttribute('color',new T.Float32BufferAttribute(color,3));
  g.computeVertexNormals();
  return g;
}
export function labPieces(kinds,geo){
  if(geo){
    const wood=new T.MeshStandardMaterial({vertexColors:true,roughness:.72});
    for(const name of Object.keys(furnishings))kinds[name]=[geo[name],wood];
  }
  const material=new T.MeshLambertMaterial({vertexColors:true});
  for(const c of cells)kinds[c.name]=[fragmentMesh(c),material];
}

// Kiriş, simülasyonun örnek ölçeğiyle iki kolonun eksenine ulaşır.
// Son 27,5 cm'de üst ve alt yüze 6 mm pah ver. Çapraz kirişler ve
// kolon başı, aynı düzlemde üst üste gelen yüzeyler oluşturmasın.
function beamGeometry(x,y,z){
  const g=new T.BoxGeometry(x,y,z,3,1,1),p=g.attributes.position;
  for(let i=0;i<p.count;i++){
    const u=p.getX(i);
    if(Math.abs(u)>x*.4)p.setY(i,p.getY(i)-Math.sign(p.getY(i))*.006);
    else p.setX(i,Math.sign(u)*x*.5*(3.45/4));
  }
  g.computeVertexNormals();
  return g;
}

// Profil, döşeme ve mobilyalar tek malzemeyle çizilir. Numune koordinatları
// dinamik blok dönüşümünden önce alınır. Cephe düşerken damar yönü sabittir.
function millwork(surface){
  const m=new T.MeshStandardMaterial({vertexColors:true,roughness:.63,metalness:.07});
  m.onBeforeCompile=sh=>{
    const vary='varying vec3 grainP;varying float glazing;\n';
    sh.uniforms.mineral={value:surface};
    sh.vertexShader=vary+sh.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
      vec3 p=(chunkRestM()*vec4(position,1.)).xyz;
      vec3 n=abs(normalize(mat3(chunkRestM())*normal));
      grainP=vec3(n.z>.5?p.xy:n.x>.5?p.zy:p.xz,p.y);
      glazing=1.-smoothstep(.024,.14,max(max(color.r,color.g),color.b));`);
    sh.fragmentShader=vary+'uniform sampler2D mineral;\n'+sh.fragmentShader
      .replace('#include <color_fragment>',`#include <color_fragment>
        float timber=step(.048,diffuseColor.g)*smoothstep(1.48,2.4,diffuseColor.r/max(.015,diffuseColor.g));
        vec2 board=grainP.xy*mix(vec2(.47,.69),vec2(2.43,.26),timber);
        float vein=texture2D(mineral,board).r-.71;
        float rise=mod(grainP.z+.006,3.2);
        float occlusion=.76+.24*smoothstep(.0,.42,rise);
        diffuseColor.rgb*=occlusion*(1.+vein*mix(.42,1.13,timber));
        diffuseColor.rgb*=mix(.86,1.,smoothstep(.0,1.55,grainP.z));`)
      .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
        roughnessFactor=clamp(roughnessFactor+vein*.22-.35*glazing,.21,.91);`)
      .replace('#include <metalnessmap_fragment>',`#include <metalnessmap_fragment>
        metalnessFactor+=.42*glazing;`);
  };
  m.customProgramCacheKey=()=>'koru-veneer';
  return m;
}

function balconyGlass(){
  const m=new T.MeshStandardMaterial({color:0x91b8cc,roughness:.095,metalness:.49,envMapIntensity:1.56,
    transparent:true,opacity:.44,depthWrite:false});
  m.onBeforeCompile=sh=>{
    sh.fragmentShader=sh.fragmentShader.replace('#include <opaque_fragment>',`
      float frost=pow(1.-abs(dot(normal,normalize(vViewPosition))),3.);
      float edge=smoothstep(.26,.95,frost);
      diffuseColor.a+=.45*frost;
      outgoingLight+=vec3(.084,.145,.199)*(.24+frost+edge);
      #include <opaque_fragment>`);
  };
  m.customProgramCacheKey=()=>'koru-glass';
  return m;
}

export async function labBuilding(geo,mats,mobile){
  const src=await new GLTFLoader().loadAsync(resource('assets/lab.glb?v=187').href);
  const surface=plaster(mobile);
  for(const name of labTypes){
    const mod=src.scene.getObjectByName(name);
    if(!mod?.geometry?.attributes.color)throw new Error('Eksik cephe parçası '+name);
    geo[name]=mod.geometry;
    if(furnishings[name]){
      const g=geo[name],size=new T.Vector3();
      g.center();g.boundingBox.getSize(size);
      g.scale(1/size.x,1/size.y,1/size.z);
    }
    mats[name]=millwork(surface[0]);
  }
  for(const [key,x,y,z] of [['col',.55,2.75,.55],['beam',3.45,.45,.45],
      ['slab',3.55,.22,3.55],['stucco',1,1,1]]){
    geo[key]=key==='beam'?beamGeometry(x,y,z):new T.BoxGeometry(x,y,z);
    if(key!=='stucco')geo[key+'I']=geo[key];
    mats[key]=coat(...surface,key!=='stucco');
  }
  geo.glass=new T.BoxGeometry();
  mats.glass=balconyGlass();
}

// Aynı anda düşen birçok parçanın toz darbelerini tek çizimde topla.
export function labClouds(scene,mobile){
  const dust=labDust(scene,mobile),marks=heatMarks(scene,mobile);
  const point=new T.Vector3();
  return {event(f,audio,camera){
    marks.event(f);
    const type=f[0]==='spall'?(f[7]==='col'?'column':'stone'):f[0]==='labGlass'?'glass':f[0];
    if(type==='labReset')audio?.clear();
    if(audio&&['column','stone','glass','strain','shear','collapse','wood','fuse'].includes(type)){
      point.set(f[1],f[2],f[3]).applyMatrix4(camera.matrixWorldInverse);
      audio.hit(type,point,type==='collapse'?f[5]:type==='column'||type==='stone'?1:Math.max(.4,f[4]));
    }
    if(f[0]==='labHeat'){
      point.set(f[1],f[2],f[3]).applyMatrix4(camera.matrixWorldInverse);
      audio?.hit('fuse',point,.45+f[8]);
      if(f[8]>.68)dust.burst(f[1],f[2],f[3],.54,.22,f[4],f[6]);
    }
    if(f[0]==='wood')dust.burst(f[1],f[2],f[3],.86,.32);
    if(f[0]==='labDust'||f[0]==='collapse')dust.burst(...f.slice(1,8));
    if(f[0]==='shear')dust.burst(f[1],f[2],f[3],2.1,Math.min(f[4],1.25));
    if(f[0]==='labReset')dust.clear();
  },step(dt){dust.step(dt);marks.step(dt);}};
}
export {labAcoustics} from './lab-acoustics.js?v=187';

export function labControls(scene,dispatch){
  let mesh;
  const mat=new T.Matrix4(),colour=new T.Color();
  function draw(values){
    if(!mesh||mesh.instanceMatrix.count<values.length/5){
      if(mesh){
        scene.remove(mesh);
        mesh.dispose();mesh.material.dispose();mesh.geometry.dispose();
      }
      mesh=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshBasicMaterial({
        depthTest:false,depthWrite:false,toneMapped:false,transparent:true,opacity:.74
      }),Math.max(1,values.length/5));
      mesh.renderOrder=790;mesh.frustumCulled=false;
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
      scene.add(mesh);
    }
    mesh.count=0;
    for(let i=0;i<values.length;i+=5){
      const kind=values[i+3],r=values[i+4];
      const t=r>=1?.32:r>.75?.22:.105;
      if(kind===3&&r<.75)continue;
      mat.makeScale(kind===1?4:kind===3?.78:t,kind===0?3.2:t,kind===2?4:kind===3?.78:t);
      mat.setPosition(values[i],values[i+1],values[i+2]);
      mesh.setMatrixAt(mesh.count,mat);
      mesh.setColorAt(mesh.count++,colour.setHex(r>=1?0xff392d:r>=.75?0xffba36:0x48decf));
    }
    mesh.instanceMatrix.needsUpdate=true;
    if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true;
    mesh.visible=mesh.count>0;
  }
  const box=document.createElement('section');
  box.id='labConsole';
  box.setAttribute('aria-label','Yıkım deneyleri');
  const header=document.createElement('div'),stats=document.createElement('span');
  const scan=document.createElement('button');
  scan.type='button';scan.title='Taşıyıcıların yüklerini göster veya gizle (H)';
  scan.textContent='Analiz';
  const badge=document.createElement('kbd');
  badge.textContent='H';scan.prepend(badge);
  scan.onclick=()=>{scan.blur();dispatch('labScan');};
  header.append(stats,scan);
  const values=document.createElement('output');
  values.hidden=true;
  values.title='Taşınan kütle, en büyük düşey yer değiştirme ve en sıcak yüzeyin bağıl ısısı';
  box.append(header,values);
  const keys=new Map([['KeyH','labScan']]);
  for(const [key,label,action] of [['1','Vitrin','labGlass'],['2','Köşe','labCorner'],['3','Ön sıra','labRow'],['4','Tümü','labBase'],['R','Yenile','labReset']]){
    keys.set(key==='R'?'KeyR':'Digit'+key,action);
    const button=document.createElement('button');
    button.type='button';
    const kbd=document.createElement('kbd');
    kbd.textContent=key;
    button.append(kbd,label);
    button.onclick=()=>{button.blur();dispatch(action);};
    box.append(button);
  }
  for(const event of ['touchstart','pointerdown','mousedown','click'])box.addEventListener(event,e=>e.stopPropagation());
  document.body.append(box);
  return {
    draw,
    key(e){
      const action=keys.get(e.code);
      if(!action)return false;
      e.preventDefault();
      if(!e.repeat)dispatch(action);
      return true;
    },
    sync(v){
      if(!v)return;
      const text='Kolon '+v.intact+'/'+v.cols+'  ·  Kırık cam '+v.broken+'  ·  Yük %'+v.load;
      scan.setAttribute('aria-pressed',String(v.scan));
      values.hidden=!v.scan;
      if(v.scan){
        const mm=v.mm.toFixed(1).replace('.',',');
        const data=v.tonnes+' t  ·  Düşey hareket '+mm+' mm  ·  Isı %'+v.heat;
        if(values.textContent!==data)values.textContent=data;
      }
      if(mesh&&!v.scan)mesh.visible=false;
      if(stats.textContent!==text)stats.textContent=text;
      stats.classList.toggle('critical',v.load>=100);
      for(const button of box.querySelectorAll('button:not(:last-child)')){
        if(button.disabled!==!!v.pending)button.disabled=!!v.pending;
      }
    }
  };
}

// Yalnız sağlam Koru 24'te, kapalı bir döşeme bakış noktasından
// mobilyanın TÜM kutusunu örtüyorsa çizimi atla. Merdiven boşluğu,
// döşeme kenarı ve mobil kamera önbelleğindeki 60 cm pay görünür kalır.
export function hiddenByFloor(eye,m,k){
  const y=m[k+13],halfY=.5*Math.abs(m[k+5]);
  const up=eye.y>y;
  const floor=(up?Math.ceil((y+halfY)/3.2):Math.floor((y-halfY)/3.2))*3.2;
  if(floor<3||floor>19.21)return false;
  const d=Math.abs(y-eye.y);
  const gap=(eye.y-floor)*(up?1:-1);
  if(gap<=.61||d<halfY+.62)return false;
  const low=(gap-.61)/(d-.61+halfY),high=(gap+.61)/(d+.61-halfY);
  const spanX=.5*(Math.abs(m[k])+Math.abs(m[k+8]));
  const spanZ=.5*(Math.abs(m[k+2])+Math.abs(m[k+10]));
  let west=Infinity,east=-Infinity,north=Infinity,south=-Infinity;
  for(let i=0;i<2;i++){
    const t=i?high:low;
    const x=eye.x+(m[k+12]-eye.x)*t,z=eye.z+(m[k+14]-eye.z)*t;
    const dx=.61*(1-t)+spanX*t,dz=.61*(1-t)+spanZ*t;
    west=Math.min(west,x-dx);east=Math.max(east,x+dx);
    north=Math.min(north,z-dz);south=Math.max(south,z+dz);
  }
  return west> -9.68&&east<9.68&&north> -7.68&&south<7.68&&
    (west>2.2||east< -2.2||north>.2||south< -4.2);
}
