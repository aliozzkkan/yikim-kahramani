import * as T from './vendor/three.module.min.js';

// Yatay basınç cephesini kamera yönünden bağımsız çiz. Alt kenar zeminde
// kalır, üst kenar hızla genişleyip yukarı ve geriye kıvrılır.
const vertex=`
attribute vec4 origin;
attribute vec4 flow;
attribute vec4 slope;
varying vec3 wind;
varying vec4 fog;
void main(){
  float t=flow.x;
  float h=uv.y;
  vec2 dir=position.xz;
  float a=6.283185*uv.x;
  float seed=flow.y;
  float ripple=sin(a*7.+seed*14.+t*5.)*.47+sin(a*13.+seed*32.-t*2.)*.33+sin(a*23.-t*8.)*.2;
  float u=1.-pow(1.-t,3.);
  float expansion=.13+.87*u;
  float curl=.064*sin(h*4.+t*2.6)-h*h*(.07+.16*t);
  float extent=origin.w*expansion*(1.+curl+.109*ripple);
  vec2 shift=flow.zw*(.48*t*(2.-t));
  vec2 xz=dir*extent+shift;
  float lift=(.045+.81*t*(1.44-t))*(1.+.44*ripple);
  float y=dot(xz,slope.xy)+h*lift*slope.z-.085;
  vec3 p=origin.xyz+vec3(xz.x,y,xz.y);
  wind=vec3(dir*(1.86+t*.89)+seed*2.+vec2(.38,-.14)*t,h);
  float lining=max(0.,dot(dir,vec2(.8,.6)));
  vec4 eye=viewMatrix*vec4(p,1.);
  fog=vec4(t,seed,lining,slope.w*smoothstep(1.25,6.,-eye.z));
  gl_Position=projectionMatrix*eye;
}`;
const fragment=`
uniform sampler2D turbulence;
varying vec3 wind;
varying vec4 fog;
void main(){
  float t=fog.x,h=wind.z;
  float f=texture2D(turbulence,wind.xy+vec2(h*.31,h*.59-t*.24)).r;
  float detail=texture2D(turbulence,wind.xy*2.91+vec2(h,t)+f*.48).r;
  float billow=.68*f+.32*detail;
  float fringe=smoothstep(.17,.84,detail+.41*(f-.5));
  float field=(1.-smoothstep(.04,.92,h+(billow-.53)*1.1))*smoothstep(.16,.61,billow);
  field*=.45+.55*fringe;
  float alpha=field*fog.w*smoothstep(.01,.14,t)*(1.-smoothstep(.24,1.,t));
  if(alpha<.012)discard;
  vec3 bed=mix(vec3(.122,.103,.085),vec3(.61,.55,.49),clamp(h*.81+billow*.47,0.,1.));
  vec3 lit=bed*(.73+.41*fog.z+.23*detail);
  lit+=vec3(.62,.25,.06)*max(0.,fog.w-.51)*max(0.,1.-t*3.);
  gl_FragColor=vec4(lit,alpha);
  #include <colorspace_fragment>
}`;

export function dustFront(scene,camera,terrain,noise,software){
  const max=software?4:12;
  const cylinder=new T.CylinderGeometry(1,1,1,software?30:58,software?3:5,true);
  const geo=new T.InstancedBufferGeometry().copy(cylinder);
  cylinder.dispose();
  const input=name=>{
    const a=new T.InstancedBufferAttribute(new Float32Array(max*4),4).setUsage(T.DynamicDrawUsage);
    geo.setAttribute(name,a);return a;
  };
  const origin=input('origin'),flow=input('flow'),slope=input('slope');
  const mat=new T.ShaderMaterial({uniforms:{turbulence:{value:noise}},vertexShader:vertex,
    fragmentShader:fragment,transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true});
  const mesh=new T.Mesh(geo,mat);
  mesh.name='Zemin toz cephesi';mesh.frustumCulled=false;
  mesh.visible=false;mesh.renderOrder=3;scene.add(mesh);
  const slots=Array.from({length:max},()=>({age:1}));
  let budget=2,index=0;
  function emit(x,y,z,size,force,vx=0,vz=0,hot=false){
    if(!budget || (camera.position.x-x)**2+(camera.position.z-z)**2>150**2)return;
    const floor=terrain.terrainH(x,z);
    if(Math.abs(y-floor)>Math.min(5,size*.52+1.1)||terrain.waterAt(x,z)>.16)return;
    const r=T.MathUtils.clamp(size*.62+3.7*force,3,22);
    for(const b of slots){
      if(b.age<.24&&(x-b.x)**2+(z-b.z)**2<.21*r*r){
        b.r=Math.max(b.r,r);
        b.height=Math.max(b.height,1.4+force*1.45);
        return;
      }
    }
    const b=slots[index++%max];
    const dx=(terrain.terrainH(x+r,z)-terrain.terrainH(x-r,z))/(2*r);
    const dz=(terrain.terrainH(x,z+r)-terrain.terrainH(x,z-r))/(2*r);
    if(Math.abs(dx)>.19||Math.abs(dz)>.19)return;
    const gain=Math.min(.34,r*.39/Math.max(.1,Math.hypot(vx,vz)));
    budget--;
    Object.assign(b,{x,y:floor,z,r,dx,dz,age:0,vx:vx*gain,vz:vz*gain,seed:Math.random(),
      duration:.83+.42*force,height:1.4+force*1.45,alpha:hot?.72:.46});
  }
  function step(dt,level,soft){
    budget=level>1?1:3;
    let n=0;
    for(const b of slots){
      if(b.age>=1||(b.age+=dt/b.duration)>=1)continue;
      origin.setXYZW(n,b.x,b.y,b.z,b.r);
      flow.setXYZW(n,b.age,b.seed,b.vx,b.vz);
      slope.setXYZW(n,b.dx,b.dz,b.height,b.alpha*(soft?.6:1));
      n++;
    }
    geo.instanceCount=n;mesh.visible=n>0;
    if(n)origin.needsUpdate=flow.needsUpdate=slope.needsUpdate=true;
  }
  function reset(){
    for(const b of slots)b.age=1;
    index=geo.instanceCount=0;
    budget=2;
    mesh.visible=false;
  }
  return {emit,step,mesh,reset};
}
