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
const composite=`
uniform sampler2D image,halo;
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
  c=mix(c,joined,.48*smoothstep(.09,.36,contrast/(.13+luma(c))));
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
    const pixel={value:new THREE.Vector2()},stepSize={value:new THREE.Vector2()};
    const image={value:main.texture};
    const make=(fragmentShader,uniforms,toneMapped=false)=>new THREE.ShaderMaterial({
      uniforms,vertexShader,fragmentShader,toneMapped,depthTest:false,depthWrite:false
    });
    const bright=make(threshold,{image,pixel});
    const horizontal=make(blur,{image:{value:a.texture},stepSize});
    const vertical=make(blur,{image:{value:b.texture},stepSize:{value:new THREE.Vector2()}});
    const finish=make(composite,{image,pixel,halo:{value:a.texture}},true);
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
        main.setSize(w,h);
        a.setSize(Math.ceil(w/4),Math.ceil(h/4));b.setSize(a.width,a.height);
        pixel.value.set(1/w,1/h);
        stepSize.value.set(1.54/a.width,0);
        vertical.uniforms.stepSize.value.set(0,1.54/a.height);
      }
      const auto=renderer.info.autoReset;
      if(auto)renderer.info.reset();
      renderer.info.autoReset=false;
      try{
        renderer.setRenderTarget(main);
        renderer.render(scene,camera);
        pass(bright,a);pass(horizontal,b);pass(vertical,a);pass(finish,null);
      }finally{
        renderer.setRenderTarget(null);
        renderer.info.autoReset=auto;
      }
    }
    return {draw,dispose(){
      for(const obj of [main,a,b,bright,horizontal,vertical,finish,quad.geometry])obj.dispose();
    }};
  }
  return {
    get active(){return !!pipeline;},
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
