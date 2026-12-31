import {northRail,northRoads,frontage,taksimSpawns,taksimSolids,plazaYaw,focus} from './taksim-layout.js?v=182';
// Beyoğlu • docs/istiklal/plan.json, © OpenStreetMap katkıcıları / ODbL.
// Doğu ve güneye bakan metre eksenlerini caddenin doğrultusuna döndür.
// Ölçek değişmez. Eksi Z Taksim, artı Z Tünel yönüdür.
export function localPoint(east,south){
  const a=east-361,b=south+1581;
  return [(a+2*b)/Math.sqrt(5),(-2*a+b)/Math.sqrt(5)];
}
// Her kesit [z, sol sınır, sağ sınır]. Uzun caddenin iki yanında
// erişilemeyen boş dikdörtgenler bırakmadan meydana açıl.
const sections=[[-967,23,42],[-862,-55,174],[-705,-149,73],[-650,-81,46],[-617,-46,46],[110,-46,46]];
const outline=sections.map(([z,x])=>[x,z]).concat(sections.map(([z,,x])=>[x,z]).reverse());
export const istiklalZone={minX:-149,maxX:174,minZ:-967,maxZ:110,ceiling:52,sections,outline};
export const istiklalArea=Math.round(sections.slice(1).reduce((a,[z,l,r],i)=>{
  const [prev,left,right]=sections[i];
  return a+(z-prev)*(r-l+right-left)/2;
},0));

// T2 ve durak makası. İki iş parçacığı da çevrimdışıyken dahi aynı
// polilini ve maç saatini kullanır. Ekran yenileme hızı seferi değiştirmez.
export const rails=[
  [[45.08,139.49],[39.44,133.54],[14.62,108.27],[5.68,93.51],[2.73,84.43],[.09,65.34],[-.72,50.62],[-.58,46.55],[-.27,19.1],[-.31,-11.9],[-.31,-13.46],[-.89,-42.26],[-.13,-77.55],[-.27,-92.26],[-4.47,-205.72],...northRail],
  [[-.58,46.55],[1.16,35.69],[1.12,19.01],[1.16,-2.1],[-.31,-11.9]]
];
export const stationZ=19.01;
export function railX(z,branch){
  const line=branch&&z<46.55&&z>-11.9?rails[1]:rails[0];
  let i=1;
  while(i<line.length-1&&z<line[i][1])i++;
  const [x0,z0]=line[i-1],[x1,z1]=line[i];
  return x0+(x1-x0)*(z-z0)/(z1-z0);
}
// Hızlanma, sabit hız, fren ve bekleme. Taksim makası önünde aynı rayda yön değiştirir.
export const agaZ=-271.41,terminalZ=-671.35;
const timetable=[[stationZ,2.8],[120,3],[stationZ,4],[agaZ,3],[terminalZ,6],[agaZ,3]];
const ramp=1.45,cruise=6;
const legs=timetable.map(([start,wait],i)=>{
  const end=timetable[(i+1)%timetable.length][0];
  // Virajda da saniyede aynı mesafeyi al. Makasın iki kolunun
  // uzunlukları farklı olduğundan her seferin kendi mesafe tablosu var.
  const dir=Math.sign(end-start),branch=dir<0;
  const breaks=rails.flat().map(([,z])=>z).filter(z=>(z-start)*dir>0&&(end-z)*dir>0);
  const route=[start,...new Set(breaks.sort((a,b)=>dir*(a-b))),end];
  const metres=[0];
  for(let k=1;k<route.length;k++){
    const a=route[k-1],b=route[k];
    metres.push(metres[k-1]+Math.hypot(b-a,railX(b,branch)-railX(a,branch)));
  }
  return {route,metres,wait,dir,run:metres.at(-1)/cruise+ramp};
});
export const tripSeconds=legs.reduce((sum,l)=>sum+l.run+l.wait,0);
const terminalTime=legs.slice(0,4).reduce((t,l)=>t+l.wait+l.run,0);
export function tramAt(seconds,taksim=false){
  let t=seconds%tripSeconds;
  if(taksim)t=(t+terminalTime+1e-8)%tripSeconds;
  for(const {route,metres,dir,run,wait} of legs){
    if(t<run+wait){
      const s=Math.max(0,t-wait),brake=run-s;
      const dist=s<ramp?s*s/(2*ramp):brake<ramp?run-ramp-brake*brake/(2*ramp):s-ramp/2;
      const travelled=dist*cruise,branch=dir<0;
      let k=1;
      while(k<metres.length-1&&metres[k]<travelled)k++;
      const fraction=(travelled-metres[k-1])/(metres[k]-metres[k-1]);
      const z=route[k-1]+fraction*(route[k]-route[k-1]);
      const x=railX(z,branch),yaw=Math.atan2(railX(z+2,branch)-railX(z-2,branch),4);
      return {x,z,yaw,dir,speed:cruise*Math.min(1,s/ramp,brake/ramp),dwell:Math.max(0,wait-t)};
    }
    t-=run+wait;
  }
  return tramAt(0);
}

