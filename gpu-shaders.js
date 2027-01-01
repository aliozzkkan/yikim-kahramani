// Hibrit çizimde renk ve logaritmik göz mesafesi WebGL'den birlikte gelir.
// WebGL izdüşümündeki -1..1 z aralığı yalnızca klip testinde kullanılır.
const frame=`
struct Frame {
  vp: mat4x4f,
  screen: vec4f, // kaynak genişlik, yükseklik, dt, saat
  style: vec4f,  // ayrıntı, ışık şiddeti, keskinlik, izdüşüm ölçeği
  ring: vec4f,   // ekran konumu, yarıçap ve sapma
  range: vec4f,  // dalga uzaklığı, taranan parçacık sayısı
  camera: mat4x4f,
  previousVP: mat4x4f,
  projection: vec4f, // odak, güneş UV
  weather: vec4f, // ıslaklık, ışık, alacakaranlık, geçmiş
  sun: vec4f,
  motion: vec4f,
  hot: vec4f,
}
@group(0) @binding(0) var<uniform> f: Frame;
fn meters(a:f32)->f32 {
  return .1 * exp2(clamp((a-.32)*17.647059,0.,12.));
}
`;
const reconstruct=`
fn projectUV(c:vec4f)->vec2f{
  return .5+vec2f(.5,-.5)*c.xy/max(.001,c.w);
}
fn worldAt(uv:vec2f,z:f32)->vec3f{
  return (f.camera*vec4f((uv-.5)*vec2f(2.,-2.)*z/f.projection.xy,-z,1.)).xyz;
}
`;
const debris=`
struct Particle {
  pos: vec3f, life:f32,
  vel: vec3f, radius:f32,
  tint:vec3f, kind:f32,
  floorY:f32, seed:f32, duration:f32, gravity:f32,
}
`;

