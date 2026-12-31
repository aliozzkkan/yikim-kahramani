import * as THREE from './vendor/three.module.min.js';

// Patlamanın yönlü ilk basınç cephesi ve yükselen sıcak gazları. Aynı
// küreden üretilen bütün lobları tek çağrıda çiz. Dumanı daha uzun yaşat.
export const blasts={
  boom:    {hue:0xff8b32, heat:1, duration:.82, rise:4.9, count:8},
  fuel:    {hue:0xff6c22, heat:1, duration:1.34,rise:8.8, count:12},
  kinetic: {hue:0xffbc75, heat:0, duration:.55, rise:1.3, count:0},
  rocket:  {hue:0x6affdc, heat:2, duration:.68, rise:3.2, count:7},
  marine:  {hue:0xff972c, heat:1, duration:1.46,rise:7.5, count:11},
  electric:{hue:0x80caff, heat:3, duration:.52, rise:2.1, count:5}
};
const vertex=`
attribute vec4 centerScale;
attribute vec4 ageSeed;
varying vec3 field,view,normalEye;
varying vec4 info;
void main(){
  info=ageSeed;
  float t=info.x;
  float a=info.y*31.+t*1.82;
  mat2 roll=mat2(cos(a),sin(a),-sin(a),cos(a));
  vec3 n=position;
  n.xy=roll*n.xy;
  float bulge=sin(dot(n,vec3(7.,2.,3.))+a)*cos(dot(n,vec3(1.,8.,5.))-a);
  float shell=step(3.5,info.z);
  float boil=sin(dot(n,vec3(14.,5.,8.))-a*2.7)*cos(dot(n,vec3(2.,16.,11.))+a);
  vec3 offset=n*(1.+bulge*mix(.158,.016,shell)+boil*.064*(1.-shell));
  offset.y*=info.w;
  vec4 wp=vec4(centerScale.xyz+offset*centerScale.w,1.);
  field=n+vec3(info.y*6.,-t*.65,0.);
  normalEye=mat3(viewMatrix)*n;
  vec4 p=viewMatrix*wp;
  view=-p.xyz;
  gl_Position=projectionMatrix*p;
}`;
const fragment=`
uniform sampler2D cloud;
uniform float softFlash;
varying vec3 field,view,normalEye;
varying vec4 info;
void main(){
  float t=info.x;
  float face=clamp(dot(normalize(normalEye),normalize(view)),0.,1.);
  float edge=1.-face;
  if(info.z>3.5 && face>.57)discard;
  float f=texture2D(cloud,field.xy*.42+field.z*.19).r;
  vec3 col;
  float alpha;
  if(info.z>3.5){
    // İnce, kenarında buhar yoğunlaşan hemisfer.
    float line=pow(edge,3.)*.92+.25*exp(-abs(face-.32)*36.);
    alpha=line*(.37+.7*f)*(1.-t)*(1.-t)*smoothstep(.05,.14,t);
    col=mix(vec3(.52,.73,.86),vec3(1.2,.88,.52),info.y);
  }else{
    // Sıcak gaz ortada yükselirken dış kenarlarda kıvrılır.
    vec2 flow=field.xz*.56+field.y*.3+vec2(f*.32,t*.12);
    float curl=texture2D(cloud,flow).r;
    #ifdef SIMPLE_FIRE
      float fine=.5*(curl+f);
    #else
      vec2 eddy=vec2(curl-.5,.5-f);
      float fine=texture2D(cloud,field.xy*1.73+field.z*.52+eddy*(.48+t*.96)-vec2(.24,.38)*t).r;
      curl=mix(curl,texture2D(cloud,flow*1.6+eddy.yx*.64).r,.32);
    #endif
    float density=1.22*(f-.5)+1.14*(curl-.5)+.85*(fine-.5);
    float core=smoothstep(.02,.8,face);
    float heat=clamp(.94-t*1.51+density*1.19-edge*.62+core*.12,0.,1.);
    float ash=.04+.09*max(.0,field.y+.44)+.23*max(0.,density+.23);
    float light=clamp(.6+.48*field.y+(fine-curl)*1.1,.13,1.);
    vec3 smoke=mix(vec3(.26,.23,.21),vec3(.96,.93,.89),light)*ash;
    smoke+=vec3(.27,.049,.007)*core*(1.-smoothstep(.22,.87,t));
    vec3 flame=mix(vec3(.61,.018,.001),vec3(1.6,.28,.004),smoothstep(.06,.64,heat));
    if(info.z>1.5){
      vec3 ion=info.z>2.5?vec3(.044,.36,1.):vec3(.035,.92,.71);
      flame=mix(flame,ion,1.-smoothstep(.09,.53,t));
    }
    col=mix(smoke,flame,smoothstep(.032,.38,heat));
    col=mix(col,vec3(2.12,1.31,.54),smoothstep(.81,1.,heat));
    float breakup=smoothstep(-.39,.12,density+face*.47-t*.41);
    float rim=1.-smoothstep(.035,.11,abs(heat-.38));
    col+=vec3(.62,.13,.008)*rim*(1.-t);
    alpha=(1.-smoothstep(.51,.995,t))*smoothstep(.08,.73,face+density*.61)*breakup*.91;
  }
  // İzleyiciye yaklaşan gazlar ışığı çevreye taşır. Merkezde
  // üst üste binen çekirdeklerin hedefi silmesini önle.
  float nearEye=1.-smoothstep(2.,12.,length(view));
  float centre=1.-smoothstep(.025,.36,length(view.xy)/max(.01,view.z));
  float veil=nearEye*(.26+.56*centre);
  alpha*= (1.-veil)*(1.-softFlash*.47);
  col/=1.+col*(veil*.7+softFlash*.53);
  gl_FragColor=vec4(col,alpha);
  #include <colorspace_fragment>
}`;
export function detonation(scene,camera,noise,software){
  const cap=software?30:84;
  const geo=new THREE.InstancedBufferGeometry().copy(new THREE.IcosahedronGeometry(1,software?1:3));
  const attr=key=>{
    const a=new THREE.InstancedBufferAttribute(new Float32Array(cap*4),4).setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute(key,a);return a;
  };
  const position=attr('centerScale'),phase=attr('ageSeed');
  const mesh=new THREE.Mesh(geo,new THREE.ShaderMaterial({
    defines:software?{SIMPLE_FIRE:1}:{},
    vertexShader:vertex,fragmentShader:fragment,uniforms:{cloud:{value:noise},softFlash:{value:0}},transparent:true,depthWrite:false
  }));
  mesh.name='Basınç ve yanma';mesh.frustumCulled=false;mesh.visible=false;mesh.renderOrder=5;
  scene.add(mesh);
  const list=Array.from({length:cap},()=>({life:0})),visible=[];
  let cursor=0,budget=cap;
  function emit(p,s,kind,tier){
    const spec=blasts[kind]||blasts.boom;
    const d=camera.position.distanceToSquared(p);
    if(d>250**2)return;
    const count=d>120**2?Math.min(1,spec.count):Math.ceil(spec.count*[1,.85,.62,.33][tier]);
    const yaw=Math.random()*2*Math.PI;
    for(let i=0;i<=count && budget>0;i++){
      const b=list[cursor++%cap];budget--;
      // İkinci tutuşma, aynı parçacık bütçesinden ayrılan alev dilleri.
      b.jet=i>1&&i%3===0&&spec.heat===1;
      const a=yaw+i*2.39996,seed=Math.random(),r=i>1?s*(1.7+seed*2.2)*(b.jet?1.82:1):0;
      b.x=p.x;b.y=p.y;b.z=p.z;
      b.dx=Math.cos(a)*r;b.dz=Math.sin(a)*r;
      b.swirl=(seed-.5)*1.22;
      b.rise=s*spec.rise*(.58+seed*.55);
      b.seed=i?seed:spec.heat===1?1:.12;
      b.kind=i?spec.heat:4;
      b.size=s*(!i?12:i===1?2.94:1.13+seed*1.36);
      b.delay=i>1?seed*.104:0;
      b.stretch=i?.83+seed*.56:kind==='kinetic'?.61:1;
      b.life=b.duration=i?spec.duration*(.73+seed*.43):.47;
      if(b.jet){
        b.stretch=1.6+seed;
        b.delay=.088+seed*.116;
        b.size*=.56;
        b.life=b.duration*=.66;
      }
    }
  }
  function update(dt,tier,soft=false){
    mesh.material.uniforms.softFlash.value=soft?1:0;
    budget=[34,26,17,12][tier];
    visible.length=0;
    for(const b of list){
      if(b.life<=0)continue;
      if(b.delay>0){b.delay-=dt;if(b.delay>0)continue;}
      const t=1-b.life/b.duration;
      b.life-=dt;
      if((b.kind===4 && (t<.05 || t>.86)) || t>.965)continue;
      const shell=b.kind===4,u=1-(1-t)**3;
      b.radius=b.size*(shell?.09+.91*u:.26+.85*u);
      // Dışa doğru hız söndüğünde dönen sıcak gaz halkası merkeze kıvrılır.
      const curl=shell||b.jet?0:b.swirl*t,spread=u*(1-curl*curl);
      b.px=b.x+b.dx*spread-b.dz*curl;
      b.py=b.y+(shell?.1:b.jet?b.rise*t*(2.12-1.37*t):b.rise*t);
      b.pz=b.z+b.dz*spread+b.dx*curl;
      const c=camera.position;
      b.distance=(c.x-b.px)**2+(c.y-b.py)**2+(c.z-b.pz)**2;
      if(b.distance<b.radius*b.radius*.78||b.distance>310**2)continue;
      b.t=t;
      visible.push(b);
    }
    visible.sort((a,b)=>b.distance-a.distance);
    let n=0;
    for(const b of visible){
      position.setXYZW(n,b.px,b.py,b.pz,b.radius);
      phase.setXYZW(n++,b.t,b.seed,b.kind,b.jet?b.stretch*(1-.55*b.t):b.stretch);
    }
    mesh.visible=n!==0;geo.instanceCount=n;
    if(n)for(const a of [position,phase]){
      a.clearUpdateRanges();a.addUpdateRange(0,4*n);a.needsUpdate=true;
    }
  }
  function clear(){
    for(const b of list)b.life=b.delay=0;
    cursor=visible.length=geo.instanceCount=0;
    mesh.visible=false;
    budget=cap;
  }
  return {emit,update,mesh,clear};
}
