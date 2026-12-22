// Birbiriyle kesişen enerji ışınları için tek, sabit kapasiteli çizim tamponu.
// En fazla 12 ana iz ve her birinde iki kısa yıldırım dalı bulunabilir.
import * as THREE from 'three';
import { heroById } from './roster.js';

const COUNT = 12, STEPS = 24, FORK = 7, WIDTH = 5;
const MAX_POINTS = COUNT * (STEPS + 1 + 2 * (FORK + 1)) * WIDTH;
const ARC = heroById('volta').color, CABLE = heroById('vega').color;
const SOLAR = heroById('solar').color, MISSILE = heroById('pulse').color;
const profile = [-1, -.2, 0, .2, 1];

export function makeTracers(scene) {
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
    noise:Float32Array.from({length:STEPS+1},()=>Math.random()*2-1),
  }));
  const dir = new THREE.Vector3(), right = new THREE.Vector3(), up = new THREE.Vector3();
  const a = new THREE.Vector3(), b = new THREE.Vector3(), p = new THREE.Vector3();
  let head=0, vertices=0, indices=0, active=false;

  function emit(start,end,kind=0xff4825,attach=null) {
    const ray=slots[head];
    head=(head+1)%COUNT;
    ray.start.copy(start);
    ray.end.copy(end);
    ray.kind=kind;
    ray.tint.setHex(kind);
    ray.attach=attach;
    ray.life=ray.max=kind===CABLE ? .4:kind===ARC ? .25:kind===SOLAR ? .28:kind===MISSILE ? .22:.16;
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
      const pulse=kind===MISSILE;
      const electric=kind===ARC;
      if(pulse) s*=Math.min(1,phase*1.6);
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
        p.y+=envelope*Math.min(6,length*.14);
      }
      const w=width*(fork?1-s:pulse ? .18+s*.82:.88+.12*noise[i]);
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
    vertices=indices=0;
    for(const ray of slots){
      if(ray.life<=0) continue;
      const {start,end,kind}=ray;
      const phase=1-ray.life/ray.max;
      if(ray.attach) ray.attach(start);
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
      ray.life-=dt;
    }
    mesh.visible=active=indices>0;
    if(!active) return;
    geo.setDrawRange(0,indices);
    for(const attr of [pos,colors,idx]) {
      attr.clearUpdateRanges();
      attr.addUpdateRange(0,attr===idx?indices:vertices*3);
      attr.needsUpdate=true;
    }
  }
  return {emit,update};
}
