import {Frustum,Matrix4,Quaternion,Vector3} from './vendor/three.module.min.js';

// Katı, kapalı bir kutunun her eksende en fazla bir yüzü kameraya bakar.
// +X, +Y, +Z yüzlerini sakla. Diğer üç yüz aynı köşelerin yansımasıdır.
export const frontIndices=[1,3,7, 1,7,5, 2,6,7, 2,7,3, 4,5,7, 4,7,6];

// Kutular ortalanmış, eksenleri dik ve doğrudan sahneye bağlıdır.
// Hareketli bloklar için dünya eksenlerini çöken parçanın matrisinden al.
// Tek sayıda yansıma olduğunda iki ekseni takas et, sarım yönü değişmesin.
export function facingBox(material,shadow=false){
  const before=material.onBeforeCompile, key=material.customProgramCacheKey();
  material.customProgramCacheKey=()=>key+'|district-box-'+shadow;
  material.onBeforeCompile=function(shader,renderer){
    before.call(this,shader,renderer);
    const marker='cInstM = chunkInstM();';
    const offset=shader.vertexShader.indexOf(marker);
    if(offset===-1)throw Error('Kutu dönüşümü bulunamadı');
    const at=offset+marker.length;
    // Güneşin ortografik geçişi arka yüzleri çizer. Yüz seçimini ters çevir.
    const toEye=shadow?'-vec3(viewMatrix[0].z,viewMatrix[1].z,viewMatrix[2].z)':'cameraPosition-cInstM[3].xyz';
    shader.vertexShader=shader.vertexShader.slice(0,at)+`
      vec3 axisSign = (step(vec3(0.), (${toEye}) * mat3(cInstM)) * 2.0 - 1.0);
      vec3 corner = sign(position);
      if(axisSign.x*axisSign.y*axisSign.z<0.)corner=corner.yxz;
      vec3 boxNormal=corner*axisSign;
      vec3 boxVertex=boxNormal*abs(position);
      #define position boxVertex
      #define normal boxNormal
    `+shader.vertexShader.slice(at);
  };
  return material;
}

// Kamera aynı çevrede kaldığı sürece son parçaları kullan. Eğik yüzlerde
// ve köşelerde payı hem öteleme hem de görüş açısı değişiminden hesapla.
export function districtCut(){
  const frustum=new Frustum(), vp=new Matrix4(), pos=new Vector3(), rot=new Quaternion();
  const light=new Vector3(), slopes=new Float32Array(6);
  let aspect=0,fov=0,revision=0;
  function update(camera,sun){
    if(aspect===camera.aspect&&Math.abs(fov-camera.fov)<.5&&pos.distanceToSquared(camera.position)<.36&&
      Math.abs(rot.dot(camera.quaternion))>.9998&&light.distanceToSquared(sun)<.0001)return revision;
    pos.copy(camera.position);rot.copy(camera.quaternion);light.copy(sun);
    aspect=camera.aspect;fov=camera.fov;
    frustum.setFromProjectionMatrix(vp.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
    for(let i=0;i<6;i++)slopes[i]=Math.max(0,-frustum.planes[i].normal.dot(sun))/Math.max(.01,sun.y);
    return ++revision;
  }
  function outside(m,k,size,shadow){
    const x=m[k+12],y=m[k+13],z=m[k+14];
    // Kutu yarıçapı. Döndürülmüş veya uzatılmış tente, merdiven ve kirişler de dahil.
    const r=Math.sqrt(size.x*(m[k]**2+m[k+1]**2+m[k+2]**2)+size.y*(m[k+4]**2+m[k+5]**2+m[k+6]**2)+
      size.z*(m[k+8]**2+m[k+9]**2+m[k+10]**2));
    const distance=Math.abs(x-pos.x)+Math.abs(y-pos.y)+Math.abs(z-pos.z);
    const pad=r+.72+.06*(distance+r);
    // Güneş arkamızdaysa görüş dışında kalan bir elemanın gölgesi içeri uzanabilir.
    const height=shadow?Math.max(0,y+r+1):0;
    for(let i=0;i<6;i++){
      const p=frustum.planes[i],n=p.normal;
      if(n.x*x+n.y*y+n.z*z+p.constant+pad+height*slopes[i]<0)return true;
    }
    return false;
  }
  return {update,outside};
}