// Bir iş grubu bir fırlatma paketini açar. Dinamik veriyi işlemciye geri
// okumadan, görünen parçaların indekslerini dolaylı çizim için sıkıştır.
export const simulate=frame+reconstruct+debris+`
struct Burst {
  origin:vec3f, power:f32,
  drift:vec2f, spread:f32, floorY:f32,
  color:vec3f, kind:f32,
  offset:f32, count:f32, seed:f32, gravity:f32,
}
struct Args {vertices:u32, instances:atomic<u32>, first:u32, start:u32}
@group(0) @binding(1) var<storage,read_write> pool:array<Particle>;
@group(0) @binding(2) var<storage,read> bursts:array<Burst>;
@group(0) @binding(3) var<storage,read_write> visible:array<u32>;
@group(0) @binding(4) var<storage,read_write> args:array<Args,2>;

@group(0) @binding(5) var depthSource:texture_2d<f32>;
// Bir ekrandaki duvarı iki adım arasında delip geçen döküntüleri sına.
// Nesne kenarlarında kopuk derinlikten sahte yüzey normali üretme.
fn wallBounce(p:Particle,before:vec3f)->Particle{
  let c=f.vp*vec4f(p.pos,1.);
  if(c.w<.6||c.w>87.||any(abs(c.xy)>vec2f(c.w*.985))){return p;}
  let coord=vec2i(projectUV(c)*f.screen.xy);
  let z=meters(textureLoad(depthSource,coord,0).a);
  let delta=c.w-z;
  if(delta<0.||delta>length(p.vel)*f.screen.z+.015*z||z<.5){return p;}
  let past=f.vp*vec4f(before,1.);
  if(past.w>z+.012*z){return p;}
  let step=max(2,i32(f.screen.y*.012));
  let u=coord+vec2i(select(step,-step,coord.x>i32(f.screen.x*.5)),0);
  let v=coord+vec2i(0,select(step,-step,coord.y>i32(f.screen.y*.5)));
  let east=meters(textureLoad(depthSource,u,0).a);
  let down=meters(textureLoad(depthSource,v,0).a);
  if(max(abs(east-z),abs(down-z))>.096*z){return p;}
  let center=worldAt(projectUV(c),z);
  let tx=worldAt((vec2f(u)+.5)/f.screen.xy,east)-center;
  let ty=worldAt((vec2f(v)+.5)/f.screen.xy,down)-center;
  let normal=cross(tx,ty);
  if(dot(normal,normal)<1.e-12){return p;}
  var n=normalize(normal);
  if(dot(n,f.camera[3].xyz-center)<0.){n=-n;}
  let impact=dot(n,p.vel);
  if(impact>-.38||abs(n.y)>.89){return p;}
  var out=p;
  out.pos=before+n*.012;
  out.vel=(p.vel-impact*n)*.73-impact*n*select(.32,.56,p.kind==2.);
  return out;
}
fn rand(n:u32)->f32 {
  var v=n*747796405u+2891336453u;
  v=((v>>((v>>28u)+4u))^v)*277803737u;
  return f32((v>>22u)^v)/4294967296.;
}
@compute @workgroup_size(64)
fn launch(@builtin(workgroup_id) g:vec3u,@builtin(local_invocation_index) lane:u32){
  let b=bursts[g.x];
  if(lane>=u32(b.count)){return;}
  let id=u32(b.offset)+lane;
  let key=u32(b.seed)+lane*13u;
  let turn=rand(key)*6.2831853;
  let dir=vec2f(cos(turn),sin(turn));
  let k=rand(key+1u);
  let speed=b.power*(.15+.85*k);
  let r=rand(key+2u);
  var p:Particle;
  let span=dir*b.spread*sqrt(rand(key+3u));
  p.pos=b.origin+vec3f(span.x,.09+.18*r,span.y);
  p.duration=.43+rand(key+4u)*1.54;
  p.seed=rand(key+5u);
  p.tint=b.color*(.7+.48*r);
  p.floorY=b.floorY;
  p.kind=b.kind;
  p.radius=.016+.048*r;
  p.gravity=b.gravity;
  var velocity=dir*speed+b.drift*(.22+r*.59);
  var rise=(rand(key+6u)-.12)*b.power*.84;
  // 0 kıvılcım, 1 beton, 2 cam, 3 uçuşan kül, 4 enerji.
  if(b.kind==1.||b.kind==0.){
    if(r<.26){p.kind=3.;}
    else if(b.kind==0. && r<.46){p.kind=1.;}
  }
  if(p.kind==3.){
    velocity*=.45;
    rise=1.+k*3.;
    p.radius=.017+.038*k;
    p.duration=1.5+2.*p.seed;
    p.tint=mix(vec3f(.46,.43,.4),vec3f(.96,.89,.72),r);
  }else if(p.kind==1.){
    p.radius=.025+.086*r*r;
    p.tint=mix(vec3f(.18,.155,.13),vec3f(.67,.61,.55),k);
    p.duration=1.4+1.9*p.seed;
  }else if(p.kind==0.){
    p.duration=.38+.85*r;
    p.radius=.012+.018*k;
  }else if(p.kind==4.){
    p.duration=b.spread*(.5+.5*r);
    p.pos=b.origin;
    rise=b.power*rand(key+6u);
    p.radius=.036+.05*k;
  }
  p.vel=vec3f(velocity.x,rise,velocity.y);
  p.life=p.duration;
  pool[id]=p;
}
@compute @workgroup_size(64)
fn integrate(@builtin(global_invocation_id) index:vec3u){
  let i=index.x;
  if(i>=u32(f.range.y)){return;}
  var p=pool[i];
  if(p.life<=0.){return;}
  let dt=f.screen.z;
  p.life=max(0.,p.life-dt);
  if(p.kind==3.){
    let swirl=f.screen.w*2.8+6.28*p.seed;
    let vortex=vec3f(.62+cos(swirl),.18+sin(swirl)*.44,sin(swirl));
    var flow=vortex;
    if(p.gravity<11.){
      let a=p.pos*.84+f.screen.w*vec3f(.82,-.66,.32);
      let curl=sin(a.yzx)*cos(a.zxy)-cos(a.zxy)*sin(a.xyz);
      let rise=2.8*max(0.,p.life/p.duration-.44);
      flow+=1.31*curl+vec3f(.26*sin(a.z),rise-.48,-.19);
    }
    p.vel+=(flow-p.vel)*min(1.,dt*2.3);
  }else{
    let drag=select(.37,1.48,p.kind==0.||p.kind==4.);
    p.vel.x*=1./(1.+dt*drag);
    p.vel.z*=1./(1.+dt*drag);
    p.vel.y-=p.gravity*dt;
  }
  let before=p.pos;
  p.pos+=p.vel*dt;
  if(p.kind<3.&&f.style.x<2.){p=wallBounce(p,before);}
  let floorY=p.floorY+p.radius*.55;
  if(p.pos.y<floorY && p.vel.y<0.){
    let glass=p.kind==2.;
    p.pos.y=floorY;
    p.vel*=select(vec3f(.56,-.27,.56),vec3f(.76,-.44,.76),glass);
    if(p.vel.y<.62){p.life=min(p.life,.26);}
  }
  pool[i]=p;
  let c=f.vp*vec4f(p.pos,1.);
  if(c.w<.36 || c.w>220. || any(abs(c.xy)>vec2f(c.w*1.09)) || p.life<=0.){return;}
  let solid=(p.kind==1.||p.kind==2.)&&c.w<52.&&f.style.x<2.&&f.screen.y*p.radius*f.style.w>c.w*1.1;
  let list=select(0u,1u,solid);
  let slot=atomicAdd(&args[list].instances,1u);
  visible[list*(arrayLength(&visible)/2u)+slot]=i;
}`;

