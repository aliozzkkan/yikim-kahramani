// Süslemeler bağımsız bir sahne katmanı değildir. Girişin kemeri kirişe,
// balkonlar, kartuşlar ve kat silmeleri ilgili duvar paneline bağlıdır.
import {Color,Vector3,Quaternion} from './vendor/three.module.min.js';
const ivory=new Color(0xf1e1bf),stone=new Color(0xb79c78),iron=new Color(0x202526);
const brass=new Color(0xc9a465),glow=new Color(3.9,2.37,1.06),axis=new Vector3(0,0,1);
const V=(x,y,z)=>new Vector3(x,y,z);
function turned(q,a){
  return q.clone().multiply(new Quaternion().setFromAxisAngle(axis,a));
}
const pi=Math.PI,up=V(0,1,0),pitch=V(1,0,0);
const limestone=new Color(0xece5d9),burgundy=new Color(0x681726);
const tilt=(q,axis,a)=>q.clone().multiply(new Quaternion().setFromAxisAngle(axis,a));
export function passageArch(B,beam,pos,q,out,attach,extra){
  const box=(x,y,z,w,h,d,c,r=q,m='deco')=>attach(beam,m,V(x,y,z*out).applyQuaternion(q).add(pos),
    r,V(w,h,d),c);
  // Demir kapının arkasındaki geçiş iki yönde de açık.
  for(const s of [-1,1]){
    for(let i=0;i<7;i++)box(s*(1.03+.082*i),-.14,.09,.038,2.55,.06,iron);
    for(const y of [-1.31,-.31,.99,1.12])box(s*1.29,y,.1,.55,.071,.095,iron);
    for(const x of [1.78,2.29]){
      box(s*x,-.94,.48,.52,.89,.66,limestone);
      for(let n=0;n<3;n++)box(s*x,.93,.53,.343,2.85,.202,limestone,tilt(q,up,n*pi/3));
      for(const [y,w,h] of [[-.47,.43,.102],[2.19,.39,.09],[2.44,.49,.165],[2.75,.58,.18],[2.93,.66,.11]]){
        box(s*x,y,.55,w,h,w,limestone);
      }
      for(const a of [-1,0,1])box(s*x+a*.105,2.24,.739,.086,.319,.11,ivory,turned(q,-a*.34));
    }
    // Aplik kolları, ferforje kıvrım ve opal cam.
    box(s*1.68,.94,.85,.075,.96,.101,iron);
    box(s*1.68,1.25,1.01,.11,.062,.42,iron);
    for(let k=-2;k<=2;k++){
      const w=.306*Math.sqrt(1-(k/2.65)**2);
      box(s*1.68,1.43+k*.061,1.19,w,.062,w,glow);
    }
    for(let k=0;k<8;k++){
      const a=k*pi/4;
      box(s*1.68,.98+.216*Math.cos(a),1.02+.152*Math.sin(a),.032,.044,.19,iron,tilt(q,pitch,out*a));
    }
  }
  box(0,1.52,.335,3.37,.79,.479,iron);
  box(0,1.51,.59,3.24,.64,.03,new Color(B.id,0,0),q,'marquee');
  box(0,3.13,.606,3.3,2.53,.053,new Color(extra+4,0,0),q,'marquee');
  for(let i=-9;i<=9;i++){
    const a=i*pi/18,s=Math.sin(a),c=Math.cos(a);
    const r=turned(q,-Math.atan2(1.4*s,1.74*c));
    box(s*1.81,3.06+1.49*c,.56,.34,i?.34:.55,.48,limestone,r);
    box(s*1.63,3.06+1.34*c,.73,.29,.091,.208,ivory,r);
  }
  for(const h of [1.16,1.87])box(0,h,.602,3.43,.065,.091,brass);
}
export function peraShop(b,part,bay,q,out,extra,id){
  // Kavisli kumaş, üst mağazaların düz bantlarından bağımsızdır.
  const flower=b.plot===672,atlas=b.plot===150;
  // Cadde ekseninden okunabilen çift yüzlü askı tabelası. Kenarındaki
  // iki konsol ve pano dükkânın kendi duvarıyla devrilir.
  if(!bay&&[599,421,425,427,686,149,154,590,664,492,140,141,445].includes(b.plot)){
    const arm=out*1.44;
    part('metal',arm,1.944,.91,.092,.094,1.79,iron);
    for(const d of [.54,1.56])part('metal',arm,1.82,d,.046,.21,.046,brass);
    part('marquee',arm,1.502,1.041,1.43,.49,.084,new Color(id,0,0),tilt(q,up,pi/2));
  }
  const modern=b.address[1]==='ribs';
  if(!flower&&!atlas&&!modern&&b.plot!==154&&b.plot!==599)return false;
  const shade=flower||b.plot===154?burgundy:atlas?iron:new Color(b.address[3]);
  for(const s of [-1,1]){
    part('deco',s*1.68,.04,.27,.29,2.76,.51,modern?iron:limestone);
    part('metal',s*1.68,1.12,.29,.43,.236,.64,ivory);
  }
  if(!modern){
    for(let i=0;i<6;i++){
      const a=(i+.5)*pi/12;
      part('deco',0,.38+.937*Math.cos(a),.3+1.09*Math.sin(a),3.18,.074,.301,shade,tilt(q,pitch,out*a));
    }
    part('deco',0,.31,1.377,3.19,.19,.071,shade);
    part('metal',0,.21,1.39,3.19,.03,.06,brass);
  }
  if(atlas&&(bay===1||bay===3)){
    part('marquee',bay===1?1.84:-1.84,1.873,.663,7.28,.64,.081,new Color(extra+Number(bay===1),0,0));
  }
  if(modern)part('deco',0,1.38,.39,4,.52,.28,shade);
  return true;
}
export function atlasDoor(beam,pos,q,attach){
  const piece=(x,y,z,w,h,d,c,a=0)=>attach(beam,'deco',V(x,y,-z).applyQuaternion(q).add(pos),
    a?turned(q,a):q,V(w,h,d),c);
  for(const s of [-1,1]){
    piece(s*1.624,0,.244,.58,2.754,.573,limestone);
    for(let m=0;m<7;m++)piece(s*1.635,m*.354-1.19,.59,.661,.334,.237,ivory);
    piece(s*1.61,1.124,.64,.74,.17,.34,stone);
    piece(s*1.379,0,.28,.102,2.65,.169,iron);
  }
  for(let i=-9;i<=9;i++){
    const a=i*pi/18;
    piece(1.57*Math.sin(a),1.06+.891*Math.cos(a),.701,.324,i?.431:.569,.443,ivory,
      -Math.atan2(.891*Math.sin(a),1.57*Math.cos(a)));
  }
}
export function peraFront(b,part,j,bay,q,gw,extra){
  if(!j)return;
  const atlas=b.plot===150,center=atlas&&bay===2;
  const heritage=b.plot===672||b.plot===599||b.plot===438||b.plot===668||atlas;
  if(b.plot===672&&j===1&&bay===3)return true;
  if(atlas){
    const trim=j===1?new Color(0x987650):limestone;
    const depth=center&&j===1?.8:.25;
    for(const s of [-1,1]){
      part('deco',s*1.29,0,depth,.164,2.36,depth*1.8,trim);
      part('metal',s*1.27,-.98,depth+.12,.29,.18,.39,stone);
      if(j===1)part('metal',s*.81,.01,.17,.068,2.25,.16,iron);
    }
    if(!center&&j<4)part('deco',0,1.17,.35,3.14,.25,.56,trim);
    if(center&&j===2){
      for(const side of [-1,1]){
        const pole=tilt(q,pitch,-.651);
        part('metal',side*1.32,.015,1.676,.042,3.594,.042,iron,pole);
        for(let i=0;i<5;i++){
          const n=i/4;
          // Kumaşın bir kenarı direkte sabit, diğeri caddeye açılır.
          const wave=.048*Math.sin(n*5);
          part('marquee',side*(1.32+.517*(1-n)+wave),.695-.18*n,2.62-.874*n,
            .282,1.593,.036,new Color(extra+(side===1?2:3),i+1,0),
            tilt(q,up,-pi/2-side*(.535-.186*Math.cos(n*5))));
        }
      }
    }
    if(center&&j===1){
      part('deco',0,-.93,1.09,3.24,.75,.23,stone);
      for(let k=-2;k<=2;k++)part('metal',k*.58,-.94,1.23,.36,.366,.06,ivory,turned(q,pi/4));
    }
  }
  if(!heritage)return;
  // Taş rozetler ve üst kat silmesi.
  for(const s of [-1,1]){
    part('deco',s*1.85,0,.182,.22,3.2,.36,ivory);
    part('metal',s*1.85,1.14,.26,.31,.175,.48,stone);
    part('deco',s*1.85,1.29,.31,.37,.163,.53,ivory);
    part('deco',s*.54*gw,.08,.212,.113,1.37,.29,ivory);
  }
  if(j===b.ny-1){
    part('deco',0,1.62,.26,4,.21,.83,stone);
    part('deco',0,1.79,.32,4,.147,.98,ivory);
    for(let n=0;n<8;n++)part('deco',-1.75+n*.5,1.41,.428,.208,.215,.57,ivory);
  }
  if(atlas?center&&j===2:j===2||j===1&&bay%2===0){
    part('deco',0,-1.32,.61,3.22,.22,1.22,ivory);
    for(const h of [-1.15,-.58,-.43])part('metal',0,h,1.15,3.13,.051,.071,h===-.43?brass:iron);
    for(let i=-5;i<=5;i++){
      part('metal',i*.3,-.81,1.15,.041,.81,.051,iron);
      if(i%2)part('metal',i*.3,-.81,1.15,.131,.131,.087,brass,turned(q,pi/4));
    }
    for(const s of [-1,1])part('metal',s*1.52,-.43,.63,.066,.074,1.11,iron);
  }
  return true;
}
