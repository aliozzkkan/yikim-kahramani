// t başlangıçtan geçen saniyedir. Oyun durduğunda alanlar da durur.
// Tekrarlı darbelerin takvimi render hızından ve kare sınırından bağımsızdır.
const profile=(radius,duration,interval=0,delay=0,mobile=false)=>({radius,duration,interval,delay,mobile});
export const areas={
  dome:profile(35,8),
  star:profile(3.6,7,.1,2,true),
  wire:profile(13,4,.5),
  storm:profile(46,8,.8),
  orbit:profile(16,8,.4,2),
  void:profile(22,6,.5),
  gravity:profile(10,3,.25),
  magnet:profile(15,4,.4),
  blades:profile(6,2,.25,0,true),
  portal:profile(2.6,15,.5),
};
// Önceden Volta'nın etrafını kaplayan yarıçapta tam güç korunur.
// Alan uzağa bırakıldığında yalnız rakip hasarı kademeli azalır.
// Yapıya etki, elektrik yükü ve yavaşlatma mesafeden bağımsızdır.
export function electricFalloff(type,distance,scale=1){
  const radius=areas[type].radius*scale;
  return Math.max(.4,1-3*Math.max(0,distance/radius-1));
}
export function area(type,center,owner,by,direction,scale=1,origin=owner?.pos){
  const spec=areas[type];
  const electric=type==='storm'||type==='magnet';
  const damageScale=electric&&origin?electricFalloff(type,center.distanceTo(origin),scale):1;
  return {...spec,type,p:center.clone(),owner,by,dir:direction?.clone(),damageScale,
    radius:spec.radius*scale,t:0,index:0,inside:new Set()};
}
export function stepArea(z,dt,pulse){
  z.t=Math.min(z.duration,z.t+dt);
  if(z.mobile&&z.owner)z.p.copy(z.owner.pos);
  if(z.interval){
    while(z.delay+z.index*z.interval<=z.t+1e-8&&z.delay+z.index*z.interval<z.duration-1e-8){
      pulse(z,z.index++);
    }
  }
  return z.t>=z.duration-1e-8;
}
export function ringStats(w,distance){
  const k=Math.min(1,Math.max(0,distance/w.range));
  return {...w,radius:.5+5.5*k,blast:3+6*k,damage:20+60*k,stress:180+380*k};
}
export function sphereStats(w,k){
  return {...w,radius:w.radius+k*1.55,blast:w.blast+4*k,damage:w.damage+(61-w.damage)*k,stress:w.stress+445*k};
}
