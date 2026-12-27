import * as THREE from './vendor/three.module.min.js';
import {blasts,detonation} from './detonation.js?v=163';

// Tekrarlanan çok ölçekli gürültüyü bir kere örnekle. Her duman kümesi için
// yalnızca iki doku okuması gerekir, kare döngüsünde tuval üretimi yok.
function turbulence() {
  const size=128, field=new Float32Array(size*size);
  for(let n=4,weight=135;n<=128;n*=2,weight*=.52){
    const noise=Float32Array.from({length:n*n},Math.random);
    const at=(x,y)=>noise[(y%n)*n+x%n];
    for(let j=0;j<size;j++)for(let i=0;i<size;i++){
      const tx=i*n/size,ty=j*n/size,x=Math.floor(tx),y=Math.floor(ty);
      const u=tx-x,v=ty-y;
      field[j*size+i]+=weight*((1-v)*((1-u)*at(x,y)+u*at(x+1,y))+v*((1-u)*at(x,y+1)+u*at(x+1,y+1)));
    }
  }
  const tex=new THREE.DataTexture(Uint8Array.from(field,v=>Math.min(v,255)),size,size,THREE.RedFormat);
  tex.magFilter=THREE.LinearFilter; tex.minFilter=THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps=true;tex.wrapS=tex.wrapT=THREE.RepeatWrapping;tex.needsUpdate=true;
  return tex;
}

