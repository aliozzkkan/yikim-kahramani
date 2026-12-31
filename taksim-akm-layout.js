// AKM'nin yerel eksenleri. Meydana bakan cephe +Z, eşik z=0.
// Görsel ve fizik aynı giriş boşluklarından ve aynı dönüşümden türetilir.
export const akmDoors=[-18,0,18];
export const akmGlass=[[-31.8,-20.5],[-15.5,-2.5],[2.5,15.5],[20.5,31.8]];
export const akmBoxes=[
  [0,15.5,-39,66,31,62],                 // salon ve sahne
  [0,18.3,-4,66,25.4,8],                 // üst fuaye
  ...[-32.4,32.4].map(x=>[x,2.8,-4,1.2,5.6,8]),
  ...akmGlass.map(([a,b])=>[(a+b)/2,2.8,-2.75,b-a,5.6,.125]),
  ...akmDoors.map(x=>[x,4.45,-2.75,5,2.3,.22])
];
