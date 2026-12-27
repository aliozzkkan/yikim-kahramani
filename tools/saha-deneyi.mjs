// node tools/saha-deneyi.mjs titan solar
// Her tur kendi Rapier dünyasında çalışır. İki taraf aynı başlangıç
// noktasını ve aynı tuş dizisini sırayla alır. Bot normal zorluktadır.
import {readFile} from 'node:fs/promises';
import {Worker,isMainThread,workerData,parentPort} from 'node:worker_threads';
import {HEROES} from '../roster.js';
import assert from 'node:assert/strict';

if(isMainThread){
  const [a='solar',b='titan']=process.argv.slice(2);
  assert(a!==b&&[a,b].every(id=>HEROES.some(h=>h.id===id)));
  const rows=[];
  for(const site of ['meydan','sokak','çatı']){
    for(const swap of [false,true]){
      const config={hero:swap?b:a,bot:swap?a:b,site};
      rows.push(await new Promise((resolve,reject)=>{
        const w=new Worker(new URL(import.meta.url),{workerData:config});
        w.once('error',reject);
        w.once('message',data=>{resolve({...config,...data});w.terminate();});
      }));
    }
  }
  console.table(rows);
}else{
  const {hero,bot,site}=workerData;
  let time=1000,seed=2026,state,next,result;
  globalThis.self=globalThis;
  globalThis.fetch=async url=>({json:async()=>JSON.parse(await readFile(url,'utf8'))});
  globalThis.postMessage=m=>{
    if(m.t==='state')state=m;
    if(m.t==='evalr'){assert.ifError(m.err);result=m.r;}
  };
  Math.random=()=>(seed=Math.imul(seed,16807)>>>0)/2**32;
  performance.now=()=>time;
  globalThis.setTimeout=fn=>next=fn;
  globalThis.clearTimeout=()=>next=null;
  await import('../sim.js?mod=mahalle&harita=hollywood&z=1&dr=0&hero='+hero);
  const send=data=>self.onmessage({data});
  async function step(act=[],opts={}){
    await send({t:'in',locked:true,yaw:0,pitch:0,keys:[],act,...opts});
    time+=1000/60;next();
  }
  await send({t:'set',buildR:46,maxFreePieces:120});
  await step(['start']);
  await send({t:'eval',src:`
    const b=S.bots.find(b=>b.hero==='${bot}'),B=S.buildings[0];
    S.bots.splice(0,S.bots.length,b);
    S.constructBuilding(B);
    const [x,y,z]=({meydan:[0,1,0],sokak:[30,1,18],çatı:[B.cx,B.maxY+1,B.cz]})['${site}'];
    b.wait=.4;b.powerCd=.7;
    b.pos.set(x,y,z-5);S.player.pos.set(x,y,z+5);
    S.player.vel.setScalar(0);b.vel.setScalar(0);
    return [b.id,b.hp,S.player.hp,y];
  `});
  const [focus,hp,max,y0]=result;
  let firstHit=null,firstIn=null,move=0,minHeight=y0,peak=0;
  for(let i=0;i<60*16&&!state.game.end;i++){
    const opponent=state.bots.find(b=>b.id===focus);
    if(!opponent||!opponent.hp)break;
    const d=opponent.pos.map((v,i)=>v-state.player.pos[i]),dist=Math.hypot(...d);
    const act=[],keys=dist>5?['KeyW']:[];
    if(i>20&&i%24===0&&dist<=5.8)act.push(++move%3?'punch':'kick');
    if(i%90===42)act.push('power');
    if(i%120===80&&dist>6)act.push('dash');
    await step(act,{focus,heat:dist>5,keys,yaw:Math.atan2(-d[0],-d[2]),pitch:Math.asin(d[1]/Math.max(.001,dist))});
    if(state.player.hp<max)firstIn??=+state.game.elapsed.toFixed(2);
    if((state.bots.find(b=>b.id===focus)?.hp??0)<hp)firstHit??=+state.game.elapsed.toFixed(2);
    minHeight=Math.min(minHeight,state.player.pos[1]);
    peak=Math.max(peak,state.stats.chunks);
  }
  parentPort.postMessage({firstHit,firstIn,hp:Math.ceil(state.player.hp),other:Math.ceil(state.bots[0]?.hp||0),
    seconds:+state.game.elapsed.toFixed(2),drop:+(y0-minHeight).toFixed(1),chunks:peak});
}
