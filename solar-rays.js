// İki gözden ortak hedefe. Uzaklık boyunca akan sıcak çekirdek, dağınık
// dış ışık, bakış noktaları ve temas halesi tek bir örnek tamponunu paylaşır.
import * as T from './vendor/three.module.min.js';
import {beamOrigin} from './fighters.js';
import {aimSolar} from './heroes/solar-asset.js?v=163';

const vertex=`
attribute vec4 aWidth, bKind;
attribute vec2 gain;
varying vec2 v;
varying vec3 fx;
varying float travel,studio;
void main(){
  vec4 a=viewMatrix*vec4(aWidth.xyz,1.), b=viewMatrix*vec4(bKind.xyz,1.);
  vec4 p=mix(a,b,uv.x);
  vec2 u=position.xy;
  float radius=aWidth.w;
  if(bKind.w<.5){
    // İzdüşüme dik genişlik. Kameraya paralel lazer de iz bırakır.
    vec2 d=projectionMatrix[3][3]>.5 ? b.xy-a.xy : a.xy*b.z-b.xy*a.z;
    vec2 n=length(d)<.00001?vec2(0.,1.):normalize(vec2(-d.y,d.x));
    float w=mix(radius,.148,uv.x)+max(0.,-p.z)*.0073;
    p.xy+=n*u.y*w;
  }else p.xy+=u*radius;
  travel=uv.x*distance(a.xyz,b.xyz);
  studio=projectionMatrix[3][3];
  fx=vec3(bKind.w,gain);
  v=u;
  gl_Position=projectionMatrix*p;
}`;
const fragment=`
uniform float clock;
varying vec2 v;
varying vec3 fx;
varying float travel,studio;
void main(){
  float a=0.;
  vec3 light=vec3(1.,.27,.019);
  if(fx.x<.5){
    float d=abs(v.y);
    float ripple=sin(5.8*travel-clock*44.+fx.z)*.5+.5;
    float pulse=pow(.5+.5*cos(travel*1.7-clock*29.),5.);
    float core=1.-smoothstep(.037,.15+.028*ripple+min(.23,fwidth(v.y)*.57),d);
    float inner=exp(-d*7.)*(.78+.25*pulse);
    light=mix(vec3(1.,.116,.005),vec3(1.,.58,.046),inner);
    light=mix(light,vec3(1.,.98,.73),core);
    a=(.68*inner+.61*core+.22*pow(max(0.,1.-d),2.)*(.67+pulse));
    if(studio>.5)a*=1.-smoothstep(.32,1.,v.x);
  }else{
    float r=length(v);
    if(r>1.)discard;
    float ray=exp(-abs(v.y)*37.)*(1.-r);
    float core=exp(-r*9.);
    a=core*1.37+ray*.52+.24*pow(1.-r,3.);
    if(fx.x>1.5){
      float angle=atan(v.y,v.x);
      float corona=sin(7.*angle+clock*4.)*.04+.04*cos(11.*angle-clock*7.);
      a+=.39*exp(-abs(r-.28-corona)*21.)+.27*pow(abs(sin(angle*6.+clock)),7.)*(1.-r);
    }
    light=mix(light,vec3(1.,.96,.65),min(1.,core*2.4+ray*.5));
  }
  gl_FragColor=vec4(light,clamp(a*fx.y,0.,1.));
  #include <colorspace_fragment>
}`;

export function solarRays(scene){
  const count=64;
  const geo=new T.InstancedBufferGeometry().copy(new T.PlaneGeometry(2,2));
  function attr(name,width){
    const a=new T.InstancedBufferAttribute(new Float32Array(count*width),width).setUsage(T.DynamicDrawUsage);
    geo.setAttribute(name,a);
    return a;
  }
  const a=attr('aWidth',4),b=attr('bKind',4),intensity=attr('gain',2);
  const clock={value:0};
  const mesh=new T.Mesh(geo,new T.ShaderMaterial({
    vertexShader:vertex,fragmentShader:fragment,uniforms:{clock},
    transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true,
    blending:T.AdditiveBlending,toneMapped:false
  }));
  mesh.frustumCulled=false;mesh.name='Solar · Isı lazeri';mesh.visible=false;mesh.renderOrder=7;
  scene.add(mesh);
  let n=0;
  const start=new T.Vector3(),spot=new T.Vector3(),toward=new T.Vector3();
  function draw(from,to,width,kind,gain,phase){
    a.setXYZW(n,from.x,from.y,from.z,width);
    b.setXYZW(n,to.x,to.y,to.z,kind);
    intensity.setXY(n++,gain,phase);
  }
  function trace(h,target,hit=null,pov=null,strength=1){
    if(n+5>count||strength<=0||(!h.group.visible&&!pov))return;
    aimSolar(h,target);
    const energy=strength*(.93+.07*Math.sin(clock.value*37));
    for(let i=0;i<2;i++){
      const sign=i?1:-1;
      if(pov){
        // Kamera miğferin önünde. Görsel başlangıçlar yakın düzlemin
        // ilerisinde, nişangâhı açık tutacak kadar iki yana ayrılır.
        const z=Math.max(.21,pov.near*1.4);
        const x=z*Math.tan(pov.fov*Math.PI/360);
        start.set(sign*x*Math.min(pov.aspect*.93,1.31),-.29*x,-z)
          .applyQuaternion(pov.quaternion).add(pov.position);
      }else beamOrigin(h,i,start);
      draw(start,target,pov?.015:.121,0,energy*(pov?.7:.94),i*3.14);
      if(!pov)draw(start,start,.156,1,.81*energy,0);
    }
    if(hit){
      toward.copy(start).sub(hit);
      const distance=toward.length();
      spot.copy(hit).addScaledVector(toward,Math.min(.2,.11/Math.max(.001,distance)));
      draw(spot,spot,Math.min(.87,.055*distance),2,energy,0);
    }
  }
  function finish(){
    mesh.visible=n>0;geo.instanceCount=n;
    if(n)for(const v of [a,b,intensity]){
      v.clearUpdateRanges();v.addUpdateRange(0,n*v.itemSize);v.needsUpdate=true;
    }
  }
  return {mesh,begin(t){clock.value=t;n=0;},trace,finish,
    dispose(){mesh.removeFromParent();geo.dispose();mesh.material.dispose();}};
}
