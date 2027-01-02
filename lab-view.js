// Cephe parçaları sahneye tek parça bir model olarak eklenmez. Her modül
// kendisini taşıyan fizik elemanının dönüşüm ve görünürlük kaydını kullanır.
import * as T from './vendor/three.module.min.js';
import {GLTFLoader} from './vendor/GLTFLoader.js';
import {resource} from './resources.js';
import {cells} from './lab-cells.js?v=188';
import {labTypes,furnishings} from './lab.js?v=188';
import {heatMarks,sections,seams} from './lab-effects.js?v=190';
import {skins,skinIndices} from './lab-cladding.js?v=189';
import {drills} from './lab-guides.js?v=190';
import {guideSteps} from './lab-cut.js?v=190';
import {mineral} from './lab-surface.js?v=188';
import {detailBudget,labDust} from './lab-dust.js?v=188';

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

function coat(map,normalMap,stone,micro,mobile,parquet){
  const m=new T.MeshStandardMaterial({map,normalMap,roughnessMap:map,roughness:stone?.94:.88,
    normalScale:new T.Vector2(.72,.72)});
  m.onBeforeCompile=sh=>{
    sh.uniforms.rock={value:micro||map};
    const floors=parquet?'varying float finishCode;':'';
    if(parquet)sh.uniforms.parquet={value:parquet};
    sh.vertexShader=floors+(parquet?'attribute vec2 cutFace;':'')+'varying vec2 edgeUv;varying float elevation;\n'+sh.vertexShader.replace('#include <uv_vertex>',`#include <uv_vertex>
      // Modülün değişmez ilk konumu. Düşüş sırasında sıva kaymaz.
      #ifdef USE_INSTANCING
      vec3 p=(chunkRestM()*vec4(position,1.)).xyz;
      vec3 n=normalize(mat3(chunkRestM())*normal);
      edgeUv=uv;
      elevation=p.y;
      vec2 plane=abs(n.y)>.5?p.xz:vec2(abs(n.z)>.5?p.x:p.z,p.y);
      #else
      vec2 plane=uv;
      ${parquet?'elevation=cutFace.x;finishCode=cutFace.y;':'elevation=uv.y;'}
      edgeUv=vec2(.5);
      #endif
      vMapUv=plane*.61;
      vRoughnessMapUv=plane*.48;
      vNormalMapUv=plane*.87;`);
    sh.fragmentShader=floors+(parquet?'uniform sampler2D parquet;':'')+'uniform sampler2D rock; varying vec2 edgeUv;varying float elevation;\n'+sh.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
      // Match relief to the surface tangent basis. Clamp at grazing angles.
      vec2 coord=vMapUv*.39;
      vec3 toEye=normalize(vViewPosition);
      vec3 N=normalize(vNormal);
      vec3 dx=dFdx(-vViewPosition),dy=dFdy(-vViewPosition);
      vec2 sx=dFdx(coord),sy=dFdy(coord);
      vec3 U=dx*sy.y-dy*sx.y,V=dy*sx.x-dx*sy.x;
      float scale=sign(sx.x*sy.y-sx.y*sy.x)*inversesqrt(max(1.e-18,max(dot(U,U),dot(V,V))));
      vec3 grain=texture2D(rock,coord).rgb;
      ${mobile?'':`float closeUp=1.-smoothstep(1.8,7.,length(vViewPosition));
      vec2 gap=vec2(dot(U,toEye),dot(V,toEye))*scale*.0022*closeUp/max(.34,abs(dot(N,toEye)));
      coord+=gap*(grain.r-.54);
      grain=texture2D(rock,coord).rgb;`}
      float marble=${stone?'0.':'1.'}*(1.-smoothstep(.2,2.,elevation));
      float pigment=mix(.72+.41*grain.g+.36*(grain.r-.54),.15+1.13*grain.b,marble);
      diffuseColor.rgb*=pigment*mix(vec3(1.),vec3(.85,.85,.83),marble);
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
      diffuseColor.rgb*=mix(${stone?'.82':'.965'},1.,seam);
      ${parquet?`if(finishCode>.5){
        vec2 f=vMapUv/.61;
        bool wood=finishCode>1.5;
        vec2 t=wood?vec2(f.x*4.,f.y*.66):f*1.45;
        vec2 aa=max(vec2(.005),fwidth(t)*.5);
        if(wood)t.y+=fract(floor(t.x)*.37);
        vec2 lines=smoothstep(vec2(.011)-aa,vec2(.011)+aa,.5-abs(fract(t)-.5));
        vec3 base=wood?texture2D(parquet,f*.249).rgb*1.52:vec3(.292,.255,.19);
        diffuseColor.rgb=base*mix(.65,1.,lines.x*lines.y);
      }`:''}`)
    .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
      roughnessFactor=mix(clamp(roughnessFactor+.24*(1.-grain.r),.42,.95),.19+.26*(1.-grain.b),marble);`)
    .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
      float relief=grain.r*(1.-marble*.74);
      normal=normalize(normal+scale*(U*dFdx(relief)+V*dFdy(relief))*.46);`);

  };
  m.customProgramCacheKey=()=>parquet?'lab-cut':stone?'lab-travertine':'lab-lime';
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
      vec3 r=inverseTransformDirection(reflect(-normalize(vViewPosition),normal),viewMatrix);
      float skyline=.076+.11*fract(sin(dot(floor(r.xz*19.),vec2(17.,29.)))*447.);
      vec3 horizon=mix(vec3(.085,.093,.102),vec3(.33,.51,.71),smoothstep(skyline-.01,skyline+.009,r.y));
      outgoingLight+=horizon*(.23+.71*frost+.25*edge);
      #include <opaque_fragment>`);
  };
  m.customProgramCacheKey=()=>'koru-glass';
  return m;
}

