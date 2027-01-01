// Saniye ve metre. Ses kabuğu ve isabet testi aynı küre kesitini kullanır.
export const sonic = Object.freeze({
  duration:3, interval:.2, speed:120, range:34, cosine:.85, damage:5.4,
  tail:.14, capacity:32
});
export const sonicAperture=Math.sqrt(1-sonic.cosine**2);

// Eldivenler 74° görüş açısında çiziliyor. Vizörde kor ve halkalar
// kullanıcının seçtiği görüş açısı ve yakın düzlemde de ellerle hizalı kalır.
export function starEmitter(out,origin,dir,pov){
  if(!pov){
    out.copy(origin).addScaledVector(dir,.9).y+=.37;
    return 1;
  }
  const depth=Math.max(.5,1.6*pov.near);
  const scale=depth*Math.tan(pov.fov*Math.PI/360)/Math.tan(37*Math.PI/180);
  out.set(0,-.27*scale,-depth).applyQuaternion(pov.quaternion).add(pov.position);
  return scale*.38;
}
