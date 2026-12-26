// Pulse · omuz başına üç namlu, salvolu geri tepme ve koruma kafesi.
export const tempo=1.88;
export function build(m,j,s,{base,shell,light,trim}){
  if(s===1){
    m.joint('rotor',j.elbow1,89,-165,-9);
    m.band(shell,0,31,0,54,112,54,10);
    m.band(trim,0,-31,0,49,18,49,10);
    m.band(base,0,-120,0,46,19,46,10);
    m.band(light,0,-127,0,47,7,47,10);
    for(let i=0;i<5;i++){
      const x=29*Math.cos(i*1.257),z=29*Math.sin(i*1.257);
      m.band(base,x,-96,z,13,147,13,8);
      m.band(trim,x,-164,z,15,19,15,8);
      m.band(light,x,-174,z,9,3,9,8);
    }
  }
  m.joint('kit'+s,j.torso,267*s,618,63);
  m.band(base,0,-16,0,68,88,74,8,.44);
  m.part(0,53,0,-Math.PI/2,0,0,()=>{
    m.band(shell,0,0,0,83,208,75,8,.42);
    m.band(trim,0,74,0,87,27,78,8,.42);
    for(const [x,z] of [[0,32],[-34,-21],[34,-21]]){
      m.band(base,x,107,z,29,17,29,8);
      m.band(light,x,117,z,14,9,14,7);
    }
  });
}
export function move(m){
  const {cast:c,idle:i,fly:f,age:t,guard:g,attack:a}=m;
  const recoil=t<.34?Math.sin(30*t)**4:0;
  m.offset=.019*Math.sin(m.time*6)+.074*f;
  m.rot('torso',.18*recoil+.16*g,-.21*a*m.hand,.07*recoil);
  m.rot('head',-.14*g-.18*recoil);
  for(let s=-1;s<=1;s+=2){
    m.rot('kit'+s,.35*(1-g)-.87*f+.22*recoil,.083*s*c);
    m.rot('arm'+s,-.53*f-.26*c+.08*i,0,s*(.19*g+.08*f));
    m.rot('elbow'+s,.32*i+.21*c);
    m.rot('leg'+s,.22*g+.14*f,.06*s,.12*s*g);
    m.rot('knee'+s,-.42*g-.23*f);
  }
}
export function strike(m){
  const {hand:h,load:l,attack:a,returning:r,kick:k}=m;
  m.rot('arm'+h,-.32*l+.12*r,0,.13*h*r);
  m.rot('elbow'+h,.47*l+.33*r);
  m.rot('hand'+h,-.28*a);
  m.rot('kit'+h,.28*r);
  m.rot('leg1',.58*k);
  m.rot('knee1',-.95*k);
  m.rot('torso',.22*k,0,.15*h*r);
}
export function paint(e,m){
  for(const s of [-1,1]){
    e.on('kit'+s);
    if(m.cast)e.flare(0,.052,-.14,.26+.27*Math.sin(m.age*30)**4,m.cast);
  }
  if(m.shot){
    e.on('rotor');
    e.flare(0,-.19,0,.19+.11*m.cycle,m.shot*m.cycle);
  }
  if(!m.guard)return;
  e.on('root');
  for(let j=-1;j<=1;j++)for(let i=0;i<8;i++){
    const a=i*Math.PI/4+m.time*.83+j*.39;
    let x,y,z;
    for(let k=0;k<=6;k++){
      const b=k*Math.PI/3,u=a+Math.sin(b)*.37,v=.53*j+.31*Math.cos(b);
      const r=Math.sqrt(1-.51*v*v)*.91;
      const xx=r*Math.sin(u),zz=r*Math.cos(u);
      if(k)e.line(x,y,z,xx,v,zz,.017,(.21+.38*m.cast+.18*Math.sin(4*a+m.time*4))*m.guard);
      x=xx;y=v;z=zz;
    }
  }
}
export function sound({ring,air},boost){
  if(boost){air(0,.94,1.35,90,4780,468,.074,4);ring(0,.88,.32,109,868,.067,17,2.3);}
  else{for(const t of [0,.044]){
    air(t,.19,1.12,261,6460,330);ring(t,.39,.64,175,54,.001,89,1.1);
    ring(t,.16,.31,2084,824,.003,311,.8);
  }}
}
