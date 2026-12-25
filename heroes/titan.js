// Titan · kayalar yükselir, gövde yüklenir ve iki yumruk yana ayrılır.
export const tempo=1.22;
export function build(m,j,s,{shell,base,light}){
  m.joint('kit'+s,j['arm'+s],s*73,91,28);
  m.loft(base,[[-52,73,85],[27,103,89],[104,69,58,14,s*28],[170,12,16,38,s*79]],7,.72);
  m.plate(shell,[[0,2,-86],[s*78,-8,-66],[s*117,96,-20],[s*32,114,-41]],32);
  m.line(light,8,[s*38,5,97],[s*68,43,77],[s*43,74,79],[s*72,118,66]);
}
export function move(m){
  const {idle:i,cast:c,fly:f,coil:k,attack:a,hand:h,breath:b,recoil:r}=m;
  m.offset=-.043*i-.12*k-.072*a+.065*r;
  m.rot('torso',-.16*i-.39*k+.31*c-.22*a,.35*a*h,-.14*r);
  m.rot('head',.16*i+.25*k-.12*c,-.21*h*a);
  for(let s=-1;s<=1;s+=2){
    m.rot('kit'+s,-.15*b-.32*f,0,-s*(.14+.55*c+.32*a+.21*f));
    m.rot('arm'+s,(s<0?2.97:0)*f-.73*c-.45*k,.22*s*i,s*(.15*i+.61*c));
    m.rot('elbow'+s,.36*i+1.05*k+.11*f);
    m.rot('leg'+s,.24*i+.52*k,.04*s,s*(.14*c+.08*i));
    m.rot('knee'+s,-.32*i-.87*k);
  }
}
export function strike(m){
  const {hand:h,load:l,attack:a,returning:r,kick:k}=m;
  m.offset-=.11*l+.04*k;
  m.rot('torso',-.22*r+.24*l,.19*h*r,.24*k);
  m.rot('arm'+h,-.61*l-.24*a,0,h*(.41*l+.18*r));
  m.rot('elbow'+h,.64*l+.16*r);
  m.rot('leg1',.41*k+.17*r);
  m.rot('knee1',-.37*k);
}
export function paint(e,m){
  const c=m.cast;
  for(const s of [-1,1]){
    e.on('hand'+s);
    const a=c+.66*m.attack;
    if(a>0)e.flare(0,-.1,0,.45,a);
  }
  if(!c)return;
  e.on('root');
  for(let i=0;i<9;i++){
    const angle=i*2.39996,dx=Math.sin(angle),dz=Math.cos(angle);
    let x=dx*.48,z=dz*.48,y=-.78;
    for(let n=1;n<7;n++){
      const r=.47+n*m.age*1.47,u=dx*r+.11*Math.sin(21*i+n*7),v=dz*r+.17*Math.cos(i*11+n*3);
      const h=-.81+.16*Math.sin(n*7+i);
      e.line(x,y,z,u,h,v,.105-n*.012,c);
      x=u;z=v;y=h;
    }
  }
}
export function sound({shock,ring,rubble,air},boost){
  if(boost){air(0,.8,2.1,34,330,122,.038);rubble(.07,.62,17,.66);ring(.04,.77,.48,84,34);}
  else{shock(0,.64);rubble(.016,.38,19,.98);ring(.012,.46,.66,133,41);}
}
