// Sıra ağ protokolüne dahildir. Hızlar m/sn, beklemeler saniye.
// F silahlarında hız, menzil, yerçekimi, hasar, atış aralığı, enerji,
// isabet payı, etki yarıçapı ve yapısal darbe aynı kaynaktan gelir.
const shot=(name,speed,range,gravity,damage,period,cost,radius,blast,stress)=>
  ({name,speed,range,gravity,damage,period,cost,radius,blast,stress});
export const HEROES = [
  {
    id:'solar', name:'Solar', role:'Nişancı', color:0xffca54, power:'Güneş huzmesi',
    hp:174,speed:27,damage:24,force:96,beam:52,cooldown:8,
    move:'Uçuş', boost:89, jump:0, jumps:0, dash:'Süper hız', mobilityCd:0,
    weapon:shot('Isı lazeri',0,300,0,52,0,12,.5,0,0),
    passive:'Kesintisiz uçuş. V ile üç hız kademesi.',
    description:'Tek hat üzerinde rakipleri ve yapıları del.',
  },
  {
    id:'titan',name:'Titan',role:'Ağır sıklet',color:0xff773c,power:'Fay kırığı',
    hp:200,speed:17,damage:42,force:180,beam:0,cooldown:10,
    move:'Dev sıçrayış',boost:27,jump:66,jumps:1,dash:'Omuz darbesi',mobilityCd:3.6,
    weapon:shot('Kaya fırlat',142,238,17,41,1.07,9,1.65,6.6,420),
    passive:'Zırh %11 hasar keser. Sert inişin yeri sarsar.',
    description:'38 m içindeki rakipleri savur, taşıyıcıları kır.',
  },
  {
    id:'vega',name:'Vega',role:'Avcı',color:0x65ceff,power:'Çapraz infaz',
    hp:144,speed:24,damage:26,force:88,beam:0,cooldown:9,
    move:'Çift sıçrayış',boost:37,jump:41,jumps:2,dash:'Hayalet adım',mobilityCd:2.4,
    weapon:shot('Salınım kancası',210,122,0,37,.71,5,.63,1.2,50),
    passive:'Yüzeye tutunmak için ateşi basılı tut. Bırakınca savrul.',
    description:'Çapraz bıçaklarla grubu kes ve kendine çek.',
  },
  {
    id:'volta',name:'Volta',role:'Alan kontrolü',color:0xbf93ff,power:'Zincir yıldırım',
    hp:147,speed:19,damage:29,force:116,beam:0,cooldown:8,
    move:'Süzülme',boost:34,jump:0,jumps:0,dash:'Fırtına adımı',mobilityCd:3.4,
    weapon:shot('Ark akımı',420,185,0,4.7,.083,1,.79,1.6,41),
    passive:'Akım ikinci rakibe sıçrar. Sürekli ateş için basılı tut.',
    description:'Beş hedefi zincirle. Gökten yıldırım indir.',
  },
  {
    id:'vortex',inactive:true,name:'Vortex',role:'Öncü',color:0xff545d,power:'Kızıl kasırga',
    hp:170,speed:36,damage:30,force:140,beam:0,cooldown:11,
    move:'Hız koşusu',boost:58,jump:43,jumps:1,dash:'Siklon dalışı',mobilityCd:3,
    weapon:shot('Vakum burgusu',152,154,0,30,.59,5,1.15,8,180),
    passive:'Hızlandıkça burgun güçlenir. Rakipleri darbeye doğru çeker.',
    description:'Rüzgâr koridoru aç. Kasırgaya yakalananları havaya savur.',
  },
  {
    id:'pulse',name:'Pulse',role:'Zırhlı',color:0x44f0c8,power:'Füze salvosu',
    hp:142,speed:22,damage:23,force:82,beam:0,cooldown:11,
    move:'Jet itişi',boost:34,jump:24,jumps:1,dash:'Art yakıcı',mobilityCd:4.2,
    weapon:shot('Döner makineli',345,188,0,4.7,.075,.82,.42,.86,48),
    passive:'Jeti yerde doldur. Salvo zırhı ilk 0,45 sn %75, sonra %22 hasar azaltır.',
    description:'Üç güdümlü füze gönder, gelen hasarı azalt.',
  },
  {
    id:'esik',name:'Eşik',role:'Geçit ustası',color:0x5effcd,power:'Tekillik',
    hp:172,speed:21,damage:30,force:84,beam:0,cooldown:10,
    move:'Yavaş düşüş',boost:29,jump:46,jumps:1,dash:'Çift geçit',mobilityCd:5.5,
    weapon:shot('Yıldız mührü',124,160,0,36,.59,6,.93,3.3,190),
    passive:'Boşlukla düşüşü yavaşlat. V ile 5 sn içinde geri dön.',
    description:'Bir çekim alanı aç. İçeride kalanları merkeze çekip sıkıştır.',
  },
  {
    id:'hukum',name:'Hüküm',role:'Kuşatma mühendisi',color:0xffac33,power:'Demir kafes',
    hp:145,speed:18,damage:29,force:124,beam:0,cooldown:11,
    move:'Piston sıçrayışı',boost:26,jump:49,jumps:1,dash:'İtki kalkanı',mobilityCd:6.8,
    weapon:shot('Parça topu',151,178,5,30,.81,7,.9,7,305),
    passive:'Kalkan yakınları iter ve 2,8 sn boyunca 60 hasar emer.',
    description:'Dört daralan çelik çemberle hedefleri ez.',
  },
];
export const heroById=id=>HEROES.find(h=>h.id===id)||HEROES[0];

// HEROES sırası kayıt ve ağ kimlikleri için sabit kalır. Yeni seçimler
// ve botlar yalnızca etkin kadroyu kullanır. Eski bağlantılar Solar'a döner.
export const isPlayable=id=>HEROES.some(h=>h.id===id&&!h.inactive);
export const playableHero=id=>isPlayable(id)?heroById(id):HEROES.find(h=>!h.inactive);
export const playableHeroes=HEROES.filter(h=>!h.inactive);

// Zamanlı darbeler ve savunma katsayıları denge deneyi ile ortaktır.
export const skillRules={
  solar:{hits:[71],reach:125},
  titan:{hits:[80],reach:38,armor:.89},
  vega:{hits:[66],reach:115},
  volta:{hits:[70],reach:145},
  vortex:{hits:[42,17,31],radii:[17,14,12],period:.48,reach:72,bonus:.35},
  pulse:{hits:[63],reach:125,armor:.25,guardTime:3},
  esik:{hits:[24,18,51],radii:[21,16,11],reach:130,period:.65},
  hukum:{hits:[23,19,21,34],radii:[19,15,11,8],reach:125,period:.41,shield:60,guardTime:2.8},
};
export function armorFactor(left){
  if(left<=0)return 1;
  return left>skillRules.pulse.guardTime-.45?skillRules.pulse.armor:.78;
}
export function projectileDamage(spec,speed){
  const rule=skillRules[spec.id];
  return spec.weapon.damage*(1+(rule.bonus||0)*speed);
}
