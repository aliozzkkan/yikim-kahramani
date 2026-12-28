import * as THREE from './vendor/three.module.min.js';

// Parlaklığın beyaza kırpılmasından önce, doğrusal renk uzayında mercek
// saçılması. Yalnız yüksek kalitede çalışır. Alt kademelerde hedefleri bırak.
const vertexShader=`
varying vec2 uv0;
void main(){
  uv0=uv;
  gl_Position=vec4(position.xy,0.,1.);
}`;
const threshold=`
uniform sampler2D image;
uniform vec2 pixel;
varying vec2 uv0;
vec3 highlight(vec2 delta){
  vec3 c=max(texture2D(image,uv0+delta*pixel).rgb,vec3(0.));
  float peak=max(c.r,max(c.g,c.b));
  return c*(min(5.,max(0.,peak-.93))/max(peak,.001));
}
void main(){
  gl_FragColor=vec4((highlight(vec2(-1.,-1.))+highlight(vec2(1.,-1.))+
      highlight(vec2(-1.,1.))+highlight(vec2(1.,1.)))*.25,1.);
}`;
const blur=`
uniform sampler2D image;
uniform vec2 stepSize;
varying vec2 uv0;
void main(){
  vec2 a=stepSize*1.384615,b=stepSize*3.230769;
  vec3 c=.227027*texture2D(image,uv0).rgb;
  c+=(texture2D(image,uv0+a).rgb+texture2D(image,uv0-a).rgb)*.316216;
  c+=(texture2D(image,uv0+b).rgb+texture2D(image,uv0-b).rgb)*.070270;
  gl_FragColor=vec4(c,1.);
}`;
// Ortam gölgesini yarım çözünürlükte hesapla. Perspektif derinliğinden
// göz uzayına geri dön. Açık gökyüzü ve 90 m ötesinde örnekleme yapma.
const occlusion=`
uniform sampler2D depths;
uniform mat4 inverseProjection;
uniform vec2 pixel;
varying vec2 uv0;
vec3 eyePoint(vec2 uv){
  float depth=texture2D(depths,uv).x;
  vec4 p=inverseProjection*vec4(uv*2.-1.,depth*2.-1.,1.);
  return p.xyz/p.w;
}
void main(){
  vec3 p=eyePoint(uv0);
  float depth=-p.z;
  if(depth>=90.){gl_FragColor=vec4(1.,90.,0.,1.);return;}
  vec3 r=eyePoint(uv0+vec2(pixel.x,0.))-p;
  vec3 l=p-eyePoint(uv0-vec2(pixel.x,0.));
  vec3 t=eyePoint(uv0+vec2(0.,pixel.y))-p;
  vec3 b=p-eyePoint(uv0-vec2(0.,pixel.y));
  vec3 n=cross(abs(r.z)<abs(l.z)?r:l,abs(t.z)<abs(b.z)?t:b);
  n/=max(.0000001,length(n));
  float radius=clamp(depth*.058,.18,2.7);
  vec2 reach=radius*.5/(depth*vec2(inverseProjection[0].x,inverseProjection[1].y));
  float angle=6.283*fract(dot(mod(floor(gl_FragCoord.xy),4.),vec2(.25,.5625)));
  vec2 spoke=vec2(cos(angle),sin(angle));
  float shade=0.;
  for(int i=0;i<10;i++){
    spoke=mat2(-.7374,.6755,-.6755,-.7374)*spoke;
    vec3 delta=eyePoint(uv0+reach*spoke*(float(i)+1.)*.097)-p;
    float len=length(delta);
    shade+=max(dot(n,delta)/max(len,.001)-.09,0.)*(1.-smoothstep(radius*.16,radius,len));
  }
  float ao=1.-min(.49,shade*.175)*(1.-smoothstep(46.,90.,depth));
  gl_FragColor=vec4(ao,depth,0.,1.);
}`;
const composite=`
uniform sampler2D image,halo,aoTex;
vec2 ambient(vec2 uv,float depth){
  vec2 data=texture2D(aoTex,uv).rg;
  float w=1.-smoothstep(.01,.055,abs(data.g-depth)/max(depth,.1));
  return vec2(data.r*w,w);
}
uniform vec2 pixel;
varying vec2 uv0;
float luma(vec3 c){return dot(c,vec3(.2126,.7152,.0722));}
void main(){
  vec3 c=texture2D(image,uv0).rgb;
  // Kenar yönünde kısa örnekleme. Yatay ve dikey çizgilerin keskinliğini koru.
  vec2 d=pixel*.5;
  float nw=luma(texture2D(image,uv0-d).rgb);
  float ne=luma(texture2D(image,uv0+vec2(d.x,-d.y)).rgb);
  float sw=luma(texture2D(image,uv0+vec2(-d.x,d.y)).rgb);
  float se=luma(texture2D(image,uv0+d).rgb);
  vec2 tangent=vec2(sw+se-nw-ne,nw+sw-ne-se);
  float contrast=length(tangent);
  vec2 offset=tangent*pixel*.79/max(.001,contrast);
  vec3 joined=.5*(texture2D(image,uv0-offset).rgb+texture2D(image,uv0+offset).rgb);
  float edge=smoothstep(.09,.36,contrast/(.13+luma(c)));
  c=mix(c,joined,.48*edge);
  // Düşük kontrastlı doku ayrıntılarını koru. Parlak kenarlarda
  // negatif halka üretmemek için düzeltmeyi komşu aralığıyla sınırla.
  float mean=(nw+ne+sw+se)*.25;
  float detail=clamp(luma(c)-mean,-.032,.032);
  c*=1.+.24*(1.-edge)*detail/max(.12,luma(c));
  vec2 center=texture2D(aoTex,uv0).rg;
  if(center.g<90.){
    vec2 side=vec2(1.7,-1.7)*pixel;
    vec2 sum=vec2(center.r,1.)+ambient(uv0+side,center.g)+ambient(uv0-side,center.g)
      +ambient(uv0+abs(side),center.g)+ambient(uv0-abs(side),center.g);
    c*=mix(vec3(1.),vec3(sum.x/sum.y),vec3(1.,.94,.82));
  }
  vec3 glow=texture2D(halo,uv0).rgb;
  gl_FragColor=vec4(max(vec3(0.),c)+glow*.215,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export function cinemaPass(renderer,allow){
  const supported=allow && renderer.extensions.has('EXT_color_buffer_float');
  let pipeline;
  function prepare(){
    const target=depthBuffer=>new THREE.WebGLRenderTarget(1,1,{type:THREE.HalfFloatType,depthBuffer});
    const main=target(true),a=target(false),b=target(false);
    main.depthTexture=new THREE.DepthTexture(1,1,THREE.UnsignedIntType);
    const shade=new THREE.WebGLRenderTarget(1,1,{type:THREE.HalfFloatType,format:THREE.RGFormat,depthBuffer:false});
    const inverseProjection={value:null};
    const pixel={value:new THREE.Vector2()},stepSize={value:new THREE.Vector2()};
    const image={value:main.texture};
    const make=(fragmentShader,uniforms,toneMapped=false)=>new THREE.ShaderMaterial({
      uniforms,vertexShader,fragmentShader,toneMapped,depthTest:false,depthWrite:false
    });
    const contact=make(occlusion,{depths:{value:main.depthTexture},pixel,inverseProjection});
    const bright=make(threshold,{image,pixel});
    const horizontal=make(blur,{image:{value:a.texture},stepSize});
    const vertical=make(blur,{image:{value:b.texture},stepSize:{value:new THREE.Vector2()}});
    const finish=make(composite,{image,pixel,halo:{value:a.texture},aoTex:{value:shade.texture}},true);
    const quad=new THREE.Mesh(new THREE.PlaneGeometry(2,2),bright);
    quad.frustumCulled=false;
    const lens=new THREE.OrthographicCamera(-1,1,1,-1,0,1);
    function pass(material,dst){
      renderer.setRenderTarget(dst);
      quad.material=material;
      renderer.render(quad,lens);
    }
    function draw(scene,camera){
      const {width:w,height:h}=renderer.domElement;
      if(main.width!==w || main.height!==h){
        main.setSize(w,h);shade.setSize(Math.ceil(w/2),Math.ceil(h/2));
        a.setSize(Math.ceil(w/4),Math.ceil(h/4));b.setSize(a.width,a.height);
        pixel.value.set(1/w,1/h);
        stepSize.value.set(1.54/a.width,0);
        vertical.uniforms.stepSize.value.set(0,1.54/a.height);
      }
      inverseProjection.value=camera?.projectionMatrixInverse;
      const auto=renderer.info.autoReset;
      if(auto)renderer.info.reset();
      renderer.info.autoReset=false;
      try{
        renderer.setRenderTarget(main);
        renderer.render(scene,camera);
        pass(bright,a);pass(horizontal,b);pass(vertical,a);pass(contact,shade);pass(finish,null);
      }finally{
        renderer.setRenderTarget(null);
        renderer.info.autoReset=auto;
      }
    }
    return {draw,dispose(){
      for(const obj of [main,a,b,shade,contact,bright,horizontal,vertical,finish,quad.geometry])obj.dispose();
    }};
  }
  return {
    get active(){return !!pipeline;},
    release(){pipeline?.dispose();pipeline=null;},
    render(scene,camera,tier){
      if(supported && tier===0){
        pipeline??=prepare();
        pipeline.draw(scene,camera);
      }else{
        if(pipeline){pipeline.dispose();pipeline=null;}
        renderer.render(scene,camera);
      }
    },
  };
}
