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
