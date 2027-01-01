import {titan} from './titan-kit.js?v=171';
// Sıra ağ protokolüne dahildir. Hızlar m/sn, beklemeler saniye.
// F silahlarında hız, menzil, yerçekimi, hasar, atış aralığı, enerji,
// isabet payı, etki yarıçapı ve yapısal darbe aynı kaynaktan gelir.
const shot=(name,speed,range,gravity,damage,period,cost,radius,blast,stress)=>
  ({name,speed,range,gravity,damage,period,cost,radius,blast,stress});
export const HEROES = [
  {
    id:'solar', name:'Solar', role:'Nişancı', color:0xffca54, power:'Yıldız Hüzmesi',
    hp:190,speed:27,damage:30,force:96,beam:52,cooldown:30,
    move:'Uçuş',boost:89,jump:0,jumps:0,dash:'Süper Hız',mobilityCd:0,
    // Kesintisiz ışında hasar ve enerji saniye başına hesaplanır.
    weapon:shot('Isı Görüşü',0,300,0,52,0,30,.5,0,0),
    passive:'Açık havada enerji daha çabuk dolar. Hızlandıkça yumrukların güçlenir.',
    description:'2 sn odaklan, ardından 5 sn boyunca dev ışını nişangâhla yönlendir.',
  },
  {
    id:'titan',name:'Titan',role:'Ağır sıklet',color:0xff773c,power:'Mutlak Öfke',
    hp:200,speed:17,damage:42,force:180,beam:0,cooldown:titan.cooldown,
    move:'Dev sıçrayış',boost:27,jump:titan.jumpMax,jumps:1,dash:'Durdurulamaz Hücum',mobilityCd:0,
    weapon:shot('Enkaz Fırlatma',142,238,17,29,1.28,9,1.65,6.6,420),
    passive:'Zırh %11 hasar keser. Boşluk ile sıçramayı yükle. Güçlü kalkış zemini kırar.',
    description:'8 sn boyunca iki kat büyü. Hasarın, savurma ve yıkım gücün ikiye katlanır.',
  },
  {
    id:'vega',ranges:{power:125},name:'Vega',role:'Avcı',color:0x65ceff,power:'Ölüm Çemberi',
    hp:162,speed:24,damage:29,force:88,beam:0,cooldown:30,
    move:'Çift sıçrayış',boost:37,jump:41,jumps:2,dash:'Hayalet Adım',mobilityCd:3,
    weapon:shot('Salınım Kancası',210,120,0,42,.67,5,.63,1.2,50),
    passive:'5 sn durarak gizlen. Hareket serbest, saldırı gizliliği bozar. Arkadan %25 fazla hasar.',
    description:'Hedefleri tel çemberde tut ve dört yönden kes. L ile 80 m içinde kilitlen.',
  },
  {
    id:'volta',name:'Volta',role:'Alan kontrolü',color:0xbf93ff,power:'Fırtına Tanrısı',
    ranges:{power:300,slam:220},
    hp:155,speed:19,damage:29,force:116,beam:0,cooldown:30,
    move:'Süzülme',boost:45,jump:0,jumps:0,dash:'Yıldırım Adımı',mobilityCd:5,
    weapon:shot('Zincir Yıldırım',420,220,0,4.9,.11,1.2,.79,3.6,220),
    passive:'Beş elektrik yükü rakibi 1 sn sersemletir. Akım üç ek hedefe sıçrar.',
    description:'8 sn hızlan, elektrik hasarını artır ve nişan aldığın yere yıldırım indir. Menzil 300 m.',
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
    id:'pulse',ranges:{power:300},name:'Pulse',role:'Zırhlı',color:0x44f0c8,power:'Yörünge Bombardımanı',
    hp:180,speed:22,damage:23,force:82,beam:0,cooldown:30,
    move:'Jet uçuşu',boost:65,jump:24,jumps:1,dash:'Art Yakıcı',mobilityCd:0,
    weapon:shot('Çift Plazma',345,250,0,3.35,.085,.42,.45,2.2,66),
    burstLimit:36,
    energy:{boost:10,boostStart:2,boostDrain:9,climb:3,cruise:1,hoverRegen:5,slam:8,power:6,dive:10},
    passive:'Zırh hasarı %15 azaltır. 5 sn hasar almayınca onarım başlar. Havada dururken enerji toplar. Radar yaklaşan atışları gösterir.',
    description:'İşaretlediğin bölgeye 2 sn sonra başlayan 6 sn sürelik bombardıman çağır.',
  },
  {
    id:'esik',ranges:{power:125,slam:90},name:'Eşik',role:'Geçit ustası',color:0x5effcd,power:'Kara Delik',
    hp:172,speed:21,damage:30,force:84,beam:0,cooldown:30,
    move:'Büyülü süzülüş',boost:35,jump:46,jumps:1,dash:'Dönüş Geçidi',mobilityCd:6,
    weapon:shot('Büyü Çemberi',32,200,0,20,.69,6,.5,3,180),
    passive:'Sürekli büyü kalkanı gelen hasarı %25 azaltır. Çember 200 m boyunca büyüyerek güçlenir.',
    description:'Rakipleri ve enkazı 6 sn merkeze çek. Sonunda alanı patlat.',
  },
  {
    id:'hukum',name:'Hüküm',role:'Kuşatma mühendisi',color:0x53ef9b,power:'Mutlak Hâkimiyet',
    hp:200,speed:18,damage:29,force:124,beam:0,cooldown:30,
    move:'Zırhlı yürüyüş',boost:26,jump:16,jumps:1,dash:'Büyülü Uçuş',mobilityCd:0,
    weapon:shot('Karanlık Küre',115,250,0,22.5,.79,7,.82,4,235),
    passive:'Zırh hasarı %20, savrulmayı %50 azaltır. Emilen enerji dolunca otomatik patlar.',
    description:'35 m kubbede 8 sn uçuş bedava, saldırı ve savunma +%40. Rakipler yarı hızda, uçamaz.',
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
  solar:{},titan:{reach:48,armor:.89},vega:{},volta:{},
  vortex:{hits:[42,17,31],radii:[17,14,12],period:.48,reach:72,bonus:.35},
  pulse:{armor:.85},esik:{armor:.75},hukum:{armor:.8},
};
export function projectileDamage(spec,speed){
  const rule=skillRules[spec.id];
  return spec.weapon.damage*(1+(rule.bonus||0)*speed);
}

// Seçim ekranında ve maç içinde aynı tuş isimlerini göster.
export const kits={
  solar:{e:'Ses Dalgası',x:'Meteor Dalışı',g:'Hava Kavrayışı',v:'Basılı tut · 450 m/sn',hold:'E ile ses dalgası gönder · Basılı tutarak yönlendir'},
  titan:{e:'Sismik Yumruk',x:'Meteor Darbesi',g:'Ezici Kavrayış',v:'Aç / kapat · 96 m/sn',hold:'F ve Boşluk ile yükle'},
  vega:{e:'Bıçak Fırtınası',x:'Kartal Pençesi',g:'Zincirli Yakalama',v:'15 m · 3 hak',hold:'F ile yüzeye tutun'},
  volta:{e:'Manyetik Alan',x:'Yıldırım İnişi',g:'Metal Fırlatma',v:'40 m sıçra',hold:'G ile metal topla, bırak'},
  pulse:{e:'Füze Salvosu',x:'Roket Dalışı',g:'Enerji Kalkanı',v:'Basılı tut · 250 m/sn',hold:'E ile işaretle, bırak · G ile korun'},
  esik:{e:'Yerçekimi',x:'Anlık İniş',g:'Telekinezi',v:'Geçit aç / geri dön',hold:'E tekrar yere çarpar · G tut, bırak'},
  hukum:{e:'Büyü Patlaması',x:'Demir Kazıklar',g:'Can Sömürüsü',v:'Aç / kapat · enerji harcar',hold:'F ile yükle · G tut · 30 m'},
};
