import {uploadSpan} from './instance-range.js?v=168';
import * as THREE from './vendor/three.module.min.js';

// Kırık asfalt için çatallanan çatlakları bir defa çiz. Zemin kopyaları aynı
// dokuyu ve malzemeyi kullanır. İzler süreye bağlı olarak kaybolmaz.
function faultMap(){
  const c=document.createElement('canvas');
  c.width=c.height=512;
  const ctx=c.getContext('2d');
  const grad=ctx.createRadialGradient(256,256,0,256,256,232);
  grad.addColorStop(0,'#0b0907f2');grad.addColorStop(.34,'#201a14bb');grad.addColorStop(1,'#13121100');
  ctx.fillStyle=grad;ctx.fillRect(0,0,512,512);
  const jitter=()=>Math.random()-.5;
  function crack(x,y,dir,length,width,split){
    for(let i=0;i<length;i++){
      const angle=dir+jitter()*.95;
      const a=x+Math.cos(angle)*11,b=y+Math.sin(angle)*11;
      const w=width*(1-i/length);
      ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(a,b);
      ctx.strokeStyle='#b2a3908a';ctx.lineWidth=w+1.6;ctx.stroke();
      ctx.strokeStyle='#0b0c0ff5';ctx.lineWidth=w;ctx.stroke();
      if(split && (i===6||i===10))crack(x,y,dir+(jitter()>0 ? .7:-.7),7,2,false);
      x=a;y=b;
    }
  }
  ctx.lineCap='round';
  for(let i=0;i<16;i++)crack(256,256,i*.393+Math.random()*.19,13+Math.floor(Math.random()*10),3+Math.random()*7,true);
  for(let j=0;j<350;j++){
    const a=j*2.4,r=Math.random()**.65*155;
    ctx.fillStyle=j%2?'#322d28be':'#ae9b7e82';
    ctx.fillRect(256+r*Math.cos(a),256+r*Math.sin(a),2+Math.random()*4,2+Math.random()*4);
  }
  const map=new THREE.CanvasTexture(c);map.colorSpace=THREE.SRGBColorSpace;map.anisotropy=2;return map;
}
// Cam kırığının iki büyük yüzü ile ışık yakalayan keskin kenarları
// aynı geometriyi paylaşır. Saydam sıralama maliyeti için opak yansıma.
export function glassShard(){
  const face=new THREE.Shape();
  face.moveTo(-1,-.46);face.lineTo(.54,-.68);face.lineTo(1,.17);
  face.lineTo(-.66,.89);face.closePath();
  return new THREE.ExtrudeGeometry(face,{depth:.055,steps:1,bevelSegments:1,bevelThickness:.022,bevelSize:.032})
    .center().rotateX(-Math.PI/2);
}

