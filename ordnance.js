// Birbiriyle kesişen enerji ışınları için tek, sabit kapasiteli çizim tamponu.
// En fazla 12 ana iz ve her birinde iki kısa yıldırım dalı bulunabilir.
import * as THREE from './vendor/three.module.min.js';
import { heroById } from './roster.js?v=171';

import {salvo} from './combat.js?v=171';
const COUNT = 12, STEPS = 24, FORK = 7, WIDTH = 5;
const MAX_POINTS = COUNT * (STEPS + 1 + 2 * (FORK + 1)) * WIDTH;
const ARC = heroById('volta').color, CABLE = heroById('vega').color;
const SOLAR = heroById('solar').color, MISSILE = heroById('pulse').color;
const profile = [-1, -.2, 0, .2, 1];

// Tek bir gövde türü, aynı anda en çok iz sayısı kadar roket.
// +Y burun ekseni. İz ve gövde aynı eğriyi örnekler.
function missileBatch(){
  const profile=[[0,-.79],[.058,-.52],[.105,-.29],[.092,-.25],[.092,.23],[.086,.33],[0,.62]];
  const geo=new THREE.LatheGeometry(profile.map(([x,y])=>new THREE.Vector2(x,y)),8);
  const col=[],rgb=new THREE.Color();
  for(let i=0;i<geo.attributes.position.count;i++){
    const y=geo.attributes.position.getY(i);
    rgb.setHex(y<-.31?0x57ffcc:y<-.26?0x1e3546:y>.28?0xc7e3dc:0x708793);
    col.push(rgb.r,rgb.g,rgb.b);
  }
  geo.setAttribute('color',new THREE.Float32BufferAttribute(col,3));
  const m=new THREE.InstancedMesh(geo,new THREE.MeshBasicMaterial({vertexColors:true}),COUNT);
  m.name='Pulse · salvo';m.frustumCulled=false;m.visible=false;m.count=0;
  m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  return m;
}

