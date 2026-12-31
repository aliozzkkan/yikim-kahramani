import {mosqueBoxes} from './taksim-mosque-layout.js?v=182';
// T2 hattı ve kaynak bina sıra numaraları © OpenStreetMap katkıcıları,
// ODbL 1.0. docs/istiklal/taksim.json içindeki metre eksenlerinden türetildi.
import {akmBoxes} from './taksim-akm-layout.js?v=182';

export const northRail=[[-5.28,-264.93],[-5.5,-271.41],[-6.31,-299.1],[-7.6,-343.24],[-8.63,-394.62],[-9.79,-448.64],[-11.18,-518.1],[.31,-620.69],[-.45,-626.77],[-1.16,-632.05],[-2.37,-636.79],[-3.04,-638.58],[-8.59,-654.77],[-10.6,-660.8],[-13.24,-667.82],[-16.46,-675.92]];
export const northRoads=[
  ['Yeşilçam Sokağı',4,[[-5,-206],[-12,-207],[-46,-211]]],
  ['Fuat Uzkınay Sokağı',4,[[-2,-179],[20,-180],[49,-185]]],
  ['Ayhan Işık Sokağı',4,[[1,-204],[43,-202]]],
  ['Atıf Yılmaz Caddesi',6,[[-5,-265],[-14,-262],[-48,-258]]],
  ['Sadri Alışık Sokağı',4,[[-5,-265],[20,-267],[39,-269]]],
  ['Mahyacı Sokağı',4,[[-6,-299],[-14,-300],[-52,-306]]],
  ['Bahçeli Hamam Sokak',4,[[-5,-299],[21,-299],[20,-267]]],
  ['İmam Adnan Sokağı',5,[[-7,-343],[-20,-344],[-31,-343.5],[-49,-353]]],
  ['Mis Sokağı',5,[[-9,-395],[-15,-394],[-47,-397]]],
  ['Büyük Parmakkapı Sokağı',5,[[-8,-395],[39,-396]]],
  ['Küçük Parmakkapı Sokağı',4,[[-8,-426],[39,-431]]],
  ['Bekar Sokağı',4,[[-9,-449],[-47,-451]]],
  ['Zambak Sokağı',5,[[-11,-518],[-27,-519],[-51,-527]]],
  ['Meşelik Sokağı',5,[[-10,-518],[23,-523],[48,-527]]]
];
// Kaynaktaki dar bitişik dükkânlar ortak taşıyıcı adalarında. Son bölümde
// bina izi bulunmayan cepheler için kaynak kimliği boş, konumlar yaklaşık.
const lots=[
  [12591,'GRAND PERA','PASAJ',-11,-204,6,11,5,'arcade'],
  [12154,'DEMİRÖREN','MAĞAZA',-13.8,-258.5,6,12,5,'arcade'],
  [542,'AĞA CAMİİ','BEYOĞLU',-14,-294.5,5,6,3,'arcade'],
  [12148,'İSTİKLAL KEBAP','LOKANTA',-15,-324.5,5,5,4,'bay'],
  [3702,'TUDORS','GİYİM',-15.3,-341,3,4,6,'shutter'],
  [12152,'ESMER','KAFE',-16,-362,4,4,5,'bay'],
  [3693,'MADO','PASTANE',-16.1,-378.5,4,4,6,'arcade'],
  [12806,'KOTON','GİYİM',-16.4,-391,5,3,6,'ribs'],
  [3687,'VODAFONE','İLETİŞİM',-17,-410,3,3,7,'bay'],
  [3686,'GS STORE','MAĞAZA',-17.1,-418.5,4,2,4,'shutter'],
  [3684,'TÖMER','EĞİTİM',-17.2,-431,5,3,6,'arcade'],
  [3683,'ZİRAAT BANKASI','BANKA',-17.7,-447.3,5,4,6,'ribs'],
  [3682,'SUNGLASS HUT','GÖZLÜK',-18,-464,5,3,5,'bay'],
  [3681,'STARBUCKS','KAHVE',-18.5,-484.8,5,5,5,'arcade'],
  [3680,'BORSA','LOKANTA',-18.6,-493.15,5,2,4,'shutter'],
  [3139,'FİTAŞ PASAJI','SİNEMA',-18.8,-501.5,3,2,7,'cinema'],
  [null,'AKBANK SANAT','GALERİ',-18.9,-514,5,3,6,'ribs'],
  [null,'FRANSIZ KÜLTÜR','KÜTÜPHANE',-15.7,-557,5,8,4,'shutter'],
  [null,'TAKSİM','TİCARET',-11.6,-598,5,10,3,'arcade'],
  [null,'İSTİKLAL','KİTAPEVİ',-9.5,-622.6,5,6,4,'bay'],
  [null,'TAKSİM','KAHVE',-13,-643.2,5,5,3,'arcade'],
  [2222,'MAVİ','GİYİM',5.6,-177.5,6,4,5,'ribs'],
  [2234,'HAFIZ MUSTAFA','PASTANE',4.4,-190.5,4,2,4,'bay'],
  [2233,'MAJESTİK','SİNEMA',4.3,-199,5,2,4,'cinema'],
  [2238,'GARANTİ','BANKA',3.2,-218.8,4,3,6,'ribs'],
  [2239,'NIKE','GİYİM',2.7,-227.2,4,2,4,'mill'],
  [2245,'TUDORS','GİYİM',2.4,-235.6,3,2,6,'bay'],
  [2247,'SARAY','PASTANE',2.2,-244,4,2,4,'arcade'],
  [2248,'LEVI’S','GİYİM',2.1,-252.4,2,2,5,'shutter'],
  [2249,'BEYOĞLU','ECZANE',2,-261,2,2,6,'bay'],
  [2319,'MONO','BÜFE',1.7,-277,2,2,4,'mill'],
  [2322,'DIESEL','GİYİM',1.3,-290.4,4,3,5,'arcade'],
  [2325,'BEYOĞLU','TİCARET',1.2,-298.55,4,2,4,'bay'],
  [2330,'LOFT','GİYİM',1,-311.4,3,2,6,'mill'],
  [2332,'ROASTORY','KAHVE',.75,-319.7,3,2,5,'shutter'],
  [2335,'H&M','GİYİM',.5,-332.1,5,3,6,'ribs'],
  [2334,'HACI BEKİR','ŞEKERLEME',.2,-340.4,5,2,6,'bay'],
  [2336,'MANGO','GİYİM',.1,-352.7,5,3,4,'arcade'],
  [2337,'COLIN’S','GİYİM',-.4,-361,5,2,5,'shutter'],
  [2338,'DIESEL','GİYİM',-.8,-369.4,5,2,4,'mill'],
  [2339,'M&N','KAFE',-1.1,-381.7,5,3,5,'bay'],
  [2340,'BEYOĞLU','ÇİKOLATA',-1.4,-390,3,2,6,'arcade'],
  [2433,'BAMBİ','BÜFE',-1.8,-409.9,5,3,5,'mill'],
  [2432,'McDONALD’S','LOKANTA',-2.2,-422.3,5,3,6,'bay'],
  [2483,'ADIDAS','GİYİM',-2.5,-445.4,5,4,6,'ribs'],
  [2485,'LC WAIKIKI','GİYİM',-2.8,-465.8,6,5,6,'arcade'],
  [2496,'U.S. POLO ASSN.','GİYİM',-3,-474.1,5,2,6,'bay'],
  [2498,'SAFİ','LOKANTA',-3.2,-486.4,4,3,7,'shutter'],
  [2499,'NANDO','MAĞAZA',-3.3,-494.7,3,2,7,'mill'],
  [2502,'PENTİ','GİYİM',-3.6,-503,3,2,5,'arcade'],
  [2501,'BY FOX','ÇANTA',-3.9,-515.3,3,3,4,'bay'],
  [768,'REBUL 1895','ECZANE',-.3,-545.6,5,5,4,'arcade'],
  [758,'HAFIZ MUSTAFA','PASTANE',1.6,-558,5,3,6,'bay'],
  [782,'FLORMAR','KOZMETİK',3,-570.4,5,3,6,'shutter'],
  [793,'SWATCH','SAAT',5,-578.7,5,2,4,'ribs'],
  [811,'İSTİKLAL','TİCARET',6.6,-599,5,5,5,'bay'],
  [null,'KIZILKAYALAR','BÜFE',8.9,-623.5,4,6,4,'arcade'],
  [null,'BAMBİ','BÜFE',7.6,-636,5,3,5,'bay']
];
const wall=[0xe4d9c4,0xd7b693,0xb58969,0xe6d3af,0xe2e1db,0xcaa685,0xd3c8b7];
const accent=[0x76212d,0x203b40,0x7c341e,0x334758,0x2e2e30,0x953321];
export const frontage=lots.map(([sourceId,name,use,x,z0,nx,nz,ny,style],i)=>{
  const west=i<21;
  return {sourceId,plot:20000+i,x0:west?x-4*nx:x,z0,nx,nz,ny,name,kind:'apartment',front:west?Math.PI/2:-Math.PI/2,
    address:[use,style,wall[i%7],accent[(i*5)%6],style==='bay'?'tile':'terrace',0]};
});