const vertex = `
attribute vec4 centerSize;
attribute vec4 life;
varying vec2 st;
varying vec4 state;
varying float aboveGround;
void main(){
  state=life;
  aboveGround=(centerSize.y+dot(viewMatrix[1].xy,position.xy)*centerSize.w)/clamp(centerSize.w*.13,.38,1.6);
  vec4 c=modelViewMatrix*vec4(centerSize.xyz,1.);
  vec2 v=position.xy;
  st=position.xy;
  // Havada dalga cephesi, zeminde yanık izi, kameraya bakan bulutlar
  if(life.y>2.5){
    c+=modelViewMatrix*vec4(v.x*centerSize.w,0.,v.y*centerSize.w,0.);
  }else{
    float a=life.z*6.28+life.x*1.4;
    st=mat2(cos(a),-sin(a),sin(a),cos(a))*v;
    c.xy+=v*centerSize.w;
    state.w*=smoothstep(.08,.48,-c.z/centerSize.w);
  }
  gl_Position=projectionMatrix*c;
}`;
const fragment=`
uniform sampler2D cloud;
varying vec2 st;
varying vec4 state;
varying float aboveGround;
void main(){
  float r=length(st);
  if(r>1.)discard;
  float t=state.x;
  float seed=state.z;
  // İlk parlamanın geniş yüzeyi gürültü örneklemez. Dalganın iç
  // kısmını ve saydam uçları da renk dönüşümünden önce at.
  if(state.w<.013 || (state.y>3.5 && r<.60)) discard;
  if(state.y>1.5 && state.y<2.5){
    gl_FragColor=vec4(1.8,1.13,.52,state.w*(1.-r)*(1.-r));
    #include <colorspace_fragment>
    return;
  }
  float noise=texture2D(cloud,st*.56+vec2(seed,t*.17)).r;
  float f=texture2D(cloud,st*1.33+vec2(t*.24,seed)+noise*.13).r;
  float n=(noise*.74+f*.26)-.5;
  float density=1.-smoothstep(.16,.95,r+n*.86);
  float a=state.w*density*(1.-smoothstep(.84,1.,r));
  vec3 c;
  if(state.y<.5){
    float shade=texture2D(cloud,st*.56+vec2(seed+.042,t*.17+.063)).r;
    // Zeminin bulut düzlemini kestiği yerde sert çizgi bırakma.
    a*=smoothstep(0.,1.,aboveGround+.26*n);
    float scatter=clamp(.41+n*1.51+(noise-shade)*1.22,0.,1.);
    c=mix(vec3(.097,.083,.078),vec3(.84,.793,.69),scatter);
  }else if(state.y<1.5){
    // Isı kayboldukça akkor çekirdek önce kızarır, sonra is bulutuna dönüşür.
    float heat=clamp(1.24-t*2.9-r*.6+n*1.42,0.,1.);
    c=vec3(.039,.033,.032)+vec3(.34,.31,.29)*max(0.,n+.22);
    c=mix(c,vec3(1.,.057,.003),smoothstep(.02,.39,heat));
    c=mix(c,vec3(1.3,.50,.028),smoothstep(.33,.67,heat));
    c=mix(c,vec3(1.65,1.34,.69),smoothstep(.65,.94,heat));
    a*=min(1.,density+heat);
  }else if(state.y<3.5){
    c=vec3(.013,.009,.006);
    a*=clamp(.66+n*2.+.12*sin(r*32.),.2,1.);
  }else{
    c=vec3(1.,.87,.70);
    a=state.w*(1.-smoothstep(.002,.16,abs(r-.84+n*.14)))*(.47+n);
  }
  gl_FragColor=vec4(c,a);
  #include <colorspace_fragment>
}`;
const rnd=s=>(Math.random()*2-1)*s;
const clamp=THREE.MathUtils.clamp;
export function impactFX(scene, camera, terrain, software) {
  const capacity=software?60:180;
  const geo = new THREE.InstancedBufferGeometry().copy(new THREE.PlaneGeometry(2,2));
  const data=()=>new THREE.InstancedBufferAttribute(new Float32Array(capacity*4),4).setUsage(THREE.DynamicDrawUsage);
  const center=data(),life=data();
  geo.setAttribute('centerSize',center);geo.setAttribute('life',life);
  const cloud=new THREE.Mesh(geo,new THREE.ShaderMaterial({
    uniforms:{cloud:{value:turbulence()}},vertexShader:vertex,fragmentShader:fragment,
    depthWrite:false,transparent:true,side:THREE.DoubleSide,forceSinglePass:true,
  }));
  cloud.renderOrder=4;cloud.frustumCulled=false;geo.instanceCount=0;
  const fire=detonation(scene,camera,cloud.material.uniforms.cloud.value,software);
  const flash=new THREE.PointLight(0xff8b32,0,28,1.65);
  scene.add(cloud,flash);
  let cursor=0, budget=capacity, tier=1;
  const slots=Array.from({length:capacity},()=>({pos:new THREE.Vector3(),v:new THREE.Vector3(),remain:0}));
  const visible=[];
  function puff(type,x,y,z,vx,vy,vz,size,duration,opacity=1){
    if(budget<=0)return;
    budget--;
    const p=slots[cursor];cursor=(cursor+1)%capacity;
    p.pos.set(x,y,z);p.v.set(vx,vy,vz);
    p.kind=type;p.size=size;p.seed=Math.random();p.alpha=opacity;
    p.duration=p.remain=duration;
  }
  function dust(x,y,z,size){
    const scale=clamp(size,1.6,35);
    for(let i=0;i<(tier>1?2:4);i++){
      const a=Math.random()*Math.PI*2,dx=Math.cos(a),dz=Math.sin(a);
      puff(0,x+dx*scale*.22,Math.max(y,terrain.terrainH(x,z))+scale*.12,z+dz*scale*.22,
        dx*scale*.54,1+Math.random()*1.9,dz*scale*.54,scale*(1.15+rnd(.35)),2.25+Math.random()*2,.58);
    }
  }
  function blast(p,scale=1,kind='boom') {
    const {x,y,z}=p;
    if(camera.position.distanceToSquared(p)>700**2)return;
    const s=clamp(scale,.6,3);
    const spec=blasts[kind]||blasts.boom;
    fire.emit(p,s,kind,tier);
    // En yakın parlamayı seç, arka plandaki bir patlama ışığı çalmasın.
    if(s/(1+camera.position.distanceToSquared(p))>=flash.intensity/(460*(1+camera.position.distanceToSquared(flash.position)))){
      flash.color.setHex(spec.hue);flash.position.set(x,y+1.2,z);flash.intensity=460*s;
    }
    puff(2,x,y,z,0,0,0,10*s,.24,.76);
    if(!spec.heat){
      dust(x,y,z,4.6*s);
      for(let j=0;j<8;j++){
        const a=j*.7854;
        puff(0,x+Math.cos(a)*s,y+.28,z+Math.sin(a)*s,Math.cos(a)*16*s,3,Math.sin(a)*16*s,3.1*s,1.6,.47);
      }
      return;
    }
    if(y<4*s&&terrain.waterAt(x,z)<.15&&Math.abs(terrain.terrainH(x,z))<.1)
      puff(3,x,.088,z,0,0,0,5*s,28,.92);
    const count=tier===3?(camera.position.distanceToSquared(p)>65**2?1:2):tier===2?3:6;
    for(let i=0;i<count;i++){
      const a=i*2.4,r=s*(2+Math.random()*5);
      puff(spec.heat===1?1:0,x+rnd(.92*s),y+rnd(.54*s),z+rnd(.92*s),
        r*Math.cos(a),s*(3+Math.random()*7),r*Math.sin(a),s*(3.2+Math.random()*3),1.25+Math.random()*2.25,.98);
    }
    if(kind==='marine')for(let j=0;j<8;j++){
      const a=j*Math.PI*.25;
      puff(0,x,y,z,Math.cos(a)*14,12+Math.random()*19,Math.sin(a)*14,3*s,2.65,.74);
    }
    // Havadaki patlama yerde enkaz tozu üretmesin.
    const floor=terrain.terrainH(x,z);
    if(y-floor<6*s&&kind!=='marine'){
      dust(x,y,z,4*s);
      // Yakın zemin patlaması tozu önce dışarı süpürür. İs daha sonra yükselir.
      if(spec.heat===1&&y-floor<2.5*s&&terrain.waterAt(x,z)<.15){
        const n=[12,9,6,4][tier],yaw=rnd(Math.PI);
        for(let j=0;j<n;j++){
          const a=yaw+2*Math.PI*j/n,dx=Math.cos(a),dz=Math.sin(a),speed=(14+rnd(4))*s;
          puff(0,x+dx*s,floor+.32,z+dz*s,dx*speed,1+Math.random(),dz*speed,
            (2.42+rnd(.52))*s,1.08+Math.random()*.86,.48);
        }
      }
    }
  }
  function step(dt,level){
    fire.update(dt,level);
    visible.length=0;tier=level;budget=[44,36,24,16][tier];flash.intensity*=Math.exp(-9*dt);
    const drag=Math.exp(-2.1*dt);
    for(const p of slots){
      if(p.remain<=0 || (p.remain-=dt)<=0)continue;
      p.pos.addScaledVector(p.v,dt);
      if(p.kind<2){
        p.v.x=p.v.x*drag+.055*dt;p.v.z*=drag;
        p.v.y=Math.max(.8,p.v.y*Math.exp(-.78*dt));
      }
      p.dist=p.pos.distanceToSquared(camera.position);
      if(p.dist<850*850)visible.push(p);
    }
    visible.sort((a,b)=>b.dist-a.dist);
    let i=0;
    for(const p of visible) {
      const t=1-p.remain/p.duration;
      const sc=p.kind===3?1:p.kind===4?.14+1.13*t*(2-t):p.kind===2?1:.22+.78*(1-Math.pow(1-t,4));
      const alpha=p.kind===3?Math.min(1,p.remain*.25):p.kind===0?Math.min(1,t*12)*(1-t):(1-t*t);
      if(p.alpha*alpha<.014 || (p.kind<2 && p.dist<(p.size*sc*.21)**2))continue;
      center.setXYZW(i,p.pos.x,p.pos.y,p.pos.z,p.size*sc);
      life.setXYZW(i++,t,p.kind,p.seed,p.alpha*alpha);
    }
    geo.instanceCount=i;
    cloud.visible=i>0;
    if(i)for(const a of [center,life]){
      a.clearUpdateRanges();a.addUpdateRange(0,i*4);a.needsUpdate=true;
    }
  }
  function wave(x,y,z,r){
    puff(4,x,y+.16,z,0,0,0,r,Math.max(.34,r/115),.96);
  }
  return {slots,dust,blast,step,wave};
}

