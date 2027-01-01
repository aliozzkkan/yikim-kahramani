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
