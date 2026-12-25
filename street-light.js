import * as THREE from './vendor/three.module.min.js';

// Far hüzmesi, kırmızı arka ışık, lamba ve asfalt üzerindeki lekeler tek
// geçişte çizilir. Lamba devrilince aydınlattığı yüzey de onunla değişir.
export function roadLights(scene,camera){
  const cap=560,geo=new THREE.InstancedBufferGeometry().copy(new THREE.PlaneGeometry(2,2));
  const buffer=()=>new THREE.InstancedBufferAttribute(new Float32Array(cap*4),4).setUsage(THREE.DynamicDrawUsage);
  const center=buffer(),axes=buffer(),light=buffer();
  geo.setAttribute('atPoint',center);geo.setAttribute('axes',axes);geo.setAttribute('powerTint',light);
  const mat=new THREE.ShaderMaterial({
    transparent:true,depthWrite:false,side:THREE.DoubleSide,forceSinglePass:true,blending:THREE.AdditiveBlending,
    vertexShader:`attribute vec4 atPoint,axes,powerTint;
      varying vec2 q;varying vec4 tint;varying float mode;
      void main(){
        q=position.xy;mode=atPoint.w;tint=powerTint;
        vec4 p=viewMatrix*vec4(atPoint.xyz,1.);
        if(mode<.5)p.xy+=q*axes.zw;
        else{
          vec2 off=q*axes.zw;
          vec2 v=mat2(axes.x,axes.y,-axes.y,axes.x)*off;
          p+=viewMatrix*vec4(v.x,0.,v.y,0.);
        }
        gl_Position=projectionMatrix*p;
      }`,
    fragmentShader:`varying vec2 q;varying vec4 tint;varying float mode;
      void main(){
        float d=dot(q,q);
        float glow=max(0.,1.-d);
        float a=glow*glow;
        if(mode<.5)a=.31*a*a+1.3*exp(-d*130.);
        if(mode>1.5) {
          float w=.22+.43*(q.x+1.);
          a=(1.-smoothstep(0.,w,abs(q.y)))*(1.-smoothstep(-.96,1.,q.x));
        }
        gl_FragColor=vec4(tint.rgb,tint.a*a);
      }`
  });
  const mesh=new THREE.Mesh(geo,mat);
  geo.instanceCount=0; mesh.frustumCulled=false; mesh.visible=false;scene.add(mesh);
  let n=0;
  const lamp=[1,.63,.26],white=[.73,.9,1],rear=[1,.05,.015];
  function spot(x,y,z,mode,dx,dz,w,h,col,energy){
    if(n>=cap)return;
    center.setXYZW(n,x,y,z,mode);
    axes.setXYZW(n,dx,dz,w,h);
    light.setXYZW(n++,col[0],col[1],col[2],energy);
  }
  function place(view,ambient,wet,radius){
    if(!view?.count || !view.visible)return;
    const a=view.instanceMatrix.array;
    for(let j=0;j<view.count*16 && n<cap;j+=16){
      const x=a[j+12],y=a[j+13],z=a[j+14];
      if(a[j+5]<.94||y>1.3||y<-.3)continue;
      const distance=(x-camera.position.x)**2+(z-camera.position.z)**2+(y-camera.position.y)**2;
      if(distance>radius*radius)continue;
      const dx=a[j],dz=a[j+2],s=ambient*(1-distance/(radius*radius));
      if(view.name==='lamp'){
        const px=x+dx*1.7,pz=z+dz*1.7;
        spot(px,y+7.26,pz,0,1,0,2.25,2.25,lamp,s*.98);
        spot(px,.081,pz,1,1,0,7.2,7.2,lamp,s*(.19+wet*.24));
        continue;
      }
      const front=(camera.position.x-x)*dx+(camera.position.z-z)*dz>0;
      for(const k of [-.55,.55]){
        const f=front?2.23:-2.23;
        spot(x+f*dx-k*dz,y+.69,z+f*dz+k*dx,0,1,0,.79,.67,front?white:rear,s);
      }
      spot(x+dx*7,.084,z+dz*7,2,dx,dz,4.9,2.45,white,s*(.36+.29*wet));
      spot(x-dx*3,.084,z-dz*3,1,dx,dz,2.5,1.22,rear,s*(.31+.3*wet));
    }
  }
  return (views,climate,tier)=>{
    n=0;const amount=climate.night+.52*(climate.dusk-climate.night)+.33*climate.rain;
    if(amount>.05) for(const p of views) {
      const radius=[168,130,105,77][tier];
      if(p.view.name==='lamp'||p.view.name==='car'){
        place(p.view,amount,climate.wet,radius);
        place(p.far,amount,climate.wet,radius);
      }
    }
    geo.instanceCount=n;mesh.visible=!!n;
    if(n)for(const b of [center,light,axes]){
      b.clearUpdateRanges();b.addUpdateRange(0,n*4);b.needsUpdate=true;
    }
  };
}
