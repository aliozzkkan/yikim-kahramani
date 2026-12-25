// Volta · asa çevresinde dönen kristaller ve boş ele sıçrayan arklar.
export const tempo=1.43;
export function build(m,j,s,{light,trim,shell}){
  m.joint('kit'+s,j.hand1,0,-25,-414);
  const x=s*131;
  m.loft(trim,[[-31,2,2,0,x],[0,27,21,0,x],[31,2,2,0,x]],5);
  m.loft(light,[[-61,1,1,0,x],[0,16,24,0,x],[61,1,1,0,x]],5);
  m.band(shell,x,0,0,29,9,25,5);
}
export function move(m){
  const {cast:c,fly:f,idle:i,breath:b,attack:a,recoil:r}=m;
  m.offset=.053*b*i+.095*c;
  m.rot('torso',.14*i+.18*c,-.24*i+.41*c,.08*b+.23*a);
  m.rot('head',-.08-.17*c,.22*i-.27*c,-.16*a);
  m.rot('arm1',.35*i+.85*c-.16*f,0,.42*i+.26*c);
  m.rot('hand1',-.42*i+.74*c+.46*r,0,.22*a);
  m.rot('elbow1',.32*i+.18*c);
  m.rot('arm-1',.29*i+1.02*c,0,-.46*i-.55*c);
  m.rot('leg1',.22*c-.14*i);
  m.rot('knee1',-.36*c-.31*i);
  for(let s=-1;s<=1;s+=2)m.rot('kit'+s,0,.48*s*f,.56*b+c*2.3+1.26*f+.33*f*Math.sin(m.time*7));
}
export function strike(m){
  const {hand:h,load:l,attack:a,returning:r,kick:k}=m;
  m.rot('torso',.14*l,.31*h*r+.22*k,.12*a);
  m.rot('arm1',-.35*l,.47*h*a,.36*r);
  m.rot('hand1',.66*l-.37*r,.75*h*a,.4*r);
  m.rot('arm-1',.42*k,0,-.29*k);
  m.rot('knee1',-.55*k);
}
export function paint(e,m){
  e.on('hand1');
  const c=m.cast,t=m.time;
  e.flare(0,-.025,-.414,.18+.46*c,.73);
  for(let i=0;i<3;i++)e.arc(0,-.025,-.414,.143+.26*c,t*2.2+i*2.094,1.64,.019+.034*c,.63+.37*c);
  if(!c)return;
  for(let i=0;i<5;i++){
    const a=i*1.257+t*3;
    let x=0,y=-.025,z=-.414;
    for(let j=1;j<12;j++){
      const r=.071*j, n=Math.floor(t*27)+j*67+i*7;
      const u=Math.cos(a)*r+.125*Math.sin(n),v=Math.sin(a)*r+.11*Math.cos(n*.37),w=-.41-.09*j+.14*Math.sin(n*1.7);
      e.line(x,y,z,u,v,w,.052-.0024*j,c);
      x=u;y=v;z=w;
    }
  }
  e.on('hand-1');e.flare(0,-.06,0,.45,c);
}
export function sound({arc,ring,air},boost){
  if(boost){for(let i=0;i<4;i++)arc(.083*i,.73-i*.1);air(.1,.68,1.7,56,1910,211);}
  else{arc(.003,.7);ring(.033,.36,.71,321,52,.002,240,5);arc(.087,.29);}
}
