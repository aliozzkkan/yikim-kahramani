import * as T from './vendor/three.module.min.js';

// Bir parçacığın başlangıç durumu yalnızca doğduğunda yazılır. Her karede
// konum ve ömür dizilerini CPU'da dolaşmak yerine yörüngeyi köşede çöz.
export function ballisticPoints(scene,capacity){
  const stride=12;
  const data=new T.InterleavedBuffer(new Float32Array(capacity*stride),stride);
  data.setUsage(T.DynamicDrawUsage);
  const geo=new T.BufferGeometry();
  for(const [name,size,at] of [['position',3,0],['born',1,3],['launch',4,4],['shade',4,8]])
    geo.setAttribute(name,new T.InterleavedBufferAttribute(data,size,at));
  const clock={value:0},resolution={value:1};
  const points=new T.Points(geo,new T.ShaderMaterial({
    uniforms:{clock,resolution},transparent:true,depthWrite:false,
    vertexShader:`
      attribute vec4 launch,shade;
      attribute float born;
      uniform float clock,resolution;
      varying vec4 tint;
      void main(){
        float t=clock-born,left=shade.w-t;
        if(left<=0.||t<0.){gl_Position=vec4(2.,2.,2.,1.);gl_PointSize=1.;return;}
        vec3 p=position;
        p.xz+=launch.xz*(1.-exp(-1.5*t))/1.5;
        p.y+=t*(launch.y-.5*launch.w*t);
        vec4 eye=modelViewMatrix*vec4(p,1.);
        float dust=float(shade.r>shade.g&&shade.g>shade.b&&shade.b>.23&&shade.r<.65);
        float size=.21*(1.+dust*.56)*resolution/max(.01,-eye.z);
        gl_PointSize=clamp(size,1.,mix(14.,21.,dust));
        tint=vec4(shade.rgb,.8*smoothstep(0.,.39,left)*mix(1.,.245,dust)
          *smoothstep(.18,1.7,-eye.z)*smoothstep(-1.,-.45,p.y));
        gl_Position=projectionMatrix*eye;
      }`,
    fragmentShader:`
      varying vec4 tint;
      void main(){
        vec2 p=gl_PointCoord*2.-1.;
        float w=1.-length(p);
        if(w<=0.)discard;
        gl_FragColor=vec4(tint.rgb,tint.a*w);
        #include <colorspace_fragment>
      }`
  }));
  points.name='Darbe parçaları';points.frustumCulled=false;points.visible=false;
  scene.add(points);
  let next=0,dirty=0,total=0,until=0;
  function add(at,n,color,speed,life,grav){
    if(!(life>0&&n>0))return;
    const a=data.array;
    for(let j=0;j<n;j++){
      const i=next*stride;
      a[i]=at.x;a[i+1]=at.y;a[i+2]=at.z;a[i+3]=clock.value;
      a[i+4]=(2*Math.random()-1)*speed;a[i+5]=Math.random()*speed;
      a[i+6]=(2*Math.random()-1)*speed;a[i+7]=grav;
      a[i+8]=color.r;a[i+9]=color.g;a[i+10]=color.b;a[i+11]=life*(.5+.5*Math.random());
      next=(next+1)%capacity;
    }
    total=Math.min(capacity,total+n);
    dirty=Math.min(capacity,dirty+n);
    until=Math.max(until,clock.value+life);
  }
  function reset(){
    total=dirty=next=until=clock.value=0;
    points.visible=false;
    geo.setDrawRange(0,0);
  }
  function step(dt,height){
    if(!total)return;
    clock.value+=dt;resolution.value=height;
    if(clock.value>=until){reset();return;}
    if(!dirty)return;
    const first=(next-dirty+capacity)%capacity;
    const run=Math.min(capacity-first,dirty);
    data.clearUpdateRanges();
    data.addUpdateRange(first*stride,run*stride);
    if(run<dirty)data.addUpdateRange(0,(dirty-run)*stride);
    data.needsUpdate=true;dirty=0;
    geo.setDrawRange(0,total);
    points.visible=true;
  }
  return {add,reset,step,points};
}
