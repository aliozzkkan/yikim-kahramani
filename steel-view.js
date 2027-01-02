import * as T from './vendor/three.module.min.js';

// One instanced draw. Each end is fixed to its own concrete lip. The two
// halves share a hot neck until rupture, then retract independently.
export function steelView(scene,mobile){
  const records=[],parts=new Map(),cap=mobile?224:640;
  const tube=new T.CylinderGeometry(1,1,1,mobile?6:10,mobile?6:12);
  const g=new T.InstancedBufferGeometry();
  g.index=tube.index;g.setAttribute('position',tube.attributes.position);
  const buffers=['rootR','tipHeat','torque','radial'].map(name=>{
    const a=new T.InstancedBufferAttribute(new Float32Array(cap*4),4);
    a.setUsage(T.DynamicDrawUsage);g.setAttribute(name,a);return a;
  });
  const material=new T.ShaderMaterial({side:T.DoubleSide,
    vertexShader:`
      attribute vec4 rootR,tipHeat,torque,radial;
      varying vec3 N,V;
      varying vec4 data;
      void main(){
        float t=position.y+.5;
        vec3 span=tipHeat.xyz-rootR.xyz;
        vec3 axis=normalize(span);
        vec3 r=radial.xyz;
        vec3 circ=position.x*r+position.z*cross(axis,r);
        float travel=t*length(span);
        float nearTip=(1.-t)*length(span);
        float neck=torque.w*exp(-nearTip*29.);
        float rib=sin(travel*292.+position.x*2.)*.5+.5;
        vec3 p=mix(rootR.xyz,tipHeat.xyz,t)+torque.xyz*t*t;
        p+=circ*rootR.w*(1.-.61*neck)*(.975+.05*rib);
        vec4 mv=modelViewMatrix*vec4(p,1.);
        N=normalMatrix*(circ+axis*(.001+.29*neck));
        V=-mv.xyz;
        data=vec4(travel,position.x,tipHeat.w*exp(-nearTip*8.),neck);
        gl_Position=projectionMatrix*mv;
      }`,
    fragmentShader:`
      varying vec3 N,V;
      varying vec4 data;
      void main(){
        vec3 n=normalize(N),v=normalize(V);
        float phase=data.x*292.+data.y*2.;
        float rib=pow(.5+.5*cos(phase),5.)*(1.-smoothstep(.9,3.,fwidth(phase)));
        vec3 l=normalize(vec3(.4,.82,.35));
        float shine=pow(max(dot(n,normalize(l+v)),0.),23.);
        float noise=fract(sin(dot(floor(vec2(data.x*450.,data.y*9.)),vec2(47.7,12.1)))*1247.);
        vec3 iron=mix(vec3(.048,.033,.025),vec3(.24,.22,.20),.35*noise+rib*.53);
        iron*=.47+max(dot(n,l),0.);
        float h=data.z;
        vec3 hot=vec3(3.2*smoothstep(.16,.81,h),1.3*smoothstep(.49,1.07,h),.63*smoothstep(.78,1.22,h));
        gl_FragColor=vec4(iron+shine*(.22+.42*rib)+hot*(.88+rib*.14),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
  const mesh=new T.Mesh(g,material);mesh.visible=false;mesh.frustumCulled=false;scene.add(mesh);
  const q=new T.Quaternion(),origin=new T.Vector3(),a=new T.Vector3(),b=new T.Vector3(),r=new T.Vector3();
  let dirty=false,clock=0,until=0;
  function event(f){
    if(f[0]==='labReset'){parts.clear();dirty=true;}
    if(f[0]==='section'&&!f[2]&&parts.delete(f[1]))dirty=true;
    if(f[0]==='steel'){
      if(typeof f[1]==='string')until=clock+6;
      parts.delete(f[1]);parts.set(f[1],{f,at:clock});dirty=true;
    }
    if(f[0]==='sectionMove'){
      const state=parts.get(f[1]);
      if(state){
        for(let i=3;i<10;i++)state.f[i]=f[i-1];
        dirty=true;
      }
    }
  }
  function step(dt){
    clock+=dt;
    if(!dirty&&clock>until)return;
    dirty=false;
    let n=0;
    records.length=0;
    for(const item of parts.values())records.push(item);
    for(let j=records.length-1;j>=0&&n<cap;j--){
      const {f,at}=records[j];
      const spans=f[2];
      origin.fromArray(f,3);q.fromArray(f,6);
      r.set(0,0,1).applyQuaternion(q);
      for(let i=0;i<spans.length&&n<cap;i+=11){
        const vertical=spans[i],k=spans[i+1],z=spans[i+2],lo=spans[i+3],hi=spans[i+4];
        const radius=spans[i+5],heat=spans[i+6]*(typeof f[1]==='string'?Math.exp(-.74*(clock-at)):1),strain=spans[i+7],torn=spans[i+8],age=spans[i+9];
        const joint=T.MathUtils.clamp(spans[i+10],lo+.012,hi-.012);
        if(hi-lo<.024)continue;
        for(let sign=-1;sign<=1&&n<cap;sign+=2){
          if(torn===2&&sign>0||torn===3&&sign<0)continue;
          const root=sign<0?lo-.006:hi+.006;
          const length=Math.abs(joint-root);
          const free=torn===1?1-Math.exp(-age*24):0;
          const tip=torn>1?spans[i+10]:joint+sign*free*Math.max(length-.072,length*.25);
          a.set(vertical?k:root,vertical?root:k,z).applyQuaternion(q).add(origin);
          b.set(vertical?k:tip,vertical?tip:k,z).applyQuaternion(q).add(origin);
          const bow=(.038+.009*Math.sin(k*48))*strain;
          const kick=free*sign*(.018+.039*Math.sin(age*69)*Math.exp(-age*8));
          buffers[0].setXYZW(n,a.x,a.y,a.z,radius);
          buffers[1].setXYZW(n,b.x,b.y,b.z,heat);
          buffers[2].setXYZW(n,r.x*(bow+kick),r.y*(bow+kick)-strain*.027,r.z*(bow+kick),strain*(1-free*.42));
          buffers[3].setXYZW(n,r.x,r.y,r.z,0);n++;
        }
      }
    }
    g.instanceCount=n;mesh.visible=n>0;
    for(const a of buffers){a.clearUpdateRanges();a.addUpdateRange(0,n*4);a.needsUpdate=true;}
  }
  return {event,step};
}
