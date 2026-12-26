// Modelin orijini tekerleklerin altındadır. Hem çizim hem fırlatma
// aynı kamera uzayını kullanır. Şasinin ortası orijinden 75 cm yukarıda.
import {Matrix4} from './vendor/three.module.min.js';
const offset=new Matrix4().makeTranslation(0,.58,-.88);
export function carPose(out,camera){
  return out.makeRotationFromQuaternion(camera.quaternion).setPosition(camera.position).multiply(offset);
}