export async function labBuilding(geo,mats,mobile,renderer){
  const detail=mineral(renderer,mobile);
  const src=await new GLTFLoader().loadAsync(resource('assets/lab.glb?v=188').href);
  const surface=plaster(mobile),micro=await detail;
  for(const name of labTypes){
    const mod=src.scene.getObjectByName(name);
    if(!mod?.geometry?.attributes.color)throw new Error('Eksik cephe parçası '+name);
    if(Object.hasOwn(skins,name)){
      for(const [part,index] of Object.entries(skinIndices(name,mod.geometry))){
        if(geo[part])continue;
        const g=geo[part]=new T.BufferGeometry();
        for(const [key,attribute] of Object.entries(mod.geometry.attributes))g.setAttribute(key,attribute);
        g.setIndex(index);
        if(part!==name)mats[part]=millwork(surface[0]);
      }
    }else geo[name]=mod.geometry;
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
    mats[key]=coat(...surface,key!=='stucco',micro,mobile);
    mats[key].userData.detail=micro?.image.width||0;
  }
  geo.glass=new T.BoxGeometry();
  mats.glass=balconyGlass();
  const slice=coat(...surface,false,micro,mobile,mats.roomI.userData.parquet);
  slice.vertexColors=true;slice.side=T.DoubleSide;
  return slice;
}

