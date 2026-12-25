// Oynanabilir hacim metre cinsinden. Yatay sınırlar ve tavan, fizik,
// kamera tahmini, harita ve rota seçimi için tek kaynaktan gelir.
// Alttaki yüzey şehre göre değişir (Boğaz'ın deniz tabanı dahil).
export const zones = {
  hollywood: {minX:-1760,maxX:1760,minZ:-1150,maxZ:1230,ceiling:700},
  istanbul:  {minX:-2020,maxX:2020,minZ:-1770,maxZ:1770,ceiling:820},
  manhattan: {minX:-1590,maxX:1510,minZ:-2140,maxZ:1970,ceiling:950}
};
export function areaLabel({minX,maxX,minZ,maxZ}){
  return ((maxX-minX)*(maxZ-minZ)/1e6).toFixed(1).replace('.',',')+' km²';
}
export const fieldSize=4608;
export const sides = [
  {axis:'x',sign:-1,key:'minX'}, {axis:'x',sign:1,key:'maxX'},
  {axis:'z',sign:-1,key:'minZ'}, {axis:'z',sign:1,key:'maxZ'},
  {axis:'y',sign:1,key:'ceiling'}
];

export function contains(zone,x,z,pad=0) {
  return x>=zone.minX+pad && x<=zone.maxX-pad && z>=zone.minZ+pad && z<=zone.maxZ-pad;
}
export function confine(zone,p,pad=0) {
  p.x=Math.max(zone.minX+pad,Math.min(zone.maxX-pad,p.x));
  p.z=Math.max(zone.minZ+pad,Math.min(zone.maxZ-pad,p.z));
  p.y=Math.min(zone.ceiling-pad,p.y);
  return p;
}

// Kenara dik hız bileşenini azalt. Yana uçuşu, dalışı veya merkeze doğru
// hareketi engelleme. Frenleme süresi kare hızından bağımsızdır.
export function brake(zone,pos,vel,dt) {
  const factor=dt>0 ? -Math.expm1(-4.6*dt)/dt : 4.6;
  for(const {axis,sign,key} of sides){
    const speed=vel[axis]*sign;
    if(speed<=0)continue;
    const distance=(zone[key]-pos[axis])*sign;
    const limit=distance<=.001 ? 0 : distance*factor+2;
    if(speed>limit)vel[axis]=sign*limit;
  }
}

// Dışa doğru süper hızı kes. Eğik çarpınca kalan hız karakteri yere
// sürüklemesin. Sınır boyunca veya içeri doğru hızlanmak serbest.
export function atLimit(zone,pos,heading) {
  return sides.some(({axis,key,sign}) =>
    heading[axis]*sign>.015 && (zone[key]-pos[axis])*sign<.25);
}

// Son koruma, çarpışma çözümü oyuncuyu dışarı iterse de devreye girer.
export function constrainActor(zone,a) {
  let hit=false;
  for(const {axis,sign,key} of sides) {
    if((a.pos[axis]-zone[key])*sign>=-1e-5){
      a.pos[axis]=zone[key];
      if(a.vel[axis]*sign>=0){
        a.vel[axis]=0;
        hit=true;
      }
    }
  }
  if(hit)a.contact=true;
  return hit;
}

// Hızlı uçarken erken haber ver. Köşede en yakın veya en hızlı
// yaklaşılan yüzü öne çıkar. Ekran ve hacim aynı uzaklığı kullanır.
export function warningLevel(distance,outward) {
  const range=Math.max(90,Math.min(480,Math.max(0,outward)*1.15));
  return Math.max(0,Math.min(1,1-distance/range));
}
