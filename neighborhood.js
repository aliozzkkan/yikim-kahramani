// Kül Meydanı. Çizim ve işçi aynı sokak eksenlerini ve yapı sırasını kullanır.
export const districtArea=28800;
const half=Math.sqrt(districtArea)/2;
export const districtZone={minX:-half,maxX:half,minZ:-half,maxZ:half,ceiling:38};
export const spawns=[[0,30],[-30,0],[0,-30],[30,0],[-30,62],[62,-30],[30,-62],[-62,30]];
// Kuzey, doğu, güney ve batı. Her cephede farklı yükseklikler ve arka sokaklar.
// İsim, iş kolu, cephe, sıva, vurgu, çatı, geri çekilen kat, en, derinlik, kat.
const outer=[
  ['PUSULA','HARİTA','mill',0x986351,0x244b4d,'flat',0,5,3,3],
  ['PALAS','PANSİYON','ribs',0xe4bf91,0x70352c,'crown',1,4,4,4],
  ['KOZA','KUMAŞ','shutter',0xcadaab,0x31604c,'tile',0,4,3,2],
  ['İSKELE','BÜFE','arcade',0xd79c7e,0x294057,'terrace',1,4,3,3],
  ['SAZ','MÜZİK','bay',0xdfad8e,0x774236,'tile',0,4,3,3],
  ['SARNIÇ','LOKANTA','arcade',0xc69c75,0x264847,'terrace',1,5,4,3],
  ['LÜMEN','GALERİ','cinema',0xe8d1a8,0x733041,'crown',1,4,4,4],
  ['ÇARK','TAMİR','mill',0x9b6044,0x383a40,'flat',0,5,3,2],
  ['YONCA','MANAV','shutter',0xbec69e,0x466030,'tile',0,5,3,2],
  ['KUMSAL','KAFE','bay',0xe9cc96,0x1d5257,'terrace',1,4,3,3],
  ['YAKUT','KONAK','ribs',0xbe785c,0x732839,'crown',1,4,4,4],
  ['SEDEF','SERAMİK','arcade',0xbbcfc7,0x304561,'flat',0,4,3,3],
  ['VADİ','ÇAY EVİ','bay',0xd5ae7c,0x455239,'tile',0,4,3,2],
  ['KİLİT','HIRDAVAT','mill',0x995844,0x23373e,'flat',0,4,4,3],
  ['EVREN','SAHAF','shutter',0x9bb1ac,0x31514f,'terrace',1,5,3,4],
  ['AKŞAM','TİYATRO','cinema',0xddb08b,0x6a2338,'crown',1,4,4,3]
];
export const shops=['MİRA','KOR','ADA','KUZEY','KÜL','KARANFİL','LİMAN','VİRA','MERCEK','ÇINAR','ŞAFAK','LODOS','DURU','HAT','EKSEN','ROTA','YILDIZ','PASAJ','ATLAS','PERA',...outer.map(row=>row[0])];
export function neighborhood(){
  const buildings=[],roads=[],props=[];
  const add=(cx,cz,nx,nz,ny,front,facade)=>{
    const name=shops[buildings.length];
    buildings.push({x0:cx-2*nx,z0:cz-2*nz,nx,nz,ny,front,facade,name,kind:'apartment'});
  };
  for(const a of [-1,1])for(const b of [-1,1]){
    const i=(a+1)+(b+1)/2;
    add(a*18,b*18,4,4,[5,4,6,5][i],-a*Math.PI/2,['brick','istB','deco','istA'][i]);
    add(a*18,b*44,4,5,[7,5,4,6][i],-a*Math.PI/2,['istA','deco','brick','istB'][i]);
    add(a*44,b*18,5,4,[4,6,5,7][i],b<0?0:Math.PI,i%2?'brick':'istC');
    add(a*46,b*46,5,5,[6,3,7,5][i],-a*Math.PI/2,i%2?'istB':'deco');
    for(const [type,x,z,yaw] of [['lamp',7,12,0],['palm',7,22,0],['car',4,17,Math.PI/2],['car',21,4,0],['lamp',13,7,Math.PI/2],['palm',22,7,0],['palm',7,39,0],['lamp',40,7,0]])
      props.push({type,x:a*x,z:b*z,yaw:yaw+(a===b?0:Math.PI),scale:type==='palm'?.68:1});
  }
  for(const s of [-1,1]){
    add(0,s*50,4,4,s<0?8:5,s<0?0:Math.PI,'deco');
    add(s*50,0,4,4,s<0?5:7,-s*Math.PI/2,'brick');
  }
  // İç mahalle ve üç özgün geçidin indeksleri değişmez. Çevre yolunun
  // iki yanında en az 1,5 m kaldırım, arka cephelerde yürünebilir boşluk var.
  outer.forEach((row,i)=>{
    const [w,d,h]=row.slice(-3);
    const axis=i%8>=4,side=i<4||i>=12?-1:1;
    const u=[-46,-16,16,46][i%4],v=side*(66+2*d);
    const front=axis?-side*Math.PI/2:side<0?0:Math.PI;
    if(axis)add(v,u,d,w,h,front,row[2]);
    else add(u,v,w,d,h,front,row[2]);
  });
  const axes=[-62,-30,0,30,62];
  for(const k of axes)for(const swap of [false,true]){
    // İki ana cadde, uçlarındaki binaların girişlerinde sona erer.
    const stops=k?[-half,...axes,half]:[-42,-30,0,30,42];
    const pts=stops.map(t=>swap?[t,k]:[k,t]);
    const name=Math.abs(k)===62?'Çevre Yolu':k?'Geçit':swap?'Kül Caddesi':'Işık Caddesi';
    roads.push({c:k?'minor':'major',w:k?5:11,pts,name});
  }
  const areas=[];
  const prop=(type,x,z,yaw=0,scale=1)=>props.push({type,x,z,yaw,scale});
  for(const a of [-1,1])for(const b of [-1,1]){
    // Köşelerde alçak siperler, iki açık buluşma noktası ve iki otopark.
    const park=b<0;
    const name=park?(a<0?'Anıt Parkı':'Palmiye Bahçesi'):(a<0?'Batı Otoparkı':'Doğu Otoparkı');
    const x=74*a,z=74*b;
    areas.push({name,x,z,k:park?'grass':'parking',pts:[[x-8,z-8],[x+8,z-8],[x+8,z+8],[x-8,z+8]]});
    if(park){
      if(a<0)prop('monument',x,z,0,.69);
      for(const sign of [-1,1]){
        prop('palm',x+6*sign,z-5,0,.85);
        prop('bench',x+sign*5,z+2,Math.PI/2);
        if(a>0)prop('palm',x+sign*3,z+5,0,.63);
      }
    }else{
      for(const sign of [-1,1])prop('car',x+sign*4,z+2,Math.PI/2);
    }
    prop('lamp',a*67,b*67);
    prop('lamp',a*58,b*13,Math.PI/2);
    prop('lamp',a*13,b*58);
    prop('palm',a*58,b*46,0,.71);
    prop('palm',a*46,b*58,0,.71);
  }
  return {bounds:districtZone,neighborhood:true,buildings,roads,props,sites:[],extension:[],blvd:[],trees:[],areas,groves:[]};
}
// Koruma küresi, köşelerde tavan yüksekliğinde uçanları da kapsar.
const centerY=2;
export const circle={
  start:25,end:120,final:135,minimum:5,centerY,
  initial:Math.ceil(Math.hypot(half,half,districtZone.ceiling-centerY))
};
export function safeRadius(seconds,initial=circle.initial){
  const t=Math.max(0,Math.min(1,(seconds-circle.start)/(circle.end-circle.start)));
  return initial+(circle.minimum-initial)*t;
}

