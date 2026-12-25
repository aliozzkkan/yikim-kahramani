import { createSoundWorker } from './resources.js';

// Menü ve oyun aynı AudioContext ile aynı tamponları paylaşır. Kullanıcı
// menüde hiç ses dinlemezse sentez ilk oyuna kadar başlamaz.
const libraries=new WeakMap();
export function effectsFor(ctx){
  if(!libraries.has(ctx)){
    const ready=new Promise((resolve,reject)=>{
      const worker=createSoundWorker();
      worker.onerror=worker.onmessageerror=()=>{
        worker.terminate();
        reject(new Error('Efektler yüklenemedi'));
      };
      worker.onmessage=({data:{rates,samples}})=>{
        try{
          const bank=new Map();
          for(const [name,pcm] of Object.entries(samples)){
            const buffer=ctx.createBuffer(1,pcm.length,rates[name]);
            buffer.copyToChannel(pcm,0);
            bank.set(name,buffer);
          }
          resolve(bank);
        }catch(err){reject(err);}
      };
    });
    libraries.set(ctx,ready);
    ready.catch(()=>libraries.delete(ctx));
  }
  return libraries.get(ctx);
}
