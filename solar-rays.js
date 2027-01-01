// İki gözden ortak hedefe. Uzaklık boyunca akan sıcak çekirdek, dağınık
// dış ışık, bakış noktaları ve temas halesi tek bir örnek tamponunu paylaşır.
import * as T from './vendor/three.module.min.js';
import {beamOrigin} from './fighters.js';
import {starEmitter} from './solar-kit.js?v=186';
import {aimSolar} from './heroes/solar-asset.js?v=187';

const vertex=`
attribute vec4 aWidth, bKind;
attribute vec2 gain;
varying vec3 screen;
varying vec3 fx;
varying float travel,studio;
void main(){
  vec4 a=viewMatrix*vec4(aWidth.xyz,1.), b=viewMatrix*vec4(bKind.xyz,1.);
  vec4 p=mix(a,b,uv.x);
  vec2 u=position.xy;
  float radius=aWidth.w;
  bool star=bKind.w>2.5&&bKind.w<3.5;
  if(bKind.w<.5||star){
    vec2 d=projectionMatrix[3][3]>.5 ? b.xy-a.xy : a.xy*b.z-b.xy*a.z;
    vec2 n=length(d)<.00001?vec2(0.,1.):normalize(vec2(-d.y,d.x));
    float w=mix(radius,star?1.9:.17,uv.x)+max(0.,-p.z)*(star?.064:.026);
    p.xy+=n*u.y*w;
    radius=w;
  }else p.xy+=u*radius;
  travel=uv.x*distance(a.xyz,b.xyz);
  studio=projectionMatrix[3][3];
  fx=vec3(bKind.w,gain);
  gl_Position=projectionMatrix*p;
  // Boyuna akış ekranda sabit hızda. Enine uzaklığı pikseldeki
  // yarıçapa böl ki iki üçgenin birleşiminde çekirdek bükülmesin.
  screen=vec3(u.x*gl_Position.w,u.y*radius,radius);
}`;
const fragment=`
uniform float clock;
varying vec3 screen;
varying vec3 fx;
varying float travel,studio;
void main(){
  vec2 v=vec2(screen.x*gl_FragCoord.w,screen.y/max(.00001,screen.z));
  float energy=0.,coverage=0.;
  vec3 light;
  if(fx.x<.5||(fx.x>2.5&&fx.x<3.5)){
    bool star=fx.x>2.5;
    float phase=clock*(star?16.:23.)-fx.z;
    float run=v.x*8.+min(6.,travel*.7);
    float crest=pow(.5+.5*cos(run-phase),5.);
    float whirl=sin(2.3*run-1.6*phase);
    float d=abs(v.y+(star?.019:.006)*whirl);
    float aa=min(.15,fwidth(v.y)*.6);
    float width=(star?.195:.076)+.027*crest;
    float core=1.-smoothstep(width-aa,width+aa+.044,d);
    float plasma=exp(-max(0.,d-width)*(star?6.7:9.));
    float corona=pow(max(0.,1.-d),2.)*(.72+.25*crest);
    float filament=exp(-abs(d-width-.076-.025*whirl)*52.)*crest;
    light=mix(vec3(1.,.009,.001),star?vec3(1.,.58,.085):vec3(1.,.22,.012),plasma);
    light=mix(light,vec3(1.,.975,.815),core);
    energy=.63*corona+.67*plasma+.48*core+.45*filament;
    coverage=min(.97,.58*corona+.58*plasma+.36*core);
    if(star){
      float trail=abs(v.y-.45*sin(1.4*run-phase));
      energy+=exp(-trail*29.)*.43;
    }
    if(studio>.5){
      float fade=1.-smoothstep(.32,1.,v.x);
      energy*=fade;coverage*=fade;
    }
  }else if(fx.x>3.5){
    float r=length(v);
    if(r>1.)discard;
    float a=atan(v.y,v.x);
    float granules=sin(a*8.+r*18.-clock*9.)*.5+sin(a*17.-r*11.+clock*6.)*.35;
    float edge=r-.32-.032*granules;
    float sun=1.-smoothstep(-.035,.025,edge);
    float arc=exp(-abs(edge-.14-.097*sin(a*4.-clock*5.))*27.);
    light=mix(vec3(1.,.08,.004),vec3(1.,.91,.57),sun);
    energy=sun*1.19+exp(-abs(edge)*6.)*.66+.47*arc;
    coverage=min(1.,energy*.81);
  }else{
    float r=length(v);
    if(r>1.)discard;
    float ray=exp(-abs(v.y)*45.)*(1.-r);
    float core=exp(-r*8.);
    energy=core*2.+ray*.78+.5*pow(1.-r,3.);
    if(fx.x>1.5){
      float a=atan(v.y,v.x);
      float flare=sin(7.*a+clock*5.)*.035+.025*cos(11.*a-clock*8.);
      energy+=.32*exp(-abs(r-.25-flare)*22.)+.42*pow(abs(sin(a*6.+clock)),9.)*pow(1.-r,2.);
    }
    light=mix(vec3(1.,.105,.004),vec3(1.,.98,.76),min(1.,core*2.6+ray*.55));
    coverage=min(.72,energy*.51);
  }
  // Kor, güneşli gökyüzünde de renk taşır. Halenin zayıf uçları
  // arka planı kapatmadan ışık ekler.
  gl_FragColor=vec4(light,min(1.,coverage*fx.y));
  #include <colorspace_fragment>
  gl_FragColor.rgb*=energy*fx.y;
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
    blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneMinusSrcAlphaFactor,toneMapped:false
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
    const energy=strength*(.96+.04*Math.sin(clock.value*29));
    const z=pov?pov.near*1.1:0;
    for(let i=0;i<2;i++){
      const sign=i?1:-1;
      if(pov){
        // Kamera miğferin önünde. Görsel başlangıçlar yakın düzlemin
        // ilerisinde, nişangâhı açık tutacak kadar iki yana ayrılır.
        const x=z*Math.tan(pov.fov*Math.PI/360);
        start.set(sign*x*pov.aspect*1.025,-.20*x,-z)
          .applyQuaternion(pov.quaternion).add(pov.position);
      }else beamOrigin(h,i,start);
      draw(start,target,pov?z*.076:.153,0,energy*(pov?.96:1),i*3.14);
      if(!pov)draw(start,start,.218,1,energy,0);
    }
    if(hit){
      toward.copy(pov?pov.position:start).sub(hit);
      const distance=toward.length();
      spot.copy(hit).addScaledVector(toward,Math.min(.2,.11/Math.max(.001,distance)));
      draw(spot,spot,Math.min(3.5,.44+.042*distance,.135*distance),2,energy,0);
      // Vizörün iç yüzeyindeki yansıma, derindeki temasın aynı ekran
      // noktasına düşer. Isı ve parçacıklar fiziksel yüzeyde kalır.
      if(pov&&distance>z*2){
        spot.copy(pov.position).addScaledVector(toward,-z*1.5/distance);
        draw(spot,spot,z*.132,1,.71*energy,0);
      }
    }
  }
  function star(origin,dir,hit,pov,strength,age=2){
    if(n+3>count||strength<=0)return;
    const scale=starEmitter(start,origin,dir,pov);
    if(age<2){
      draw(start,start,(.26+.43*age*.5)*scale,4,strength*Math.min(1,age*5),0);
      return;
    }
    const end=spot.copy(origin).addScaledVector(dir,300);
    draw(start,hit||end,.57*scale,3,strength,0);
    draw(start,start,.65*scale,4,strength,0);
    if(hit){
      toward.copy(start).sub(hit);
      const d=toward.length();
      spot.copy(hit).addScaledVector(toward,Math.min(.2,.32/Math.max(d,.001)));
      draw(spot,spot,Math.min(.19*d,1.1+.078*d,7),2,strength*1.16,0);
    }
  }
  function finish(){
    mesh.visible=n>0;geo.instanceCount=n;
    if(n)for(const v of [a,b,intensity]){
      v.clearUpdateRanges();v.addUpdateRange(0,n*v.itemSize);v.needsUpdate=true;
    }
  }
  return {mesh,begin(t){clock.value=t;n=0;},trace,star,finish,
    dispose(){mesh.removeFromParent();geo.dispose();mesh.material.dispose();}};
}
