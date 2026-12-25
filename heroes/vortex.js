// Vortex · hızla geriye katlanan iki kanat, spiral basınç izi.
export const tempo=2.74;
export function build(m,j,s,{shell,trim,light,base}){
  m.joint('kit'+s,j.torso,168*s,483,110);
  for(let i=0;i<2;i++){
    const r=312-i*94,y=151-i*176;
    m.plate(i?base:shell,[[0,-45-i*78,0],[r*s,y,79],[s*(r-86),y-108,61],[s*23,-110-i*75,0]],28);
    m.bar(trim,[0,-45-i*78,0],[r*s,y,82],13);
    m.bar(light,[s*44,-41-i*76,39],[s*(r-12),y-10,110],7);
  }
}
export function move(m){
  const {cast:c,fly:f,attack:a,idle:i,hand:h,bank:b,breath:v}=m;
  m.offset=.036*v*i-.055*c;
  m.rot('torso',-.29*i-.18*c,.38*i-.49*h*a,.26*b-.16*c);
  m.rot('head',.29*i+.16*c,-.29*i,.16*b);
  for(let s=-1;s<=1;s+=2){
    m.rot('kit'+s,-.22*b,0,-s*(.72*f+.44*c-.28*m.brake));
    m.rot('arm'+s,-.28*f+.26*s*i-.28*c,.11*s*f,s*(.32*f+.19*c));
    m.rot('elbow'+s,.64*i-.05*f);
    m.rot('leg'+s,.22*v*s*i+.21*b*s);
    m.rot('knee'+s,-.46*i-.38*c*(s===1));
  }
}
export function strike(m){
  const {hand:h,load:l,attack:a,returning:r,kick:k}=m;
  m.rot('torso',-.19*a,.26*h*r,-.29*k);
  m.rot('arm'+h,-.19*l,0,.28*h*r);
  m.rot('arm'+(-h),-.44*a,0,-.45*h*a);
  m.rot('leg1',.19*r-.33*k);
  m.rot('kit-1',0,0,.39*k+.23*r);
  m.rot('kit1',0,0,-.39*k-.23*r);
}
export function paint(e,m){
  const c=m.cast,k=Math.max(c,m.fly*.55);
  if(!k)return;
  e.on('torso');
  for(const s of [-1,1]){
    let x=.4*s,z=.13,y=.52;
    for(let j=1;j<=22;j++){
      const a=m.time*12-j*.32,r=.37+j*.028;
      const u=Math.cos(a)*r*s,v=.52-j*(.12+.09*c),w=Math.sin(a)*r*s;
      e.line(x,y,z,u,v,w,.062*k,k*(1-j/23));x=u;y=v;z=w;
    }
  }
}
export function sound({air,ring},boost){
  if(boost){for(const t of [0,.061]){
    air(t,.39,.99,170,4900,154,.008);ring(t,.38,.7,224,35);
  }air(.075,.72,1.4,95,1170,210,.09);}
  else{air(0,.135,1.35,636,9040,590);ring(.019,.28,.81,542,48);air(.04,.24,1,164,3001,360);}
}
