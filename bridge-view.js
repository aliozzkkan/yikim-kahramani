import * as THREE from './vendor/three.module.min.js';
import {mergeGeometries} from './vendor/BufferGeometryUtils.js';
import {bridgeApproaches} from './terrain.js?v=6';

// Boya tabliyeye bağlı, tüm şeritler tek asfalt parçasında. Parça
// çökerken de UV ve çizgiler tabliyenin yerel koordinatlarında kalır.
export function detailBridge({deco,col}) {
  const hook=(m,key,fn)=>{
    const prev=m.onBeforeCompile,id=m.customProgramCacheKey();
    m.onBeforeCompile=(sh,r)=>{prev.call(m,sh,r);fn(sh);};
    m.customProgramCacheKey=()=>id+key;
  };
  hook(deco,'|lanes',sh=>{
    const vary='varying vec3 road;\n';
    sh.vertexShader=vary+sh.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
      float width=length(instanceMatrix[2].xyz);
      road=vec3(position.x,position.z*width,width>29.5 && width<30.5 && length(instanceMatrix[1].xyz)<.14 ? position.y : -1.);`);
    sh.fragmentShader=vary+sh.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
      if(road.z>.48){
        float o=abs(road.y);
        float aa=clamp(fwidth(road.y)*.55,.01,.8);
        float lane=min(abs(o-5.),abs(o-9.));
        float dash=max(lane,abs(road.x)*1.1-.14);
        float dist=min(min(abs(o-1.),abs(o-13.)),dash);
        float line=(1.-smoothstep(.0,.09+aa,dist))*(.15/(.15+aa));
        float tire=abs(mod(o+1.,4.)-2.);
        diffuseColor.rgb*=.82+.26*smoothstep(.0,.48,abs(tire-.87));
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.83,.78,.68),line);
      }`);
  });
  // Uzak askılar tek pikselden daha ince olduğunda tamamen kaybolmasın.
  hook(col,'|cables',sh=>{
    sh.vertexShader=sh.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
      float aspect=length(instanceMatrix[1].xyz)/max(.01,length(instanceMatrix[0].xyz));
      if(aspect>1.9){
        float dist=distance(cameraPosition,instanceMatrix[3].xyz);
        float width=max(.08,length(instanceMatrix[0].xyz)*.55);
        transformed.xz*=max(1.,min(2.9,dist*.00205)/width);
      }`);
  });
}


// Trafik ancak uzaktan görünür. Güzergâhı fizik motoruyla ortak olan
// eğimli yoldan bir defa örnekle. Her araç için ayrı nesne / gölge yok.
export function bridgeTraffic(scene,city,bridge){
  const [a,b]=bridgeApproaches(city);
  const path=[...a.reverse(),...b].map(([x,y,z])=>new THREE.Vector3(x,y,z));
  const track=new THREE.CurvePath();
  for(let i=1;i<path.length;i++)track.add(new THREE.LineCurve3(path[i-1],path[i]));
  const len=track.getLength(),steps=Math.ceil(len/5);
  const pts=Array.from({length:steps+1},(_,i)=>track.getPoint(i/steps));
  const tangents=pts.map((p,i)=>pts[Math.min(steps,i+1)].clone().sub(pts[Math.max(i-1,0)]).normalize());
  const parts=[];
  for(const [w,h,d,x,y,color] of [
    [4.65,.34,1.87,0,.3,0x35383b],[4.71,.63,1.89,0,.79,0xffffff],
    [2.73,.55,1.66,-.17,1.34,0x384552],[2.31,.12,1.61,-.19,1.68,0xf7f7f7],
    [.12,.17,1.69,2.36,.8,0xffebbd],[.12,.16,1.68,-2.36,.86,0xff3621]
  ]){
    const geo=new THREE.BoxGeometry(w,h,d).translate(x,y,0);
    const c=new THREE.Color(color),rgb=new Float32Array(72);
    for(let i=0;i<24;i++)c.toArray(rgb,i*3);
    geo.setAttribute('color',new THREE.BufferAttribute(rgb,3));parts.push(geo);
  }
  const palette=[0x617485,0xf3f1d9,0xa7a59c,0x2e384a,0xe39922,0xd0d8dc,0xb3402a].map(x=>new THREE.Color(x));
  const cars=[];
  for(const sign of [-1,1])for(let lane=0;lane<3;lane++){
    const n=41+lane*9;
    for(let i=0;i<n;i++)cars.push({
      sign,lane:sign*(3+lane*4),speed:sign*(22-3*lane),
      s:len*(i+.5+.38*Math.sin(i*82.09+lane*sign*3.15))/n,
      color:palette[(i+lane*3+(sign+1))%palette.length],van:(i+lane*3)%8===0
    });
  }
  const mesh=new THREE.InstancedMesh(mergeGeometries(parts),new THREE.MeshLambertMaterial({vertexColors:true}),cars.length);
  mesh.name='Boğaz trafiği';mesh.count=0;mesh.frustumCulled=false;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.instanceColor=new THREE.InstancedBufferAttribute(new Float32Array(cars.length*3),3).setUsage(THREE.DynamicDrawUsage);
  scene.add(mesh);
  const d=new THREE.Vector3(),p=new THREE.Vector3(),up=new THREE.Vector3(0,1,0);
  const y=new THREE.Vector3(),z=new THREE.Vector3(),m=new THREE.Matrix4();
  let seconds=0;
  return (camera,dt,level)=>{
    // Köprü vurulduğunda yollar boşaltılır. Kopan tabliyede araç kalmaz.
    mesh.visible=level<2 && !bridge.touched;
    if(!mesh.visible)return;
    seconds+=dt;
    let n=0;
    for(const car of cars){
      const s=(car.s+car.speed*seconds%len+len)%len,u=steps*s/len,i=Math.floor(u),t=u-i;
      p.lerpVectors(pts[i],pts[i+1],t);
      const ds=p.distanceToSquared(camera.position);
      if(ds<50**2||ds>1420**2)continue;
      const k=Math.min(1,(Math.sqrt(ds)-50)/41,(1420-Math.sqrt(ds))/200,s/30,(len-s)/30);
      d.lerpVectors(tangents[i],tangents[i+1],t).normalize();
      z.crossVectors(d,up).normalize();
      p.addScaledVector(z,car.lane);
      y.crossVectors(z,d);
      if(car.van){d.multiplyScalar(1.54);y.multiplyScalar(1.53);}
      m.makeBasis(d.multiplyScalar(car.sign*k),y.multiplyScalar(k),z.multiplyScalar(car.sign*k)).setPosition(p);
      mesh.setMatrixAt(n,m);mesh.setColorAt(n,car.color);n++;
    }
    mesh.count=n;
    mesh.instanceMatrix.needsUpdate=mesh.instanceColor.needsUpdate=true;
  };
}
