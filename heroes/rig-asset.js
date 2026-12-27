// Blender yüzeylerini iskelet başına bir geometride birleştir.
// Aynı GLB içindeki klipleri tüm oyuncular ve botlar paylaşır.
import * as T from '../vendor/three.module.min.js';
import {GLTFLoader} from '../vendor/GLTFLoader.js';
import {MeshoptDecoder} from '../vendor/meshopt_decoder.module.js';
import {resource} from '../resources.js';

export function rigAsset(name,path,required){
  const full=variant(name,path,required);
  const low=variant(name,path.replace('.glb','-low.glb'),required);
  return {
    load:(bytes,lite=false)=>(lite?low:full).load(bytes),
    skin:(bones,lite=false)=>lite?(low.skin(bones)??full.skin(bones)):(full.skin(bones)??low.skin(bones)),
    get clips(){return full.clips??low.clips;}
  };
}
function variant(name,path,required){
  let asset, pending;
  async function load(bytes){
    if(!pending)pending=(async()=>{
      const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
      const gltf=bytes ? await loader.parseAsync(bytes,'') :
        await loader.loadAsync(String(resource(path)));
      const layers=[];
      gltf.scene.traverse(obj=>{if(obj.isSkinnedMesh)layers.push(obj);});
      if(!layers.length)throw Error(name+' iskeleti bulunamadı');
      const clips={};
      for(const action of gltf.animations){
        const tracks=[];
        for(const track of action.tracks){
          const [bone,prop]=track.name.split('.');
          if(prop==='quaternion')tracks.push({bone,mirror:bone.replace(/-?1$/,s=>s==='1'?'-1':'1'),sample:track.createInterpolant()});
        }
        clips[action.name]={tracks,duration:action.duration};
      }
      for(const label of required)
        if(!clips[label]?.tracks.length)throw Error('Eksik hareket '+label);
      asset={layers,clips};
      return true;
    })().catch(err=>{
      pending=null;
      if(bytes)throw err;
      console.warn(name+' yerleşik modele geçti',err);
      return false;
    });
    return pending;
  }

  function skin(bones){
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
        dst.normal.setXYZ(k,source.normal.getX(i),source.normal.getY(i),source.normal.getZ(i));
        dst.color.setXYZ(k,c.r,c.g,c.b);
        dst.finish.setXYZ(k,m.roughness,m.metalness,rock?-2:m.name==='Skin'?-.05:m.emissive.isColor&&m.emissive.r?m.emissiveIntensity:0);
        let mass=0;
        for(let j=0;j<4;j++){
          dst.skinIndex.array[4*k+j]=lookup[source.skinIndex.getComponent(i,j)];
          mass+=source.skinWeight.getComponent(i,j);
        }
        if(!(mass>0))throw Error('Eksik kemik ağırlığı '+name);
        for(let j=0;j<4;j++)dst.skinWeight.array[4*k+j]=source.skinWeight.getComponent(i,j)/mass;
      }
      for(const index of g.index.array)indices.push(index+offset);
      offset+=source.position.count;
    }
    geo.setIndex(indices);
    geo.computeBoundingSphere();
    geo.name=name;
    return geo;
  }

  return {load,skin,get clips(){return asset?.clips;}};
}
