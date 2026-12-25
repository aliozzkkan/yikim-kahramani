import * as THREE from './vendor/three.module.min.js';

const smooth=THREE.MathUtils.smoothstep;
const mix=THREE.MathUtils.lerp;
// Gün batımından başlayıp altı dakika sonra aynı ışığa yumuşakça dön.
export function conditions(seconds,mode,weather) {
  const phase=seconds*Math.PI/180;
  const height=mode==='cycle'? .42*Math.cos(phase+1.21) : mode==='night'?-.35:mode==='day' ? .407:.156;
  const night=1-smooth(height,-.17,.08);
  const dusk=1-smooth(height,.13,.36);
  const rain=weather==='clear'?0:weather==='rain' ? .64:weather==='storm'?1:
    smooth(.57*Math.sin(seconds*.041-1.38)+.43*Math.sin(seconds*.068-.85),-.15,.72);
  const wet=weather==='auto'?Math.max(rain,.75*smooth(.57*Math.sin((seconds-14)*.041-1.38)+.43*Math.sin((seconds-14)*.068-.85),-.15,.72)):rain;
  return {dusk,night,rain,wet,height,phase};
}
function rainField(scene){
  // Her damla için tek çizgi. Dünya uzayında kayan hücre kamerayı izler.
  const count=5200, positions=new Float32Array(count*6), seeds=new Float32Array(count*2);
  for(let i=0;i<count;i++){
    const x=Math.random(),y=Math.random(),z=Math.random();
    positions.set([x,y,z,x,y,z],i*6);seeds[2*i+1]=1;
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.BufferAttribute(positions,3));
  geo.setAttribute('endOfDrop',new THREE.BufferAttribute(seeds,1));
  const uniforms={clock:{value:0},strength:{value:0}};
  const material=new THREE.ShaderMaterial({
    uniforms,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,
    vertexShader:`attribute float endOfDrop;uniform float clock,strength;varying float fade;
      void main(){
        vec3 v=vec3(3.2+strength*3.,-24.-position.x*13.,1.7);
        vec3 box=vec3(48.,35.,48.);
        vec3 r=mod(position*box+clock*v-cameraPosition,box)-box*.5;
        float dist=length(r);
        fade=smoothstep(1.,4.,dist)*(1.-smoothstep(13.,23.,dist))*(.04+.28*endOfDrop)*strength;
        gl_Position=projectionMatrix*viewMatrix*vec4(r+cameraPosition+v*.019*endOfDrop,1.);
      }`,
    fragmentShader:`varying float fade;void main(){gl_FragColor=vec4(.66,.8,1.,fade);}`
  });
  const mesh=new THREE.LineSegments(geo,material);
  mesh.frustumCulled=false; mesh.visible=false;
  scene.add(mesh);
  return (time,intensity,tier)=>{
    mesh.visible=intensity>.05;
    if(!mesh.visible)return;
    uniforms.clock.value=time;
    uniforms.strength.value=intensity;
    geo.setDrawRange(0,2*Math.round([5200,3600,2300,1400][tier]*intensity));
  };
}
function lightning(scene){
  const pos=[];
  let seed=6347;
  const rand=()=>((seed=seed*16807%2147483647)/2147483647-.5);
  function strand(x,y,z,steps,slope,stride,branch){
    for(let i=0;i<steps;i++){
      const nx=x+stride*(slope+rand()*1.58),ny=y-stride,nz=z+stride*rand();
      pos.push(x,y,z,nx,ny,nz);
      if(branch && i%6===3)strand(nx,ny,nz,6+Math.floor(i*.4),rand()*2.5,stride*.55,false);
      x=nx;y=ny;z=nz;
    }
  }
  strand(0,240,0,36,-.13,7,true);
  const shape=new THREE.BufferGeometry();
  shape.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  const fork=new THREE.LineSegments(shape,new THREE.LineBasicMaterial({
    transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,color:0xe1faff,fog:false
  }));
  fork.visible=false;scene.add(fork);
  return fork;
}
export function skyCycle(scene,camera,hemi,sun,direction,azimuth,city,settings,software,dayFog,startTime=0) {
  let time=0, next=6, age=10, thunder=0, audioAt=0,weatherVolume=-1;
  const rain=rainField(scene),fork=lightning(scene);
  const color=hex=>new THREE.Color(hex);
  const blue=color(0xb9d7ff),peach=color(0xc6c2fb),moon=color(0x7eabff),sunset=color(0xffa25c),white=color(0xffdfb7);
  const ground=color(0xc09165),midnight=color(0x503d65),mist=color(0xc5928c),deep=color(0x1b315e),shower=color(0x70859e);
  const fog=color(0),boltDir=new THREE.Vector3(),reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  const home=THREE.MathUtils.degToRad(azimuth);
  return (dt,tier,under,playing,sfx)=>{
    if(playing)time+=dt;
    const c=conditions(time+startTime,settings.light,settings.weather);
    const {night,dusk,rain:amount,height,phase}=c;
    age+=dt;
    if(playing && time>=next && amount>.83){
      next=time+10+Math.random()*12; age=0;thunder=time+.92;
      camera.getWorldDirection(boltDir); boltDir.y=0;
      fork.position.copy(camera.position).addScaledVector(boltDir.normalize(),265);
      fork.position.x+=80*Math.cos(time); fork.position.z+=76*Math.sin(time);fork.position.y=0;
    }
    if(thunder && time>=thunder) {
      if(settings.ambience>0)sfx.rumble(null,settings.ambience*.017);
      thunder=0;
    }
    const flash=reduced||!settings.shake?0:Math.exp(-age*4.5)*smooth(age,0,.065);
    fork.visible=flash>.02 && !under;
    fork.material.opacity=Math.min(1,flash*2.2);
    rain(time,under?0:amount,tier);
    if(time>=audioAt || weatherVolume!==settings.ambience) {
      audioAt=time+.12;weatherVolume=settings.ambience;
      sfx.rain(under?0:amount);
    }
    const angle=home+(settings.light==='cycle' ? .46*Math.sin(phase):0);
    direction.setFromSphericalCoords(1,Math.acos(Math.max(.115,Math.abs(height)*.74+height*.26)),angle);
    sun.position.copy(sun.target.position).addScaledVector(direction,350);
    sun.color.copy(white).lerp(sunset,dusk).lerp(moon,night).lerp(blue,amount*.6);
    sun.intensity=mix(mix(3.95,3.17,dusk),1.29,night)*(1-.66*amount)+flash*1.4;
    hemi.color.copy(blue).lerp(peach,dusk*.5).lerp(moon,night);
    hemi.groundColor.copy(ground).lerp(midnight,night);
    hemi.intensity=mix(1.54,.85,dusk)+flash*.97+.12*amount;
    scene.environmentIntensity=software?0:mix(.156,.049,night)*(.95-.25*amount);
    fog.copy(dayFog).lerp(mist,dusk).lerp(deep,night).lerp(shower,amount*(.68-.46*night));
    fog.addScalar(flash*.13);
    if(!under)scene.fog.color.copy(fog);
    city.setSky(c,direction,fog,flash,time);
    return c;
  };
}
