import * as T from './vendor/three.module.min.js';

// Sadece yük taşıyan çatlamış kolonlar. İki yüzü dolaşan ana çatlak,
// dallar ve kenar aşınması tek dinamik örnek tamponu kullanır.
export function stressView(scene,low){
  const cap=low?18:54,damage=new Map(),temp=new T.Object3D();
  const mesh=new T.InstancedMesh(new T.BoxGeometry(1,1,1),
    new T.MeshLambertMaterial({color:0x241e19}),cap*48);
  mesh.name='Kesme çatlakları';
  mesh.count=0;mesh.frustumCulled=false;mesh.visible=false;
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);scene.add(mesh);
  let dirty=false;
  function change([,key,x,y,z,half,risk]){
    damage.delete(key);
    if(risk>0)damage.set(key,{x,y,z,half,risk});
    if(damage.size>cap)damage.delete(damage.keys().next().value);
    dirty=true;
  }
  function update(){
    if(!dirty)return;
    dirty=false;
    let index=0;
    const a=new T.Vector3(),b=new T.Vector3(),dir=new T.Vector3(),up=new T.Vector3(0,1,0);
    function stroke(width){
      temp.position.lerpVectors(a,b,.5);dir.subVectors(b,a);
      temp.scale.set(width,dir.length()+.009,width*.66);
      temp.quaternion.setFromUnitVectors(up,dir.normalize());
      temp.updateMatrix();mesh.setMatrixAt(index++,temp.matrix);
    }
    for(const {x,y,z,half,risk} of damage.values()){
      for(let face=0;face<4;face++){
        const point=(v,d,h)=>{
          const side=(face>1?-1:1)*(half+.003);
          v.set(x+(face%2?side:d),y+h,z+(face%2?d:side));
        };
        const extent=Math.min(half,.26*risk),slope=(face%2?-1:1)*1.65;
        let last=0;
        for(let i=0;i<8;i++){
          const dx=extent*(i/4-1),dy=dx*slope+.064*Math.sin(i*4.17+x+z)-.37;
          if(i===0)point(a,dx,dy);
          else point(a,dx-extent/4,last);
          point(b,dx,dy);last=dy;
          if(i)stroke(.019+.015*risk);
          if(i%2){point(a,dx-.08,dy+.13*risk);stroke(.014);}
        }
      }
    }
    mesh.count=index;mesh.visible=index>0;mesh.instanceMatrix.needsUpdate=true;
  }
  function clear(){
    damage.clear();
    dirty=false;
    mesh.count=0;
    mesh.visible=false;
  }
  return {change,update,clear};
}
