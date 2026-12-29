import * as THREE from './vendor/three.module.min.js';

// Merkezdeki yıkılabilir binaların indisleri worker ile ortaktır. Kaynak
// sırasını bozmadan yalnız görüş alanındaki hücreleri ekran kartına gönder.
// Kameraya yakın, arkadan gölge düşürebilen hücreler de kapsama alınır.
const pass=new THREE.Frustum(),pv=new THREE.Matrix4(),layers=[];
export function addCityLayer(scene,source,span=235,range=Infinity) {
  if(!source.count)return;
  const m=source.instanceMatrix, colors=source.instanceColor;
  const styles=source.geometry.attributes.style;
  const lots=source.geometry.attributes.aLot;
  const geometry=(styles||lots)?source.geometry.clone():source.geometry;
  if(lots)geometry.attributes.aLot.setUsage(THREE.DynamicDrawUsage);
  if(styles) geometry.attributes.style.setUsage(THREE.DynamicDrawUsage);
  const visible=new THREE.InstancedMesh(geometry,source.material,source.count);
  visible.frustumCulled=false;
  visible.renderOrder=source.renderOrder;
  visible.name=source.name||'Kent dokusu';
  visible.castShadow=source.castShadow;
  visible.receiveShadow=source.receiveShadow;
  visible.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  if(colors)visible.instanceColor=colors.clone().setUsage(THREE.DynamicDrawUsage);
  const tmp=new THREE.Matrix4(),box=new THREE.Box3();
  const groups=new Map();
  if(!geometry.boundingBox)geometry.computeBoundingBox();
  for(let i=0;i<source.count;i++){
    source.getMatrixAt(i,tmp);
    const key=Math.floor(tmp.elements[12]/span)*1000+Math.floor(tmp.elements[14]/span);
    let g=groups.get(key);
    if(!g){
      g={bounds:new THREE.Box3(),ids:[],show:false};
      groups.set(key,g);
    }
    g.bounds.union(box.copy(geometry.boundingBox).applyMatrix4(tmp));
    g.ids.push(i);
  }
  const cells=Array.from(groups.values());
  for(const c of cells)c.bounds.expandByScalar(15);
  const toGPU=attr=>{
    attr.clearUpdateRanges();
    attr.addUpdateRange(0,visible.count*attr.itemSize);
    attr.needsUpdate=true;
  };
  let version=-1;
  function select(camera){
    let changed=version!==m.version;
    for(const c of cells){
      const d=c.bounds.distanceToPoint(camera.position);
      c.distance=d;
      const show=d<range && ((visible.castShadow && d<120)||pass.intersectsBox(c.bounds));
      if(show!==c.show){changed=true;c.show=show;}
    }
    if(!changed)return;
    // Saydam katmanların sırasını koru. Katı cephelerde yakın semtler
    // derinlik tamponunu doldurunca arkadaki pikseller erken elenir.
    if(!visible.material.transparent)cells.sort((a,b)=>a.distance-b.distance);
    const src=m.array,dst=visible.instanceMatrix.array;
    let n=0;
    for(const c of cells)if(c.show){
      for(const i of c.ids){
        const a=i*16,b=n*16;
        if(src[a]===0 && src[a+2]===0 && src[a+5]===0)continue;
        for(let j=0;j<16;j++)dst[b+j]=src[a+j];
        if(colors){
          const rgb=visible.instanceColor.array;
          rgb[n*3]=colors.array[i*3];rgb[n*3+1]=colors.array[i*3+1];rgb[n*3+2]=colors.array[i*3+2];
        }
        if(styles)geometry.attributes.style.array[n]=styles.array[i];
        if(lots)geometry.attributes.aLot.array[n]=lots.array[i];
        n++;
      }
    }
    m.clearUpdateRanges();
    version=m.version;
    visible.count=n;visible.visible=n>0;
    if(!n)return;
    toGPU(visible.instanceMatrix);
    if(styles)toGPU(geometry.attributes.style);
    if(lots)toGPU(geometry.attributes.aLot);
    if(colors)toGPU(visible.instanceColor);
  }
  visible.count=0;
  scene.add(visible);layers.push(select);
}