// Aynı anda düşen birçok parçanın toz darbelerini tek çizimde topla.
export function labClouds(scene,mobile,spill=false,material){
  const traces=seams(scene,mobile),slices=sections(scene,mobile,material),dust=labDust(scene,mobile),marks=heatMarks(scene,mobile);
  // İki sabit ışık yuvası. Cam kırıldığında programları yeniden derlemeden,
  // doğrudan içteki söve ve mobilyaya kısa menzilli gün ışığı taşı.
  const slots=Array.from({length:spill?2:0},()=>{
    const light=new T.PointLight(0xffedda,0,4.7,1.8);
    scene.add(light);return light;
  });
  const sun=scene.children.find(o=>o.isDirectionalLight);
  let next=0;
  const cuts=new Map();
  const density=detailBudget(mobile);
  const point=new T.Vector3();
  return {event(f,audio,camera){
    if(f[0]==='labGlass'&&slots.length&&f.length>=8){
      const lamp=slots[next++%slots.length],p=lamp.position.fromArray(f,5);
      if(Math.abs(p.z)>7.5)p.z-=Math.sign(p.z)*.69;
      else p.x-=Math.sign(p.x)*.69;
      lamp.intensity=Math.min(6.6,(sun?.intensity??1)*1.65);
    }
    if(f[0]==='labReset'){for(const l of slots)l.intensity=0;next=0;}
    if(f[0]==='section'&&typeof f[1]==='number'){
      // Düşük FPS'de aynı karenin yalnız son duvar ağını GPU'ya kur.
      cuts.set(f[1],f);return;
    }
    if(f[0]==='labReset')cuts.clear();
    traces.event(f);slices(f);marks.event(f);
    if(f[0]==='roomEcho'&&audio){
      point.set(f[1],f[2],f[3]).applyMatrix4(camera.matrixWorldInverse);
      audio.hit('impactDust',point,f[4],1);
    }
    const type=f[0]==='spall'?(f[7]==='col'?'column':'stone'):f[0]==='labGlass'?'glass':f[0];
    if(type==='labReset')audio?.clear();
    if(audio&&['column','stone','glass','strain','shear','collapse','wood','fuse','tear','mach','impactDust'].includes(type)){
      point.set(f[1],f[2],f[3]).applyMatrix4(camera.matrixWorldInverse);
      audio.hit(type,point,type==='collapse'?f[5]:type==='column'||type==='stone'?1:Math.max(.4,f[4]),f[12]);
    }
    if(f[0]==='labHeat'){
      point.set(f[1],f[2],f[3]).applyMatrix4(camera.matrixWorldInverse);
      audio?.hit(f[10]==='metal'?'metal':'fuse',point,.45+f[8],f[12]);
      if(f[8]>.68)dust.burst(f[1],f[2],f[3],.54,.22,f[4],f[6]);
    }
    if(f[0]==='mach')dust.gust(f[1],f[2],f[3],f[5]*18,f[6]*18);
    if(f[0]==='impactDust')dust.burst(f[1],f[2],f[3],1.95*f[4],f[4],f[5],f[6]);
    if(f[0]==='wood')dust.burst(f[1],f[2],f[3],.86,.32);
    if(f[0]==='labDust'||f[0]==='collapse')dust.burst(...f.slice(1,8));
    if(f[0]==='shear')dust.burst(f[1],f[2],f[3],2.1,Math.min(f[4],1.25));
    if(f[0]==='labReset')dust.clear();
  },observe:density.observe,get density(){return density.value;},step(dt){
    if(cuts.size){for(const f of cuts.values())slices(f);cuts.clear();}
    traces.step(dt);dust.step(dt,density.value);marks.step(dt);
  }};
}
export {labAcoustics} from './lab-acoustics.js?v=188';