export const particles=frame+debris+`
@group(0) @binding(1) var<storage,read> pool:array<Particle>;
@group(0) @binding(2) var<storage,read> visible:array<u32>;
@group(0) @binding(3) var surface:texture_2d<f32>;
struct Out {
  @builtin(position) position:vec4f,
  @location(0) local:vec2f,
  @location(1) color:vec4f,
  @location(2) shape:vec3f,
};
@vertex fn vs(@builtin(vertex_index) idx:u32,@builtin(instance_index) instance:u32)->Out{
  let uv=array<vec2f,6>(vec2f(-1.,-1.),vec2f(1.,-1.),vec2f(-1.,1.),vec2f(-1.,1.),vec2f(1.,-1.),vec2f(1.,1.))[idx];
  let p=pool[visible[instance]];
  let c=f.vp*vec4f(p.pos,1.);
  let k=p.life/p.duration;
  let turn=p.seed*12.+(p.duration-p.life)*(4.+p.seed*13.);
  var axis=vec2f(cos(turn),sin(turn));
  var offset=vec2f(0.);
  let dims=f.screen.xy;
  let width=clamp(f.style.w*p.radius*dims.y/c.w,1.25,31.);
  var tint=p.tint;
  var blend=smoothstep(.0,.22,k)*smoothstep(.36,1.85,c.w)*(1.-smoothstep(97.,216.,c.w));
  if(p.kind==0.){
    let trail=f.vp*vec4f(p.pos-p.vel*.038,1.);
    let dv=(c.xy/c.w-trail.xy/max(.1,trail.w))*dims*.5;
    axis=dv/max(length(dv),.001);
    offset=axis*min(45.,length(dv))*(uv.x-1.);
    tint=mix(p.tint*vec3f(.9,.31,.12),p.tint+vec3f(.4,.32,.16),k);
    blend*=k*f.style.y;
  }else if(p.kind==2.){
    let glint=pow(max(0.,sin(turn)),12.);
    tint=mix(p.tint*.64,vec3f(.97,1.,1.),glint);
    blend*=.55+.43*glint;
  }else if(p.kind==3.){
    blend*=.58;
  }else if(p.kind==1.){
    tint*=.81+.28*sin(turn);
  }
  let ratio=select(.45+.27*p.seed,1.,p.kind==4.);
  offset+=(axis*uv.x+vec2f(-axis.y,axis.x)*uv.y*ratio)*width;
  var out:Out;
  out.position=vec4f(c.xy+offset*c.w/dims,(c.z+c.w)*.5,c.w);
  out.color=vec4f(tint,blend);
  out.local=uv;
  out.shape=vec3f(p.kind,c.w,p.seed);
  return out;
}
@fragment fn fs(in:Out)->@location(0) vec4f{
  let coord=vec2i(in.position.xy*f.screen.xy/f.range.zw);
  let z=meters(textureLoad(surface,coord,0).a);
  let open=smoothstep(-.016,.022,(z-in.shape.y)/max(1.,z));
  let v=in.local;
  var a=in.color.a*open;
  if(in.shape.x==0.){
    a*=smoothstep(-1.,.7,v.x)*(1.-abs(v.y));
  }else if(in.shape.x==4.){
    a*=1.-smoothstep(.03,1.,dot(v,v));
  }else{
    let face=max(abs(v.x+.29*v.y),abs(v.y-.33*v.x));
    a*=1.-smoothstep(.62+.23*in.shape.z,1.05,face);
  }
  return vec4f(in.color.rgb,a);
}`;

