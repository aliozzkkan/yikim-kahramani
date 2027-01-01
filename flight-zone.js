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

// Parçalı kenarlar geniş bir meydan ile dar caddeyi kesintisiz bağlar.
export function edgeX(zone,z,side){
  const rows=zone.sections;
  let i=1;
  while(i<rows.length-1&&z>rows[i][0])i++;
  const a=rows[i-1],b=rows[i];
  return a[side]+(b[side]-a[side])*Math.max(0,Math.min(1,(z-a[0])/(b[0]-a[0])));
}
export function contains(zone,x,z,pad=0) {
  if(zone.sections&&(x<edgeX(zone,z,1)+pad||x>edgeX(zone,z,2)-pad))return false;
  return x>=zone.minX+pad && x<=zone.maxX-pad && z>=zone.minZ+pad && z<=zone.maxZ-pad;
}
export function confine(zone,p,pad=0) {
  p.x=Math.max(zone.minX+pad,Math.min(zone.maxX-pad,p.x));
  p.z=Math.max(zone.minZ+pad,Math.min(zone.maxZ-pad,p.z));
  if(zone.sections)p.x=Math.max(edgeX(zone,p.z,1)+pad,Math.min(edgeX(zone,p.z,2)-pad,p.x));
  p.y=Math.min(zone.ceiling-pad,p.y);
  return p;
}

// Kenara dik hız bileşenini azalt. Yana uçuşu, dalışı veya merkeze doğru
// hareketi engelleme. Frenleme süresi kare hızından bağımsızdır.
export function brake(zone,pos,vel,dt,rate=4.6) {
  const factor=dt>0 ? -Math.expm1(-rate*dt)/dt : rate;
  for(const {axis,sign,key} of sides){
    const speed=vel[axis]*sign;
    if(speed<=0)continue;
    const limitPos=axis==='x'&&zone.sections?edgeX(zone,pos.z,sign<0?1:2):zone[key];
    const distance=(limitPos-pos[axis])*sign;
    const limit=distance<=.001 ? 0 : distance*factor+2;
    if(speed>limit)vel[axis]=sign*limit;
  }
}

// Dışa doğru süper hızı kes. Eğik çarpınca kalan hız karakteri yere
// sürüklemesin. Sınır boyunca veya içeri doğru hızlanmak serbest.
export function atLimit(zone,pos,heading) {
  return sides.some(({axis,key,sign}) =>
    heading[axis]*sign>.015 && ((axis==='x'&&zone.sections?edgeX(zone,pos.z,sign<0?1:2):zone[key])-pos[axis])*sign<.25);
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
  if(zone.sections){
    const x=a.pos.x;
    confine(zone,a.pos);
    if(a.pos.x!==x){
      if((x-a.pos.x)*a.vel.x>0)a.vel.x=0;
      hit=true;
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
