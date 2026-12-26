// glTF iskeletinin bağlama pozu oyundaki milimetre eksenlerinden üretilir.
// Dokuz yüzeyi tek deri tamponuna al, savaşçı başına bir çizim çağrısı kullan.
import * as T from '../vendor/three.module.min.js';
import {GLTFLoader} from '../vendor/GLTFLoader.js';
import {MeshoptDecoder} from '../vendor/meshopt_decoder.module.js';
import {resource} from '../resources.js';

let asset, pending;
export async function loadTitan(bytes){
  if(!pending)pending=(async()=>{
    const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
    const gltf=bytes ? await loader.parseAsync(bytes,'') :
      await loader.loadAsync(String(resource('assets/titan.glb?v=162')));
    const layers=[];
    gltf.scene.traverse(obj=>{if(obj.isSkinnedMesh)layers.push(obj);});
    if(!layers.length)throw Error('Titan iskeleti bulunamadı');
    const clips={};
    for(const action of gltf.animations){
      const tracks=[];
      for(const track of action.tracks){
        const [bone,prop]=track.name.split('.');
        if(prop==='quaternion')tracks.push({bone,sample:track.createInterpolant()});
      }
      clips[action.name]={tracks,duration:action.duration};
    }
    for(const label of ['Hammer','Stride','Fault','Leap','Brace','Cast','Ram','Breath'])
      if(!clips[label]?.tracks.length)throw Error('Eksik hareket '+label);
    asset={layers,clips};
    return true;
  })().catch(err=>{
    pending=null;
    if(bytes)throw err;
    console.warn('Titan yerleşik modele geçti',err);
    return false;
  });
  return pending;
}

export function titanSkin(bones){
  if(!asset)return null;
  const ids=new Map(bones.map(({name},i)=>[name,i]));
  const geo=new T.BufferGeometry(),indices=[];
  const count=asset.layers.reduce((n,o)=>n+o.geometry.attributes.position.count,0);
  for(const key of ['position','normal','color','finish','skinWeight','skinIndex']){
    const width=key.startsWith('skin')?4:3;
    const ArrayType=key==='skinIndex'?Uint16Array:Float32Array;
    geo.setAttribute(key,new T.BufferAttribute(new ArrayType(count*width),width));
  }
  let offset=0;
  const dst=geo.attributes;
  for(const obj of asset.layers){
    const {material:m,geometry:g,skeleton}=obj;
    const source=g.attributes,c=m.color;
    const lookup=skeleton.bones.map(b=>{
      const name=b.name.replaceAll('_',':');
      // Hafif iskelette parmağın uçları ilk ekleme bağlıdır.
      const id=ids.get(name)??ids.get(name.replace(/:[12]$/,':0').replace(/^biceps/,'arm'));
      if(id==null)throw Error('Bilinmeyen eklem '+name);
      return id;
    });
    const rock=['Basalt','Coal','Slate'].includes(m.name);
    for(let i=0;i<source.position.count;i++){
      const k=i+offset;
      dst.position.copyAt(k,source.position,i);
      dst.normal.copyAt(k,source.normal,i);
      dst.color.setXYZ(k,c.r,c.g,c.b);
      dst.finish.setXYZ(k,m.roughness,m.metalness,rock?-2:m.emissive.isColor&&m.emissive.r?m.emissiveIntensity:0);
      let mass=0;
      for(let j=0;j<4;j++){
        dst.skinIndex.array[4*k+j]=lookup[source.skinIndex.getComponent(i,j)];
        mass+=source.skinWeight.getComponent(i,j);
      }
      for(let j=0;j<4;j++)dst.skinWeight.array[4*k+j]=source.skinWeight.getComponent(i,j)/mass;
    }
    for(const index of g.index.array)indices.push(index+offset);
    offset+=source.position.count;
  }
  geo.setIndex(indices);
  geo.computeBoundingSphere();
  geo.name='Titan · Ocak';
  return geo;
}

// Her karede yalnız etkin çekimi örnekle. Yerde ayak kilidi, havada
// gövde yönü ve darbelerin ikincil salınımı oyun tarafından çözülür.
const q=new T.Quaternion();
const saturate=x=>Math.min(1,Math.max(0,x));
export function sampleTitan(h,state,t,phase,limp,kick,dt){
  if(!asset||!h.mesh.geometry.name)return;
  const m=h.motion, pose=h.titanPose??={joints:{},weight:0,clock:0};
  const vy=state.vel?.[1]||0;
  const speed=Math.hypot(state.vel?.[0]||0,state.vel?.[2]||0);
  let name='Breath',u=t/asset.clips.Breath.duration%1,w=.85,mirror=false;
  if(state.held||state.caught||state.grip||state.parry||state.pound||state.slamCd>.81||kick||limp>.55){
    pose.weight=0;pose.name='';return;
  }
  if(state.powerT>0){
    name='Fault';u=1-state.powerT/.55;
  }else if(state.burst){
    name='Ram';u=1-state.burst/.34;
  }else if(phase<1){
    name='Hammer';u=phase;mirror=m.hand<0;
  }else if(state.shotT>0){
    name='Cast';u=1-state.shotT/.3;
  }else if(!state.ground&&!state.planted&&state.jumps!==undefined){
    name='Leap';u=.47-vy/96;
  }else if(state.land>0){
    name='Brace';u=1-state.land/.32;
  }else if(speed>1&&state.ground){
    name='Stride';u=(h.body.stride/(2*Math.PI)+.5)%1;
    w=saturate(speed/8)*.92;
  }
  if(name!==pose.name){
    pose.clock=0;
    pose.name=name;
    pose.joints={};
  }
  pose.clock+=dt;
  pose.weight=w*(1-limp)*(state.preview?1:saturate(pose.clock*(name==='Breath'?8:34)));
  const clip=asset.clips[name];
  for(const lane of clip.tracks){
    const key=mirror?lane.bone.replace(/-?1$/,s=>s==='1'?'-1':'1'):lane.bone;
    q.fromArray(lane.sample.evaluate(saturate(u)*clip.duration));
    if(mirror){q.y=-q.y;q.z=-q.z;}
    const joint=pose.joints[key]??=new T.Euler();
    joint.setFromQuaternion(q);
  }
  pose.bend=name==='Fault'?Math.sin(Math.PI*saturate(u*1.21))*.87:name==='Brace'?.58*(1-u):0;
}