// Düşük çözünürlüklü ışık ve temas gölgesi aynı komşulara bakar.
// Renk saçılması ve görünürlük ayrı kanallarda tam ekrana taşınır.
export const lighting=frame+`
@group(0) @binding(1) var surface:texture_2d<f32>;
@group(0) @binding(2) var reduced:texture_storage_2d<rgba16float,write>;
fn sampleAt(p:vec2i)->vec4f{
  return textureLoad(surface,clamp(p,vec2i(0),vec2i(f.screen.xy)-1),0);
}
fn bright(c:vec3f)->vec3f{
  let peak=max(c.r,max(c.g,c.b));
  return c*max(0.,peak-.73)*smoothstep(.7,.96,peak);
}
@compute @workgroup_size(8,8)
fn diffuse(@builtin(global_invocation_id) tid:vec3u){
  let dim=textureDimensions(reduced);
  if(any(tid.xy>=dim)){return;}
  let uv=(vec2f(tid.xy)+.5)/vec2f(dim);
  let p=vec2i(uv*f.screen.xy);
  let base=sampleAt(p);
  let z=meters(base.a);
  let radius=clamp(f.style.w*f.screen.y/(.17*z+3.),4.,24.);
  var shade=0.;
  var glow=bright(base.rgb)*2.;
  let taps=select(3,6,f.style.x<.5);
  var axis=vec2f(.56,.83);
  for(var i=0;i<taps;i++){
    let d=vec2i(round(axis*radius*(.19+.81*f32(i)/f32(taps))));
    let pos=sampleAt(p+d);
    let neg=sampleAt(p-d);
    glow+=bright(pos.rgb)+bright(neg.rgb);
    let slope=(vec2f(z)-vec2f(meters(pos.a),meters(neg.a)))/max(.19,z*.12);
    let cavity=max(0.,slope.x+slope.y-.19);
    shade+=min(1.,cavity)*(1.-smoothstep(.7,1.9,max(abs(slope.x),abs(slope.y))));
    axis=vec2f(-.737*axis.x-.675*axis.y,.675*axis.x-.737*axis.y);
  }
  let occ=min(.31,shade*.52/f32(taps))*smoothstep(.4,1.5,z)*(1.-smoothstep(52.,108.,z));
  textureStore(reduced,vec2i(tid.xy),vec4f(glow/f32(2*taps+2),occ));
}`;

