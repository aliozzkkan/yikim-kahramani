import * as T from './vendor/three.module.min.js';
import {sonic,sonicAperture} from './solar-kit.js?v=186';

// Uçuş doğrultusuna dik iki eksen üstünde bir küre kesiti. Ön kenar
// nişangâhı izleyerek döndürülmez, her darbe kendi dünya yönünde ilerler.
const vertex=`
attribute vec4 source, axisFade;
attribute float age;
varying vec2 wave;
varying float seconds,fade;
void main(){
  vec3 f=axisFade.xyz;
  vec3 up=abs(f.y)>.98?vec3(1.,0.,0.):vec3(0.,1.,0.);
  vec3 u=normalize(cross(f,up)),v=cross(u,f);
  float angle=uv.x*6.2831853;
  wave=uv.y*vec2(cos(angle),sin(angle));
  vec2 xy=wave*${sonicAperture};
  vec3 n=u*xy.x+v*xy.y+f*sqrt(1.-dot(xy,xy));
  vec3 p=source.xyz+source.w*n;
  gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
  fade=axisFade.w;
  seconds=age;
}`;
const fragment=`
varying vec2 wave;
varying float seconds,fade;
void main(){
  float r=length(wave),a=atan(wave.y,wave.x);
  // Dış mercek basınç cephesidir. İçteki sıkışma çizgileri hızla
  // açılarak birinci şahıs görünümünde de ilerleme hissi verir.
  float sweep=1.-exp(-seconds*8.);
  float swirl=sin(7.*a-17.*seconds+4.*r)+.52*sin(13.*a+33.*seconds);
  float crest=.19+.72*sweep+.012*swirl;
  float k=r-crest;
  float aa=min(.038,fwidth(r));
  float edge=1.-smoothstep(.006,.017+aa,abs(k));
  float echo=exp(-abs(k+.096+.016*swirl)*72.);
  float rim=exp(-abs(r-.972)*86.);
  float wake=exp(-abs(r-.48*crest-.018*swirl)*92.);
  float trail=exp(-abs(k+.215)*37.);
  float ripple=exp(-abs(k)*11.);
  float bands=.5+.5*cos(105.*k+2.*swirl+seconds*36.);
  float arc=.57+.43*sin(4.*a+11.*seconds+swirl);
  float intensity=(edge*.85+echo*.73+rim*.56+wake*.62+trail*.37)*(.58+.42*arc)+ripple*(.29+.26*bands);
  float compression=exp(-abs(k-.029)*50.);
  float opacity=clamp(intensity+compression*.41,0.,1.)*fade*smoothstep(.08,.19,r);
  vec3 tint=mix(vec3(.012,.21,.52),vec3(.12,.78,1.),ripple);
  tint=mix(tint,vec3(.94,1.,1.),max(edge,echo)*.94);
  tint=mix(tint,vec3(1.,.72,.26),rim*arc+.6*wake);
  gl_FragColor=vec4(tint,opacity);
  #include <colorspace_fragment>
  gl_FragColor.rgb*=1.+.6*edge+.38*echo;
}`;
export function solarWaves(scene,low=false){
  const g=new T.InstancedBufferGeometry().copy(new T.PlaneGeometry(1,1,low?44:80,low?7:12));
  function attr(name,size){
    const a=new T.InstancedBufferAttribute(new Float32Array(size*sonic.capacity),size).setUsage(T.DynamicDrawUsage);
    g.setAttribute(name,a);return a;
  }
  const source=attr('source',4),axis=attr('axisFade',4),age=attr('age',1);
  const mesh=new T.Mesh(g,new T.ShaderMaterial({
    vertexShader:vertex,fragmentShader:fragment,transparent:true,side:T.DoubleSide,
    forceSinglePass:true,depthWrite:false,toneMapped:false
  }));
  mesh.name='Solar · Ses Dalgası';
  mesh.visible=false;mesh.frustumCulled=false;mesh.renderOrder=6;
  scene.add(mesh);
  function step(waves,soft=false){
    let n=0;
    if(waves)for(const [x,y,z,dx,dy,dz,d,limit,t] of waves){
      if(n===sonic.capacity)break;
      if(d<.3)continue;
      const tail=Math.max(0,t-limit/sonic.speed)/sonic.tail;
      const fade=(1-T.MathUtils.smoothstep(tail,0,1))*(1-.33*d/sonic.range);
      source.setXYZW(n,x,y,z,d);
      axis.setXYZW(n,dx,dy,dz,fade*(soft?.54:1));
      age.setX(n++,t);
    }
    mesh.visible=n>0;g.instanceCount=n;
    if(n)source.needsUpdate=axis.needsUpdate=age.needsUpdate=true;
  }
  return {step,mesh,dispose(){mesh.removeFromParent();mesh.material.dispose();g.dispose();}};
}
