// Bir deneyde tek bina. Cephe modülleri ve ölçüm sahası bu yerleşimi paylaşır.
// Kütleler ton. Kutu hacmi, koltuk ve rafın boşluklarını da kapsar.
export const furnishings={labRail:.084,labSofa:.082,labTable:.031,labBed:.105,labShelf:.124,labKitchen:.246,labHvac:.322};
export const labTypes=['labWindow','labBalcony','labEntry','labShop','labCap','labFins',
  'labDeck','labDrape','labPlant','labCafe','labRx','labCup','labCross',...Object.keys(furnishings)];
export const labArea=96*96;
export const labYaw=.255,labPitch=.323;
export function laboratory(){
  const block={x0:-10,z0:-8,nx:5,nz:4,ny:6,lab:true,name:'KORU 24',front:0,
    kind:'apartment',address:['KAHVE','arcade',0xece8dd,0x313c40,'flat',0]};
  return {name:'Yıkım Laboratuvarı',lab:true,neighborhood:true,area:labArea,spawnYaw:labYaw,
    bounds:{minX:-48,maxX:48,minZ:-48,maxZ:48,ceiling:46},
    spawns:[[7.6,30]],buildings:[block],props:[],sites:[],blvd:[],roads:[],extension:[],areas:[],trees:[],groves:[]};
}

// Numuneler aynı darbe noktasına ve zamana sahiptir. Göçme sırası burada
// tanımlanmaz, taşıyıcı ağının o andaki durumundan çıkar.
export function trials(id){
  if(id==='labGlass')return [{time:0,point:[-4,1.42,8],type:'panel'}];
  if(id==='labCorner')return [{time:0,point:[10,1.37,8],type:'col'}];
  if(id==='labRow'||id==='labBase'){
    const rows=id==='labRow'?[8]:[8,4,0,-4,-8];
    return rows.flatMap((z,r)=>[10,6,2,-2,-6,-10].map((x,i)=>({
      time:id==='labRow'?i*.32:r*1.1+i*.16,point:[r%2?-x:x,1.37,z],type:'col'
    })));
  }
  return [];
}

// Yalnız analiz görünümünde ve yük dağılımı değiştiğinde üretilir.
// İki kiriş yönü de yerel +X ekseninden başlar. Bir döşeme için
// merkezdeki kısa kare, o döşemenin en yüksek zorlanmasını gösterir.
export function labSnapshot(b){
  const data=new Float32Array(b.elems.length*5);
  let n=0;
  for(const e of b.elems){
    if(e.state!=='static'||e.type==='panel'||e.fixture)continue;
    const {x,y,z}=e.pos;
    data[n++]=x;data[n++]=y;data[n++]=z;
    data[n++]=e.type==='col'?0:e.type==='beam'?Math.abs(e.quat.y)>.5?2:1:3;
    data[n++]=e.scheduled?2:b.labLoad.ratios[e.id];
  }
  return data.slice(0,n);
}
