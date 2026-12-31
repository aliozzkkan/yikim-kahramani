import {uploadSpan} from './instance-range.js?v=168';
// Büyük taşıyıcılar Rapier'de kalır. Küçük kopuntular, zemindeki yığının
// yüksekliğini paylaşır. Duran parçanın matrisi tekrar gönderilmez.
import * as T from './vendor/three.module.min.js';

export function brokenBlock(reinforced){
  const vertices=[],colors=[];
  const color=new T.Color();
  function tri(a,b,c,hex){
    vertices.push(...a,...b,...c);
    color.setHex(hex);
    for(let i=0;i<3;i++)colors.push(color.r,color.g,color.b);
  }
  const path=reinforced?[[-1,-.53],[.43,-.59],[.5,-.43],[1,-.32],[.8,.12],[.97,.52],[-.71,.57],[-.94,.27]]:
    [[-.92,-.49],[.89,-.48],[.98,-.22],[.7,.29],[.46,.45],[-.53,.48],[-.87,.32]];
  const n=path.length;
  const ring=(y,scale)=>path.map(([x,z],i)=>[x*scale,y+.043*Math.sin(i*16+y*8),z*scale]);
  const bottom=ring(-.22,.91),middle=ring(.03,1),top=ring(.23,.88);
  for(let i=0;i<n;i++){
    const j=(i+1)%n;
    tri(bottom[i],bottom[j],[0,-.21,0],0x807b74);
    tri(top[j],top[i],[0,.21,0],i%3?0xd3ccbf:0xdfdcd3);
    tri(bottom[i],middle[i],middle[j],i%2?0x887f74:0x99928a);
    tri(bottom[i],middle[j],bottom[j],0x6d655c);
    tri(middle[i],top[i],top[j],i%2?0xbfb6a7:0xa49e94);
    tri(middle[i],top[j],middle[j],i%2?0x9d968b:0xb6afa4);
  }
  if(reinforced)for(const z of [-.23,.19]){
    let last;
    for(const [x,y] of [[.33,0],[1.08,.04],[1.39,z],[1.67,z*1.24]]){
      const r=Array.from({length:5},(_,i)=>[x,y+.026*Math.cos(1.257*i),z+.026*Math.sin(1.257*i)]);
      if(last)for(let i=0;i<5;i++){
        const j=(i+1)%5;
        tri(last[i],last[j],r[j],0x6b4232);
        tri(last[i],r[j],r[i],0x70412e);
      }
      last=r;
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  g.computeVertexNormals();
  return g;
}

export function masonry(scene,camera,terrain,low,dust,gravity=22){
  const surface=new T.MeshStandardMaterial({vertexColors:true,roughness:.95,flatShading:true});
  function pool(cap,reinforced){
    const mesh=new T.InstancedMesh(brokenBlock(reinforced),surface,cap);
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    mesh.frustumCulled=false;mesh.receiveShadow=true;mesh.count=0;
    mesh.name=reinforced?'Kırık döşeme':'Yığma taş';
    scene.add(mesh);
    return {mesh,active:new Set(),cursor:0,items:Array.from({length:cap},(_,index)=>({
      p:new T.Vector3(),v:new T.Vector3(),scale:new T.Vector3(),index
    }))};
  }
  const piles=new Map(),batches=[pool(low?310:960,false),pool(low?120:360,true)];
  let quota=40;
  const tmp=new T.Object3D(),tint=new T.Color();
  function scatter(x,y,z,vx,vy,vz,type){
    if(quota<=0||camera.position.distanceToSquared(tmp.position.set(x,y,z))>135**2)return;
    const wall=type==='panel',slab=type==='slab';
    const column=type==='col',beam=type==='beam';
    const num=Math.min(quota,wall?5:slab?5:3);
    quota-=num;
    for(let i=0;i<num;i++){
      const big=!wall&&i===0;
      const b=batches[+big],r=b.items[b.cursor++%b.items.length];
      if(r.tile!=null){
        const h=piles.get(r.tile)-r.height;
        if(h<.001)piles.delete(r.tile);else piles.set(r.tile,h);
        r.tile=null;
      }
      const drive=Math.min(1,Math.hypot(vx,vz)/28);
      const a=(drive>.25?Math.atan2(vz,vx):x+z)+i*2.4*(1-drive*.69)+Math.random()*.74;
      const w=1.4+Math.random()*3.6+drive*2;
      r.p.set(x+.45*Math.cos(a),y+Math.random()*.55,z+.45*Math.sin(a));
      r.v.set(vx*.53+w*Math.cos(a),Math.max(-17,vy*.65)+w,vz*.53+w*Math.sin(a)).clampLength(0,27);
      const size=(.69+Math.random()*.56)*(big?(slab?.95:.76):wall?.29:.42);
      const aspect=.79+Math.random()*.38+drive*.31;
      const long=big&&(column||beam);
      r.scale.set(size*aspect*(long?1.34:1),size*(long?1.29:big?.75:1.08),
        size*(slab?1.47:beam?.57:.83)/aspect);
      r.spin=(vx*Math.sin(a)-vz*Math.cos(a)<0?-1:1)*(2+(big?2:9)*Math.random()+drive*2);r.yaw=-a;r.age=r.angle=0;r.bounces=0;
      b.mesh.setColorAt(r.index,tint.setHex(wall&&i%3?0xc27956:0xddd5cc).multiplyScalar(.61+Math.random()*.54));
      uploadSpan(b.mesh.instanceColor,r.index,r.index);
      b.mesh.count=Math.max(b.mesh.count,r.index+1);
      b.mesh.visible=true;
      b.active.add(r);
    }
  }
  function step(dt,tier){
    quota=[86,64,42,27][tier];
    let puffs=2;
    for(const b of batches){
      if(!b.active.size)continue;
      let first=b.items.length,last=-1;
      for(const r of b.active){
        first=Math.min(first,r.index);last=Math.max(last,r.index);
        const {p,v,scale}=r;
        r.age+=dt;
        v.y-=gravity*dt;
        v.multiplyScalar(1/(1+.14*dt));
        p.addScaledVector(v,dt);
        r.angle+=dt*r.spin;
        const key=Math.round(p.x*1.5)*65536+Math.round(p.z*1.5);
        const pile=piles.get(key)||0;
        const h=terrain.terrainH(p.x,p.z)+.055+Math.min(1.65,pile)+scale.y*.21;
        if(p.y<=h&&v.y<=0){
          const heavy=scale.x*scale.z>.42;
          if(v.y< -10&&puffs>0&&heavy){dust(p.x,h,p.z,1.8);puffs--;}
          p.y=h;
          v.y*=heavy?-.14:-.31;v.x*=heavy?.46:.64;v.z*=heavy?.46:.64;r.spin*=heavy?.38:.59;
          if(++r.bounces>3||v.lengthSq()<1.2||r.age>4){
            b.active.delete(r);
            r.angle=.19*Math.sin(r.yaw);
            r.tile=key;r.height=scale.y*.36;
            piles.set(key,pile+r.height);
          }
        }
        tmp.position.copy(p);tmp.rotation.set(r.angle,r.yaw,r.angle*.67);
        tmp.scale.copy(scale);tmp.updateMatrix();
        b.mesh.setMatrixAt(r.index,tmp.matrix);
      }
      uploadSpan(b.mesh.instanceMatrix,first,last);
    }
  }
  function clear(){
    piles.clear();
    quota=40;
    for(const b of batches){
      // Duran parçalar active kümesinden çıkmıştır. Karo bağlantısı da
      // silinmeli ki yeniden kullanılan parça yeni yığından eksiltmesin.
      for(const r of b.items)r.tile=null;
      b.active.clear();
      b.cursor=b.mesh.count=0;
      b.mesh.visible=false;
      b.mesh.instanceMatrix.clearUpdateRanges();
      b.mesh.instanceColor?.clearUpdateRanges();
    }
  }
  return {scatter,step,clear,batches};
}

// Rapier kutusunu koru. Kırık düzlemdeki ortak koordinatları aynı miktarda
// içeri çekerek kapalı, pürüzlü bir kesit üret. Çelikler aynı tampon içinde.
export function splitConcrete(kind,w,h,d,lite=false){
  const pillar=kind==='colPart',floor=kind==='slabQ';
  const segments=lite?2:floor?4:3,sides=lite?3:5;
  const box=new T.BoxGeometry(w,h,d,pillar||floor?segments:1,pillar||floor?1:segments,segments).toNonIndexed();
  const xyz=[],rgb=[],uv=[],v=new T.Vector3();
  const {position,normal,uv:tex}=box.attributes;
  for(let i=0;i<position.count;i++){
    v.fromBufferAttribute(position,i);
    const x=v.x/w,y=v.y/h,z=v.z/d;
    const n=.5+.5*Math.sin(18*x+22*y-27*z+2*Math.cos(14*z+13*y));
    const depth=.012+n*(floor?.109:.076);
    if(pillar)v.y-=Math.sign(y)*depth;
    else{
      if(Math.abs(x)>.49)v.x-=Math.sign(x)*depth;
      if(floor&&Math.abs(z)>.49)v.z-=Math.sign(z)*(.106-depth*.79);
    }
    const cut=pillar?normal.getY(i)!==0:floor?!normal.getY(i):normal.getX(i)!==0;
    const shade=cut?.41+.56*n:.93+.065*n;
    xyz.push(v.x,v.y,v.z);rgb.push(shade,shade*(cut?.93:1),shade*(cut?.83:1));
    uv.push(tex.getX(i),tex.getY(i));
  }
  box.dispose();
  const point=(a,b,c)=>pillar?[b,a,c]:[a,b,c];
  const radius=floor?.009:.014;
  function bar(a,b,c){
    xyz.push(...a,...b,...c);
    for(let i=0;i<3;i++){rgb.push(.36,.147,.081);uv.push(.5,.5);}
  }
  for(const sign of [-1,1]){
    const end=sign*(pillar?h:w)*.5;
    const side=sign*(floor?.29:.21)*d;
    const offset=(pillar?w:h)*.11;
    let last;
    for(const [advance,bend] of [[-.14,0],[.066,0],[floor?.206:.168,sign*.054]]){
      const ring=Array.from({length:sides},(_,i)=>{
        const a=i*Math.PI*2/sides;
        return point(end+advance*sign,offset+bend+radius*Math.cos(a),side+radius*Math.sin(a)-bend*.38);
      });
      if(last)for(let i=0;i<sides;i++){
        const j=(i+1)%sides;
        const prev=(sign===1)!==pillar?last:ring,next=prev===ring?last:ring;
        bar(prev[i],prev[j],next[j]);bar(prev[i],next[j],next[i]);
      }
      last=ring;
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
  g.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  g.computeVertexNormals();
  return g;
}
