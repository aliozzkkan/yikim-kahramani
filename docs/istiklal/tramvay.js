import * as T from '../../vendor/three.module.min.js';

// Düzlemde yay uzunluğunu kullan. Noktalar sıklaştığında araç hızlanmasın,
// gövdenin yönünü tek bir çizgi parçası değil iki aks belirlesin.
export function trackSampler(flat){
  const points=[],km=[0];
  for(let i=0;i<flat.length;i+=2){
    const p=new T.Vector3(flat[i],0,flat[i+1]);
    if(i)km.push(km.at(-1)+points.at(-1).distanceTo(p));
    points.push(p);
  }
  const length=km.at(-1);
  function at(s,dest){
    s=T.MathUtils.clamp(s,0,length);
    let i=1;
    while(i<km.length-1&&km[i]<s)i++;
    return dest.lerpVectors(points[i-1],points[i],(s-km[i-1])/(km[i]-km[i-1]||1));
  }
  return {km,length,at};
}

// Konsept maketi için tek örneklemeli, iki uçlu T2 vagonu. Ölçüler temsili.
export function wagon(){
  const pieces=[],red=0xc32113,black=0x29252a,cream=0xffedc5,glass=0x324651;
  const box=(color,x,y,z,w,h,l)=>pieces.push([color,x,y,z,w,h,l]);
  box(black,0,.53,0,1.81,.46,7.95);
  box(red,0,1.52,0,2.18,1.55,8.2);
  box(cream,0,1.95,0,2.22,.1,8.26);
  box(glass,0,2.43,0,2.1,1.04,8.12);
  box(cream,0,3.01,0,2.24,.23,8.36);
  box(black,0,3.18,0,2.38,.14,8.6);
  box(0xe7d9bb,0,3.32,0,2.32,.16,8.51);
  box(0x92735b,0,3.52,0,1.18,.28,5.82);
  box(cream,0,3.71,0,1.3,.12,6);
  for(const side of [-1,1]){
    for(let k=-4;k<=4;k++)box(cream,side*1.06,2.46,k,.09,1.09,.087);
    for(const z of [-3.44,3.44]){
      box(black,side*1.1,1.77,z,.06,2.23,.71);
      box(0x926443,side*1.13,1.17,z,.05,.84,.6);
      box(black,side*.57,.4,z*.63,.34,.68,.72);
    }
    for(const x of [-1,-.39,.39,1])box(cream,x,2.44,side*4.06,.08,1.05,.08);
    box(black,0,3.01,side*4.22,1.18,.27,.12);
    box(cream,0,1.37,side*4.14,.35,.35,.16);
    box(black,0,.63,side*4.28,1.6,.2,.44);
  }
  const model=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshLambertMaterial(),pieces.length);
  const m=new T.Matrix4(),tint=new T.Color();
  pieces.forEach(([color,x,y,z,w,h,l],i)=>{
    model.setMatrixAt(i,m.makeScale(w,h,l).setPosition(x,y,z));model.setColorAt(i,tint.set(color));
  });
  return model;
}
