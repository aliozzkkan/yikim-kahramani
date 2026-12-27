// Yalnız oyuncu modellerinin maliyeti. WebGL, harita, fizik, indirme ve
// derleyici ısınması dahil değildir. Önceki sürümün dizini de verilebilir.
import {readFile} from 'node:fs/promises';
import {pathToFileURL,fileURLToPath} from 'node:url';
import {resolve} from 'node:path';

async function sample(root){
  const file=name=>pathToFileURL(resolve(root,name));
  const {HEROES}=await import(file('roster.js'));
  const {prepareHero,prepareTitan,prepareSolar,makeHero,poseHero}=await import(file('fighters.js'));
  const result={};
  for(const lite of [true,false]){
    const actors=[];
    let payload=0,triangles=0,vertices=0;
    for(const {id} of HEROES){
      const legacy={solar:prepareSolar,titan:prepareTitan}[id];
      if(prepareHero||legacy){
        const data=await readFile(file('assets/'+id+(lite&&prepareHero?'-low':'')+'.glb'));
        payload+=data.length;
        const bytes=data.buffer.slice(data.byteOffset,data.byteOffset+data.length);
        if(prepareHero)await prepareHero(id,lite,bytes);
        else await legacy(bytes);
      }
      const h=makeHero(id,{lite}),g=h.mesh.geometry;
      triangles+=g.index.count/3;
      vertices+=g.attributes.position.count;
      actors.push(h);
    }
    const state={ground:true,vel:[0,0,-4],shotCd:.06};
    function frame(f){
      for(const [i,h] of actors.entries()){
        const t=(f+13*i)%150;
        state.shotT=t<18?.3-t/60:0;
        state.powerT=t>=64&&t<97?(h.id==='pulse'?3:.55)-(t-64)/60:0;
        poseHero(1/60,4,0,f/60,h,t>=30&&t<48?1-(t-30)/18:0,state);
        h.group.updateMatrixWorld();
        h.mesh.skeleton.update();
      }
    }
    const times=[];
    for(let i=0;i<15;i++){
      const start=performance.now();
      for(let j=0;j<150;j++)frame(i*150+j);
      if(i>3)times.push((performance.now()-start)/150);
    }
    const poseMs=times.sort((a,b)=>a-b)[5].toFixed(3);
    result[lite?'Rakip':'Oyuncu']={payload,triangles,vertices,poseMs};
    actors.forEach(h=>h.dispose());
  }
  return result;
}
const current=fileURLToPath(new URL('../',import.meta.url));
for(const root of [...process.argv.slice(2),current]){
  console.log(root);
  console.table(await sample(root));
}
