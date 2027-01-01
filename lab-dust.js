import * as T from './vendor/three.module.min.js';

// Periyodik fBm yoğunluğu ile iki yöndeki türevini bir kere üret.
// Hareketli katmanların eğimi aynı okumada gelir. Mobilde iki örnek yeter.
function dustNoise(){
  const n=128,field=new Float32Array(n*n),data=new Uint8Array(n*n*4);
  let seed=183;
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const smooth=t=>t*t*(3-2*t);
  for(let f=4,gain=.49;f<=64;f*=2,gain*=.53){
    const lattice=Float32Array.from({length:f*f},random);
    for(let y=0;y<n;y++){
      const v=y*f/n,j=Math.floor(v),j1=(j+1)%f,b=smooth(v-j);
      for(let x=0;x<n;x++){
        const u=x*f/n,i=Math.floor(u),i1=(i+1)%f,a=smooth(u-i);
        const low=lattice[j*f+i]*(1-a)+lattice[j*f+i1]*a;
        const high=lattice[j1*f+i]*(1-a)+lattice[j1*f+i1]*a;
        field[y*n+x]+=gain*(low*(1-b)+high*b);
      }
    }
  }
  const at=(x,y)=>field[((y+n)%n)*n+(x+n)%n];
  const pack=v=>Math.round(T.MathUtils.clamp(v,0,1)*255);
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const k=(y*n+x)*4;
    data[k]=pack(at(x,y));
    data[k+1]=pack(.5+4*(at(x+1,y)-at(x-1,y)));
    data[k+2]=pack(.5+4*(at(x,y+1)-at(x,y-1)));
    data[k+3]=255;
  }
  const map=new T.DataTexture(data,n,n);
  map.wrapS=map.wrapT=T.RepeatWrapping;
  map.magFilter=T.LinearFilter;
  map.minFilter=T.LinearMipmapLinearFilter;
  map.generateMipmaps=true;
  map.needsUpdate=true;
  return map;
}

const vertex=`
attribute vec4 origin;
attribute vec4 flow;
uniform vec3 sun;
varying vec2 p;
varying vec4 plume;
varying vec3 lightDir;
void main(){
  vec4 eye=modelViewMatrix*vec4(origin.xyz,1.);
  float radius=origin.w;
  p=position.xy;
  vec2 offset=p*radius*vec2(1.,flow.w);
  float clearance=(origin.y+dot(viewMatrix[1].xy,offset))/max(.18,radius*.29);
  // Kameranın tam önündeki büyük bir düzlemin tüm ekranı örtmesini önle.
  float depth=-eye.z/max(.65,radius);
  #ifdef MOBILE_DUST
    float fade=smoothstep(.9,2.1,depth);
  #else
    float fade=smoothstep(.48,1.7,depth);
  #endif
  fade*=1.-smoothstep(100.,178.,-eye.z);
  plume=vec4(flow.x*fade,flow.y,flow.z,clearance);
  lightDir=mat3(viewMatrix)*sun;
  eye.xy+=offset;
  gl_Position=plume.x<.007?vec4(2.,2.,2.,1.):projectionMatrix*eye;
}`;