// Komşu derinlikler ile ışını karşılaştır. Sabit adım sayısı ve azaltılmış
// çözünürlük, ıslak bir meydanın bütün ekranı kapladığı durumu sınırlar.
export const transport=frame+reconstruct+`
@group(0) @binding(1) var color:texture_2d<f32>;
@group(0) @binding(2) var previous:texture_2d<f32>;
@group(0) @binding(3) var outputMap:texture_storage_2d<rgba16float,write>;
fn sampleScene(uv:vec2f)->vec4f{
  let xy=vec2i(clamp(uv*f.screen.xy,vec2f(0.),f.screen.xy-1.));
  return textureLoad(color,xy,0);
}
fn inside(uv:vec2f)->bool{return all(uv>vec2f(.001))&&all(uv<vec2f(.999));}
@compute @workgroup_size(8,8)
fn trace(@builtin(global_invocation_id) id:vec3u){
  let size=textureDimensions(outputMap);
  if(any(id.xy>=size)){return;}
  let uv=(vec2f(id.xy)+.5)/vec2f(size);
  let base=sampleScene(uv);
  let z=meters(base.a);
  let origin=worldAt(uv,z);
  let view=normalize(origin-f.camera[3].xyz);
  let noise=fract(52.982*fract(dot(vec2f(id.xy),vec2f(.06711,.00584)))+f.sun.w);
  let px=1./f.screen.xy;
  var extra=vec3f(0.);
  // Yüzeyin yakınındaki parlak renk, yalnızca aynı derinlik
  // aralığındaki komşu yüzeylere yansısın.
  if(z>.6 && z<68.){
    let theta=noise*6.283185;
    var dir=vec2f(cos(theta),sin(theta))*px*clamp(f.screen.y*.6/z,3.,27.);
    for(var i=0;i<4;i++){
      let nearby=sampleScene(uv+dir);
      let dz=abs(z-meters(nearby.a));
      let gate=1.-smoothstep(.17,1.+.085*z,dz);
      extra+=max(vec3f(0.),nearby.rgb-base.rgb-.08)*gate*.033;
      dir=vec2f(-dir.y,dir.x);
    }
    // Dünya uzayında yukarı bakan zemin ile yağmurda gerçek çevre
    // nesnelerinin kesişimini ara. Ekrandan çıkan ışın ortam küpüne kalır.
    if(f.weather.x>.04 && view.y<-.016 && origin.y<1.2 && origin.y>-.6){
      let footprint=vec2f(4.,4.)*px;
      let x=uv+vec2f(footprint.x,0.);
      let y=uv+vec2f(0.,footprint.y);
      let east=worldAt(x,meters(sampleScene(x).a));
      let south=worldAt(y,meters(sampleScene(y).a));
      let flat=1.-smoothstep(.07,.26,max(abs(east.y-origin.y),abs(south.y-origin.y)));
      let reflection=reflect(view,vec3f(0.,1.,0.));
      let fresnel=pow(max(.0,1.+view.y),3.);
      var stepLength=.18+.21*noise;
      let steps=select(6,11,f.style.x<.5);
      for(var i=0;i<steps;i++){
        let q=f.vp*vec4f(origin+reflection*stepLength,1.);
        let pos=projectUV(q);
        if(q.w<.1||!inside(pos)){break;}
        let hit=sampleScene(pos);
        let gap=q.w-meters(hit.a);
        if(gap>.014&&gap<.25+stepLength*.32){
          let edge=min(pos,1.-pos);
          let fade=smoothstep(.0,.12,min(edge.x,edge.y))*(1.-smoothstep(33.,68.,z));
          extra+=(hit.rgb-base.rgb)*(.06+.31*fresnel)*flat*f.weather.x*fade;
          break;
        }
        stepLength=stepLength*1.49+.18;
      }
    }
  }
  // Hacimsel ışık için güneş doğrultusunda derinlikle maskelenmiş
  // örnekler. Yakın silah ve ellerin üzerine ışık sızdırma.
  let toSun=f.projection.zw-uv;
  let angle=dot(view,f.sun.xyz);
  if(angle>.52 && z>2. && f.weather.y>0.){
    var visible=0.;
    let count=select(5,9,f.style.x<.5);
    for(var i=0;i<count;i++){
      let u=(f32(i)+noise)/f32(count);
      let p=uv+toSun*u*.78;
      if(!inside(p)){break;}
      visible+=smoothstep(.968,.997,sampleScene(p).a)*(1.-.56*u);
    }
    let strength=visible/f32(count)*pow(max(0.,angle),8.)*smoothstep(2.,43.,z);
    extra+=mix(vec3f(1.,.9,.7),vec3f(1.,.5,.24),f.weather.z)*strength*f.weather.y*.23;
  }
  // Önceki ışığın geldiği dünya noktasını tekrar izdüşür. Derinlik
  // değişiminde, kadraj dışına çıkıldığında veya kesmede geçmişi reddet.
  let old=f.previousVP*vec4f(origin,1.);
  let back=projectUV(old);
  if(f.weather.w>.5 && old.w>.2 && inside(back) && z<390.){
    let last=textureLoad(previous,vec2i(back*vec2f(size)),0);
    let conf=1.-smoothstep(.013,.05,abs(last.a-old.w)/old.w);
    let motion=1.-smoothstep(.01,.1,length(uv-back));
    let limited=clamp(last.rgb,extra-.045,extra+.045);
    extra=mix(extra,limited,.73*conf*motion);
  }
  textureStore(outputMap,vec2i(id.xy),vec4f(extra,z));
}`;

