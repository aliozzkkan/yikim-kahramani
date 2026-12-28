// Üç eklem için dünya uzayında son 16 örnek. Konum ve zaman yalnızca
// hareket sırasında yazılır. Renk ve açıklık son çizilen klipten gelir.
export function jointStream(){
  const data=new Float32Array(16);
  let owner=null,slot=0,length=0,until=0;
  function reset(){owner=null;slot=length=until=0;}
  function take(h,time,soft){
    if(!h?.group.visible||soft){reset();return false;}
    if(owner!==h){reset();owner=h;}
    const m=h.motion;
    const rush=Math.min(1,Math.max(0,(h.lastSpeed-22)/32))*(m.fly||h.id==='vortex'?1:0);
    const shot=m.shot||0,kick=m.kick||0;
    const swing=Math.max(m.attack,shot*.7,m.cast*.85,rush);
    if(swing>.08||kick>.08)until=time+.14;
    if(!until||until<time){reset();return false;}
    const tint=h.beamColor;
    data[0]=((tint>>16)&255)/255;data[1]=((tint>>8)&255)/255;data[2]=(tint&255)/255;data[3]=time;
    for(let i=0;i<3;i++){
      const bone=i===2?h.body.limbs[0].toe:h.hands[i];
      const e=bone.matrixWorld.elements,k=4+i*4;
      const offset=i===2?0:h.id==='titan'?-.14:-.087;
      data[k]=e[12]+offset*e[4];data[k+1]=e[13]+offset*e[5];data[k+2]=e[14]+offset*e[6];
      const weight=i===2?kick:Math.max(rush,m.cast*.74,i?shot*.76:0,m.hand===(i?1:-1)?m.attack:0);
      data[k+3]=weight*(h.id==='titan'?.115:h.id==='vega'?.055:.079);
    }
    slot=(slot+1)%16;
    length=Math.min(16,length+1);
    return true;
  }
  return {data,take,reset,get slot(){return slot;},get length(){return length;}};
}