// Kimlikler dükkân ve cephe atlasında ortak. Son iki alan çatı biçimi ve
// çatı katının caddeden kaç kat önce geri çekileceğini belirler.
export const addresses=[
  ['FIRIN','arcade',0xe6bb83,0x8d3421,'tile',0],
  ['ATÖLYE','mill',0xb16c52,0x194942,'terrace',2],
  ['KİTAPEVİ','shutter',0xa1b3a5,0x254742,'tile',0],
  ['OTEL','ribs',0xe2d8c7,0x755132,'crown',1],
  ['ECZANE','ribs',0xc7cfc6,0x842529,'crown',1],
  ['ÇİÇEKÇİ','shutter',0xd6a392,0x546b46,'tile',0],
  ['BALIKÇI','arcade',0xe4d9b7,0x154b63,'terrace',1],
  ['BASKI','mill',0x954532,0x293a46,'flat',0],
  ['FOTOĞRAF','bay',0x9da9b0,0x244759,'terrace',2],
  ['KAHVE','arcade',0xd9b786,0x3c5141,'tile',0],
  ['BERBER','mill',0xa96a46,0x682431,'flat',0],
  ['TERZİ','bay',0xcda887,0x71352b,'tile',0],
  ['PASTANE','shutter',0xf2d8b2,0x35665e,'tile',0],
  ['PLAK','mill',0x74362f,0x26313a,'terrace',2],
  ['TASARIM','ribs',0xc0ac93,0x414053,'flat',0],
  ['BİSİKLET','bay',0xd89566,0x31516c,'terrace',1],
  ['SİNEMASI','cinema',0xe8c999,0x84202a,'crown',2],
  ['ANTİKA','arcade',0xb49571,0x66402d,'tile',0],
  ['SAAT','bay',0xb7bfb9,0x425044,'terrace',1],
  ['SAHNE','cinema',0xbd7e64,0x253848,'crown',1],
  ...outer.map(row=>row.slice(1,7))
];
export function districtPlan(b,id){
  const [,style,wall,accent,top,setback]=b.address??addresses[id];
  const foot=Array.from({length:b.ny},(_,floor)=>{
    const n=floor>=b.ny-setback?1:0;
    const back=top==='crown'&&floor===b.ny-1?1:0;
    const alongX=Math.abs(Math.sin(b.front))>.5;
    const positive=(alongX?Math.sin(b.front):Math.cos(b.front))>0;
    const lo=positive?back:n,hi=positive?n:back;
    return alongX?[lo,b.nx-hi,back,b.nz-back]:[back,b.nx-back,lo,b.nz-hi];
  });
  return {style,wall,accent,top,foot};
}