// Darbeden kopan sıcak parçalar. Başlangıç hızı, sürüklenme ve düşüşü tek
// çizimde çöz. Her şeridin kuyruğu aynı yörüngenin daha erken bir örneği.
export function sparkTrails(scene,camera,software) {
  const capacity=software?96:360;
  const geo=new THREE.InstancedBufferGeometry().copy(new THREE.PlaneGeometry(2,2));
  const attribute=()=>new THREE.InstancedBufferAttribute(new Float32Array(capacity*4),4).setUsage(THREE.DynamicDrawUsage);
  const start=attribute(), velocity=attribute(), tint=attribute();
  geo.setAttribute('originTime',start);
  geo.setAttribute('speedLife',velocity);
  geo.setAttribute('glow',tint);
  const clock={value:0};
  const mesh=new THREE.Mesh(geo,new THREE.ShaderMaterial({
    uniforms:{clock},transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,
    side:THREE.DoubleSide,forceSinglePass:true,
    vertexShader:`
      uniform float clock;
      attribute vec4 originTime,speedLife,glow;
      varying vec4 radiance;
      vec3 path(float t){
        return originTime.xyz+speedLife.xyz*(1.-exp(-1.7*t))/1.7-vec3(0.,8.4*t*t,0.);
      }
      void main(){
        float age=clock-originTime.w;
        if(age>speedLife.w||speedLife.w<=0.){gl_Position=vec4(2.,2.,2.,1.);return;}
        vec3 head=(modelViewMatrix*vec4(path(age),1.)).xyz;
        vec3 tail=(modelViewMatrix*vec4(path(max(0.,age-.052)),1.)).xyz;
        vec2 axis=head.xy-tail.xy;
        vec2 width=vec2(-axis.y,axis.x)/max(length(axis),.0001);
        vec3 p=mix(tail,head,uv.y);
        p.xy+=position.x*width*glow.w*clamp(-p.z*.08,1.,3.);
        float life=1.-age/speedLife.w;
        radiance=vec4(glow.rgb,uv.y*life*life*smoothstep(.4,2.,-head.z));
        gl_Position=projectionMatrix*vec4(p,1.);
      }`,
    fragmentShader:`
      varying vec4 radiance;
      void main(){
        gl_FragColor=radiance;
        #include <colorspace_fragment>
      }`,
  }));
  mesh.name='Kıvılcımlar';
  mesh.visible=false;mesh.frustumCulled=false;mesh.renderOrder=5;
  scene.add(mesh);
  let next=0,until=0,budget=capacity,dirty=false;
  const color=new THREE.Color();
  function burst(at,power,hex=0xff9030){
    if(camera.position.distanceToSquared(at)>180**2)return;
    const count=Math.min(budget,Math.ceil(power*(software?10:24)));
    if(!count)return;
    budget-=count;
    color.setHex(hex);
    for(let i=0;i<count;i++){
      const index=next++%capacity;
      const angle=Math.random()*Math.PI*2,speed=(7+Math.random()*17)*Math.sqrt(power);
      const life=.25+Math.random()*.55;
      start.setXYZW(index,at.x,at.y,at.z,clock.value);
      velocity.setXYZW(index,speed*Math.sin(angle),speed*(Math.random()-.19),speed*Math.cos(angle),life);
      tint.setXYZW(index,color.r+.3,color.g+.12,color.b+.04,.012+Math.random()*.019);
      until=Math.max(until,clock.value+life);
    }
    dirty=true;
  }
  function step(dt,level){
    budget=[120,84,56,32][level];
    clock.value+=Math.min(dt,.07);
    mesh.visible=clock.value<until;
    if(dirty){
      start.needsUpdate=velocity.needsUpdate=tint.needsUpdate=true;
      geo.instanceCount=Math.min(next,capacity);
      dirty=false;
    }
  }
  return {burst,step};
}
