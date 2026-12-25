// Vega · bilekten açılan çatallı kanca, geriye yatan omuz ve çapraz tekme.
export const tempo=2.53;
export function build(m,j,s,{trim,light,base}){
  m.joint('kit'+s,j.elbow1,58,-231,26*s);
  m.plate(base,[[0,0,-9],[29,-59,-9],[17,-139,-7],[-13,-97,-7],[-14,-14,-9]],16);
  m.bar(trim,[7,-5,0],[27,-88,0],10);
  m.line(light,5,[22,-13,0],[35,-64,0],[19,-128,0]);
}
export function move(m){
  const {cast:c,idle:i,fly:f,attack:a,coil:k,recoil:r,breath:b,hand:h}=m;
  m.offset=.047*Math.sin(m.time*4)*i+.042*a;
  m.rot('torso',-.11*i+.37*r,.19*b*i-.35*c-.42*h*a,.14*i+.23*c);
  m.rot('head',.09*i-.26*r,.14*i+.25*c+.33*h*a);
  m.rot('arm1',.2*i+.3*k,.27*c,-.16*c);
  m.rot('arm-1',.41*i-.71*c+.51*f,-.32*c,-.26*c);
  m.rot('elbow-1',.48*i+.45*c);
  m.rot('leg-1',.43*c+.19*f+.11*a);
  m.rot('knee-1',-.72*c-.54*f);
  m.rot('leg1',-.21*c-.14*i);
  for(let s=-1;s<=1;s+=2)m.rot('kit'+s,-s*(.18+.58*c+.16*a-.16*f));
}
export function strike(m){
  const {hand:h,load:l,attack:a,returning:r,kick:k}=m;
  m.rot('arm'+h,-.16*l,-.31*h*a,h*(.21*l+.14*r));
  m.rot('elbow'+h,.51*r);
  m.rot('hand'+h,.14*a,-.66*h*r);
  m.rot('torso',.08*r,-.48*k,-.52*k);
  m.rot('leg-1',-.14*k,0,-.32*k);
  m.rot('arm1',0,0,.78*k);
}
export function paint(e,m){
  if(!m.cast)return;
  e.on('elbow1');
  const r=.144+.16*m.age;
  for(let i=0;i<3;i++)e.arc(.055,-.28,0,r,m.age*14+i*2.094,1.56,.026,m.cast,'xz');
  e.flare(.06,-.33,0,.31,m.cast);
}
export function sound({air,ring},boost){
  if(boost){air(.01,.49,.91,1060,2300,8900,.068,4);air(.08,.48,.87,510,4610,650,.032);}
  else{air(.012,.24,1,530,8100,910);ring(0,.17,.5,1240,312,.001,253,3);ring(.041,.193,.37,1721,720);}
}
