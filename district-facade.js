// Her parçayı ev sahibi panelin listesine ekle. Cam, tente, çıkma ve
// çatı süsleri tek tek aynı blok dönüşümünü izleyerek kopar.
import {Color,Quaternion,Vector3} from './vendor/three.module.min.js';
const axis=new Vector3(0,0,1),pitch=new Vector3(1,0,0);
const iron=new Color(0x202d31),ivory=new Color(0xf1dcac),wood=new Color(0x874729);
export function facadeDetail(part,B,floor,bay,principal,out,quat,gw,gh){
  const {style,top,ny}=B.spec,{awning:accent,trim}=B.colors;
  const turn=a=>quat.clone().multiply(new Quaternion().setFromAxisAngle(axis,a));
  const tilt=a=>quat.clone().multiply(new Quaternion().setFromAxisAngle(pitch,out*a));
  const main=principal||((bay+B.id)%3===0);
  if(!floor){
    if(!principal)return;
    // Giriş söveleri, vitrin altlığı, vitrine bağlı mağaza kimliği.
    for(const s of [-1,1]){
      part('deco',s*1.46,-.28,.24,.13,2.04,.24,accent);
      part('metal',s*1.46,.73,.28,.27,.15,.35,trim);
    }
    part('metal',0,-.96,.25,2.91,.088,.37,trim);
    if(style==='cinema'){
      part('metal',0,1.36,1.11,4,.29,2.38,accent);
      for(const h of [1.24,1.47])part('deco',0,h,2.31,4,.058,.095,ivory);
      if(bay===1)part('marquee',0,1.95,2.29,5.2,.9,.14,new Color().setRGB(B.id,0,0));
    }else if(style==='mill'||style==='ribs'){
      for(const s of [-1,1])part('metal',s*1.55,1.09,.75,.064,.061,1.33,iron,tilt(.52));
      part('metal',0,.79,.89,3.71,.081,1.63,accent,tilt(.15));
    }else{
      // Çizgili tente. Kenar saçağı tavan eğimini takip eder.
      for(let k=-3;k<=3;k++){
        const c=k%2?accent:ivory;
        part('deco',k*.506,.76,.88,.504,.052,1.59,c,tilt(.35));
        part('deco',k*.506,.37,1.62,.504,.26,.064,c);
      }
    }
    return;
  }
  if(main){
    const col=style==='mill'?iron:trim;
    for(const s of [-1,1])part('metal',s*gw*.5,0,.143,.073,gh+.15,.18,col);
    part('metal',0,.39,.145,gw,.061,.18,col);
    part('deco',0,-gh*.5-.04,.19,gw+.27,.105,.37,col);
    if(style==='arcade'||style==='cinema'){
      // Dilimli taş kemer ve kilit taşı.
      const r=gw*.54+.09;
      for(let i=-3;i<=3;i++){
        const a=i*.39;
        part('stucco',r*Math.sin(a),.51+.61*Math.cos(a),.21,r*.425,i?.182:.307,
          i?.25:.36,i?trim:ivory,turn(-Math.atan2(.61*Math.sin(a),r*Math.cos(a))));
      }
      if(style==='cinema')for(const s of [-1,1]){
        part('deco',s*1.69,0,.23,.29,3.2,.45,accent);
        part('metal',s*1.69,0,.47,.051,3.2,.062,ivory);
      }
    }else if(style==='shutter'){
      for(const s of [-1,1]){
        const x=s*(gw*.5+.345);
        part('deco',x,0,.21,.56,gh+.19,.14,accent);
        for(let i=-2;i<=2;i++)part('metal',x,i*.283,.293,.45,.057,.07,iron);
      }
    }else if(style==='mill'){
      for(let k=-1;k<=1;k++)part('metal',k*gw*.25,0,.155,.042,gh,.121,iron);
      part('metal',0,-.28,.16,gw,.045,.14,iron);
      part('metal',0,1.51,.21,4,.22,.4,iron);
      if(!bay)part('metal',-1.55,0,.33,.14,3.2,.17,iron);
    }else if(style==='bay'&&bay%2===1){
      part('deco',0,-.93,.51,3.24,.54,.94,accent);
      part('deco',0,-.61,.54,3.37,.11,1.08,trim);
      for(const s of [-1,1]){
        part('metal',s*1.43,.18,.9,.094,1.74,.102,wood);
        part('metal',s*1.16,-1.34,.52,.102,.094,1.25,wood,tilt(-.53));
      }
      part('deco',0,1.12,.62,3.39,.142,1.25,accent,tilt(.17));
    }else if(style==='ribs'){
      for(const s of [-1,1]){
        part('deco',s*1.49,.02,.42,.28,3.21,.78,trim);
        part('metal',s*1.49,.02,.81,.064,3.21,.062,accent);
      }
    }
  }
  if(floor===ny-1&&top==='crown'){
    const rise=bay%2?.47:.86;
    part('deco',0,2.44+rise*.5,.25,4,rise,.41,accent);
    part('metal',0,2.5+rise,.29,4.05,.14,.62,trim);
    for(let j=-1;j<=1;j++)part('deco',j*.91,2.45+rise*.5,.512,.135,rise,.16,ivory);
  }
}