const fragment=`
uniform sampler2D billows;
uniform vec3 sunshine;
varying vec2 p;
varying vec4 plume;
varying vec3 lightDir;
void main(){
  float rr=dot(p,p);
  if(rr>1.)discard;
  float seed=plume.y,t=plume.z;
  vec2 uv=p*.48+vec2(seed,seed*.63-.32*t);
  vec3 base=texture2D(billows,uv).rgb;
  vec2 warp=base.gb-.5;
  vec3 detail=texture2D(billows,uv*2.29+vec2(t*.21,-t*.46)+warp*.079).rgb;
  vec3 f=mix(base,detail,.34);
  #ifndef MOBILE_DUST
    vec3 fringe=texture2D(billows,uv*5.37+vec2(-t*.42,t*.86)+warp*.12).rgb;
    f=mix(f,fringe,.17);
  #endif
  // Yerel yoğunluğu küresel kiriş uzunluğu ile ağırlıklandır. Kenarda
  // optik kalınlık sıfıra düşer, zemine yakın kesişim yumuşar.
  float shape=.75-rr+(f.r-.5)*1.76;
  float chord=sqrt(max(0.,shape));
  float density=chord*(.53+f.r)*smoothstep(0.,.26,shape);
  density*=(1.-smoothstep(.63,1.,rr))*smoothstep(.0,1.,plume.w);
  float alpha=1.-exp2(-plume.x*density);
  if(alpha<.006)discard;
  // Yerel kabarıklıkların güneşe dönük yüzü sıcak, ters yüzü gölgede.
  vec3 normal=normalize(vec3(p-(f.gb-.5)*1.34,max(.14,chord)));
  float facing=dot(normal,lightDir);
  float scatter=smoothstep(-.52,.91,facing)*(.93-.33*chord);
  float rim=max(0.,-lightDir.z)*smoothstep(.16,.74,rr);
  vec3 color=vec3(.085,.079,.075)+sunshine*(scatter+.55*rim);
  color*=.84+.26*f.r+.13*t;
  gl_FragColor=vec4(color,alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// Anlık takılmayı kalıcı yüke dönüştürme. Yalnız yeni bulutların
// katman sayısı ve görsel parçacıklar değişir, temaslar ve hasar aynıdır.
export function detailBudget(mobile){
  const target=mobile?33:21;
  let total=0,n=0,good=0,value=1;
  return {get value(){return value;},observe(ms){
    if(!(ms>1&&ms<240))return;
    total+=Math.min(ms,target*2.5);
    if(++n<12)return;
    const avg=total/n;
    total=n=0;
    if(avg>target*1.19){value=Math.max(.46,value-.27);good=0;}
    else if(avg<target*.93){
      if(++good>=5){value=Math.min(1,value+.135);good=0;}
    }else good=0;
  }};
}
export function labDust(scene,mobile=false){
  const limit=mobile?6:12,lobes=mobile?4:6;
  const slots=Array.from({length:limit},()=>({active:false}));
  const geometry=new T.InstancedBufferGeometry().copy(new T.PlaneGeometry(2,2));
  function channel(name){
    const attr=new T.InstancedBufferAttribute(new Float32Array(limit*lobes*4),4);
    attr.setUsage(T.DynamicDrawUsage);
    geometry.setAttribute(name,attr);
    return attr;
  }
  const origin=channel('origin'),flow=channel('flow');
  const light=scene.children.find(o=>o.isDirectionalLight);
  const sun=new T.Vector3(-.5,.55,-.67).normalize(),sunshine=new T.Color(0xffddae);
  const mat=new T.ShaderMaterial({
    defines:mobile?{MOBILE_DUST:1}:{},transparent:true,depthWrite:false,
    uniforms:{sun:{value:sun},sunshine:{value:sunshine},billows:{value:dustNoise()}},
    vertexShader:vertex,fragmentShader:fragment
  });
  const cloud=new T.Mesh(geometry,mat);
  cloud.name='Göçme tozu';
  cloud.frustumCulled=false;
  cloud.renderOrder=4;
  scene.add(cloud);
  let live=0,time=0;
  // Darbe ile havalanmış toza, kaynağa uzaklıkla zayıflayan ikinci bir itki ver.
  function gust(x,y,z,vx,vz){
    for(const b of slots){
      if(!b.active)continue;
      const weight=Math.max(0,1-Math.hypot(x-b.x,y-b.y,z-b.z)/18);
      b.wx+=vx*weight;b.wz+=vz*weight;
    }
  }
  function clear(){
    for(const b of slots)b.active=false;
    live=geometry.instanceCount=0;
    cloud.visible=false;
  }
  clear();
  function burst(x,y,z,size,energy,vx=0,vz=0){
    if(!(size>0&&energy>0)||!Number.isFinite(x+y+z+size+energy+vx+vz))return;
    const s=Math.min(22,size),e=Math.min(3,energy);
    let empty,replace,weak=Infinity,near=0;
    for(const b of slots){
      if(!b.active){empty=b;continue;}
      const overlap=1.7+.38*(b.s+s),d2=(x-b.x)**2+(y-b.y)**2+(z-b.z)**2;
      if(d2<overlap*overlap){
        // Aynı döşemeden art arda gelen temaslar bulutun ömrünü yenilemez.
        if(b.age<.32){
          if(s>b.s){b.s=s;b.x=x;b.y=y;b.z=z;b.vx=vx;b.vz=vz;}
          b.energy=Math.max(b.energy,e);
          b.life=1.32+.086*b.s+.31*b.energy;
          return;
        }
        if(b.age<b.life*.72)near++;
      }
      const weight=b.s*b.energy*(1-b.age/b.life);
      if(weight<weak){weak=weight;replace=b;}
    }
    if(near>=2||(!empty&&weak>=s*e*.7))return;
    const b=empty||replace;
    if(empty)live++;
    b.active=true;b.age=0;b.wx=b.wz=b.dx=b.dz=0;b.detail=0;b.x=x;b.y=y;b.z=z;b.s=s;
    b.energy=e;b.vx=vx;b.vz=vz;
    b.life=1.32+.086*s+.31*e;
    b.seed=Math.random()*8;
  }
  function step(dt,budget=1){
    time+=dt;
    if(!live)return;
    if(light){
      sun.subVectors(light.position,light.target.position).normalize();
      sunshine.copy(light.color).multiplyScalar(Math.min(1.32,light.intensity*.29));
    }
    let n=0;
    for(const b of slots){
      if(!b.active)continue;
      b.age+=dt;
      if(b.age>=b.life){b.active=false;live--;continue;}
      const wind=.49+.26*Math.sin(time*.65+b.z*.19),eddy=time*2.1+b.seed;
      const decay=Math.exp(-dt*3.8);
      b.dx+=b.wx*(1-decay)/3.8+dt*(wind+.32*Math.sin(eddy));
      b.dz+=b.wz*(1-decay)/3.8+dt*(-.19+.34*Math.cos(eddy));
      b.wx*=decay;b.wz*=decay;
      b.detail||=budget;
      const count=b.s>=6?Math.max(2,Math.round(lobes*b.detail)):b.s>=3&&!mobile&&b.detail>.6?2:1;
      const impulse=Math.min(.26,4/Math.max(1,Math.hypot(b.vx,b.vz)));
      for(let i=0;i<count;i++){
        // Önce çevreye yayılan basınç, ardından yukarı kıvrılan çekirdek.
        const core=i===0,delay=core&&count>2?.085:0;
        const age=b.age-delay;
        if(age<=0)continue;
        const t=age/(b.life-delay),spread=1-Math.exp(-age*2.9);
        const angle=b.seed+Math.PI*2*i/Math.max(1,count-1)+.17*i+.35*age*Math.cos(eddy*.6);
        const seed=b.seed+i*1.783;
        const jitter=1+.154*Math.sin(seed*13);
        const reach=core?0:spread*(.28*b.s+.74*b.energy)*jitter;
        const r=(.64+.32*b.s+.46*b.energy)*(.17+.49*spread+.46*t)*jitter*(core?1.06:.76);
        const dx=Math.cos(angle)*reach+b.vx*impulse*spread+b.dx;
        const dz=Math.sin(angle)*reach+b.vz*impulse*spread+b.dz;
        const lift=core?.37*r+age*(.46+.2*b.energy):.23*r+.22*age;
        const alpha=Math.min(1,age*15)*(1-t*t)*(1-t)*(.77+.31*b.energy);
        origin.setXYZW(n,b.x+dx,Math.max(0,b.y)+lift,b.z+dz,r);
        flow.setXYZW(n,alpha,seed,t,core?.91:.55+.18*t);
        n++;
      }
    }
    geometry.instanceCount=n;
    cloud.visible=n>0;
    if(n)origin.needsUpdate=flow.needsUpdate=true;
  }
  return {burst,step,clear,gust};
}