export function selectCityLayers(camera) {
  if(!layers.length)return;
  camera.updateMatrixWorld();
  pass.setFromProjectionMatrix(pv.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
  for(const select of layers)select(camera);
}

// Özellikle sokak seviyesinde kameraya yakın bir kulenin çoğu ekranın
// üstünde kalır. Görüş piramidiyle kesişen katları geniş aralıklarla seç.
// Çöken blokların konumu değiştiğinden bu sınırlar yalnız sabit parçalara uygulanır.
export function selectFloors(b,c,d2,frustum,software,level) {
  let low=-Infinity,high=Infinity;
  if(b.cellKey!=='kopru' && (software || level>=2)){
    const {min,max}=b.viewBounds;
    const pad=software?4:20;
    for(const {normal:n,constant} of frustum.planes){
      const base=n.x*(n.x>0?max.x:min.x)+n.z*(n.z>0?max.z:min.z)+constant+pad;
      if(n.y>.001)low=Math.max(low,-base/n.y);
      else if(n.y<-.001)high=Math.min(high,-base/n.y);
      else if(base<0){high=-Infinity;break;}
    }
    if(low>max.y || high<min.y || low>high){low=Infinity;high=-Infinity;}
    else {
      low=low<=min.y?-Infinity:Math.floor(low/24)*24-3;
      high=high>=max.y?Infinity:Math.ceil(high/24)*24+3;
    }
  }
  const hideInner=b.touched && d2>(b.hideInner?53:65)**2 && level>=2;
  if(b.low!==low || b.high!==high || b.hideInner!==hideInner) {
    b.low=low;b.high=high;b.hideInner=hideInner;c.revision++;
  }
}

// Bir yol şeridinin her altı indisi bir parçadır. Ortası dışarıda kalsa bile
// uzun bir viyadük görüntüyü kesebilir. Bu yüzden dört köşeyi de kapsa.
// UV'ler ve örtüşen yolların çizim sırası değişmez.
export function indexRoad(geometry, span=120) {
  const index=geometry.index, pos=geometry.attributes.position;
  if(index.count<900)return geometry;
  const original=index.array.slice(), segments=[], cells=new Map();
  const corner=new THREE.Vector3();
  for(let i=0;i<original.length;i+=6){
    const a=original[i], b=original[i+5];
    const x=Math.floor((pos.getX(a)+pos.getX(b))/(2*span));
    const z=Math.floor((pos.getZ(a)+pos.getZ(b))/(2*span));
    const key=x+','+z;
    let cell=cells.get(key);
    if(!cell){
      cell={bounds:new THREE.Box3(),visible:null};
      cells.set(key,cell);
    }
    for(let j=0;j<6;j++)cell.bounds.expandByPoint(corner.fromBufferAttribute(pos,original[i+j]));
    segments.push(cell);
  }
  for(const c of cells.values())c.bounds.expandByScalar(2);
  index.setUsage(THREE.DynamicDrawUsage);
  layers.push(()=>{
    let changed=false;
    for(const c of cells.values()){
      const visible=pass.intersectsBox(c.bounds);
      if(c.visible!==visible){c.visible=visible;changed=true;}
    }
    if(!changed)return;
    let count=0;
    for(let i=0;i<segments.length;i++){
      if(!segments[i].visible)continue;
      for(let j=0;j<6;j++)index.array[count++]=original[i*6+j];
    }
    geometry.setDrawRange(0,count);
    if(count){
      index.clearUpdateRanges();
      index.addUpdateRange(0,count);
      index.needsUpdate=true;
    }
  });
  return geometry;
}

// Yükseklik ızgarasının komşu üçgenlerini kareler halinde sakla. Bir
// karenin tamamı kamera dışında kalmadıkça kıyısını ve yamaçlarını koru.
export function indexTerrain(geometry,tile=12){
  const {widthSegments:n,heightSegments:m}=geometry.parameters;
  const index=geometry.index, pos=geometry.attributes.position;
  const groups=[],point=new THREE.Vector3();
  for(let z=0;z<m;z+=tile)for(let x=0;x<n;x+=tile){
    const w=Math.min(n-x,tile),h=Math.min(m-z,tile);
    const data=new index.array.constructor(w*h*6);
    const bounds=new THREE.Box3();
    for(let j=0;j<=h;j++){
      const from=((z+j)*n+x)*6;
      if(j<h)data.set(index.array.subarray(from,from+w*6),j*w*6);
      for(let i=0;i<=w;i++)bounds.expandByPoint(point.fromBufferAttribute(pos,(z+j)*(n+1)+x+i));
    }
    groups.push({data,bounds,visible:null});
  }
  index.setUsage(THREE.DynamicDrawUsage);
  layers.push(()=>{
    let changed=false;
    for(const tile of groups){
      const visible=pass.intersectsBox(tile.bounds);
      if(tile.visible!==visible){changed=true;tile.visible=visible;}
    }
    if(!changed)return;
    let count=0;
    for(const tile of groups)if(tile.visible){
      index.array.set(tile.data,count);
      count+=tile.data.length;
    }
    geometry.setDrawRange(0,count);
    index.clearUpdateRanges();
    if(count){index.addUpdateRange(0,count);index.needsUpdate=true;}
  });
  return geometry;
}
