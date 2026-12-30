// Süslemeler bağımsız bir sahne katmanı değildir. Girişin kemeri kirişe,
// balkonlar, kartuşlar ve kat silmeleri ilgili duvar paneline bağlıdır.
import {Color,Vector3,Quaternion} from './vendor/three.module.min.js';
const ivory=new Color(0xf1e1bf),stone=new Color(0xb79c78),iron=new Color(0x202526);
const brass=new Color(0xc9a465),glow=new Color(3.9,2.37,1.06),axis=new Vector3(0,0,1);
const V=(x,y,z)=>new Vector3(x,y,z);
function turned(q,a){
  return q.clone().multiply(new Quaternion().setFromAxisAngle(axis,a));
}
export function passageArch(B,beam,pos,q,out,attach,clockSlot){
  const box=(x,y,z,w,h,d,c,a=0,m='deco')=>attach(beam,m,V(x,y,z*out).applyQuaternion(q).add(pos),
    a?turned(q,a):q,V(w,h,d),c);
  for(const s of [-1,1]){
    box(s*1.61,0,.21,.34,2.78,.62,iron);
    box(s*1.62,.06,.54,.117,2.67,.113,brass);
    box(s*1.64,-1.11,.31,.52,.58,.72,stone);
    box(s*1.64,.74,.36,.53,.235,.84,ivory);
    box(s*1.88,.36,.88,.35,.67,.33,glow);
    for(const h of [0,.73])box(s*1.88,h,.88,.49,.103,.46,iron);
    for(const t of [-1,1])box(s*1.88+t*.166,.36,1.06,.04,.69,.038,iron);
  }
  box(0,1.91,.55,4.73,.981,.37,iron);
  box(0,1.91,.751,4.64,.84,.05,new Color(B.id,0,0),0,'marquee');
  for(let i=-8;i<=8;i++){
    const a=i*pi/18,s=Math.sin(a),c=Math.cos(a);
    const tilt=-Math.atan2(.65*s,1.54*c);
    box(s*1.54,.72+.65*c,.52,.29,.194,.39,brass,tilt);
    box(s*1.54,.72+.65*c,.75,.23,.079,.073,glow,tilt);
    box(s*2.12,2.44+.88*c,.38,.396,.29,.47,ivory,tilt);
  }
  box(0,3.06,.49,1.13,1.13,.67,stone);
  box(0,3.06,.851,1.04,1.04,.062,new Color(clockSlot,0,0),0,'marquee');
  for(const h of [1.47,2.36])box(0,h,.65,4.97,.088,.57,brass);
}
const pi=Math.PI;
export function peraFront(b,part,j,bay,q,gw){
  if(!j)return;
  const heritage=b.plot===672||b.plot===599||b.plot===438;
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
  if(j===2||j===1&&bay%2===0){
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
