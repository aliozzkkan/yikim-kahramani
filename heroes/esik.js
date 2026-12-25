// Eşik · iki bağımsız gök halkası, kapalı maske ve el mühürleri
export const tempo=1.21;
export function helm(m,{base,shell,light,trim}){
  m.loft(shell,[[-115,28,46,-52],[-74,61,84,-24],[-18,87,112],[63,90,104],[121,45,70],[139,6,15]],26,.93);
  for(const s of [-1,1]){
    m.plate(base,[[0,-100,-103],[s*67,-24,-87],[s*77,54,-72],[s*24,114,-70],[0,99,-94]],22);
    m.line(trim,5,[0,-108,-103],[s*69,-28,-94],[s*83,67,-78],[s*38,110,-78]);
    m.plate(trim,[[s*76,2,-39],[s*99,62,-18],[s*129,160,48],[s*77,92,44]],26);
    m.line(light,3,[0,-20,-120],[s*53,25,-103],[s*73,61,-89]);
  }
  m.loft(light,[[-88,1,3,-112],[-9,9,6,-120],[111,2,4,-98]],7);
}
export function build(m,j,s,{light,shell,trim,base}){
  m.at(j['elbow'+s]);
  for(let i=0;i<4;i++)m.band(i===1?light:trim,0,-208-17*i,0,44-i,7,47-i,12);
  m.at(j.torso);
  m.line(trim,7,[s*133,554,-111],[s*62,403,-151],[0,329,-142],[s*99,186,-91]);
  m.plate(light,[[0,467,-162],[s*42,409,-163],[0,344,-156]],9);
  m.plate(shell,[[s*100,161,-98],[s*176,88,-69],[s*185,-146,28],[s*107,-71,-44]],29);
  m.joint('kit'+s,j.torso,0,578,201);
  const r=s===1?391:328,n=m.lite?12:24;
  for(let i=0;i<n;i++){
    if(i%6===5)continue;
    const theta=k=>s*(k/n*2.42-.92);
    const p=k=>[r*Math.cos(theta(k))*s,r*Math.sin(theta(k))*s,0];
    m.bar(i%6===2?light:trim,p(i),p(i+1),11,6);
    if(!m.lite)m.bar(base,p(i).map((x,k)=>k<2?x*.943:0),p(i+1).map((x,k)=>k<2?x*.943:0),6,6);
    if(i%6===1)m.oval(light,...p(i),16,16,13,7);
  }
}
export function move(m){
  const {cast:c,idle:i,breath:b,fly:f}=m;
  m.offset=.039*i*b+.135*c;
  m.rot('torso',.08*i-.23*c,.44*i-.56*c,-.1*b);
  m.rot('head',-.11*i,-.42*i+.39*c,.07*b);
  for(const s of [-1,1]){
    m.rot('kit'+s,.11*b+.35*f,.32*s*b,-s*.45+.15*b+c*2.7*s);
    m.rot('arm'+s,.48*i+.88*c,-s*.32,s*(.37+.59*c+.19*f));
    m.rot('elbow'+s,.47*i+.32*c,0,s*.14);
    m.rot('hand'+s,-.43*i+.34*c,.45*s,-.2*s);
    m.rot('leg'+s,-.1*i+s*.24*c,0,s*.11);
  }
}
export function strike(m){
  m.rot('torso',.32*m.load,-m.hand*.28*m.attack);
  m.rot('arm'+m.hand,.21*m.attack,0,.13*m.returning);
  m.rot('hand'+m.hand,-.37*m.attack);
}
export function paint(e,m){
  const c=Math.max(m.cast,m.shot||0),r=.102+c*.245;
  for(const s of [-1,1]){
    e.on('hand'+s);
    e.flare(0,-.109,0,.114+c*.31,.53+c*.37);
    for(let j=0;j<3;j++){
      const a=m.time*s*2.4+j*2.094;
      e.arc(0,-.109,0,r,a,1.63,.009+c*.014,.74,'xz');
      e.line(r*Math.cos(a),-.109,r*Math.sin(a),r*Math.cos(a+2.094),-.109,r*Math.sin(a+2.094),.012,.5+c*.46);
    }
  }
}
export function sound({ring,air},boost){
  air(0,.48,.56,1130,345,390);
  ring(.013,.45,.7,boost?96:710,boost?691:164,.12,13,16);
  ring(.137,boost?.78:.37,.48,433,boost?66:223,.08,33,21);
}