// Meydan ekseninde +Z, AKM’den anıta doğru. Oyun düzlemi ile aynı ölçekte.
export const plazaYaw=-.61,origin=[-40,-709],akmZ=-236;
export function plazaPoint(x,z){
  return [origin[0]+Math.cos(plazaYaw)*x+Math.sin(plazaYaw)*z,
          origin[1]-Math.sin(plazaYaw)*x+Math.cos(plazaYaw)*z];
}
export const focus=plazaPoint(7,-66);
export const taksimSpawns=[[-7.6,17.5],[39,-29],[-39,-37],[23,-125],[-25,-193],[30,-210],[-56,29],[56,0]].map(p=>plazaPoint(...p));
// Çevre yapıları ve teraslar. Aynı tablolar fizik ve çizim için kullanılır.
export const perimeter=[
  // ön cephenin orta noktası, yola bakan açı, en, boy, derinlik, kaplama
  [49,-41,-Math.PI/2,31,23,29,0],[49,-68,-Math.PI/2,23,24,31,1],
  [49,-96,-Math.PI/2,33,21,27,2],[49,-124,-Math.PI/2,22,24,28,1],
  [54,-157,-Math.PI/2,42,12,38,3],[70,-157,-Math.PI/2,39,75,28,4],
  [-67,39,Math.PI/2,29,19,32,1],[-67,8,Math.PI/2,31,21,32,0],
  [-67,-22,Math.PI/2,28,18,32,3],[-67,-53,Math.PI/2,33,21,32,2],
  [-67,-88,Math.PI/2,34,22,32,1],[-67,-118,Math.PI/2,24,20,30,0],
  [-57,-227,0,40,20,26,3],[59,-229,0,39,18,32,1],
  [26.5,58,Math.PI,20,15,25,2],[-55,64,Math.PI,17,19,25,1],
  [71,-9,-Math.PI/2,23,18,22,2],[77,15,-Math.PI/2,23,22,20,0]
];
export const mosqueX=-15,mosqueZ=54;
// Son bank T2 dönüşündeki yaya yolunun dışında kalır.
export const benches=[-39,42].flatMap(x=>
  [-192,-175,-147,-97,-59,-31,22].map(z=>x>0&&z===22?[39,24]:[x,z]));
