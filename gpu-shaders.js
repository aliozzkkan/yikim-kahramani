// Hibrit çizimde renk ve logaritmik göz mesafesi WebGL'den birlikte gelir.
// WebGL izdüşümündeki -1..1 z aralığı yalnızca klip testinde kullanılır.
const frame=`
struct Frame {
  vp: mat4x4f,
  screen: vec4f, // kaynak genişlik, yükseklik, dt, saat
  style: vec4f,  // ayrıntı, ışık şiddeti, keskinlik, izdüşüm ölçeği
  ring: vec4f,   // ekran konumu, yarıçap ve sapma
  range: vec4f,  // dalga uzaklığı, taranan parçacık sayısı
}
@group(0) @binding(0) var<uniform> f: Frame;
fn meters(a:f32)->f32 {
  return .1 * exp2(clamp((a-.32)*17.647059,0.,12.));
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
export const simulate=frame+debris+`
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
@group(0) @binding(4) var<storage,read_write> args:Args;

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
    p.vel+=(vec3f(.62+cos(swirl),.18+sin(swirl)*.44,sin(swirl))-p.vel)*min(1.,dt*2.3);
  }else{
    let drag=select(.37,1.48,p.kind==0.||p.kind==4.);
    p.vel.x*=1./(1.+dt*drag);
    p.vel.z*=1./(1.+dt*drag);
    p.vel.y-=p.gravity*dt;
  }
  p.pos+=p.vel*dt;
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
  let slot=atomicAdd(&args.instances,1u);
  visible[slot]=i;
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

export const compose=frame+`
@group(0) @binding(1) var surface:texture_2d<f32>;
@group(0) @binding(2) var light:texture_2d<f32>;
@group(0) @binding(3) var linearClamp:sampler;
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
  return vec4f(color,1.);
}`;
