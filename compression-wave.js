import {pressureRange} from './combat.js?v=171';
import * as T from './vendor/three.module.min.js';
// Temas noktası ile yumruk arasındaki havayı göster. Tek tampon, derinlik
// testi açık. Nişangâhın ortasını kapatmadan koni boyunca kırılan halkalar.
export function pressure(scene){
  const limit=10, segments=28, ringCount=4;
  const obj=new T.Object3D(),zAxis=new T.Vector3(0,0,1);
  const color=new T.Color(),warm=new T.Color(0xfff4ea),pool=[];
  const mesh=new T.InstancedMesh(new T.TorusGeometry(1,.042,5,segments,5.1),
    new T.MeshBasicMaterial({blending:T.AdditiveBlending,depthWrite:false,transparent:true,opacity:.68}),limit*ringCount);
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  mesh.visible=mesh.frustumCulled=false;scene.add(mesh);
  return {
    clear(){
      pool.length=0;
      mesh.count=0;
      mesh.visible=false;
    },
    add([,x,y,z,a,b,c,hex,heavy]){
      const origin=new T.Vector3(x,y,z),dir=new T.Vector3(a,b,c).sub(origin),d=dir.length();
      if(d<=pressureRange)return;
      if(pool.length>=limit)pool.shift();
      pool.push({origin,dir:dir.normalize(),d,hex,heavy,age:0});
    },
    update(dt,soft){
      let i=0;
      for(let j=pool.length-1;j>=0;j--){
        const w=pool[j],t=w.age/(w.heavy?.23:.16);
        if(t>=1){pool.splice(j,1);continue;}
        for(let k=0;k<ringCount;k++){
          const u=.06+.88*(k/3),r=(.094+.23*u+.42*t)*(w.heavy?1.3:1);
          obj.position.copy(w.origin).addScaledVector(w.dir,.52+(w.d-.72)*(u+(1-u)*(1-(1-t)**3)));
          obj.position.y+=.17;
          obj.quaternion.setFromUnitVectors(zAxis,w.dir);
          obj.rotateZ(k*2.2+t*3);
          obj.scale.setScalar(r);obj.updateMatrix();
          mesh.setMatrixAt(i,obj.matrix);
          color.set(w.hex).lerp(warm,.4).multiplyScalar((1-t)**2*(soft?.4:1));
          mesh.setColorAt(i++,color);
        }
        w.age+=dt;
      }
      mesh.visible=!!i;mesh.count=i;
      if(i){mesh.instanceMatrix.needsUpdate=mesh.instanceColor.needsUpdate=true;}
    }
  };
}