// İç mekân atlasında mağaza afişlerinin ardından birer sıra manzara ve raf gelir.
export const artOffset=(count=addresses.length)=>Math.ceil(count/4)*4;

// Bölge izleri ve yapının zemindeki iki açık yüzü aynı ekseni paylaşır.
// 1 = batı otoparkı, 7 = doğu avlusu, 17 = sahne pasajı.
export const routes=[
  {id:1,x:-16,z:-44,w:3.32,l:26,ink:'#f4b552',name:'P  /  01'},
  {id:7,x:-46,z:46,w:10.4,l:24,ink:'#73c3a5',name:'AVLU'},
  {id:17,x:-48,z:0,w:3.35,l:22,ink:'#ef8667',name:'PASAJ'}
];
export function groundOpening(index,x,z){
  const lane=routes.find(r=>r.id===index);
  if(!lane)return false;
  return Math.abs(x-lane.x)<lane.w*.5||(index===7&&Math.abs(z-lane.z)<1.8);
}
const garage=routes[0],lip=1.8,bevel=.55,run=11,slope=5;
export function garageRise(x,z){
  return .46*Math.max(0,Math.min(1,(lip-Math.abs(x-garage.x))/bevel))*
    Math.max(0,Math.min(1,(run-Math.abs(z-garage.z))/slope));
}

// Meydan düzdür. Yalnız garajın eğimlerinde sık örnek alıp bütün zemini
// tek parça tutarak hem sınırları hem de rampayı aynı çarpışmaya dahil et.
export function districtFloor(){
  const {x,z}=garage,limit=half+4;
  const xs=[-limit,x-lip,x-lip+bevel,x+lip-bevel,x+lip,limit];
  const ramp=Array.from({length:slope+1},(_,i)=>run-i);
  const zs=[-limit,...ramp.map(d=>z-d),...ramp.reverse().map(d=>z+d),limit];
  const vertices=[],indices=[],n=xs.length;
  for(const v of zs)for(const u of xs)vertices.push(u,garageRise(u,v),v);
  for(let j=0;j<zs.length-1;j++)for(let i=0;i<n-1;i++){
    const k=j*n+i;
    indices.push(k,k+n,k+1,k+1,k+n,k+n+1);
  }
  return {vertices:new Float32Array(vertices),indices:new Uint32Array(indices)};
}
