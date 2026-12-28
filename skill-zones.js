// t başlangıçtan geçen saniyedir. Oyun durduğunda alanlar da durur.
// Tekrarlı darbelerin takvimi render hızından ve kare sınırından bağımsızdır.
const profile=(radius,duration,interval=0,delay=0,mobile=false)=>({radius,duration,interval,delay,mobile});
export const areas={
  dome:profile(35,8),
  star:profile(3.6,7,.1,2,true),
  wire:profile(13,4,.5),
  storm:profile(46,8,.8,0,true),
  orbit:profile(16,8,.4,2),
  void:profile(22,6,.5),
  gravity:profile(10,3,.25),
  magnet:profile(15,4,.4,0,true),
  blades:profile(6,2,.25,0,true),
  portal:profile(2.6,15,.5),
};
export function area(type,center,owner,by,direction,scale=1){
  const spec=areas[type];
  return {...spec,type,p:center.clone(),owner,by,dir:direction?.clone(),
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
