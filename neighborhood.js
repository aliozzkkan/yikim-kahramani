// Kül Meydanı. Çizim ve işçi aynı sokak eksenlerini ve yapı sırasını kullanır.
export const districtZone={minX:-60,maxX:60,minZ:-60,maxZ:60,ceiling:38};
export const spawns=[[0,24],[-8,-1],[0,-24],[8,2],[-32,29],[32,-29],[32,29],[-32,-29]];
export const shops=['MİRA','KOR','ADA','KUZEY','KÜL','KARANFİL','LİMAN','VİRA','MERCEK','ÇINAR','ŞAFAK','LODOS','DURU','HAT','EKSEN','ROTA','YILDIZ','PASAJ','ATLAS','PERA'];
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
  for(const k of [-30,0,30])for(const swap of [false,true]){
    const pts=[-60,-30,0,30,60].map(t=>swap?[t,k]:[k,t]);
    roads.push({c:k?'minor':'major',w:k?5:11,pts,name:k?'Geçit':swap?'Kül Caddesi':'Işık Caddesi'});
  }
  return {bounds:districtZone,neighborhood:true,buildings,roads,props,sites:[],extension:[],blvd:[],trees:[],areas:[],groves:[]};
}
export const circle={start:15,final:75};
export function safeRadius(seconds){
  return Math.max(5,86-Math.max(0,seconds-circle.start)*1.8);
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
  ['SAHNE','cinema',0xbd7e64,0x253848,'crown',1]
];
export function districtPlan(b,id){
  const [,style,wall,accent,top,setback]=addresses[id];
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
export function garageRise(x,z){
  return .46*Math.max(0,Math.min(1,(1.8-Math.abs(x+16))/.55))*
    Math.max(0,Math.min(1,(11-Math.abs(z+44))/5));
}
