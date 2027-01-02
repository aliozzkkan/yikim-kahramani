// Giriş noktaları, kılavuzlar ve gerçek hedefler aynı koordinatları kullanır.
// u ve v, yüzey üzerindeki metre cinsinden iki eksendir.
export const drills={
  labSection:{key:5,title:'İç duvar',start:[-.7,4.58,2],yaw:-Math.PI/2,pitch:-.27,
    target:'panel',center:[2,4.58,2],surface:[1.916,4.58,2],radius:1.03,rotation:[0,Math.PI/2,0]},
  labFacade:{key:6,title:'Cephe',start:[-8,4.575,12.38],yaw:0,pitch:-.174,
    target:'panel',center:[-8,4.575,8],surface:[-8,4.575,8.14],radius:1.196,rotation:[0,0,0]},
  labColumn:{key:7,title:'Kolon',start:[10,1.39,10.19],yaw:0,pitch:-.28,
    target:'col',center:[10,1.6,8],surface:[10,1.6,8.287],line:true,rotation:[0,0,0]},
  labSlab:{key:8,title:'Döşeme',start:[4,21.14,8.1],yaw:0,pitch:-.908,
    target:'slab',center:[4,19.09,6],surface:[4,19.212,6],radius:1.12,rotation:[-Math.PI/2,0,0]},
  labBeam:{key:9,title:'Kiriş',start:[-4,1,4.52],yaw:0,pitch:1.09,
    target:'beam',center:[-4,2.975,4],surface:[-4,2.744,4],line:true,vertical:true,rotation:[-Math.PI/2,0,Math.PI/2]}
};
export function matches(e,trial){
  if(!trial||e.type!==trial.target)return false;
  const [x,y,z]=trial.center;
  return Math.abs(e.pos.x-x)+Math.abs(e.pos.y-y)+Math.abs(e.pos.z-z)<.01;
}
