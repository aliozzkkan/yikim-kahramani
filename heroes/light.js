import {sigils} from './sigils.js?v=166';
import * as THREE from '../vendor/three.module.min.js';

// Silahların yerel eklem koordinatlarını dünya uzayına taşı. Çizgi ve hale
// örneklerini tek sabit tamponla, yalnız efekt varken tek çağrıda gönder.
export function heroLight(scene,capacity=640){
  const geo=new THREE.InstancedBufferGeometry().copy(new THREE.PlaneGeometry(2,2));
  function attr(name){
    const a=new THREE.InstancedBufferAttribute(new Float32Array(capacity*4),4).setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute(name,a);
    return a;
  }
  const start=attr('startRad'),end=attr('endAmp'),color=attr('tint');
  const mat=new THREE.ShaderMaterial({
    transparent:true,depthWrite:false,side:THREE.DoubleSide,forceSinglePass:true,
    blending:THREE.CustomBlending,
    blendSrc:THREE.SrcAlphaFactor,blendDst:THREE.OneFactor,
    blendSrcAlpha:THREE.OneFactor,blendDstAlpha:THREE.OneMinusSrcAlphaFactor,
    vertexShader:`
      attribute vec4 startRad,endAmp,tint;
      varying vec2 coord;
      varying vec4 hue;
      varying float spot;
      varying vec2 screen;
      void main(){
        vec4 a=viewMatrix*vec4(startRad.xyz,1.),b=viewMatrix*vec4(endAmp.xyz,1.);
        coord=position.xy;
        spot=step(startRad.w,0.);
        float w=abs(startRad.w);
        hue=vec4(tint.rgb,endAmp.w);
        vec4 q=mix(a,b,uv.x);
        vec2 axis=b.xy-a.xy;
        float len=length(axis);
        vec2 n=axis/max(len,.00001);
        if(spot>.5){
          q.xy+=coord*w;
          q.z+=w*.06;
        }else{
          q.xy+=(vec2(-n.y,n.x)*coord.y+n*coord.x*.16)*w;
        }
        gl_Position=projectionMatrix*q;
        screen=gl_Position.xy/max(.01,gl_Position.w);
      }`,
    fragmentShader:`
      varying vec2 coord;
      varying vec4 hue;
      varying float spot;
      varying vec2 screen;
      void main(){
        float d=mix(abs(coord.y),length(coord),spot);
        float core=1.-smoothstep(.01,.19,d);
        float light=pow(max(0.,1.-d),3.);
        float edge=1.-smoothstep(.85,.999,max(abs(screen.x),abs(screen.y)));
        vec3 c=mix(hue.rgb,vec3(1.),.58*core);
        float coverage=clamp((light*.94+.35*core)*hue.a*edge,0.,1.);
        gl_FragColor=vec4(c,coverage);
        #include <colorspace_fragment>
      }`
  });
  const mesh=new THREE.Mesh(geo,mat);
  mesh.name='Kahraman ışığı';
  mesh.visible=false;mesh.frustumCulled=false;mesh.renderOrder=6;
  scene.add(mesh);
  const a=new THREE.Vector3(),b=new THREE.Vector3(),tint=new THREE.Color();
  let count=0,actor,space;
  let exposure=1;
  function line(x,y,z,u,v,w,size,gain){
    gain*=exposure;
    if(count>=capacity||gain<.012||!size)return;
    a.set(x,y,z).applyMatrix4(space);
    b.set(u,v,w).applyMatrix4(space);
    start.setXYZW(count,a.x,a.y,a.z,size);
    end.setXYZW(count,b.x,b.y,b.z,gain);
    color.setXYZW(count++,tint.r,tint.g,tint.b,1);
  }
  const brush={
    on(key){space=actor.byName[key].matrixWorld;},
    line,
    flare(x,y,z,r,power){line(x,y,z,x,y,z,-r,power);},
    arc(x,y,z,r,offset,sweep,size,power,plane='xy'){
      const steps=Math.max(6,Math.ceil(sweep*5.5));
      let u=x+r*Math.cos(offset),v=r*Math.sin(offset);
      for(let i=1;i<=steps;i++){
        const t=offset+i*sweep/steps;
        const px=x+r*Math.cos(t),py=r*Math.sin(t);
        if(plane==='xz')line(u,y,z+v,px,y,z+py,size,power);
        else line(u,y+v,z,px,y+py,z,size,power);
        u=px;v=py;
      }
    },
  };
  return {
    setExposure(v){exposure=v;},
    begin(){count=0;},
    world(transform,color){space=transform;tint.setHex(color);return brush;},
    draw(h,local=true){
      if(!h.group.visible||count>=capacity)return;
      const m=h.motion;
      if(!local && !m.cast && !m.attack && !m.guard && !m.shot)return;
      if(!m.cast && !m.guard && !m.attack && !(m.fly>.2 && h.id==='vortex') &&
        h.id!=='volta' && h.id!=='solar' && h.id!=='esik' && h.id!=='hukum' && !m.shot)return;
      actor=h;
      h.group.updateWorldMatrix(true,true);
      tint.setHex(h.beamColor);
      m.style.paint(brush,m);
      if(m.shot||m.cast)sigils(brush,h);
      if(m.attack>.02){
        brush.on('hand'+m.hand);
        brush.flare(0,-.085,0,h.id==='titan'?.53:.34,m.attack*.84);
        for(let i=0;i<3;i++){
          const a=i*Math.PI*2/3,z=.078*Math.sin(a),x=.078*Math.cos(a);
          line(x,-.07,z,x*1.48,.24,z*1.48,.036,m.attack*.58);
        }
      }
    },
    finish(){
      mesh.visible=count>0;
      geo.instanceCount=count;
      if(count)for(const a of [start,end,color]){
        a.clearUpdateRanges();a.addUpdateRange(0,count*4);a.needsUpdate=true;
      }
    },
    get count(){return count;},
    dispose(){mesh.removeFromParent();geo.dispose();mat.dispose();}
  };
}
