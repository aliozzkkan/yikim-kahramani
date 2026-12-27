// Kontrollü düello modeli. Harita, ağ gecikmesi ve insan davranışı ölçülmez.
// Aynı rastgele dizileri iki tarafa da sırayla ver. Yüksek isabetli taraf
// yer değiştirir, iki rakibin aynı anda vurabildiği adımlarda sıra avantajı yok.
import {HEROES,skillRules,projectileDamage,armorFactor} from '../roster.js';
import {contactTime,price} from '../combat.js';
import {pathToFileURL} from 'node:url';

function random(seed){
  return ()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
}
function spawn(spec,seed){
  const rng=random(seed);
  return {spec,rng,r:skillRules[spec.id],hp:spec.hp,power:rng()*2.1,fire:rng()*.63,energy:100,
    chain:0,last:-5,shield:0,ward:0,dodge:0,nextV:.3+rng()*2,stun:0,aim:.5+rng()*.36,pending:[]};
}
function action(a,b,t,d){
  if(t<a.stun)return;
  const {spec:h,r,rng}=a,id=h.id,w=h.weapon;
  const chance=a.aim+(d<=6?.14:d>=45?-.11:0);
  const hit=(amt,wait=0,stun=0)=>b.pending.push({at:t+wait,amt,stun});
  if(t>=a.nextV&&a.energy>20){
    a.nextV=t+Math.max(2,h.mobilityCd);
    const ram=id==='vortex'||id==='titan';
    if(id==='hukum'){a.ward=t+r.guardTime;a.shield=r.shield;if(d<=12)hit(24*(1-.48*d/12));}
    else if(id==='vega')a.dodge=t+.39;
    else if((ram && d<=(id==='titan'?18:32)) || (id==='volta'&&d<=17) || (id==='pulse'&&d<24) || id==='solar'){
      if(rng()<chance*.52)hit(ram?(id==='titan'?25:34):id==='volta'?14:40,.15);
    }else if(id==='esik')a.dodge=t+.18;
    a.energy-=7;
  }
  if(t>=a.power&&d<=r.reach&&a.energy>=12){
    a.energy-=12;a.power=t+h.cooldown;
    if(id==='pulse')a.ward=t+r.guardTime;
    if(rng()<Math.min(.98,chance+.24)){
      for(let i=0;i<r.hits.length;i++){
        if(i && rng()>.81**i)continue;
        hit(r.hits[i]*(id==='titan'?1-.48*d/r.reach:1),i*(r.period||0),
          id==='volta'?1.1:id==='vega'?.8:id==='esik'&&!i?.22:0);
      }
    }
  }
  if(t<a.fire)return;
  const melee=d<=5 && rng()<.55;
  if(t-a.last>1.65)a.chain=0;
  const finish=melee&&a.chain===2;
  const period=melee?(finish?.48:.28):h.beam?.2:w.period;
  const cost=melee?(finish?price.kick:price.punch):h.beam?w.cost*period:w.cost;
  if(a.energy<cost){a.fire=t+2;a.energy+=21;return;}
  a.energy-=cost;a.fire=t+period;
  if(rng()>chance)return;
  if(melee){
    hit(h.damage*[.8,1.04,1.78][a.chain],contactTime(id,finish),finish?.14:.37);
    a.chain=(a.chain+1)%3;a.last=t;
  }
  else if(h.beam)hit(h.beam*period);
  else {
    hit(projectileDamage(h,rng()),d/w.speed);
    if(id==='hukum'&&rng()<.77)hit(14,d/w.speed+.24);
  }
}
function resolve(a,t){
  for(let i=a.pending.length-1;i>=0;i--){
    const event=a.pending[i];
    if(t<event.at)continue;
    a.pending.splice(i,1);
    if(t<a.dodge)continue;
    const covered=t<a.ward;
    let damage=event.amt*(a.spec.id==='pulse'?armorFactor(a.ward-t):a.r.armor??1);
    if(covered&&a.shield){
      const absorbed=Math.min(damage,a.shield);
      a.shield-=absorbed;damage-=absorbed;
      if(damage<=0)continue;
    }
    if(!(covered&&a.r.armor))a.stun=Math.max(a.stun,t+event.stun);
    a.hp-=damage;
  }
}
function duel(h,k,d,sa,sb){
  const a=spawn(h,sa),b=spawn(k,sb);
  for(let frame=0;frame<1200;frame++){
    const t=frame/60;
    action(a,b,t,d);action(b,a,t,d);
    resolve(a,t);resolve(b,t);
    if(a.hp<=0||b.hp<=0)return a.hp<=0?(b.hp<=0?.5:0):1;
  }
  return .5;
}
export function compare(count=100){
  const pairs=[],ranges=[5,19,55],scores=HEROES.map(()=>ranges.map(()=>0));
  for(const [i,h] of HEROES.entries())for(let j=i+1;j<HEROES.length;j++){
    const k=HEROES[j],means=[];
    for(const [level,d] of ranges.entries()){
      let wins=0;
      for(let n=1;n<=count;n++){
        const a=7351*n,b=15931*n+2;
        wins+=duel(h,k,d,a,b)+duel(h,k,d,b,a);
      }
      const result=100*wins/(2*count);
      scores[i][level]+=result/7;scores[j][level]+=(100-result)/7;
      means.push(result);
    }
    pairs.push({h:h.name,k:k.name,rate:means.reduce((a,b)=>a+b,0)/3});
  }
  return {rounds:pairs.length*count*6,pairs,stats:scores.map((s,i)=>({id:HEROES[i].id,name:HEROES[i].name,ranges:s,rate:s.reduce((a,b)=>a+b,0)/3}))};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const result=compare();
  console.log(result.rounds+' düello, '+result.pairs.length+' eşleşme');
  console.table(result.stats.map(a=>({Kahraman:a.name,'5 m':a.ranges[0].toFixed(1),'19 m':a.ranges[1].toFixed(1),'55 m':a.ranges[2].toFixed(1),Ortalama:a.rate.toFixed(1)})));
  if(process.argv.includes('--pairs'))console.table(result.pairs);
}
