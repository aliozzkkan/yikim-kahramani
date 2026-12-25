// Hüküm · üç yarıklı miğfer ve eklemleri çevreleyen pistonlar
export const tempo=1.57;
export function helm(m,{base,shell,trim,light}){
  m.loft(shell,[[-132,55,72,-44],[-97,89,99,-24],[24,111,118],[109,99,101],[140,63,72]],10,.49);
  m.plate(base,[[-84,51,-115],[84,51,-115],[65,-91,-136],[0,-127,-133],[-65,-91,-136]],36);
  for(let k=-1;k<=1;k++){
    const x=37*k;
    m.line(light,8,[x,21,-130],[x,-64+19*Math.abs(k),-143]);
    m.plate(trim,[[x-14,112,-106],[x+14,112,-106],[x+12,56,-139],[x-12,56,-139]],36);
  }
  for(const s of [-1,1]){
    m.line(trim,13,[0,35,-144],[s*89,67,-127],[s*111,47,-21]);
    m.line(trim,7,[0,-128,-139],[s*73,-87,-137],[s*91,-34,-122]);
    m.oval(base,s*109,-7,-7,22,47,53,10);
  }
}
export function build(m,j,s,{base,trim,shell,light}){
  m.at(j.torso);
  for(let i=0;i<3;i++)m.plate(i===1?trim:shell,[[s*12,507-i*55,-175],[s*207,555-i*42,-131],[s*185,488-i*47,-140],[s*43,438-i*55,-163]],77);
  if(s===1)m.part(0,397,-182,Math.PI/2,0,0,()=>{
    m.band(trim,0,0,0,77,27,77,6);
    m.band(base,0,-16,0,65,11,65,6);
    m.band(light,0,-27,0,51,13,51,6);
  });
  m.at(j['arm'+s]);
  m.loft(shell,[[-96,121,126],[14,164,151],[103,133,128],[119,97,112]],10,.45);
  m.band(trim,0,-45,0,160,26,154,10,.5);
  for(let i=0;i<3;i++)m.bar(light,[s*(38+i*32),-9,-154],[s*(38+i*32),66,-146],6,6);
  m.joint('kit'+s,j['elbow'+s],s*54,-123,12);
  m.loft(base,[[-142,80,82],[-90,99,121],[67,112,122],[109,87,99]],9,.57);
  for(let i=0;i<4;i++)m.band(i===2?light:trim,0,-105+41*i,0,108,13,125,9,.54);
  m.oval(shell,82*s,0,0,36,127,102,9,.5);
  m.bar(light,[s*119,63,-2],[s*119,-73,-2],13,6);
}
export function move(m){
  const {cast:c,idle:i,load:l,breath:b,brake:k}=m;
  m.offset=-.04*i-.08*c-.038*k;
  m.rot('torso',-.12*i+.23*c-.32*l,.21*b*i);
  m.rot('head',-.09*c,-.24*i*b);
  for(const s of [-1,1]){
    m.rot('arm'+s,.1*i+(s>0?2.01:.34)*c,-s*.19,s*(.28+.18*c));
    m.rot('elbow'+s,.25*i+.67*l+.22*c);
    m.rot('kit'+s,.41*m.fly,s*(.22*b+1.48*c),0);
    m.rot('leg'+s,.08*i,0,s*.14);
  }
}
export function strike(m){
  m.rot('torso',-.29*m.load+.15*m.attack,m.hand*.27*m.attack);
  m.rot('arm'+m.hand,.27*m.attack);
  m.rot('kit'+m.hand,0,m.attack*m.hand*1.57);
}
export function paint(e,m){
  const c=m.cast;
  e.on('torso');e.flare(0,.397,-.224,.13+c*.46,.48+.42*c);
  for(const s of [-1,1]){
    e.on('kit'+s);
    for(let j=0;j<3;j++){
      const a=j*Math.PI*2/3+s*m.time*1.8;
      e.arc(0,-.116,0,.118+c*.15,a,1.54,.015,.6+.39*c,'xz');
    }
  }
}
export function sound({air,shock,ring},boost){
  air(.012,.27,.8,124,1860,148);
  ring(0,.43,.72,317,54,.008,99,6);
  for(let i=0;i<(boost?3:1);i++)ring(.06+i*.23,.31,.6,142,31,.013,17,3);
  if(boost)shock(.11,.85);
}