export function makeTracers(scene,impact) {
  const rockets=missileBatch(),model=new THREE.Object3D(),axis=new THREE.Vector3(0,1,0);
  const tangent=new THREE.Vector3();
  scene.add(rockets);
  const geo = new THREE.BufferGeometry();
  const attribute = (name) => {
    const arr = new THREE.BufferAttribute(new Float32Array(MAX_POINTS * 3),3).setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute(name,arr);
    return arr;
  };
  const pos = attribute('position'), colors = attribute('color');
  const idx = new THREE.BufferAttribute(new Uint16Array(MAX_POINTS*6),1).setUsage(THREE.DynamicDrawUsage);
  geo.setIndex(idx);
  geo.setDrawRange(0,0);
  const mesh = new THREE.Mesh(geo,new THREE.MeshBasicMaterial({
    vertexColors:true, blending:THREE.AdditiveBlending, transparent:true,
    side:THREE.DoubleSide, depthWrite:false, toneMapped:false,
  }));
  mesh.material.forceSinglePass = true;
  mesh.frustumCulled = false;
  mesh.visible = false;
  scene.add(mesh);
  const slots = Array.from({length:COUNT},()=>({
    start:new THREE.Vector3(), end:new THREE.Vector3(), tint:new THREE.Color(), life:0,
    side:new THREE.Vector3(),
    noise:Float32Array.from({length:STEPS+1},()=>Math.random()*2-1),
  }));
  const dir = new THREE.Vector3(), right = new THREE.Vector3(), up = new THREE.Vector3();
  const a = new THREE.Vector3(), b = new THREE.Vector3(), p = new THREE.Vector3();
  let head=0, vertices=0, indices=0, active=false;

  function emit(start,end,kind=0xff4825,attach=null,slot=-1) {
    const ray=slots[head];
    head=(head+1)%COUNT;
    ray.start.copy(start);
    ray.end.copy(end);
    // Aynı renkteki normal atışlar ve kontralar füze üretmez.
    ray.missile=kind===MISSILE && slot>=0;
    ray.kind=kind;
    ray.tint.setHex(kind);
    ray.attach=attach;
    ray.life=ray.max=kind===CABLE ? .4:kind===ARC ? .33:kind===SOLAR ? .35:ray.missile ? salvo.life:.16;
    ray.delay=ray.missile?slot*salvo.step:0;
    ray.hit=false;
    ray.slot=slot;
    if(ray.missile){
      ray.side.subVectors(end,start).cross(axis).normalize();
      ray.side.multiplyScalar((slot-1)*Math.min(start.distanceTo(end)*.13,5));
      ray.side.y=Math.min(6,start.distanceTo(end)*.14)*(slot===1?1.32:.73);
    }
    active=true;
  }

  function strip(ray,start,end,n,width,opacity,phase,fork=false) {
    const {kind,tint,noise}=ray;
    dir.subVectors(end,start);
    const length=dir.length();
    if(length<.01) return;
    dir.divideScalar(length);
    up.crossVectors(dir,right).normalize();
    for(let i=0;i<=n;i++){
      let s=i/n;
      const pulse=ray.missile;
      // Güneş huzmesinin ilk metrelerinde daha sık kesitler kullan.
      // Vizörün önünde dar doğan ışık, halkaların arasından geçerken açılır.
      if(kind===SOLAR)s*=.035+.965*s;
      const electric=kind===ARC;
      if(pulse)s*=Math.min(1,phase/salvo.impact);
      p.lerpVectors(start,end,s);
      const envelope=Math.sin(s*Math.PI);
      if(electric) {
        const shift=Math.floor(phase*4);
        const scale=Math.min(length*.044,1.55)*envelope;
        p.addScaledVector(right,scale*noise[(i+shift)%STEPS]);
        p.addScaledVector(up,.55*scale*noise[(i+shift+7)%STEPS]);
      } else if(kind===CABLE) {
        p.y-=envelope*(1-phase)*Math.min(1.8,length*.05);
      } else if(pulse) {
        p.addScaledVector(ray.side,envelope);
        if(i===n && s<1 && !ray.hit){
          model.position.copy(p);
          tangent.subVectors(end,start).addScaledVector(ray.side,Math.PI*Math.cos(s*Math.PI)).normalize();
          model.quaternion.setFromUnitVectors(axis,tangent);
          model.updateMatrix();rockets.setMatrixAt(rockets.count++,model.matrix);
        }
      }
      const w=width*(kind===SOLAR
        ? (.079+.91*(1-Math.exp(-length*s*.86)))*(.96+.04*Math.cos(length*s*5-phase*16))
        : fork?1-s:pulse ? .18+s*.82:.88+.12*noise[i]);
      const brightness=opacity*(pulse ? .09+Math.pow(i/n,5):1);
      for(let j=0;j<WIDTH;j++) {
        const d=profile[j]*w, f=brightness*(1-Math.abs(profile[j]));
        const hot=j===2?brightness*.62:0;
        pos.setXYZ(vertices,p.x+right.x*d,p.y+right.y*d,p.z+right.z*d);
        colors.setXYZ(vertices,tint.r*f+hot,tint.g*f+hot,tint.b*f+hot);
        if (i && j) {
          const v=vertices;
          idx.array[indices++]=v-WIDTH-1; idx.array[indices++]=v-1; idx.array[indices++]=v;
          idx.array[indices++]=v-WIDTH-1; idx.array[indices++]=v; idx.array[indices++]=v-WIDTH;
        }
        vertices++;
      }
    }
  }

  function update(dt,camera) {
    if(!active) return;
    vertices=indices=rockets.count=0;
    for(const ray of slots){
      if(ray.life<=0) continue;
      const {start,end,kind}=ray;
      let advance=dt;
      if(ray.delay>0){
        const wait=Math.min(ray.delay,dt);
        ray.delay-=wait;advance-=wait;
        if(ray.delay>0)continue;
      }
      const phase=Math.min(1,1-(ray.life-(ray.missile?advance:0))/ray.max);
      if(ray.missile && phase>=salvo.impact && !ray.hit){
        ray.hit=true;
        impact?.(end,ray.slot);
      }
      if(ray.attach){
        ray.attach(start);
        // Geciken füzeyi ateşlendiği anda namludan ayır.
        if(ray.missile)ray.attach=null;
      }
      dir.subVectors(end,start).normalize();
      right.crossVectors(dir,p.subVectors(camera.position,start));
      if(right.lengthSq()<1e-8) right.setFromMatrixColumn(camera.matrixWorld,0);
      right.normalize();
      const intensity=Math.min(1,2.6*(1-phase));
      const width=kind===SOLAR ? .78:kind===CABLE ? .092:kind===ARC ? .24:.31;
      const base=vertices;
      strip(ray,start,end,STEPS,width,intensity,phase);
      if(kind===ARC && vertices>base) {
        const forkLength=Math.min(2.5,start.distanceTo(end)*.17);
        for(let j=0;j<2;j++) {
          a.fromBufferAttribute(pos,base+(4+j*8)*WIDTH+2);
          b.lerpVectors(start,end,.42+j*.31).addScaledVector(right,j?forkLength:-forkLength);
          strip(ray,a,b,FORK,.18,.8*intensity,phase,true);
        }
      }
      ray.life-=advance;
    }
    rockets.visible=rockets.count>0;
    if(rockets.visible)rockets.instanceMatrix.needsUpdate=true;
    mesh.visible=indices>0;
    active=mesh.visible || slots.some(ray=>ray.life>0);
    if(!mesh.visible)return;
    geo.setDrawRange(0,indices);
    for(const attr of [pos,colors,idx]) {
      attr.clearUpdateRanges();
      attr.addUpdateRange(0,attr===idx?indices:vertices*3);
      attr.needsUpdate=true;
    }
  }
  function clear(){
    for(const ray of slots){ray.life=0;ray.attach=null;}
    mesh.visible=rockets.visible=active=false;
    rockets.count=0;
  }
  return {emit,update,clear};
}