export const compose=frame+`
@group(0) @binding(1) var surface:texture_2d<f32>;
@group(0) @binding(2) var light:texture_2d<f32>;
@group(0) @binding(3) var linearClamp:sampler;
@group(0) @binding(4) var indirectMap:texture_2d<f32>;
@vertex fn vs(@builtin(vertex_index) n:u32)->@builtin(position) vec4f{
  return vec4f(array<vec2f,3>(vec2f(-1.,-1.),vec2f(3.,-1.),vec2f(-1.,3.))[n],0.,1.);
}
fn sampleAt(uv:vec2f)->vec4f{return textureSampleLevel(surface,linearClamp,uv,0.);}
fn luma(c:vec3f)->f32{return dot(c,vec3f(.2126,.7152,.0722));}
@fragment fn fs(@builtin(position) frag:vec4f)->@location(0) vec4f{
  let px=1./f.screen.xy;
  var uv=frag.xy/f.range.zw;
  let origin=sampleAt(uv);
  let depth=meters(origin.a);
  if(f.ring.w>0.){
    let delta=(uv-f.ring.xy)*vec2f(f.screen.x/f.screen.y,1.);
    let r=length(delta);
    let fall=1.-smoothstep(.0,.016+f.ring.z*.13,abs(r-f.ring.z));
    let uncovered=smoothstep(f.range.x*.78,f.range.x,depth);
    uv+=delta*(fall*uncovered*f.ring.w/max(r,.003));
  }
  if(f.hot.w>0. && depth>f.hot.w-.55){
    let p=(uv-f.hot.xy)*vec2f(f.screen.x/f.screen.y,1.)/f.hot.z;
    let radius=length(p+vec2f(0.,.34));
    if(radius<1.){
      let shift=sin(p.y*19.+f.screen.w*13.)+cos(p.x*17.-p.y*11.-f.screen.w*7.);
      uv+=vec2f(shift,-.44*sin(shift*2.))*px*(1.-smoothstep(.13,1.,radius))*1.42;
    }
  }
  var color=sampleAt(uv).rgb;
  let dx=vec2f(px.x,0.);
  let dy=vec2f(0.,px.y);
  let l=sampleAt(uv-dx).rgb;
  let r=sampleAt(uv+dx).rgb;
  let b=sampleAt(uv+dy).rgb;
  let t=sampleAt(uv-dy).rgb;
  let lo=min(min(l,r),min(b,t));
  let hi=max(max(l,r),max(b,t));
  let contrast=luma(hi-lo);
  let detail=color-(l+r+t+b)*.25;
  let sharp=f.style.z*(1.-smoothstep(.08,.36,contrast));
  color=clamp(color+detail*sharp,min(lo,color),max(hi,color));
  if(contrast>.17){
    let edge=vec2f(luma(b-t),luma(l-r));
    let ds=edge*px*.61/max(.001,length(edge));
    color=mix(color,(sampleAt(uv+ds).rgb+sampleAt(uv-ds).rgb)*.5,.38);
  }
  let halo=textureSampleLevel(light,linearClamp,uv,0.);
  let spread=vec2f(.008*f.screen.y/f.screen.x,.008);
  var glow=halo.rgb;
  if(f.style.x<.5){
    let other=vec2f(spread.x,-spread.y);
    glow=glow*.48+.13*(textureSampleLevel(light,linearClamp,uv+spread,0.).rgb+
      textureSampleLevel(light,linearClamp,uv-spread,0.).rgb+
      textureSampleLevel(light,linearClamp,uv+other,0.).rgb+
      textureSampleLevel(light,linearClamp,uv-other,0.).rgb);
  }
  let cover=1.-halo.a*select(.68,1.,f.style.x<.5);
  color*=mix(vec3f(1.),vec3f(cover),vec3f(1.,.96,.89));
  color+=glow*(1.-color*.76)*(.49*f.style.y);
  if(f.style.x<2.){
    let bounce=textureSampleLevel(indirectMap,linearClamp,uv,0.);
    let matchZ=1.-smoothstep(.035,.18,abs(bounce.a-depth)/max(.2,depth));
    color+=bounce.rgb*matchZ*f.style.y;
  }
  return vec4f(color,1.);
}`;