export function fractures(scene,camera,terrain,software) {
  const count=software?28:70,limit=software?200:740;
  const marks=new THREE.InstancedMesh(new THREE.PlaneGeometry(1,1).rotateX(-Math.PI/2),
    new THREE.MeshBasicMaterial({transparent:true,map:faultMap(),depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1}),count);
  const rocks=new THREE.InstancedMesh(software?new THREE.IcosahedronGeometry(1,0):new THREE.DodecahedronGeometry(1,0),
    new THREE.MeshLambertMaterial({flatShading:true}),limit);
  const panes=new THREE.InstancedMesh(glassShard(),
    new THREE.MeshStandardMaterial({color:0x9cd0eb,flatShading:true,roughness:.14,metalness:.62,emissive:0x112330}),
    software?84:260);
  for(const obj of [marks,rocks,panes]){
    obj.count=0;obj.visible=false;obj.frustumCulled=false;
    obj.instanceMatrix.setUsage(THREE.DynamicDrawUsage);scene.add(obj);
  }
  const pool=mesh=>({mesh,cursor:0,active:new Set(),items:Array.from({length:mesh.instanceMatrix.count},
    ()=>({p:new THREE.Vector3(),v:new THREE.Vector3(),spin:0,age:0}))});
  const stone=pool(rocks),glassPool=pool(panes),batches=[stone,glassPool];
  const tmp=new THREE.Object3D(),color=new THREE.Color();
  let slot=0,quota=48,scarBudget=3;
  function impact(x,y,z,radius,intensity,glass=false){
    const height=terrain.terrainH(x,z);
    if((camera.position.x-x)**2+(camera.position.z-z)**2>300**2 || terrain.waterAt(x,z)>.35)return;
    const weight=THREE.MathUtils.clamp(intensity,.35,3);
    if(!glass && Math.abs(height-y)<Math.min(5,1.7+weight) && scarBudget>0) {
      scarBudget--;
      const size=Math.min(33,2.8+radius*1.15);
      tmp.position.set(x,height+.103,z);tmp.rotation.set(0,Math.random()*6.28,0);
      tmp.scale.set(size,1,size*(.68+Math.random()*.45)); tmp.updateMatrix();
      marks.setMatrixAt(slot,tmp.matrix);marks.count=Math.max(marks.count,slot+1);
      marks.visible=true;uploadSpan(marks.instanceMatrix,slot,slot);slot=(slot+1)%count;
    }
    const near=camera.position.distanceToSquared(tmp.position.set(x,y,z))<75*75;
    const n=Math.min(quota,Math.ceil((glass?6:software?8:12)*weight*(near?1:.32)));
    quota-=n;
    const batch=glass?glassPool:stone,{mesh,items,active}=batch;
    for(let j=0;j<n;j++) {
      const i=batch.cursor++, r=items[i]; batch.cursor%=items.length;
      const a=j*2.4+Math.random()*.6,k=.18+Math.random()*.82;
      const dx=Math.sin(a),dz=Math.cos(a),speed=(1.3+weight)*k*3;
      r.p.set(x+dx*k*radius*.3,Math.max(y,height)+.18,z+dz*k*radius*.3);
      r.v.set(dx*speed,1+Math.random()*(4+weight*3.7),dz*speed);
      r.spin=6+Math.random()*10;r.age=0;r.angle=0;r.aspect=.44+Math.random()*.6;
      r.size=glass ? .045+k*.085:(.045+Math.random()*.17)*weight;
      mesh.setColorAt(i,color.setHex(glass?0xe7faff:j%3?0x8b8177:0x534940).multiplyScalar(.55+Math.random()*.85));
      uploadSpan(mesh.instanceColor,i,i);
      active.add(i);mesh.count=Math.max(i+1,mesh.count);
    }
    if(n)mesh.visible=true;
  }
  function step(dt,tier){
    quota=[86,61,40,26][tier];scarBudget=2;
    for(const batch of batches){
      const {active,mesh,items}=batch,glass=batch===glassPool;
      if(!active.size)continue;
      let first=items.length,last=-1;
      for(const i of active){
        first=Math.min(first,i);last=Math.max(last,i);
        const r=items[i];r.age+=dt;
        r.angle+=dt*r.spin;
        const drag=1/(1+dt*(glass?.64:.16));
        r.v.multiplyScalar(drag);r.v.y-=22*dt;
        r.p.addScaledVector(r.v,dt);
        const floor=terrain.terrainH(r.p.x,r.p.z)+r.size*(glass?.05:.36);
        if(r.p.y<floor){
          if(terrain.waterAt(r.p.x,r.p.z)>.35){
            r.size=0;active.delete(i);
          }
          r.p.y=floor;
          r.v.y=Math.abs(r.v.y)*(glass?.38:.24);
          const skid=glass?.73:.53;
          r.v.x*=skid;r.v.z*=skid;r.spin*=skid;
          if(r.v.lengthSq()<.68 || r.age>4.5)active.delete(i);
        }
        if(r.age>10){active.delete(i);r.size=0;}
        tmp.position.copy(r.p);
        const angle=active.has(i)?r.angle:0;
        tmp.rotation.set(angle,1.4*i,angle*.6);
        tmp.scale.set(r.size*1.34,r.size*(glass?1:.42),r.size*r.aspect);tmp.updateMatrix();
        mesh.setMatrixAt(i,tmp.matrix);
      }
      uploadSpan(mesh.instanceMatrix,first,last);
    }
  }
  function clear(){
    slot=0;quota=48;scarBudget=3;
    marks.count=0;
    marks.visible=false;
    marks.instanceMatrix.clearUpdateRanges();
    for(const b of batches){
      b.active.clear();
      b.cursor=b.mesh.count=0;
      b.mesh.visible=false;
      b.mesh.instanceMatrix.clearUpdateRanges();
      b.mesh.instanceColor?.clearUpdateRanges();
    }
  }
  return {impact,step,clear,marks,rocks,panes};
}
