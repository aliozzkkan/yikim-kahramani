import * as T from './vendor/three.module.min.js';

// İki ayak ve gövde için tek çizim. Donanım gölgesi kapalıysa güneşin
// izdüşümünü de kullan. Çatıda yalnız doğrulanmış yüzeyde iz bırak.
export function footShadows(scene,camera,terrain,hardware){
  const capacity=96;
  const geo=new T.InstancedBufferGeometry().copy(new T.PlaneGeometry(2,2));
  function attr(key){
    const a=new T.InstancedBufferAttribute(new Float32Array(capacity*4),4).setUsage(T.DynamicDrawUsage);
    geo.setAttribute(key,a);
    return a;
  }
  const pos=attr('anchor'),basis=attr('axes');
  const material=new T.ShaderMaterial({
    transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1,
    vertexShader:`
      attribute vec4 anchor,axes;
      varying vec2 uvLocal;
      varying float intensity;
      void main(){
        uvLocal=position.xy;
        intensity=anchor.w;
        vec3 p=anchor.xyz;
        p.xz+=axes.xy*position.x+axes.zw*position.y;
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
      }`,
    fragmentShader:`
      varying vec2 uvLocal;
      varying float intensity;
      void main(){
        float r=dot(uvLocal,uvLocal);
        gl_FragColor=vec4(.007,.011,.022,intensity*max(0.,exp(-r*3.9)-.02));
      }`
  });
  const mesh=new T.Mesh(geo,material);
  mesh.name='Temas gölgeleri';mesh.visible=false;mesh.frustumCulled=false;
  scene.add(mesh);
  let count=0;
  const foot=new T.Vector3();
  function place(x,y,z,w,d,dx,dz,opacity){
    if(count>=capacity||opacity<.009)return;
    pos.setXYZW(count,x,y,z,opacity);
    basis.setXYZW(count++,dz*w,-dx*w,-dx*d,-dz*d);
  }
  return {
    begin(){count=0;},
    draw(h,dir,rain,tier){
      const p=h.group.position,dist=p.distanceToSquared(camera.position);
      const canCast=hardware&&tier<2&&dist<(tier===0?48:24)**2;
      h.mesh.castShadow=canCast;
      h.mesh.receiveShadow=hardware&&dist<55**2;
      if(!h.group.visible||dist>80**2||terrain.waterAt(p.x,p.z)>.35)return;
      const street=terrain.terrainH(p.x,p.z),support=p.y-h.drop;
      const deck=h.grounded&&support-street>.2;
      const floor=deck?support:street;
      const height=Math.max(0,support-floor);
      if(height>5||support<floor-.4)return;
      const fade=(1-T.MathUtils.smoothstep(dist,54**2,80**2))*(1-height/5);
      const width=(h.id==='titan'||h.id==='hukum'?.85:.63)+height*.24;
      const inv=1/Math.max(.01,Math.hypot(dir.x,dir.z)),dx=dir.x*inv,dz=dir.z*inv;
      const length=canCast||deck?0:Math.min(1.36,.4/Math.max(.13,dir.y))*(1-rain*.67);
      const y=floor+(deck?.014:.072);
      place(p.x-length*dx,y,p.z-length*dz,width,width+length*1.52,dx,dz,.43*fade);
      if(height>.36||dist>32**2)return;
      for(const limb of h.body.limbs){
        limb.ankle.localToWorld(foot.set(0,-.087,-.047));
        const a=fade*(1-T.MathUtils.smoothstep(foot.y-floor,.01,.37));
        place(foot.x,y,foot.z,.236,.387,Math.sin(h.group.rotation.y),Math.cos(h.group.rotation.y),.59*a);
      }
    },
    finish(){
      geo.instanceCount=count;mesh.visible=count>0;
      if(count)for(const a of [pos,basis]){
        a.clearUpdateRanges();a.addUpdateRange(0,count*4);a.needsUpdate=true;
      }
    },
    mesh
  };
}

// Gölge kamerasının sağ ve yukarı eksenlerinde tam piksele oturt.
// Dünya eksenlerini yuvarlamak eğik ışıkta yarım piksel kayma bırakır.
const right=new T.Vector3(),up=new T.Vector3();
export function snapSun(out,target,sun,unit){
  right.set(sun.z,0,-sun.x);
  if(right.lengthSq()<1e-8)right.set(1,0,0);
  right.normalize();
  up.crossVectors(sun,right).normalize();
  const x=target.dot(right),y=target.dot(up);
  return out.copy(target).addScaledVector(right,Math.round(x/unit)*unit-x)
    .addScaledVector(up,Math.round(y/unit)*unit-y);
}