export const squareBoxes=[
  ...mosqueBoxes.map(([x,y,z,w,h,d])=>[mosqueX-x,y,mosqueZ-z,w,h,d]),
  [-74,1.88,-168,28,3.76,69],
  // 22 basamağın burunları boyunca kesintisiz yürüme düzlemi.
  [-56.3,1.755,-168,8.6,.23,34,0,-Math.atan2(3.78,7.48)],
  ...[-1,1].map(sign=>[-60,1.52,-168+sign*25,8,3.04,15]),
  ...benches.map(([x,z])=>[x,.44,z,1.7,.88,4.08]),
  [37.5,1.16,-81,5,2.32,9],
  [-32.5,1.16,-114,5,2.32,9],
  [0,1.7,0,6.38,3.4,6.38],[0,4.75,0,4.55,2.7,6.12],[0,8.55,0,3.72,4.9,2.7],
  ...akmBoxes.map(([x,y,z,w,h,d])=>[x,y,z+akmZ,w,h,d]),
  ...perimeter.map(([x,z,a,w,h,d])=>[x-Math.sin(a)*d/2,h/2,z-Math.cos(a)*d/2,w,h,d,a])
];
export const taksimSolids=squareBoxes.map(([x,y,z,w,h,d,a=0,roll=0])=>{
  const [u,v]=plazaPoint(x,z);
  return [u,y,v,w,h,d,false,a+plazaYaw,roll];
});
