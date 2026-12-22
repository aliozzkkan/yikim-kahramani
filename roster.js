// Kahraman kartları ve simülasyon aynı değerleri kullanır. Sıra ağ protokolünün de bir parçası.
// speed m/sn, damage tek yumrukta hasar, force darbe hızı, beam saniyelik hasar, cooldown saniye.
export const HEROES = [
  {
    id: 'solar', name: 'Solar', role: 'Nişancı', color: 0xffca54, power: 'Güneş huzmesi',
    description: 'Yoğun ısı ışınıyla aynı hat üzerindeki hedefleri ve duvarları del.',
    hp: 135, speed: 27, damage: 24, force: 96, beam: 46, cooldown: 5,
  },
  {
    id: 'titan', name: 'Titan', role: 'Ağır sıklet', color: 0xff773c, power: 'Fay kırığı',
    description: 'Yakındaki rakipleri binaların içinden savur. Ağır gövden darbeye direnir.',
    hp: 195, speed: 19, damage: 42, force: 180, beam: 22, cooldown: 6,
  },
  {
    id: 'vega', name: 'Vega', role: 'Avcı', color: 0x65ceff, power: 'Kanca',
    description: 'Rakibi kendine çek. Boşa nişan alırsan kancan seni ileri taşır.',
    hp: 110, speed: 33, damage: 22, force: 78, beam: 32, cooldown: 3,
  },
  {
    id: 'volta', name: 'Volta', role: 'Alan kontrolü', color: 0xbf93ff, power: 'Zincir yıldırım',
    description: 'Şimşeği üç hedef arasında sektir ve rakiplerini kısa süre sersemlet.',
    hp: 155, speed: 23, damage: 32, force: 126, beam: 31, cooldown: 5,
  },
  {
    id: 'vortex', name: 'Vortex', role: 'Öncü', color: 0xff545d, power: 'Sesüstü hücum',
    description: 'Bir anda ileri atıl. Önüne çıkanları sürükle ve binaları yar.',
    hp: 145, speed: 36, damage: 31, force: 146, beam: 26, cooldown: 4,
  },
  {
    id: 'pulse', name: 'Pulse', role: 'Zırhlı', color: 0x44f0c8, power: 'Füze salvosu',
    description: 'Üç hedefe güdümlü salvo ateşle. Zırhın üç saniye hasarı azaltır.',
    hp: 160, speed: 25, damage: 23, force: 82, beam: 37, cooldown: 7,
  },
];

export const heroById = (id) => HEROES.find((h) => h.id === id) || HEROES[0];
