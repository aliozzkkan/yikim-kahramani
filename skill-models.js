import * as T from './vendor/three.module.min.js';
import {GLTFLoader} from './vendor/GLTFLoader.js';
import {MeshoptDecoder} from './vendor/meshopt_decoder.module.js';
import {resource} from './resources.js';

// Statik GLB katmanları aynı dönüşümlerle örneklenir. Dosya yüklenirken
// veya çözücü desteklenmiyorsa mevcut basit mermi çizimi kalır.
export function instancedSkill(scene,path,capacity){
  const layers=[];
  const ready=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
    .loadAsync(String(resource(path))).then(({scene:root})=>{
      root.updateMatrixWorld(true);
      root.traverse(obj=>{
        if(!obj.isMesh)return;
        const geo=obj.geometry.clone().applyMatrix4(obj.matrixWorld);
        const mesh=new T.InstancedMesh(geo,obj.material,capacity);
        mesh.name='Titan · '+obj.material.name;
        mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
        mesh.count=0;mesh.visible=false;mesh.frustumCulled=false;
        scene.add(mesh);layers.push(mesh);
      });
    }).catch(e=>console.warn('Güç modeli yüklenemedi',path,e));
  return {ready,layers,
    begin(){for(const mesh of layers)mesh.count=0;},
    put(mat){
      if(!layers.length||layers[0].count>=capacity)return false;
      for(const mesh of layers)mesh.setMatrixAt(mesh.count++,mat);
      return true;
    },
    finish(){
      for(const mesh of layers){
        mesh.visible=mesh.count>0;
        if(mesh.visible)mesh.instanceMatrix.needsUpdate=true;
      }
    }
  };
}

// Kameraya dönük olay ufku. Açısal bantlar merkeze hızlanarak akar.
export function singularities(scene){
  const material=new T.ShaderMaterial({
    transparent:true,depthWrite:false,uniforms:{time:{value:0}},
    vertexShader:`
      varying vec2 p;
      void main(){
        p=position.xy;
        vec4 center=modelViewMatrix*instanceMatrix*vec4(0.,0.,0.,1.);
        center.xy+=p*length(instanceMatrix[0].xyz);
        gl_Position=projectionMatrix*center;
      }`,
    fragmentShader:`
      varying vec2 p;
      uniform float time;
      void main(){
        float d=length(p),a=atan(p.y,p.x);
        float streak=.68+.32*sin(7.*a+19.*d-9.*time+sin(4.*a+time));
        float rim=exp(-abs(d-.43)*32.);
        float ring=exp(-abs(d-.55)*9.)*streak;
        float disk=exp(-abs(p.y+.21*p.x+.04*sin(5.*p.x))*19.)*(1.-smoothstep(.55,1.,d));
        float light=rim+ring+disk;
        vec3 color=vec3(.002,.005,.014)+vec3(.14,.98,.72)*light+vec3(.76,.54,.3)*rim;
        gl_FragColor=vec4(color,max(1.-smoothstep(.39,.5,d),min(1.,light*1.4)));
        #include <colorspace_fragment>
      }`
  });
  const core=new T.InstancedMesh(new T.PlaneGeometry(2,2),material,24);
  core.frustumCulled=false;core.visible=false;core.renderOrder=5;
  scene.add(core);
  return core;
}

// Tekrarlanan hacimler sadece ilgili güç sahnede olduğu sürece çizilir.
export function powerSurfaces(scene){
  const time={value:0},layers=[];
  function batch(geometry,material,limit){
    const mesh=new T.InstancedMesh(geometry,material,limit);
    mesh.frustumCulled=false;mesh.visible=false;mesh.renderOrder=4;
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    layers.push(mesh);scene.add(mesh);
    return matrix=>{
      if(mesh.count<limit)mesh.setMatrixAt(mesh.count++,matrix);
    };
  }
  function flow(fragmentShader){
    return new T.ShaderMaterial({
      transparent:true,side:T.DoubleSide,depthWrite:false,forceSinglePass:true,uniforms:{time},
      vertexShader:`
        varying vec2 v;
        void main(){
          v=uv;
          gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
        }`,
      fragmentShader:`
        varying vec2 v;
        uniform float time;
        void main(){
          ${fragmentShader}
          #include <colorspace_fragment>
        }`
    });
  }
  const ring=batch(new T.PlaneGeometry(2,2),flow(`
    vec2 d=v*2.-1.;
    float r=length(d);
    if(r>1.)discard;
    float a=atan(d.y,d.x);
    float wave=sin(5.*a-16.*r+time*5.+sin(a*8.+time));
    float streak=.5+.5*sin(76.*r+wave*3.+a*3.-time*6.);
    float halo=pow(r,4.)*(.5+.5*streak)+.2*pow(.5+.5*wave,3.);
    gl_FragColor=vec4(vec3(.005,.028,.04)+halo*vec3(.11,.93,.62),.58+.38*r);
  `),98);
  const funnel=new T.CylinderGeometry(1,1,1,32,14,true);
  const pos=funnel.attributes.position;
  for(let i=0;i<pos.count;i++){
    const y=pos.getY(i)+.5,r=.17+.72*y*y;
    pos.setXYZ(i,pos.getX(i)*r,y,pos.getZ(i)*r);
  }
  const cyclone=batch(funnel,flow(`
    float a=v.x*6.2831853;
    float u=a*3.+v.y*24.-time*13.;
    float layer=sin(u+sin(u*2.+v.y*3.))*.5+.5;
    float dust=.5+.5*sin(9.*u+5.*sin(a*2.+v.y*39.-time*4.));
    float fade=smoothstep(0.,.12,v.y)*(1.-smoothstep(.59,1.,v.y));
    vec3 col=mix(vec3(.085,.01,.015),vec3(1.,.079,.047),layer);
    gl_FragColor=vec4(col,fade*(.13+.38*layer+.18*dust));
  `),24);
  const spike=batch(new T.CylinderGeometry(.17,.49,1,6),
    new T.MeshStandardMaterial({color:0x713e1d,metalness:.67,roughness:.38,emissive:0x481602}),192);
  const dome=batch(new T.SphereGeometry(1,56,28),flow(`
    float a=v.x*6.283185;
    float latitude=abs(v.y-.5);
    float ripple=sin(18.*a+time*1.8+3.*sin(51.*latitude-time*2.));
    float edge=exp(-latitude*34.);
    float rune=pow(max(0.,cos(12.*a+time*.8+sin(34.*latitude))),24.);
    float band=pow(max(0.,cos(91.*latitude+time*1.5+ripple*.36)),14.);
    float halo=(.54*rune+.35*band)*(.3+.7*edge);
    vec3 body=vec3(.002,.009,.021)+vec3(.045,.83,.45)*(halo+edge*.45);
    gl_FragColor=vec4(body,.21+.48*halo+.18*edge);
  `),16);
  return {ring,cyclone,spike,dome,
    begin(t){time.value=t;for(const m of layers)m.count=0;},
    finish(){for(const m of layers){
      m.visible=m.count>0;
      if(m.visible)m.instanceMatrix.needsUpdate=true;
    }}
  };
}