// Kırılan cam ve beton gerçek kalınlığa sahip dört yüzlü parçalar.
// Ek bir model tamponu kullanmadan dönmeyi, yüz normalini ve kenar
// parlamasını parçacığın doğum anı ile tohumundan türet.
export const solids=frame+debris+`
@group(0) @binding(1) var<storage,read> pool:array<Particle>;
@group(0) @binding(2) var<storage,read> indices:array<u32>;
@group(0) @binding(3) var surface:texture_2d<f32>;
struct Solid {
  @builtin(position) pos:vec4f,
  @location(0) tint:vec4f,
  @location(1) eye:f32
}
fn rotate(p:vec3f,axis:vec3f,angle:f32)->vec3f{
  let c=cos(angle);
  return p*c+cross(axis,p)*sin(angle)+axis*dot(axis,p)*(1.-c);
}
@vertex fn vs(@builtin(vertex_index) j:u32,@builtin(instance_index) i:u32)->Solid{
  let p=pool[indices[arrayLength(&indices)/2u+i]];
  let corners=array<vec3f,4>(vec3f(-1.,-.45,-.82),vec3f(1.29,-.22,-.45),
    vec3f(-.12,-.39,.94),vec3f(-.46,1.,.13));
  let list=array<u32,12>(0,1,2,0,3,1,0,2,3,1,3,2);
  let a=j/3u*3u;
  let glass=p.kind==2.;
  let size=vec3f(1.,select(.68,.07,glass),.53+.59*p.seed)*p.radius;
  let x=corners[list[a]]*size;
  let y=corners[list[a+1u]]*size;
  let z=corners[list[a+2u]]*size;
  let axis=normalize(vec3f(.31,p.seed-.4,.63-.4*p.seed));
  let angle=p.seed*16.+(p.duration-p.life)*(6.+15.*p.seed);
  let n=rotate(normalize(cross(y-x,z-x)),axis,angle);
  let v=normalize(f.camera[3].xyz-p.pos);
  let vertex=p.pos+rotate(corners[list[j]]*size,axis,angle);
  let clip=f.vp*vec4f(vertex,1.);
  let daylight=mix(.3,1.,f.weather.y);
  let ndl=max(.0,dot(n,f.sun.xyz));
  let rim=pow(1.-abs(clamp(dot(n,v),-1.,1.)),3.);
  let shine=pow(max(0.,dot(reflect(-v,n),f.sun.xyz)),32.);
  var tint=p.tint*(.52+(.34+.49*ndl)*daylight);
  if(glass){tint=p.tint*(.48+.59*rim)+vec3f(shine*daylight);}
  let alpha=smoothstep(.0,.19,p.life)*smoothstep(.32,1.6,clip.w)*select(1.,.52+.45*rim,glass);
  return Solid(vec4f(clip.xy,(clip.z+clip.w)*.5,clip.w),vec4f(tint,alpha),clip.w);
}
@fragment fn fs(v:Solid)->@location(0) vec4f{
  let xy=vec2i(v.pos.xy*f.screen.xy/f.range.zw);
  let depth=meters(textureLoad(surface,xy,0).a);
  let mask=smoothstep(-.018,.02,(depth-v.eye)/max(.6,depth));
  return vec4f(v.tint.rgb,v.tint.a*mask);
}`;

