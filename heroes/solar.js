// Solar · omuzlardan açılan altın güneş kanatları ve doğrusal ışık.
export const tempo=1.68;
export function build(m,j,s,{trim,light,shell}){
  m.joint('kit'+s,j.torso,s*186,581,88);
  for(let i=0;i<3;i++){
    const h=174-29*i,x=s*(92+i*46);
    m.plate(trim,[[0,0,-8],[x*.35,h*.69,-6],[x,h-39*i,5],[s*(39+9*i),-27,4]],18);
    m.bar(light,[s*26,17,21],[x*.88,h*.88-i*32,20],5);
  }
  m.oval(shell,0,0,0,53,38,41,9);
  m.band(trim,0,0,0,54,12,42,9);
}
export function move(m){
  const {cast:c,fly:f,coil:k,attack:a,breath:b,hand:h}=m;
  m.offset=.055*c+.019*b*m.idle;
  m.rot('torso',.09*m.idle+.17*k-.26*c,-.32*h*a,.06*b);
  m.rot('head',-.12*m.idle+.19*c,.23*a*h);
  for(let s=-1;s<=1;s+=2){
    m.rot('kit'+s,-.35*f-.27*c,0,-s*(.63*c+.13*f+.06*b));
    m.rot('arm'+s,.29*k-.37*c-.33*f*(s<0),0,s*(.21*c+.12*m.idle));
    m.rot('elbow'+s,.39*k+.17*c+.18*a*(s!==h));
    m.rot('leg'+s,.11*s*m.idle+.19*s*c);
  }
}
export function strike(m){
  const {hand:h,load:l,attack:a,returning:r,kick:k}=m;
  m.rot('arm'+h,-.29*l,.12*h*a,.12*h*r);
  m.rot('elbow'+h,.56*l+.19*r);
  m.rot('arm'+(-h),.54*a,0,-.11*h*r);
  m.rot('torso',-.12*k,-.17*k,.12*r*h);
  m.rot('knee1',-.55*k);
}
export function paint(e,m){
  const c=m.cast,t=m.age;
  for(const s of [-1,1]){
    e.on('kit'+s);
    e.flare(s*.09,.12,.071,.042+.13*c,.6+.4*c);
    if(m.fly>.25){
      // Kanat uçlarının ardında basınç izi. Yerel +Y, uçuşta ileri bakar.
      const length=.29+.83*m.fly,lean=.11*m.bank;
      e.line(s*.152,.10,.106,s*.165+lean,.1-length,.155,.023,m.fly*.53);
      e.line(s*.222,.03,.116,s*.237+lean,.03-length*.57,.159,.013,m.fly*.42);
    }
    if(m.attack>.08&&m.hand===s){
      e.on('hand'+s);
      e.arc(0,-.056,-.015,.083,m.time*11,4.4,.016,m.attack*.75,'xz');
    }
  }
  if(!c)return;
  e.on('torso');
  const rise=Math.min(1,t*7);
  e.flare(0,.47+.22*rise,-.195,.11+.075*rise,c*(1-rise*.45));
  for(const s of [-1,1])
    e.line(s*.152,.44,-.163,0,.5+.19*rise,-.19,.014,c);
  e.on('head');
  for(let i=0;i<3;i++)e.arc(0,0,-.27-.85*i*t,.16+.145*i+.26*t,t*6+i*2,5.4,.025,c);
  for(let i=0;i<10;i++){
    const a=i*Math.PI/5-t*2.3,r=.33+.28*t;
    e.line(r*Math.sin(a),r*Math.cos(a),-.49,r*1.36*Math.sin(a),r*1.36*Math.cos(a),-.58,.034,c);
  }
  e.flare(0,0,-.27,.49,c*.83);
}
export function sound({ring,air},boost){
  if(boost){air(0,.65,1,420,980,8400,.059);ring(.012,.53,.28,355,1492,.044,36,.6);}
  else{ring(0,.27,.72,520,82,.003,55,1.6);air(.014,.29,1.3,620,6400,630);}
}
