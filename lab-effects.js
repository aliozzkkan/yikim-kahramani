import * as T from './vendor/three.module.min.js';

// İzler dünya düzlemine yapışmaz. İşçi, darbe yüzeyinin kimliğini ve
// normalini gönderir. Kopan her hücrenin tüm izleri birlikte kaldırılır.
export function heatMarks(scene,mobile){
  const capacity=mobile?20:52,marks=[];
  const g=new T.PlaneGeometry(1,1);
  const fade=new T.InstancedBufferAttribute(new Float32Array(2*capacity),2);
  fade.setUsage(T.DynamicDrawUsage);
  g.setAttribute('cooling',fade);
  const material=new T.ShaderMaterial({
    transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2,
    vertexShader:`
      varying vec2 disc,fire;
      attribute vec2 cooling;
      void main(){
        disc=uv*2.-1.;fire=cooling;
        gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec2 disc,fire;
      float hash(vec2 p){
        vec3 n=fract(vec3(p.xyx)*.1031);
        n+=dot(n,n.yzx+31.32);
        return fract((n.x+n.y)*n.z);
      }
      void main(){
        float ash=hash(floor(disc*26.));
        float r=length(disc)+.065*sin(disc.y*23.+disc.x*32.)+.12*ash;
        float edge=(1.-smoothstep(.57,1.,r))*fire.y;
        float core=1.-smoothstep(.03,.67,r);
        float melt=exp(-abs(r-.37)*18.)*.81+core;
        vec3 glow=mix(vec3(1.52,.105,.012),vec3(6.8,2.3,.36),core)*melt*fire.x;
        gl_FragColor=vec4(vec3(.023+.028*ash)+glow,edge*.94);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
  const mesh=new T.InstancedMesh(g,material,capacity);
  mesh.renderOrder=8;mesh.frustumCulled=false;mesh.visible=false;mesh.count=0;
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  scene.add(mesh);
  const p=new T.Vector3(),n=new T.Vector3(),forward=new T.Vector3(0,0,1);
  const q=new T.Quaternion(),size=new T.Vector3(),matrix=new T.Matrix4();
  function event(f){
    if(f[0]==='labCool'){
      for(let i=marks.length-1;i>=0;i--)if(marks[i].key===f[1])marks.splice(i,1);
    }else if(f[0]==='labReset'){
      marks.length=0;mesh.visible=false;
    }else if(f[0]==='labHeat'){
      if((f[10]==='partition'||f[10]==='plaster')&&f[8]>.56||(f[10]==='col'||f[10]==='slab'||f[10]==='beam')&&f[8]>=.99)return;
      n.fromArray(f,4);
      p.fromArray(f,1).addScaledVector(n,.008);
      const key=f[7];
      const prev=marks.findIndex(m=>m.key===key&&m.p.distanceToSquared(p)<.065**2);
      if(prev>=0)marks.splice(prev,1);
      if(marks.length>=capacity)marks.shift();
      marks.push({p:p.clone(),normal:n.clone(),key,age:0,heat:f[8],ult:f[9]>1});
    }
    if(!marks.length)mesh.visible=false;
  }
  function step(dt){
    if(!marks.length)return;
    mesh.count=0;
    for(let i=marks.length-1;i>=0;i--){
      const m=marks[i];
      m.age+=dt;
      if(m.age>13){marks.splice(i,1);continue;}
      const d=(m.ult?.66:.21)+.29*m.heat;
      q.setFromUnitVectors(forward,m.normal);
      mesh.setMatrixAt(mesh.count,matrix.compose(m.p,q,size.set(d,d,1)));
      fade.setXY(mesh.count++,(.42+m.heat)*Math.exp(-m.age*2.7),Math.min(1,(13-m.age)*.6));
    }
    mesh.visible=mesh.count>0;
    fade.needsUpdate=mesh.instanceMatrix.needsUpdate=true;
  }
  return {step,event,mesh};
}

// Only touched partitions allocate geometry. Pieces and static openings use
// the worker's exact vertex soup. Rebuilding a hole retires its old buffers.
export function sections(scene,mobile,material){
  const objects=new Map(),mat=material||new T.MeshStandardMaterial({vertexColors:true,roughness:.84,side:T.DoubleSide});
  function erase(id){
    const m=objects.get(id);
    if(m){scene.remove(m);m.geometry.dispose();objects.delete(id);}
  }
  return f=>{
    if(f[0]==='labReset'){for(const key of objects.keys())erase(key);return;}
    if(f[0]==='sectionMove'){
      const m=objects.get(f[1]);
      if(m){m.position.fromArray(f,2);m.quaternion.fromArray(f,5);}
    }
    if(f[0]!=='section')return;
    const [,id,shape,tint]=f;
    erase(id);
    if(!shape)return;
    const g=new T.BufferGeometry(),rgb=new Float32Array(shape.xyz.length);
    const surface=f[11]||'wall',floor=surface==='wood'?2:surface==='tile'?1:0;
    const tones=surface==='wall'?[tint,[.63,.48,.31],[.33,.073,.026]]:[tint,[.45,.42,.37],[.16,.15,.14]];
    shape.color.forEach((t,i)=>rgb.set(tones[t],3*i));
    g.setAttribute('position',new T.BufferAttribute(shape.xyz,3));
    g.setAttribute('color',new T.BufferAttribute(rgb,3));
    g.setIndex(new T.BufferAttribute(shape.index,1));
    g.computeVertexNormals();
    // Dokuyu parçanın ilk konumuna kilitle. Kaplama yalnız üst yüzde kalır.
    const uv=new Float32Array(shape.color.length*2),face=new Float32Array(uv.length);
    const vert=new T.Vector3(),n=new T.Vector3();
    const origin=new T.Vector3().fromArray(f,4),rest=new T.Quaternion().fromArray(f,7);
    for(let i=0;i<shape.color.length;i++){
      vert.fromArray(shape.xyz,3*i).applyQuaternion(rest).add(origin);
      n.fromBufferAttribute(g.attributes.normal,i).applyQuaternion(rest);
      const flat=Math.abs(n.y)>Math.max(Math.abs(n.x),Math.abs(n.z));
      uv[i*2]=flat||Math.abs(n.z)>Math.abs(n.x)?vert.x:vert.z;
      uv[i*2+1]=flat?vert.z:vert.y;
      face[i*2]=vert.y;
      face[i*2+1]=n.y>.99?floor:0;
    }
    g.setAttribute('uv',new T.BufferAttribute(uv,2));
    g.setAttribute('cutFace',new T.BufferAttribute(face,2));
    const m=new T.Mesh(g,mat);
    m.position.fromArray(f,4);m.quaternion.fromArray(f,7);
    m.receiveShadow=true;m.castShadow=!mobile;objects.set(id,m);scene.add(m);
  };
}

// Kabuklar ayrılırken çekilen demirler, ışın çekildiğinde sönümlenen iz
// ve darbe çatlakları aynı sınırlı tamponu paylaşır.
export function seams(scene,mobile){
  const count=mobile?190:460,pts=[],g=new T.BufferGeometry();
  const xyz=new T.BufferAttribute(new Float32Array(count*6),3).setUsage(T.DynamicDrawUsage);
  const rgb=new T.BufferAttribute(new Float32Array(count*6),3).setUsage(T.DynamicDrawUsage);
  g.setAttribute('position',xyz);g.setAttribute('color',rgb);
  const lines=new T.LineSegments(g,new T.LineBasicMaterial({vertexColors:true}));
  lines.visible=false;lines.frustumCulled=false;scene.add(lines);
  const last=new Map();
  function line(a,b,life,heat,owner){
    if(pts.length===count)pts.shift();
    pts.push({a,b,life,heat,owner,age:0});
  }
  function event(f){
    if(f[0]==='labReset'){pts.length=0;last.clear();lines.visible=false;}
    if(f[0]==='labCool'){
      last.delete(f[1]);
      for(let i=pts.length-1;i>=0;i--)if(pts[i].owner===f[1])pts.splice(i,1);
    }
    if(f[0]==='strand'){
      for(const s of [-1,1]){
        const a=new T.Vector3().fromArray(f,1),b=new T.Vector3().fromArray(f,4);
        a.x+=s*.071;b.x+=s*.071;
        const p=a.clone().lerp(b,.58);p.z+=s*(.016+f[7]*.28);
        line(a,p,.066,false);line(p,b,.066,false);
      }
    }
    if(f[0]==='labHeat'){
      const p=new T.Vector3().fromArray(f,1).addScaledVector(new T.Vector3().fromArray(f,4),.012);
      const id=f[7],old=last.get(id);
      if(old&&old.age<.18&&old.p.distanceToSquared(p)<.52)line(old.p,p,3,true,id);
      last.set(id,{p,age:0});
    }
    if(f[0]==='fracture'){
      const p=new T.Vector3().fromArray(f,1),n=new T.Vector3().fromArray(f,4);
      const tangent=new T.Vector3(n.z,0,-n.x);
      for(let i=0;i<6;i++){
        let previous=p;
        for(let j=0;j<5;j++){
          const a=i*1.047+.26*Math.sin(i+7*j),r=f[7]*(1+j*.135);
          const next=p.clone().addScaledVector(tangent,r*Math.cos(a));
          next.y+=r*Math.sin(a);
          line(previous,next,4,false,f[8]);previous=next;
        }
      }
    }
  }
  function step(dt){
    for(const [key,obj] of last)if((obj.age+=dt)>.2)last.delete(key);
    let n=0;
    for(let i=pts.length-1;i>=0;i--){
      const p=pts[i];
      if((p.age+=dt)>p.life){pts.splice(i,1);continue;}
      const t=p.heat?Math.exp(-p.age*2.5):0;
      for(const pt of [p.a,p.b]){
        xyz.setXYZ(n,pt.x,pt.y,pt.z);
        rgb.setXYZ(n++,.046+t*5,.022+t*t*.73,.012+t*.028);
      }
    }
    if(n){xyz.needsUpdate=rgb.needsUpdate=true;g.setDrawRange(0,n);}
    lines.visible=n>0;
  }
  return {event,step};
}
