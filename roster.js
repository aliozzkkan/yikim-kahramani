// Sıra ağ protokolüne dahildir. Hızlar m/sn, beklemeler saniye.
// F silahlarında hız, menzil, yerçekimi, hasar, atış aralığı, enerji,
// isabet payı, etki yarıçapı ve yapısal darbe aynı kaynaktan gelir.
const shot=(name,speed,range,gravity,damage,period,cost,radius,blast,stress)=>
  ({name,speed,range,gravity,damage,period,cost,radius,blast,stress});
export const HEROES = [
  {
    id:'solar', name:'Solar', role:'Nişancı', color:0xffca54, power:'Güneş huzmesi',
    hp:140,speed:27,damage:24,force:96,beam:40,cooldown:5,
    move:'Uçuş', boost:89, jump:0, jumps:0, dash:'Süper hız', mobilityCd:0,
    weapon:shot('Isı lazeri',0,300,0,40,0,12,.5,0,0),
    passive:'Kesintisiz uçuş. V ile üç hız kademesi.',
    description:'Tek hat üzerinde rakipleri ve yapıları del.',
  },
  {
    id:'titan',name:'Titan',role:'Ağır sıklet',color:0xff773c,power:'Fay kırığı',
    hp:184,speed:17,damage:42,force:180,beam:0,cooldown:6,
    move:'Dev sıçrayış',boost:27,jump:66,jumps:1,dash:'Omuz darbesi',mobilityCd:3.6,
    weapon:shot('Kaya fırlat',73,120,22,36,1.06,9,.99,4.5,310),
    passive:'Sert inişinde yer sarsılır. Savrulmaya dirençli.',
    description:'Yakınındaki herkesi şiddetle savur, taşıyıcıları kır.',
  },
  {
    id:'vega',name:'Vega',role:'Avcı',color:0x65ceff,power:'Kanca',
    hp:125,speed:24,damage:26,force:88,beam:0,cooldown:3,
    move:'Çift sıçrayış',boost:37,jump:41,jumps:2,dash:'Kaçış',mobilityCd:2.4,
    weapon:shot('Çelik iğne',162,145,0,13,.285,3,.48,.7,72),
    passive:'Üçüncü iğne ek hasar verir. V ile darbe atlat.',
    description:'Rakibi yakına çek. Boşa atarsan kanca seni taşır.',
  },
  {
    id:'volta',name:'Volta',role:'Alan kontrolü',color:0xbf93ff,power:'Zincir yıldırım',
    hp:150,speed:19,damage:29,force:116,beam:0,cooldown:5,
    move:'Süzülme',boost:34,jump:0,jumps:0,dash:'Fırtına adımı',mobilityCd:3.4,
    weapon:shot('Şimşek küresi',97,130,0,25,.62,6,.84,2.2,170),
    passive:'Küre yakındaki ikinci bir rakibe sıçrar.',
    description:'Üç hedef arasında yıldırım sektir ve sersemlet.',
  },
  {
    id:'vortex',name:'Vortex',role:'Öncü',color:0xff545d,power:'Sesüstü hücum',
    hp:150,speed:36,damage:30,force:140,beam:0,cooldown:4,
    move:'Hız koşusu',boost:58,jump:43,jumps:1,dash:'Yer hücumu',mobilityCd:3,
    weapon:shot('Basınç diski',119,110,0,20,.54,5,1,2,155),
    passive:'Koşu hızın disk hasarını %35’e kadar artırır.',
    description:'Bakış yönünde fırla ve önündekileri sürükle.',
  },
  {
    id:'pulse',name:'Pulse',role:'Zırhlı',color:0x44f0c8,power:'Füze salvosu',
    hp:142,speed:22,damage:23,force:82,beam:0,cooldown:7,
    move:'Jet itişi',boost:34,jump:24,jumps:1,dash:'Art yakıcı',mobilityCd:4.2,
    weapon:shot('Plazma topu',112,155,0,26,.68,7,.67,3.6,236),
    passive:'Jeti yerde doldur. Salvo zırhı ilk 0,45 sn %75, sonra %22 hasar azaltır.',
    description:'Üç güdümlü füze gönder, gelen hasarı azalt.',
  },
  {
    id:'esik',name:'Eşik',role:'Geçit ustası',color:0x5effcd,power:'Tekillik',
    hp:150,speed:21,damage:27,force:84,beam:0,cooldown:6,
    move:'Yavaş düşüş',boost:29,jump:46,jumps:1,dash:'Çift geçit',mobilityCd:5.5,
    weapon:shot('Yıldız mührü',94,135,0,28,.6,6,.7,2.1,153),
    passive:'Boşlukla düşüşü yavaşlat. V ile 3 sn içinde geri dön.',
    description:'Bir çekim alanı aç. İçeride kalanları merkeze çekip sıkıştır.',
  },
  {
    id:'hukum',name:'Hüküm',role:'Kuşatma mühendisi',color:0xffac33,power:'Yörünge vuruşu',
    hp:149,speed:18,damage:29,force:124,beam:0,cooldown:7,
    move:'Piston sıçrayışı',boost:26,jump:49,jumps:1,dash:'Kale kalkanı',mobilityCd:6.8,
    weapon:shot('Manyetik havan',79,145,18,30,.92,8,.75,5.1,300),
    passive:'Kalkan 2 sn boyunca 42 hasara kadar emer.',
    description:'Hedefi işaretle. Daralan üç bombardımanla bölgeyi kuşat.',
  },
];
export const heroById=id=>HEROES.find(h=>h.id===id)||HEROES[0];

// Zamanlı darbeler ve savunma katsayıları denge deneyi ile ortaktır.
export const skillRules={
  solar:{hits:[54],reach:125},
  titan:{hits:[66],reach:26},
  vega:{hits:[29],reach:115,third:9},
  volta:{hits:[42],reach:115},
  vortex:{hits:[53],reach:72,bonus:.35},
  pulse:{hits:[40],reach:115,armor:.25,guardTime:3},
  esik:{hits:[22,28],reach:115,period:.84},
  hukum:{hits:[23,18,17],reach:115,period:.44,shield:42,guardTime:2},
};
export function armorFactor(left){
  if(left<=0)return 1;
  return left>skillRules.pulse.guardTime-.45?skillRules.pulse.armor:.78;
}
export function projectileDamage(spec,speed,marks){
  const rule=skillRules[spec.id];
  return spec.weapon.damage*(1+(rule.bonus||0)*speed)+(marks===2&&rule.third||0);
}
