// Kontrollü düello modeli. Harita, ağ gecikmesi ve insan davranışı ölçülmez.
// Aynı rastgele dizileri iki tarafa da sırayla ver. Yüksek isabetli taraf
// yer değiştirir, iki rakibin aynı anda vurabildiği adımlarda sıra avantajı yok.
import {ringStats,electricFalloff} from '../skill-zones.js';
import {playableHeroes as HEROES,skillRules} from '../roster.js';
import {contactTime,price,energyCost,sunlightRegen} from '../combat.js';
import {pathToFileURL} from 'node:url';

function random(seed){
  return ()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
}
function spawn(spec,seed){
  const rng=random(seed);
  return {spec,rng,r:skillRules[spec.id],hp:spec.hp,power:rng()*2.1,fire:rng()*.63,energy:100,
    extra:rng()*2,ult:0,buff:0,rounds:0,stacks:0,shield:0,ward:0,dodge:0,nextV:.3+rng()*2,stun:0,aim:.5+rng()*.36,pending:[]};
}
function action(a,b,t,d){
  if(t<a.stun)return;
  const {spec:h,rng}=a,id=h.id,w=h.weapon;
  const chance=a.aim+(d<=6?.14:d>=45?-.11:0);
  const hit=(amt,wait=0,stun=0)=>b.pending.push({at:t+wait,amt,stun});
  if(t>=a.nextV&&a.energy>20){
    a.nextV=t+(id==='pulse'?9:Math.max(3,h.mobilityCd));
    if(id==='vega'){a.dodge=t+.2;if(d<15)hit(19);}
    else if(id==='pulse'){a.ward=t+.9;a.shield=100;}
    else if(id==='titan'&&rng()<chance*.6)hit(25,d/96);
    else if(id==='volta'&&Math.abs(d-40)<7)hit(19);
    else if(id==='solar'&&rng()<chance*.5)hit(30,d/135);
    a.energy-=7;
  }
  if(t>=a.power&&a.energy>=energyCost(h,'power')){
    a.energy-=energyCost(h,'power');a.power=t+h.cooldown;
    a.ult=t+8;
    if(id==='titan'||id==='hukum'||id==='volta')a.buff=a.ult;
    const pulses=(n,damage,interval,delay=0)=>{
      for(let i=0;i<n;i++)if(rng()<chance)hit(damage,delay+i*interval);
    };
    if(id==='solar')pulses(25,21,.2,2);
    if(id==='vega')pulses(8,13,.5);
    if(id==='volta'&&d<=h.ranges.power)pulses(10,10*electricFalloff('storm',d),.8);
    if(id==='pulse')pulses(15,9,.4,2);
    if(id==='esik'){pulses(12,5,.5);hit(64,6);}
  }
  if(t>=a.extra&&a.energy>=energyCost(h,'slam')){
    a.extra=t+({solar:3,titan:3.2,vega:7,volta:10,pulse:10,esik:10,hukum:5})[id];
    if(rng()<chance){
      if(id==='solar'&&d<34)hit(18,.65);
      if(id==='titan'&&d<39)hit(32,d/60);
      if(id==='vega'&&d<6)hit(48,1.3);
      if(id==='volta'&&d<=h.ranges.slam){
        const tick=4*electricFalloff('magnet',d);
        for(let i=0;i<10;i++)hit(tick,i*.4);
      }
      if(id==='pulse')hit(63,.5+d/100);
      if(id==='esik')hit(47,1,.45);
      if(id==='hukum'&&d<16)hit(43*(1-d*.48/16));
    }
    a.energy-=energyCost(h,'slam');
  }
  if(t<a.fire)return;
  const melee=d<=5&&rng()<.55,kick=melee&&rng()<.35;
  const period=melee?(kick?.48:.28):h.beam?.2:w.period;
  const cost=melee?(kick?price.kick:price.punch):h.beam?w.cost*period:w.cost;
  // Açık saha. İki saniyelik molanın ilk yarım saniyesi yenilenme beklemesidir.
  if(a.energy<cost){
    a.fire=t+2;a.energy+=1.5*(14+(id==='solar'?sunlightRegen:0));return;
  }
  a.energy-=cost;a.fire=t+period;
  if(id==='pulse'&&!melee&&++a.rounds%h.burstLimit===0)a.fire=t+2;
  if(rng()>chance)return;
  if(melee)hit(h.damage*(kick?1.26:.8),contactTime(id,kick),kick?.14:.37);
  else if(h.beam){if(t>a.ult||!a.ult)hit(h.beam*period*(1+Math.min(.36,t*.18)));}
  else{
    const delay=id==='vega'?d/w.speed+d/108:d/w.speed;
    const damage=id==='esik'?ringStats(w,d).damage:w.damage;
    hit(damage,delay,id==='volta'&&++a.stacks%5===0?1:0);
  }
}
function resolve(a,b,t){
  for(let i=a.pending.length-1;i>=0;i--){
    const event=a.pending[i];
    if(t<event.at)continue;
    a.pending.splice(i,1);
    if(t<a.dodge)continue;
    let damage=event.amt*(a.r.armor??1);
    if(t<b.buff)damage*=b.spec.id==='titan'?2:b.spec.id==='hukum'?1.4:1.3;
    if(t<a.buff&&a.spec.id==='hukum')damage*=.6;
    if(t<a.ward&&a.shield){
      const absorbed=Math.min(damage,a.shield);
      a.shield-=absorbed;damage-=absorbed;
      if(damage<=0)continue;
    }
    a.stun=Math.max(a.stun,t+event.stun);a.hp-=damage;
  }
}
function duel(h,k,d,sa,sb){
  const a=spawn(h,sa),b=spawn(k,sb);
  for(let frame=0;frame<1200;frame++){
    const t=frame/60;
    action(a,b,t,d);action(b,a,t,d);
    resolve(a,b,t);resolve(b,a,t);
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
      scores[i][level]+=result/(HEROES.length-1);scores[j][level]+=(100-result)/(HEROES.length-1);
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