export function labControls(scene,dispatch,solar=false){
  const circle=new T.RingGeometry(.981,1.019,guideSteps);
  const line=new T.PlaneGeometry(.53,.039,guideSteps);
  const ringBorder=new T.RingGeometry(.964,1.036,guideSteps);
  const lineBorder=new T.PlaneGeometry(.53,.075,guideSteps);
  const all=new Map([circle,line,ringBorder,lineBorder].map(g=>[g,g.index.array.slice()]));
  let lastArcs,mode;
  function sketch(v){
    guide.visible=!!v.guide;
    if(!guide.visible||mode===v.drill&&lastArcs===v.arcs)return;
    const trial=drills[v.drill]||drills.labSection;
    guide.position.fromArray(trial.surface);
    start.fromArray(trial.start);start.y+=.75;
    guide.rotation.set(...trial.rotation);
    guide.scale.setScalar(trial.vertical?.436/.53:trial.radius||1);
    guide.geometry=trial.line?line:circle;
    rim.geometry=trial.line?lineBorder:ringBorder;
    updateSegments(guide.geometry,v.arcs);
    updateSegments(rim.geometry,v.arcs);
    lastArcs=v.arcs;mode=v.drill;
  }
  function updateSegments(geometry,arcs){
    const indices=all.get(geometry);
    let n=0;
    for(let i=0;i<guideSteps;i++)if(!arcs||arcs[i]==='1'){
      for(let j=0;j<6;j++)geometry.index.array[n++]=indices[i*6+j];
    }
    geometry.index.needsUpdate=true;
    geometry.setDrawRange(0,n);
  }
  const guide=new T.Mesh(circle,new T.MeshBasicMaterial({color:0xffcf42,transparent:true,opacity:.96,toneMapped:false,
    side:T.DoubleSide,depthWrite:false}));
  // Açık sıvada ve gölgede tek renkli ince bir iz kaybolur.
  const rim=new T.Mesh(ringBorder,new T.MeshBasicMaterial({color:0x361907,transparent:true,opacity:.85,
    side:T.DoubleSide,toneMapped:false,depthWrite:false}));
  rim.renderOrder=9;guide.renderOrder=10;
  // Başlangıçta kılavuzu pervazın üstünde göster. Oyuncu deney
  // noktasından ayrılınca tekrar diğer nesnelerin arkasında kalsın.
  const start=new T.Vector3();
  guide.onBeforeRender=rim.onBeforeRender=(_r,_s,camera)=>{
    guide.material.depthTest=rim.material.depthTest=camera.position.distanceToSquared(start)>1;
  };
  guide.add(rim);
  guide.visible=false;scene.add(guide);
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
  const cutRow=document.createElement('nav');
  cutRow.setAttribute('aria-label','Lazer kesim deneyleri');
  const choices=solar?Object.entries(drills).map(([id,v])=>[String(v.key),v.title,id]):[];
  for(const [key,label,action] of [['1','Vitrin','labGlass'],['2','Köşe','labCorner'],['3','Ön sıra','labRow'],['4','Tümü','labBase'],['R','Yenile','labReset'],...choices]){
    keys.set(key==='R'?'KeyR':'Digit'+key,action);
    const button=document.createElement('button');
    button.type='button';
    const kbd=document.createElement('kbd');
    kbd.textContent=key;
    button.append(kbd,label);
    button.onclick=()=>{button.blur();dispatch(action);};
    button.dataset.trial=action;
    (drills[action]?cutRow:box).append(button);
  }
  for(const event of ['touchstart','pointerdown','mousedown','click'])box.addEventListener(event,e=>e.stopPropagation());
  if(solar)box.append(cutRow);
  document.body.append(box);
  const tip=document.createElement('small');
  tip.hidden=true;
  box.append(tip);
  let timer,drill,scanOn;
  const actions=box.querySelectorAll('button[data-trial]:not([data-trial="labReset"])');
  return {
    draw,sketch,
    hint(text){
      clearTimeout(timer);
      tip.textContent=text;tip.hidden=false;
      timer=setTimeout(()=>{tip.hidden=true;},2700);
    },
    key(e){
      const action=keys.get(e.code);
      if(!action)return false;
      e.preventDefault();
      if(!e.repeat)dispatch(action);
      return true;
    },
    sync(v,timing,simStats){
      if(!v)return;
      sketch(v);
      if(drill!==v.drill){
        drill=v.drill;
        if(!drill)tip.hidden=true;
        for(const b of cutRow.children)b.setAttribute('aria-pressed',String(b.dataset.trial===drill));
      }
      const text=v.ties!=null?'Donatı '+v.ties+'  ·  Yük %'+v.load:
        v.depth!=null&&v.depth<100?'Kesim %'+v.depth+'  ·  Yük %'+v.load:
        v.remaining!=null&&v.guide?
        (v.drill==='labColumn'?'Kolon kesiti %'+v.bearing:v.drill==='labBeam'?'Kiriş kesiti %'+v.bearing:'Kalan yüzey %'+v.remaining)+'  ·  Yük %'+v.load:
        'Kolon '+v.intact+'/'+v.cols+'  ·  Kırık cam '+v.broken+'  ·  Yük %'+v.load;
      if(scanOn!==v.scan){
        scanOn=v.scan;
        scan.setAttribute('aria-pressed',String(v.scan));
        values.hidden=!v.scan;
      }
      if(v.scan){
        const mm=v.mm.toFixed(1).replace('.',',');
        const data=v.tonnes+' t  ·  Düşey hareket '+mm+' mm  ·  Isı %'+v.heat+
          (timing?.fps>0?'  ·  '+Math.max(.1,Math.round(timing.fps*10)/10).toLocaleString('tr-TR')+' FPS':'')+
          (simStats?'  ·  Fizik '+simStats.phys.toFixed(1).replace('.',',')+' ms':'');
        if(values.textContent!==data)values.textContent=data;
      }
      if(mesh&&!v.scan)mesh.visible=false;
      if(stats.textContent!==text)stats.textContent=text;
      stats.classList.toggle('critical',v.load>=100);
      for(const button of actions){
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