// Yumruk ve tekme yayını iki eklem örneği arasında eğriyle tamamla.
// Ekran düzlemindeki teğet, farklı kamera açılarında izi okunur tutar.
export const trails=frame+`
struct Pose { color:vec4f, joint:array<vec4f,3> }
@group(0) @binding(1) var<storage,read> poses:array<Pose>;
@group(0) @binding(2) var surface:texture_2d<f32>;
struct Arc {
  @builtin(position) pos:vec4f,
  @location(0) color:vec4f,
  @location(1) coords:vec2f
}
fn sampleID(offset:i32)->u32{
  return u32((i32(f.motion.x)+16-clamp(offset,0,i32(f.motion.y)-1))%16);
}
@vertex fn vs(@builtin(vertex_index) id:u32,@builtin(instance_index) limb:u32)->Arc{
  let i=i32(id/18u);
  let uv=array<vec2f,6>(vec2f(0.,-1.),vec2f(1.,-1.),vec2f(0.,1.),vec2f(0.,1.),vec2f(1.,-1.),vec2f(1.,1.))[id%6u];
  let t=(f32((id/6u)%3u)+uv.x)/3.;
  let a=poses[sampleID(i-1)].joint[limb];
  let b=poses[sampleID(i)].joint[limb];
  let c=poses[sampleID(i+1)].joint[limb];
  let d=poses[sampleID(i+2)].joint[limb];
  let start=poses[sampleID(i)].color;
  let end=poses[sampleID(i+1)].color;
  let age=f.screen.w-mix(start.a,end.a,t);
  let speed=length(b.xyz-c.xyz)/max(.003,start.a-end.a);
  if(speed>166.||age>.21||max(b.w,c.w)<.002){
    return Arc(vec4f(-2.,-2.,0.,1.),vec4f(0.),vec2f(0.));
  }
  let u=(c.xyz-a.xyz)*.5;
  let v=(d.xyz-b.xyz)*.5;
  let p=2.*(b.xyz-c.xyz)+u+v;
  let q=3.*(c.xyz-b.xyz)-2.*u-v;
  let point=b.xyz+t*(u+t*(q+t*p));
  let tangent=u+t*(2.*q+t*3.*p);
  let clip=f.vp*vec4f(point,1.);
  let delta=f.vp*vec4f(tangent,0.);
  let dir=(delta.xy*clip.w-clip.xy*delta.w)*f.screen.xy;
  let across=vec2f(-dir.y,dir.x)/max(.0001,length(dir));
  let radius=mix(b.w,c.w,t)*(1.-smoothstep(.0,.14,age));
  let offset=uv.y*across*radius*f.style.w*f.screen.y/f.screen.xy;
  let alpha=.62*smoothstep(2.,11.,speed)*smoothstep(.0,.053,radius)*smoothstep(.63,1.8,clip.w);
  return Arc(vec4f(clip.xy+offset,(clip.z+clip.w)*.5,clip.w),vec4f(start.rgb,alpha),vec2f(uv.y,clip.w));
}
@fragment fn fs(a:Arc)->@location(0) vec4f{
  let pos=vec2i(a.pos.xy*f.screen.xy/f.range.zw);
  let z=meters(textureLoad(surface,pos,0).a);
  let strength=1.-smoothstep(.0,1.,abs(a.coords.x));
  let mask=smoothstep(-.012,.016,(z-a.coords.y)/max(1.,z));
  return vec4f(mix(a.color.rgb,vec3f(1.),.51*strength*strength),a.color.a*mask*strength);
}`;