// Kaynak bina sırası, tabelası, zemin kullanımı, yola bakan X, başlangıç Z,
// 4 m aks sayıları ve katlar. Uzun adaları taşıyıcı yükü ayrı kanatlara böl.
// Önce cephe çizgisi ve geçitler korunur, arka cepheler aksa yuvarlanır.
const plots=[
  [599,'TOKATLIYAN','OTEL',-7,-76,6,4,5,'arcade',0xe7d3ad,0x613638,'tile'],
  [599,'PAŞALAR','TİCARET',-7,-59.7,6,4,4,'arcade',0xdbc4a3,0x253b41,'terrace'],
  [672,'ÇİÇEK PASAJI','1876',-6.8,-40.6,6,6,4,'arcade',0xe4dfd3,0x691e21,'terrace'],
  [421,'ŞAMPİYON','KOKOREÇ',-5.9,-10.1,6,2,5,'bay',0xd7bb98,0x892421,'tile'],
  [422,'TÜRK TELEKOM','İLETİŞİM',-5.9,-1.8,4,3,4,'ribs',0xcfc6b3,0x144565,'flat'],
  [424,'ÇAMAŞIR CITY','GİYİM',-6.6,10.6,3,2,5,'shutter',0xceae85,0x562d29,'tile'],
  [425,'VODAFONE','İLETİŞİM',-6.8,19,2,3,6,'ribs',0xe9dfd0,0x992128,'flat'],
  [427,'SWAROVSKI','TAKI',-7.3,31.4,4,3,5,'arcade',0xd9c4a1,0x2f333d,'terrace'],
  [437,'PATSOSİS','BÜFE',-7.4,55.1,3,2,5,'bay',0xc99b72,0x4e3326,'tile'],
  [686,'İNSAN','KİTAPEVİ',-6.4,63.5,4,2,4,'shutter',0xe9cea1,0x294133,'tile'],
  [438,'GALATASARAY','MÜZE',-4.8,71.9,5,2,5,'arcade',0xdfc8a4,0x862e23,'terrace'],
  [137,'TUĞBA','GİYİM',7.4,-87.2,4,3,6,'bay',0xd5a797,0x313033,'tile'],
  [135,'ARABIAN OUD','PARFÜM',8,-74.6,4,3,6,'arcade',0xd3c09f,0x382829,'terrace'],
  [134,'ATAK','GİYİM',8.2,-62.2,6,3,5,'shutter',0xb6b1a0,0x304343,'tile'],
  [133,'ÇETİNKAYA','MAĞAZA',9,-49.9,6,2,6,'ribs',0xe4d5bc,0x7a3037,'flat'],
  [132,'ORS','İŞ MERKEZİ',9.3,-41.6,6,3,4,'arcade',0xf0d09f,0x45544f,'terrace'],
  [131,'MAVİ','GİYİM',9.5,-29.3,6,3,5,'ribs',0xe1d7c6,0x18304b,'flat'],
  [130,'WAMA’S','KAFE',9.5,-17,4,2,4,'bay',0xcf9a83,0x533734,'tile'],
  [423,'AVRUPA','GEÇİT',-22.4,5.5,3,5,5,'mill',0xa76e55,0x34463e,'flat'],
  [426,'BEYOĞLU','ATÖLYE',-24,26.4,2,4,6,'bay',0xc2b39c,0x294145,'tile'],
  [436,'HAMALBAŞI','KAFE',-23.1,58,2,3,5,'shutter',0xcfab8c,0x7c3425,'tile'],
  [475,'MİDYECİ ALİ','BÜFE',-19.6,-88,4,2,6,'bay',0xd7b598,0x612c24,'tile'],
  [476,'SOLAKZADE','PASAJ',-7.3,-88,3,2,5,'arcade',0xd8c6ae,0x374442,'terrace'],
  [439,'PERA','KAFE',-3.2,80.4,5,2,4,'shutter',0xc89b7a,0x642f21,'tile'],
  [136,'KARTAL','ATÖLYE',27.9,-73.8,2,2,4,'mill',0xc6937d,0x372f2e,'flat'],
  [138,'TARİHÎ PERA','ATÖLYE',24.8,-87.4,3,3,4,'mill',0xb19b8e,0x344345,'flat'],
  [89,'YAPI KREDİ','KİTAPEVİ',16,78,4,3,6,'ribs',0xb4b7b2,0x172a3b,'flat'],
  // Balo Sokağı'ndan Halep ve Atlas pasajlarına.
  [664,'MÜNHASIR','LOKANTA',-9.2,-105.6,4,2,6,'arcade',0xe2d7bf,0x772b22,'terrace'],
  [665,'BALO','ATÖLYE',-9.2,-113.9,4,2,5,'bay',0xd6b185,0x304441,'tile'],
  [666,'BEYOĞLU','TİCARET',-9.6,-122.2,6,2,5,'shutter',0xb0957c,0x46322b,'tile'],
  [492,'LC WAIKIKI','GİYİM',-9.6,-130.5,6,2,6,'ribs',0xdad8ce,0x12529a,'flat'],
  [668,'HALEP PASAJI','ORTAOYUNCULAR',-10,-146.8,6,4,5,'cinema',0xdfc499,0x652130,'terrace'],
  [590,'DESA','GİYİM',-10,-159.1,6,3,4,'bay',0xd2c2a5,0x242323,'tile'],
  [667,'BALO PERA','OTEL',-25.7,-114,4,4,5,'mill',0xb37c5f,0x25454a,'flat'],
  [140,'OTANTİK BEYOĞLU','LOKANTA',8,-103.4,5,2,4,'shutter',0xd7bfab,0x634c2d,'tile'],
  [148,'BEYOĞLU','TİCARET',7.7,-111.7,5,2,5,'bay',0xb99a81,0x252324,'terrace'],
  [149,'AKBANK','BANKA',6.4,-124,6,3,5,'ribs',0xf0ebe0,0xce1f24,'flat'],
  [150,'ATLAS PASAJI','SİNEMA',5.8,-144.4,3,5,5,'arcade',0xe4d9c5,0x211e1f,'terrace'],
  [151,'ATLAS','MÜZE',18.3,-140,3,3,4,'bay',0xd2bfa2,0x2a2420,'terrace'],
  [152,'ATLAS','ATÖLYE',30.7,-140,2,3,5,'mill',0xb67f69,0x272624,'flat'],
  [154,'MEPHISTO','KİTAPEVİ',5,-161,3,4,7,'bay',0xe8d9bc,0x983027,'tile'],
  [155,'MEPHISTO','KAFE',17.4,-161,6,4,4,'shutter',0xc2a48b,0x434133,'tile'],
  [420,'AVRUPA','GEÇİT',-36.5,27,2,5,6,'arcade',0xccba9c,0x2c3441,'terrace'],
  [304,'YENİ ÇARŞI','ATÖLYE',37.8,62,2,4,6,'mill',0xae7c58,0x345448,'flat'],
  [440,'SİMİT SARAYI','FIRIN',-1.5,95,5,2,5,'bay',0xe5dabd,0x8f1f22,'terrace'],
  [434,'HAMALBAŞI','ATÖLYE',-36.7,70,2,4,5,'shutter',0xc7ae93,0x64312a,'flat'],
  [141,'THE PUBLIC','OTEL',28.45,-105.8,2,2,5,'arcade',0xc3a585,0x312825,'terrace'],
  [445,'SERENE HOTEL','OTEL',-27.3,96.55,4,3,6,'bay',0xd4c3a9,0x183b43,'tile']
];
const streets=[
  ['İstiklal Caddesi',14,[[36,130],[16,107],[5,88],[4,81],[2,65],[1,54],[1,46],[2,37],[2,1],[2,-14],[1,-42],[1,-78],[1,-92],[-2,-179],[-3.4,-205.5],[-4.1,-265],[-5,-298.9],[-6.1,-343.4],[-7.5,-394.7],[-8.2,-425.5],[-8.7,-448.6],[-9.8,-518.2],[1.9,-621.1],[3.4,-634.5],[-12,-670]]],
  ...northRoads,
  ['Turnacıbaşı Sokağı',5,[[1,-92],[5,-90],[44,-96],[62,-98]]],
  ['Balo Sokağı',5,[[-24,-94],[-8,-93],[1,-92]]],
  ['Tütüncü Çıkmazı Sokağı',4,[[5,88],[-23,93],[-24,85],[-34,87]]],
  ['Han Geçidi Sokağı',3,[[16,107],[15,108],[13,109],[-6,125]]],
  ['Sahne Sokağı',5,[[2,-14],[0,-13],[-5,-13],[-42,-11]]],
  ['Sait Paşa Geçidi',3,[[1,-42],[-6,-43],[-53,-46]]],
  ['Solakzade Sokağı',4,[[1,-78],[-7,-78],[-77,-83]]],
  ['Kartal Sokağı',4,[[2,1],[8,-1],[36,-12],[41,-58]]],
  ['Kartal Sokağı',4,[[41,0],[9,10]]],
  ['Yeni Çarşı Caddesi',8,[[48,52],[13,51],[1,51]]],
  ['Hamalbaşı Caddesi',7,[[-1,51],[-7,50],[-37,56]]],
  ['Avrupa Pasajı',3,[[-37,56],[-34,47],[-38,14],[-42,-11]]]
];
export const gate={x:12,z:29};
// Yalnızca sabit mimari ve ağaç gövdeleri. Cephe ve merdiven çarpışmalarını
// yapı sistemi üretir. Kapının ortasından bahçeye geçilebilir.
export const trees=[[16,14],[18,21],[17,37],[21,41],[26,17],[30,35],[35,13],[9,61],[23,65],[-29,49]];
export const fixedParts=[
  [12,4.46,29,.27,1.12,5.85],[-6.18,3.52,-13.27,.16,.74,5.09],
  [12,1.52,18.2,.41,3.04,13.4],[12,1.52,38.8,.41,3.04,11.4],
  [11.9,2.64,25.6,1.65,5.28,1.5],[11.9,2.64,32.4,1.65,5.28,1.5],
  ...taksimSolids,
  ...trees.map(([x,z])=>[x,2.7,z,.52,5.4,.52])
];
export function istiklal(taksim=false){
  const buildings=plots.map(([plot,name,business,x,z0,nx,nz,ny,style,wall,accent,top])=>({
    plot,x0:x<0?x-4*nx:x,z0,nx,nz,ny,name,kind:'apartment',front:x<0?Math.PI/2:-Math.PI/2,
    address:[business,style,wall,accent,top,0]
  }));
  buildings.push(...frontage);
  const roads=streets.map(([name,w,pts])=>({name,w,pts,c:w>=7?'major':'minor'}));
  const props=[[-4,-18],[-4,45],[7,-31],[6,6],[6,47],[14,56],[7,-59],[-4,61],[5,-97],[-7,-119],[3,-140],[-8,-151],[4,96]]
    .map(([x,z])=>({type:'lamp',x,z,yaw:0,scale:.9}));
  for(const [x,z] of [[10,18],[10,38],[20,55],[-12,47],[17,8],[-6,-138],[3,-128],[-12,-95],[-20,-13]])
    props.push({type:'bench',x,z,yaw:Math.abs(x)===10?Math.PI/2:0,scale:1});
  return {name:taksim?'Taksim Meydanı':'İstiklal Caddesi',taksim,area:istiklalArea,
    circleCenter:taksim?focus:[0,0],spawnYaw:taksim?plazaYaw-.265:Math.PI,rot:-Math.atan2(2,1)*180/Math.PI,istiklal:true,neighborhood:true,bounds:istiklalZone,
    spawns:taksim?taksimSpawns:[[2.95,8.5],[-4,-138],[4,-29],[-19,-12.8],[19,-92],[-17,50],[6,85],[24,52]],
    buildings,roads,props,rails,tramAt:t=>tramAt(t,taksim),sites:[],areas:[],trees:[],extension:[],blvd:[],groves:[]};
}
