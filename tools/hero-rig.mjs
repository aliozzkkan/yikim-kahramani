// Blender'da da oyundaki gerçek eklem merkezleri ve ebeveyn zincirleri kullanılır.
import {makeHero} from '../fighters.js';
const hero=makeHero(process.argv[2]);
hero.root.scale.setScalar(1);
hero.group.updateMatrixWorld();
const rig=hero.mesh.skeleton.bones.map(b=>({
  name:b.name.replaceAll(':','_'), parent:b.parent.name.replaceAll(':','_'),
  at:b.matrixWorld.elements.slice(12,15).map(x=>Math.round(x*10000)/10)
}));
process.stdout.write(JSON.stringify(rig));
